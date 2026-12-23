/* ==========================================================================
   js/sequences.js — séquences de 15 minutes et « Mon planning » (espace élève).

   1. Chaque leçon a une durée annoncée (js/sequences-durees.js) et des
      activités minutées (.sw-act, data-min). La leçon est découpée en
      séquences de 15 minutes : la lecture et le quiz d'abord, puis chaque
      exercice et chaque travail guidé. Rien n'est inventé : les durées sont
      celles du cours.
   2. Le serveur de l'école compte le temps actif passé sur chaque leçon
      (tempsLecons, à la minute, seulement quand l'élève agit). L'élève voit
      ce temps, la séquence où il en est et les activités déjà rendues.
      La leçon suivante et la signature attendent que ce temps soit fait
      (js/activites.js et le serveur, règle de la direction du 23/12/2026).
   3. « Mon planning » : les rendez-vous de formation fixés par le centre
      (cours en ligne, classe en direct, pratique), avec les séquences prévues.
   Aucun gestionnaire en ligne : tout passe par addEventListener.
   ========================================================================== */
(function () {
  'use strict';
  var W = window, D = document, PAS = 15;
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function eleve() { return W.SW_PONT && W.SW_PONT.eleve && W.SW_PONT.eleve(); }
  function mod() { return (typeof modCourant !== 'undefined' && modCourant) || ''; }
  function duree(m) { m = Math.round(m); var h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + (r < 10 ? '0' : '') + r : '') : r + ' min'; }
  function heure(x) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(x || '')); return m ? Number(m[1]) + ' h' + (m[2] === '00' ? '' : ' ' + m[2]) : ''; }
  function jourLong(s) { var d = new Date(s + 'T12:00:00'); var t = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1); }

  /* --- Découpage d'une leçon : [{ titre, min, n (séquences), de, a, cle (activité) }] --- */
  var memo = {};
  function decoupe(id, i) {
    var k = id + ':' + i; if (memo[k]) return memo[k];
    var c = (typeof COURS !== 'undefined' && COURS[id]) || null, l = c && c.lecons && c.lecons[i], total = ((W.SW_DUREES || {})[id] || [])[i];
    if (!l || !total) return null;
    var bo = D.createElement('div'); bo.innerHTML = String(l.h || '');
    var acts = [], n = 0;
    bo.querySelectorAll('.sw-act').forEach(function (a) {
      var min = Number(a.getAttribute('data-min')) || 0, t = a.querySelector('.sw-act-t'), titre = '';
      if (t) { var cl = t.cloneNode(true), du = cl.querySelector('.sw-duree'); if (du) du.remove(); titre = cl.textContent.replace(/\s+/g, ' ').trim(); }
      acts.push({ titre: titre || 'Activité', min: min, cle: String(n++) });
    });
    if (!acts.some(function (a) { return a.min > 0; }) && n) return null;   /* cours sans activités minutées : pas de découpage affiché */
    var somme = acts.reduce(function (s, a) { return s + a.min; }, 0), reste = Math.max(0, total - somme);
    var blocs = [{ titre: 'Lecture de la leçon, à retenir et quiz', min: reste, cle: null }].concat(acts);
    var nb = Math.max(1, Math.round(total / PAS)), brut = blocs.map(function (b) { return b.min / PAS; }), ent = brut.map(Math.floor);
    if (reste > 0 && ent[0] === 0) ent[0] = 1;
    var manque = nb - ent.reduce(function (s, x) { return s + x; }, 0);
    blocs.map(function (_, j) { return j; }).sort(function (a, b) { return (brut[b] - Math.floor(brut[b])) - (brut[a] - Math.floor(brut[a])); })
      .forEach(function (j) { if (manque > 0) { ent[j] += 1; manque -= 1; } });
    var pos = 0, out = [];
    blocs.forEach(function (b, j) { if (!ent[j]) return; out.push({ titre: b.titre, min: b.min, cle: b.cle, n: ent[j], de: pos + 1, a: pos + ent[j] }); pos += ent[j]; });
    return (memo[k] = { total: total, nb: pos, blocs: out });
  }
  function tempsLecon(id, i) { var el = eleve(), t = el && el.tempsLecons && el.tempsLecons[id]; return (t && Number(t[i])) || 0; }
  /* Rang (à partir de 1) de la première séquence d'une leçon dans tout le cours : mêmes numéros que dans les e-mails de planning. */
  function decalage(id, i) { var s = 0; for (var k = 0; k < i; k++) { var d = decoupe(id, k); if (d) s += d.nb; } return s; }

  /* --- Le panneau en tête de leçon --- */
  function panneau() {
    var c = D.getElementById('lc-contenu'), id = mod(); if (!c || !id || typeof etat === 'undefined' || !etat[id]) return;
    var vieux = c.querySelector('.seq-p'); if (vieux) vieux.remove();
    var i = etat[id].lecon, d = decoupe(id, i); if (!d) return;
    var el = eleve(), t = el ? tempsLecon(id, i) : 0, faites = Math.min(d.nb, Math.floor(t / PAS)), base = decalage(id, i);
    var rendues = (el && el.acts && el.acts[id]) || {};
    var h = '<p class="seq-t"><b>Cette leçon : ' + duree(d.total) + ', soit ' + d.nb + ' séquence' + (d.nb > 1 ? 's' : '') + ' de 15 minutes.</b>' +
      (base ? ' <span>Séquences ' + (base + 1) + ' à ' + (base + d.nb) + ' de votre cursus.</span>' : '') + '</p>';
    if (el) {
      var cases = ''; for (var k = 0; k < d.nb; k++) cases += '<i class="' + (k < faites ? 'on' : k === faites ? 'ici' : '') + '"></i>';
      h += '<div class="seq-c" role="img" aria-label="' + faites + ' séquences sur ' + d.nb + '">' + cases + '</div>' +
        '<p class="seq-n">Temps passé sur cette leçon : <b>' + duree(t) + '</b> sur ' + duree(d.total) + (faites >= d.nb ? ' · toutes les séquences sont couvertes.' : ' · vous en êtes à la séquence ' + (faites + 1) + ' sur ' + d.nb + '.') + '</p>';
    }
    h += '<ol class="seq-l">' + d.blocs.map(function (b) {
      var r = b.cle !== null ? rendues[i + '.' + b.cle] : null, etatB = '';
      if (el && b.cle !== null) etatB = r ? '<em class="ok">Rendu le ' + new Date(r.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' à ' + new Date(r.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '</em>' : '<em>À faire</em>';
      return '<li><span class="seq-k">' + (b.n > 1 ? b.de + ' à ' + b.a : b.de) + '</span><span class="seq-x"><b>' + e(b.titre) + '</b> · ' + duree(b.n * PAS) + (etatB ? '<br>' + etatB : '') + '</span></li>';
    }).join('') + '</ol>' +
      (el ? '<p class="seq-n">Le temps compte seulement quand vous lisez, écrivez ou répondez : une page ouverte sans activité n’est pas comptée.</p>' : '');
    var z = D.createElement('div'); z.className = 'seq-p'; z.innerHTML = h;
    var titre = c.querySelector('h3'); if (titre && titre.nextSibling) c.insertBefore(z, titre.nextSibling); else c.insertBefore(z, c.firstChild);
  }

  /* --- « Mon planning » --- */
  var plan = null, charge = 0;
  function rendrePlanning() {
    var z = D.getElementById('pl-zone'); if (!z) return;
    if (!eleve()) { z.innerHTML = '<div class="notice">Connectez-vous à votre espace élève pour voir votre planning.</div>'; return; }
    if (plan === null) { z.innerHTML = '<div class="notice">Chargement de votre planning…</div>'; return; }
    if (!plan || !plan.rdvs || !plan.rdvs.length) { z.innerHTML = '<div class="notice">Aucun rendez-vous de formation n’est fixé pour le moment. Votre centre vous prévient ici et par e-mail dès que votre planning est prêt.</div>'; return; }
    var auj = plan.aujourdhui || new Date().toISOString().slice(0, 10), av = plan.rdvs.filter(function (r) { return r.jour >= auj; }), pa = plan.rdvs.filter(function (r) { return r.jour < auj; }).reverse();
    function carte(r) {
      var det = r.type === 'ligne' ? 'Séquences ' + r.de_seq + ' à ' + r.a_seq + ' (' + duree((r.a_seq - r.de_seq + 1) * PAS) + ').' + ((r.contenu || []).length ? '<ul>' + r.contenu.map(function (x) { return '<li>' + e(x) + '</li>'; }).join('') + '</ul>' : '')
        : r.type === 'classe' ? 'Avec votre formateur : reprise des séquences faites en ligne, vos questions, quiz noté. Le lien est dans « Classe virtuelle ».'
          : 'Séance pratique encadrée, évaluée sur grille, avec émargement.';
      return '<div class="pl-c' + (r.jour === auj ? ' auj' : '') + '"><div class="pl-d"><b>' + e(jourLong(r.jour)) + '</b><span>' + heure(r.de) + ' à ' + heure(r.a) + '</span></div><div class="pl-x"><span class="pl-g pl-' + e(r.type) + '">' + e(r.libelle || '') + '</span>' + (r.jour === auj ? '<span class="pl-g pl-auj">Aujourd’hui</span>' : '') + '<div>' + det + '</div></div></div>';
    }
    z.innerHTML = '<div class="notice" style="margin:0 0 14px"><b>À chaque date et heure, vous devez être connecté(e) à votre plateforme</b>, ou présent(e) sur place pour la pratique. Ce temps de formation est du temps de travail. Un empêchement ? Écrivez-nous dans « Messagerie » avant la séance.</div>' +
      (av.length ? av.map(carte).join('') : '<div class="notice">Pas de rendez-vous à venir dans les sept prochaines semaines.</div>') +
      (pa.length ? '<h3 style="margin:22px 0 10px;font-size:1rem">Séances passées</h3>' + pa.map(carte).join('') : '');
  }
  function chargerPlanning() {
    rendrePlanning();
    if (!eleve() || Date.now() - charge < 60000) return;
    charge = Date.now();
    W.SW_PONT.api('planning', {}).then(function (j) { plan = (j && j.planning) || false; rendrePlanning(); }).catch(function () { plan = false; rendrePlanning(); });
  }

  function installer() {
    if (W.SW_SEQ) return;
    var st = D.createElement('style');
    st.textContent = '.seq-p{margin:10px 0 18px;padding:14px 16px;border-radius:14px;background:#EDF2FF;border:1px solid #D5DEF7;color:#17265C}.seq-p p{margin:0 0 8px!important}.seq-t{font-size:.95rem}.seq-t span{font-size:.82rem;color:#4A5588}' +
      '.seq-c{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 8px}.seq-c i{width:16px;height:10px;border-radius:3px;background:#C9D3F2}.seq-c i.on{background:var(--bleu)}.seq-c i.ici{background:var(--jaune)}' +
      '.seq-n{font-size:.84rem;color:#4A5588}.seq-l{list-style:none;margin:8px 0 8px!important;padding:0!important}.seq-l li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid #D5DEF7;font-size:.9rem;margin:0!important}' +
      '.seq-l li::before,.seq-l li::marker{content:none!important;display:none!important}.seq-k{flex:none;min-width:62px;text-align:center;background:#17265C;color:#fff;font-weight:800;font-size:.76rem;border-radius:999px;padding:4px 8px}.seq-x em{font-style:normal;font-size:.82rem;font-weight:700;color:#8A5A00}.seq-x em.ok{color:#15803D}' +
      '.pl-c{display:flex;gap:14px;background:#fff;border-radius:16px;padding:14px 16px;margin:0 0 10px;box-shadow:0 4px 16px rgba(20,40,110,.06);border-left:6px solid #C9D3F2}.pl-c.auj{border-left-color:var(--jaune)}' +
      '.pl-d{flex:0 0 132px}.pl-d b{display:block;color:#17265C}.pl-d span{font-weight:700;color:var(--bleu);font-size:.92rem}.pl-x{flex:1;font-size:.9rem;min-width:0}.pl-x ul{margin:6px 0 0;padding-left:18px}.pl-x li{margin:2px 0}' +
      '.pl-g{display:inline-block;font-weight:800;font-size:.74rem;border-radius:999px;padding:3px 10px;margin:0 6px 6px 0;background:#EDF2FF;color:#17265C}.pl-classe{background:#FFE7A3}.pl-pratique{background:#DFF3E6;color:#14532D}.pl-auj{background:var(--jaune);color:#17265C}' +
      '@media(max-width:560px){.pl-c{flex-direction:column;gap:6px}.pl-d{flex:none}}';
    D.head.appendChild(st);

    /* le panneau se pose après chaque affichage de leçon (après les activités de js/activites.js) */
    if (typeof W.afficherLecon === 'function') {
      var lecon0 = W.afficherLecon;
      W.afficherLecon = function () { var r = lecon0.apply(this, arguments); try { panneau(); } catch (x) { if (W.console) console.error(x); } return r; };
    }
    setInterval(function () { var c = D.getElementById('lc-contenu'); if (c && c.offsetParent !== null && c.querySelector('.seq-p') && !D.hidden) { try { panneau(); } catch (x) {} } }, 60000);

    /* l'écran « Mon planning », après « Émargement » */
    var app = D.getElementById('app-eleve'), visio = D.getElementById('eleve-visio');
    if (app && visio && !D.getElementById('eleve-planning')) {
      var v = D.createElement('div'); v.className = 'vue'; v.id = 'eleve-planning';
      v.innerHTML = '<h2 class="pagetitle">Mon planning</h2><p class="pagesub">Vos rendez-vous de formation : cours en ligne, classe en direct et pratique, avec ce qui est prévu à chaque séance.</p><div id="pl-zone"></div>';
      visio.parentNode.insertBefore(v, visio);
      var bts = app.querySelectorAll('.sidebar button'), apres = null;
      bts.forEach(function (b) { if (/Émargement/.test(b.textContent)) apres = b; });
      var b = D.createElement('button'); b.type = 'button'; b.textContent = 'Mon planning';
      b.addEventListener('click', function () { if (typeof W.vue === 'function') W.vue('eleve', 'planning', b); chargerPlanning(); });
      if (apres && apres.nextSibling) apres.parentNode.insertBefore(b, apres.nextSibling); else if (bts.length) bts[0].parentNode.appendChild(b);
    }
    W.SW_SEQ = { decoupe: decoupe, panneau: panneau, planning: chargerPlanning };
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', installer); else installer();
})();
