/* ########################################################################
   EduProf — animations.js : toutes les animations du site

   Ce fichier ne change rien au fonctionnement : il ajoute seulement des effets.
   Il se charge APRÈS app.js (dernière ligne <script> de index.html).
   Les styles de ces animations sont dans css/animations.css.

   SOMMAIRE
     1. ÉCRAN D'OUVERTURE
     2. BARRE DE PROGRESSION, MENU, BOUTON « REMONTER »
     3. TITRE DE L'ACCUEIL MOT PAR MOT
     4. CONVERSATION QUI S'ÉCRIT TOUTE SEULE
     5. BADGES FLOTTANTS AUTOUR DU GLOBE
     6. CHIFFRES CLÉS ET DÉFILÉ DES MATIÈRES
     7. APPARITION AU DÉFILEMENT
     8. LUMIÈRE SUR LES CARTES, ONDE AU CLIC, BOUTONS AIMANTÉS
     9. LUEUR QUI SUIT LE CURSEUR
     10. ESPACES ÉLÈVE / PARENT / ADMIN : ENTRÉE EN CASCADE
     11. CONFETTIS
     12. DÉMARRAGE
     13. BOUTONS PRO
   ######################################################################## */
'use strict';
(function () {
  // Raccourcis pour trouver un élément de la page (q = un seul, qa = tous).
  const q = (s, r = document) => r.querySelector(s),
    qa = (s, r = document) => [...r.querySelectorAll(s)];
  // Vrai si l'utilisateur a demandé moins d'animations dans son système : on les coupe.
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Vrai sur ordinateur (souris), faux sur téléphone.
  const finePointer = matchMedia('(pointer: fine)').matches;
  // Attendre un certain nombre de millisecondes.
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // Protège un texte avant de l'insérer dans la page.
  const escHtml = s =>
    String(s).replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  // Lit une couleur du thème (ex. --acc).
  const accent = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#3b7a9e';
  // Liste des matières (définie dans donnees.js).
  const subjects = typeof SUBJECTS !== 'undefined' ? SUBJECTS : [];

  /* ======================================================================
     1. ÉCRAN D'OUVERTURE
     Le logo « E » tourne, puis l'écran glisse vers le haut (une seule fois par visite).
     ====================================================================== */
  // Fait disparaître l'écran d'ouverture.
  function hideLoader() {
    return new Promise(done => {
      const L = q('#ap-loader');
      if (!L || reduce) {
        if (L) L.remove();
        return done();
      }
      let seen = false;
      try {
        seen = sessionStorage.getItem('ap-seen') === '1';
        sessionStorage.setItem('ap-seen', '1');
      } catch (e) {}
      const delay = seen ? 150 : Math.max(0, 1500 - performance.now());
      setTimeout(() => {
        L.classList.add('out');
        setTimeout(
          () => {
            L.remove();
            done();
          },
          seen ? 300 : 650
        );
      }, delay);
    });
  }

  /* ======================================================================
     2. BARRE DE PROGRESSION, MENU, BOUTON « REMONTER »
     Réagissent au défilement de la page.
     ====================================================================== */
  // Barre colorée en haut qui avance avec le défilement.
  const bar = document.createElement('div');
  bar.id = 'ap-progress';
  document.body.appendChild(bar);
  // Bouton rond pour remonter en haut de la page.
  const topBtn = document.createElement('button');
  topBtn.id = 'ap-top';
  topBtn.setAttribute('aria-label', 'Remonter en haut');
  topBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  topBtn.onclick = () => scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  document.body.appendChild(topBtn);
  const nav = q('.nav'),
    links = qa('.links button[data-scroll]');
  let ticking = false;
  // À chaque défilement : barre, menu resserré, bouton remonter, lien actif.
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const h = document.documentElement.scrollHeight - innerHeight,
        y = scrollY;
      bar.style.transform = `scaleX(${h > 0 ? y / h : 0})`;
      nav && nav.classList.toggle('ap-scrolled', y > 20);
      topBtn.classList.toggle('on', y > 700);
      // Bouton actuellement sous la souris.
      let cur = null;
      links.forEach(b => {
        const s = document.getElementById(b.dataset.scroll);
        if (s && s.offsetParent !== null) {
          const r = s.getBoundingClientRect();
          if (r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.45) cur = b;
        }
      });
      links.forEach(b => b.classList.toggle('ap-active', b === cur));
      ticking = false;
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ======================================================================
     3. TITRE DE L'ACCUEIL MOT PAR MOT
     La fin du titre (après la virgule) est en dégradé brillant.
     ====================================================================== */
  // Découpe le titre en mots pour les faire apparaître un par un.
  function splitTitle() {
    const h = q('#v-accueil .hero h1');
    if (!h || h.dataset.ap) return;
    h.dataset.ap = '1';
    const txt = h.textContent.trim(),
      cut = txt.lastIndexOf(',');
    const words = txt.split(/\s+/);
    let pos = 0;
    h.innerHTML = words
      .map((w, i) => {
        const start = txt.indexOf(w, pos);
        pos = start + w.length;
        const grad = cut > 0 && start > cut;
        return `<span class="ap-w${grad ? ' ap-grad' : ''}" style="--i:${i}">${escHtml(w)}</span>`;
      })
      .join(' ');
  }

  /* ======================================================================
     4. CONVERSATION QUI S'ÉCRIT TOUTE SEULE
     Exemples de questions et réponses du Prof IA, en boucle.
     ====================================================================== */
  // Les exemples de conversation affichés sur l'accueil.
  const TALKS = [
    {
      u: 'Je ne comprends pas le théorème de Pythagore 😕',
      b: 'Pas de souci ! Dans un triangle rectangle, le carré du grand côté est égal à la somme des carrés des deux autres : a² + b² = c². Essayons avec 3 et 4…',
      k: 'a² + b² = c²'
    },
    {
      u: 'Comment conjuguer « finir » au passé simple ?',
      b: 'Facile ! Les verbes du 2e groupe prennent -is, -is, -it, -îmes, -îtes, -irent : je finis, il finit, nous finîmes…',
      k: '-is, -is, -it, -îmes, -îtes, -irent'
    },
    {
      u: 'C’est quoi la photosynthèse ? 🌱',
      b: 'C’est la façon dont la plante fabrique sa nourriture : grâce à la lumière, elle transforme l’eau et le CO₂ en glucose et rejette de l’oxygène.',
      k: 'glucose'
    },
    {
      u: 'How do I say « je suis en train de réviser » ?',
      b: 'On utilise le present continuous : I am revising. Le verbe être (am) + le verbe en -ing.',
      k: 'I am revising'
    }
  ];
  // Affiche une question, les points « … », puis tape la réponse lettre par lettre.
  async function chatLoop() {
    const box = q('.chatprev');
    if (!box) return;
    const head = q('small', box);
    for (let n = 0; ; n = (n + 1) % TALKS.length) {
      const t = TALKS[n];
      while (document.hidden || !q('#v-accueil.on')) await wait(800);
      qa('.m', box).forEach(m => m.remove());
      const u = document.createElement('div');
      u.className = 'm u';
      u.style.marginTop = '8px';
      u.textContent = t.u;
      head.after(u);
      await wait(800);
      const b = document.createElement('div');
      b.className = 'm b ap-typing';
      b.innerHTML = '<i></i><i></i><i></i>';
      u.after(b);
      await wait(1300);
      b.className = 'm b ap-caret';
      b.textContent = '';
      for (let i = 1; i <= t.b.length; i++) {
        b.textContent = t.b.slice(0, i);
        await wait(t.b[i - 1] === ' ' ? 14 : 22);
      }
      b.className = 'm b';
      b.innerHTML = escHtml(t.b).replace(escHtml(t.k), '<b>' + escHtml(t.k) + '</b>');
      await wait(5200);
      [u, b].forEach(m => {
        m.style.transition = 'opacity .4s, transform .4s';
        m.style.opacity = '0';
        m.style.transform = 'translateY(-8px)';
      });
      await wait(450);
    }
  }

  /* ======================================================================
     5. BADGES FLOTTANTS AUTOUR DU GLOBE
     Ils bougent légèrement avec la souris (effet de profondeur).
     ====================================================================== */
  // Ajoute les 3 badges (Mathématiques, Examen blanc, XP gagnés).
  function floatBadges() {
    const art = q('#v-accueil .hero-art');
    if (!art || q('.ap-float', art)) return;
    const B = [
      {
        ic: 'π',
        c: '#b8694f',
        t: 'Mathématiques',
        s: 'Chapitre 3 terminé ✓',
        pos: 'top:6%;left:2%',
        d: 0.2,
        z: 22
      },
      {
        ic: '17',
        c: 'var(--acc)',
        t: 'Examen blanc',
        s: '17/20 · Très bien',
        pos: 'top:30%;right:2%',
        d: 0.45,
        z: -28
      },
      {
        ic: '+20',
        c: '#607d4f',
        t: 'XP gagnés',
        s: '5 jours d’affilée 🔥',
        pos: 'top:52%;left:0',
        d: 0.7,
        z: 34
      }
    ];
    art.insertAdjacentHTML(
      'beforeend',
      B.map(
        b =>
          `<div class="ap-float" data-z="${b.z}" style="${b.pos};--d:${b.d}s"><span class="ap-ic" style="background:${b.c}">${b.ic}</span><span>${b.t}<small>${b.s}</small></span></div>`
      ).join('')
    );
    if (!finePointer || reduce) return;
    addEventListener(
      'pointermove',
      e => {
        const x = e.clientX / innerWidth - 0.5,
          y = e.clientY / innerHeight - 0.5;
        qa('.ap-float', art).forEach(el => {
          const z = +el.dataset.z;
          el.style.translate = `${x * z}px ${y * z}px`;
        });
      },
      { passive: true }
    );
  }

  /* ======================================================================
     6. CHIFFRES CLÉS ET DÉFILÉ DES MATIÈRES
     ====================================================================== */
  // Ajoute la bande des chiffres clés et les deux rubans qui défilent.
  function statsAndMarquee() {
    const hero = q('#v-accueil > .band');
    if (!hero || q('.ap-stats')) return;
    const S = [
      [7, '', 'niveaux, de la 7e au Bac'],
      [subjects.length || 6, '', 'matières au programme'],
      [24, 'h/24', 'le Prof IA répond'],
      [40, ' DT', 'par mois, sans engagement']
    ];
    const chips1 = subjects
      .map(
        s => `<span class="ap-chip"><i style="background:${s.c}">${escHtml(s.g)}</i>${escHtml(s.name)}</span>`
      )
      .join('');
    const F = [
      ['book', 'Cours par chapitre'],
      ['quiz', 'Exercices corrigés'],
      ['chart', 'Examens notés sur 20'],
      ['parent', 'Suivi des parents'],
      ['card', 'Paiement en dinars'],
      ['spark', 'Prof IA 24h/24']
    ];
    const icon = n => (typeof ic === 'function' ? ic(n) : '');
    const chips2 = F.map(
      ([i, t]) => `<span class="ap-chip"><i style="background:var(--acc2)">${icon(i)}</i>${t}</span>`
    ).join('');
    hero.insertAdjacentHTML(
      'afterend',
      `<div class="band" style="padding-top:0"><div class="wrap">
      <div class="ap-stats">${S.map(([n, suf, l], i) => `<div class="ap-stat reveal" style="transition-delay:${i * 0.08}s"><b data-n="${n}" data-s="${suf}">0${suf}</b><span>${l}</span></div>`).join('')}</div></div>
      <div class="ap-marquee" style="margin-top:34px" aria-hidden="true"><div class="ap-track">${chips1.repeat(4)}</div><div class="ap-track rev">${chips2.repeat(4)}</div></div></div>`
    );
    qa('.ap-marquee .ap-chip i svg').forEach(s => {
      s.style.width = '17px';
      s.style.height = '17px';
    });
  }
  // Fait monter un chiffre de 0 jusqu'à sa valeur.
  function countUp(el) {
    const n = +el.dataset.n,
      suf = el.dataset.s || '';
    if (reduce) {
      el.textContent = n + suf;
      return;
    }
    const t0 = performance.now(),
      D = 1400;
    (function step(t) {
      const k = Math.min(1, (t - t0) / D),
        v = Math.round(n * (1 - Math.pow(1 - k, 4)));
      el.textContent = v + suf;
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ======================================================================
     7. APPARITION AU DÉFILEMENT
     Les blocs apparaissent quand ils entrent dans l'écran ; les chiffres comptent.
     ====================================================================== */
  // Surveille les blocs qui entrent dans l'écran.
  const io =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          es =>
            es.forEach(en => {
              if (!en.isIntersecting) return;
              const el = en.target;
              el.classList.add('in');
              qa('[data-n]', el).forEach(countUp);
              io.unobserve(el);
            }),
          { threshold: 0.15 }
        )
      : null;
  // Met sous surveillance tous les blocs à faire apparaître.
  function watchReveals() {
    qa('.reveal:not(.in), .sec-h').forEach(el => {
      if (io && !reduce) io.observe(el);
      else {
        el.classList.add('in');
        qa('[data-n]', el).forEach(countUp);
      }
    });
  }

  /* ======================================================================
     8. LUMIÈRE SUR LES CARTES, ONDE AU CLIC, BOUTONS AIMANTÉS
     ====================================================================== */
  document.addEventListener(
    'pointermove',
    e => {
      const c = e.target.closest && e.target.closest('.card,.tile,.sc');
      if (!c) return;
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', e.clientX - r.left + 'px');
      c.style.setProperty('--my', e.clientY - r.top + 'px');
    },
    { passive: true }
  );
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('.btn');
    if (!b || reduce) return;
    const r = b.getBoundingClientRect(),
      s = Math.max(r.width, r.height),
      sp = document.createElement('span');
    sp.className = 'ap-ripple';
    sp.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(sp);
    setTimeout(() => sp.remove(), 750);
  });
  // Les boutons de l'accueil suivent un peu la souris (effet aimant).
  function magnets() {
    if (!finePointer || reduce) return;
    qa('.hero .cta .btn, .cta-band .btn').forEach(b => {
      b.classList.add('ap-mag');
      b.addEventListener('pointermove', e => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px,${(e.clientY - r.top - r.height / 2) * 0.35}px)`;
      });
      b.addEventListener('pointerleave', () => (b.style.transform = ''));
    });
  }

  /* ======================================================================
     9. LUEUR QUI SUIT LE CURSEUR
     Seulement sur ordinateur (souris).
     ====================================================================== */
  // Halo lumineux qui suit doucement la souris.
  function cursorGlow() {
    if (!finePointer || reduce) return;
    const g = document.createElement('div');
    g.id = 'ap-glow';
    document.body.prepend(g);
    let x = innerWidth / 2,
      y = innerHeight / 2,
      gx = x,
      gy = y;
    addEventListener(
      'pointermove',
      e => {
        x = e.clientX;
        y = e.clientY;
        g.classList.add('on');
      },
      { passive: true }
    );
    document.addEventListener('pointerleave', () => g.classList.remove('on'));
    (function loop() {
      gx += (x - gx) * 0.12;
      gy += (y - gy) * 0.12;
      g.style.transform = `translate(${gx}px,${gy}px)`;
      requestAnimationFrame(loop);
    })();
  }

  /* ======================================================================
     10. ESPACES ÉLÈVE / PARENT / ADMIN : ENTRÉE EN CASCADE
     ====================================================================== */
  // Fait entrer les blocs l'un après l'autre quand on change de page ou d'onglet.
  function cascade() {
    if (reduce) return;
    setTimeout(() => {
      const v = q('.view.on');
      if (!v || /accueil|connexion|inscription/.test(v.id)) return;
      qa('.dhead, .tabs, .card, .sc, .li, .chrow, .lvgrid button', v)
        .filter(el => !el.closest('.modal'))
        .slice(0, 28)
        .forEach((el, k) => {
          el.classList.remove('ap-pop');
          void el.offsetWidth;
          el.style.setProperty('--k', k);
          el.classList.add('ap-pop');
          el.addEventListener('animationend', () => el.classList.remove('ap-pop'), { once: true });
        });
    }, 30);
  }
  addEventListener('hashchange', cascade);
  document.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('.tabs button,[data-csubj],.chrow')) cascade();
  });

  /* ======================================================================
     11. CONFETTIS
     Quand un compte est créé, un paiement accepté ou une note ≥ 50 %.
     ====================================================================== */
  // Lance une pluie de confettis aux couleurs du thème.
  function confetti() {
    if (reduce) return;
    const cv = document.createElement('canvas');
    cv.id = 'ap-confetti';
    document.body.appendChild(cv);
    const x = cv.getContext('2d'),
      dpr = Math.min(devicePixelRatio, 2);
    cv.width = innerWidth * dpr;
    cv.height = innerHeight * dpr;
    x.scale(dpr, dpr);
    const cols = [accent('--acc'), accent('--acc2'), '#f2c14e', ...subjects.map(s => s.c)];
    const P = Array.from({ length: 170 }, (_, i) => {
      const left = i % 2 === 0;
      return {
        x: left ? -10 : innerWidth + 10,
        y: innerHeight * 0.65,
        vx: (left ? 1 : -1) * (6 + Math.random() * 9),
        vy: -(11 + Math.random() * 10),
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.35,
        c: cols[i % cols.length],
        o: 1
      };
    });
    const t0 = performance.now();
    (function frame(t) {
      x.clearRect(0, 0, innerWidth, innerHeight);
      const age = t - t0;
      P.forEach(p => {
        p.vy += 0.38;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        if (age > 1800) p.o = Math.max(0, p.o - 0.03);
        x.save();
        x.globalAlpha = p.o;
        x.translate(p.x, p.y);
        x.rotate(p.r);
        x.fillStyle = p.c;
        x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)));
        x.restore();
      });
      if (age < 3200) requestAnimationFrame(frame);
      else cv.remove();
    })(t0);
  }
  window.apConfetti = confetti;
  // Surveille la page pour lancer les confettis au bon moment.
  const main = q('main');
  if (main)
    new MutationObserver(ms => {
      for (const m of ms)
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          const ring = n.matches('.big-ring') ? n : q('.big-ring', n);
          if (ring && parseFloat(ring.style.getPropertyValue('--p')) >= 50) {
            setTimeout(confetti, 500);
            return;
          }
          const ok = n.matches('.check:not(.bad)') ? n : q('.check:not(.bad)', n);
          if (ok && /accepté/i.test((ok.nextElementSibling || {}).textContent || '')) {
            setTimeout(confetti, 400);
            return;
          }
        }
    }).observe(main, { childList: true, subtree: true });
  // Confettis aussi quand le message « Compte créé » ou « Abonnement activé » s'affiche.
  const toastEl = q('#toast');
  if (toastEl)
    new MutationObserver(() => {
      if (/^(Compte créé\. Bienvenue|Abonnement activé)/.test(toastEl.textContent)) confetti();
    }).observe(toastEl, { childList: true, characterData: true, subtree: true });

  /* ======================================================================
     12. DÉMARRAGE
     ====================================================================== */
  statsAndMarquee();
  watchReveals();
  magnets();
  cursorGlow();
  cascade();
  hideLoader().then(() => {
    splitTitle();
    floatBadges();
    if (!reduce) chatLoop();
  });
})();

/* ======================================================================
   13. BOUTONS PRO
   Le bouton s'incline en 3D sous la souris et s'enfonce au clic.
   ====================================================================== */
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Vrai sur ordinateur (souris).
  const fine = matchMedia('(pointer: fine)').matches;
  let cur = null;
  document.addEventListener(
    'pointermove',
    e => {
      const b = e.target.closest && e.target.closest('.btn');
      if (cur && cur !== b) {
        if (!cur.classList.contains('ap-mag')) cur.style.transform = '';
        cur = null;
      }
      if (!b) return;
      cur = b;
      const r = b.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width - 0.5,
        y = (e.clientY - r.top) / r.height - 0.5;
      b.style.setProperty('--bx', e.clientX - r.left + 'px');
      b.style.setProperty('--by', e.clientY - r.top + 'px');
      if (!fine || b.classList.contains('ap-mag')) return;
      const f = b.classList.contains('sm') ? 0.5 : 1;
      b.style.transform = `perspective(500px) rotateX(${-y * 12 * f}deg) rotateY(${x * 14 * f}deg) translateY(-2px)`;
    },
    { passive: true }
  );
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('.btn');
    if (b) b.classList.add('ap-press');
  });
  // Quand on relâche le clic, le bouton remonte.
  const up = () => document.querySelectorAll('.ap-press').forEach(b => b.classList.remove('ap-press'));
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
})();
