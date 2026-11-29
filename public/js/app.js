/* ############################################################################
   EduProf — app.js : le cœur de l'application

   Ce fichier gère les pages, les comptes, les cours, les exercices, les examens,
   le Prof IA, les espaces élève / parent / administrateur et le paiement.
   Il utilise les outils de utils.js, les données de donnees.js,
   l'IA de ia.js et la 3D de scene3d.js (chargés avant lui dans index.html).

   SOMMAIRE
      1. ÉTAT DE L'APPLICATION ET BASE DE DONNÉES
      2. COMPTES DE DÉMONSTRATION
      3. THÈME (couleurs, mode clair / sombre)
      4. AFFICHAGE SANS PERDRE LA SAISIE
      5. NAVIGATION ENTRE LES PAGES (routeur)
      6. PAGE D'ACCUEIL
      7. CONNEXION
      8. INSCRIPTION
      9. COURS, EXERCICES, EXAMENS : ACCÈS AUX DONNÉES
     10. STATISTIQUES D'UN ÉLÈVE
     11. ESPACE ÉLÈVE
     12. EXERCICES (QCM avec carte qui se retourne)
     13. EXAMENS CHRONOMÉTRÉS NOTÉS SUR 20
     14. GÉNÉRATION DE COURS ET D'EXAMENS PAR LE PROF IA
     15. PROF IA (discussion avec l'élève)
     16. ESPACE PARENT
     17. PAIEMENT (carte bancaire, e-Dinar, Flouci, D17)
     18. ESPACE ADMINISTRATEUR
     19. ADMINISTRATEUR : GESTION DES COURS ET EXAMENS
     20. FENÊTRES (modales) ET CONFIRMATION
     21. ÉVÉNEMENTS (clics, formulaires, clavier)
     22. EFFET 3D DES CARTES
     23. DÉMARRAGE DE L'APPLICATION
   ############################################################################ */
'use strict';
/* étiquettes des tableaux sur téléphone */
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0,
      p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document, { childList: true, subtree: true });

/* ============================================================================
   1. ÉTAT DE L'APPLICATION ET BASE DE DONNÉES
   Toutes les données en mémoire (objet S) et les fonctions qui les enregistrent.
   ============================================================================ */
// Objet central : utilisateurs, cours, examens, page affichée, onglet choisi, exercice en cours…
const S = {
  users: {},
  courses: {},
  exams: {},
  course: null,
  exam: null,
  csub: 'maths',
  cLv: '9b',
  cS: 'maths',
  rlv: '9b',
  mt: null,
  ready: false,
  mode: 'init',
  meId: null,
  view: null,
  lrole: 'eleve',
  rrole: 'eleve',
  tab: 'home',
  quiz: null,
  chat: [],
  chatSub: 'maths',
  pSel: null,
  reports: {},
  aTab: 'overview',
  q: '',
  rf: 'all',
  slow: false,
  err: null
};
// DB = base en ligne (si disponible), AI = Prof IA, aiReady = la connexion à l'IA a été testée.
let DB = null,
  AI = null,
  aiReady = false;
// Renvoie l'utilisateur connecté (ou null).
const me = () => S.users[S.meId] || null;
// Noms des 3 collections de la base de données.
const COL = { users: 'edu_users', courses: 'edu_courses', exams: 'edu_exams' };
// Enregistre toutes les données dans le navigateur (localStorage, clé kal_local).
const persist = () =>
  LS.set('kal_local', JSON.stringify({ users: S.users, courses: S.courses, exams: S.exams }));

// Enregistre un élément (utilisateur, cours ou examen) en ligne ou dans le navigateur.
async function save(kind, id, data) {
  S[kind][id] = data;
  if (DB) {
    try {
      await DB.collection(COL[kind]).doc(id).set(data);
    } catch (e) {
      toast(
        e.code === 'invalid_argument'
          ? 'Vous n’avez pas le droit d’écrire ici (lecture seule).'
          : e.code === 'quota_exceeded'
            ? 'Base pleine : supprimez des éléments.'
            : 'Enregistrement impossible, réessayez.'
      );
      throw e;
    }
  } else persist();
}
// Supprime un élément de la base.
async function removeDoc(kind, id) {
  delete S[kind][id];
  if (DB) {
    try {
      await DB.collection(COL[kind]).doc(id).delete();
    } catch (e) {
      toast('Suppression impossible.');
      throw e;
    }
  } else persist();
}

/* ============================================================================
   2. COMPTES DE DÉMONSTRATION
   Créés au premier lancement : 1 admin, 2 élèves, 2 parents (mot de passe demo1234).
   ============================================================================ */
// Fabrique les comptes de démonstration avec leurs résultats et paiements.
async function localSeed() {
  const mk = async (id, name, email, role, extra) => {
    const salt = id + 's';
    return {
      id,
      name,
      email,
      role,
      salt,
      hash: await hashPw(salt, 'demo1234'),
      plan: 'gratuit',
      created: Date.now() - 864e6,
      ...extra
    };
  };
  const d = n => Date.now() - n * 864e5;
  const hist = [
    ['maths', 3, 5, 6, '9b_maths_2'],
    ['francais', 3, 5, 5, '9b_francais_0'],
    ['maths', 5, 5, 4, '9b_maths_1'],
    ['maths', 4, 5, 3, '9b_maths_2'],
    ['anglais', 3, 5, 3],
    ['pc', 2, 5, 2],
    ['hg', 4, 5, 1]
  ].map(([s, sc, n, k, c]) => (c ? { s, sc, n, t: d(k), c } : { s, sc, n, t: d(k) }));
  const u = {
    a1: await mk('a1', 'Admin EduProf', 'admin@eduprof.app', 'admin', {}),
    e1: await mk('e1', 'Awa Diallo', 'awa@eduprof.app', 'eleve', {
      lv: '9b',
      code: 'EDU-4821',
      xp: 330,
      streak: 3,
      lastDay: today(),
      history: hist,
      plan: 'famille',
      done: {
        '9b_maths_1': { r: 1, b: 1 },
        '9b_maths_2': { r: 1, b: 0.8 },
        '9b_francais_0': { r: 1, b: 0.6 },
        '9b_svt_3': { r: 1 }
      },
      exams: [{ id: '9b_maths', s: 'maths', lv: '9b', note: 14, good: 7, n: 10, t: d(2) }]
    }),
    e2: await mk('e2', 'Moussa Traoré', 'moussa@eduprof.app', 'eleve', {
      lv: '4s',
      code: 'EDU-7395',
      xp: 90,
      streak: 1,
      lastDay: yesterday(),
      history: [
        { s: 'pc', sc: 3, n: 5, t: d(1) },
        { s: 'maths', sc: 2, n: 5, t: d(0) }
      ]
    }),
    p1: await mk('p1', 'Fatou Diallo', 'parent@eduprof.app', 'parent', {
      children: ['e1'],
      plan: 'famille',
      payments: [
        {
          id: 'pay1',
          plan: 'famille',
          period: 'mois',
          amount: 70,
          method: 'card',
          label: 'Carte bancaire',
          brand: 'Visa',
          last4: '4242',
          ref: 'EDU-58213',
          status: 'ok',
          t: d(9),
          test: true
        }
      ]
    }),
    p2: await mk('p2', 'Ibrahim Traoré', 'ibrahim@eduprof.app', 'parent', {
      children: ['e2'],
      payments: [
        {
          id: 'pay2',
          plan: 'eleve',
          period: 'mois',
          amount: 40,
          method: 'd17',
          label: 'D17',
          phone: '98 123 456',
          ref: 'D17-90417',
          status: 'pending',
          t: Date.now() - 36e5
        }
      ]
    })
  };
  return u;
}

/* ============================================================================
   3. THÈME (couleurs, mode clair / sombre)
   ============================================================================ */
// Applique la palette et le mode clair/sombre choisis, puis recolore la 3D.
function applyTheme() {
  const p = LS.get('kal_pal2') || 'doux';
  document.documentElement.dataset.palette = p;
  document.documentElement.dataset.theme = LS.get('kal_mode2') || 'light';
  $$('[data-pal]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pal === p));
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  $('#modeBtn').innerHTML = ic(dark ? 'sun' : 'moon');
  requestAnimationFrame(() => G3.recolor && G3.recolor());
  setTimeout(() => G3.recolor && G3.recolor(), 450);
}

/* ============================================================================
   4. AFFICHAGE SANS PERDRE LA SAISIE
   ============================================================================ */
// Remplace le contenu d'une zone en gardant ce que l'utilisateur a déjà tapé.
function paint(el, html) {
  const keep = {};
  el.querySelectorAll('input,select,textarea').forEach(i => {
    if (i.id) keep[i.id] = i.value;
  });
  const act =
    document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null;
  el.innerHTML = html;
  for (const id in keep) {
    const i = el.querySelector('#' + CSS.escape(id));
    if (i && !i.hasAttribute('data-nokeep')) i.value = keep[id];
  }
  if (act) {
    const a = el.querySelector('#' + CSS.escape(act));
    if (a) a.focus();
  }
}

// Fait monter les chiffres des tuiles de 0 jusqu'à leur valeur.
function countUp(root, key) {
  if (S.cuKey === key) return;
  S.cuKey = key;
  if (RM) return;
  root.querySelectorAll('.tile b').forEach(b => {
    const m = b.textContent.match(/^(\d+)([\s\S]*)$/);
    if (!m || !+m[1]) return;
    const to = +m[1],
      rest = m[2],
      t0 = performance.now();
    const step = now => {
      if (!b.isConnected) return;
      const k = Math.min(1, (now - t0) / 1100),
        e = 1 - Math.pow(1 - k, 4);
      b.textContent = Math.round(to * e) + rest;
      if (k < 1) requestAnimationFrame(step);
    };
    b.textContent = '0' + rest;
    requestAnimationFrame(step);
  });
}

/* ============================================================================
   5. NAVIGATION ENTRE LES PAGES (routeur)
   L'adresse après # (ex. #eleve) choisit la page affichée.
   ============================================================================ */
// Toutes les pages du site.
const VIEWS = ['accueil', 'connexion', 'inscription', 'eleve', 'parent', 'admin', 'paiement'];
// Pages réservées aux utilisateurs connectés.
const PRIV = ['eleve', 'parent', 'admin', 'paiement'];
// Rôle obligatoire pour chaque page privée.
const NEED = { eleve: 'eleve', parent: 'parent', admin: 'admin', paiement: 'parent' };
// Va sur une page (ex. go('parent')).
function go(h) {
  if (location.hash !== '#' + h) location.hash = h;
  else route();
}
// Affiche la page demandée dans l'adresse, après avoir vérifié les droits.
function route() {
  let h = location.hash.slice(1) || 'accueil';
  if (!VIEWS.includes(h)) h = 'accueil';
  if (PRIV.includes(h) && S.ready) {
    const u = me();
    if (!u) {
      go('connexion');
      return;
    }
    if (u.role !== NEED[h]) {
      go(u.role);
      return;
    }
  }
  if ((h === 'connexion' || h === 'inscription') && S.ready && me()) {
    go(me().role);
    return;
  }
  const changed = S.view !== h;
  S.view = h;
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + h));
  document.body.classList.toggle('app', PRIV.includes(h));
  $('#navLinks').style.visibility = h === 'accueil' ? 'visible' : 'hidden';
  if (changed) {
    scrollTo({ top: 0 });
    S.cuKey = null;
    if (h === 'paiement' && S.pay && S.pay.stage !== 'processing') S.pay = null;
  }
  G3.place && G3.place();
  render();
}
// Redessine la page affichée.
function render() {
  renderNav();
  const v = S.view;
  if (v === 'connexion') renderLogin();
  else if (v === 'inscription') renderRegister();
  else if (PRIV.includes(v)) {
    const el = $('#v-' + v);
    if (!S.ready) {
      el.innerHTML = `<div class="loading"><div><div class="spin"></div>${S.slow ? 'La base de données ne répond pas encore… Vérifiez votre connexion.' : 'Chargement de votre espace…'}</div></div>`;
      return;
    }
    if (v === 'eleve') renderEleve();
    else if (v === 'parent') renderParent();
    else if (v === 'paiement') renderPay();
    else renderAdmin();
  }
}
// Barre du haut : bouton Connexion ou nom de l'utilisateur + déconnexion.
function renderNav() {
  const u = me(),
    el = $('#navUser');
  if (u)
    el.innerHTML = `<div class="who"><span class="av">${esc(initials(u.name))}</span><span class="nm">${esc(u.name.split(' ')[0])}<small>${u.role === 'eleve' ? 'Élève' : u.role === 'parent' ? 'Parent' : 'Admin'}</small></span>${S.view !== u.role ? `<button class="btn sm" data-go="${esc(u.role)}">Mon espace</button>` : ''}<button class="icon-btn" data-act="logout" aria-label="Se déconnecter" title="Se déconnecter">${ic('out')}</button></div>`;
  else el.innerHTML = `<button class="btn sm" data-go="connexion">Connexion</button>`;
}

/* ============================================================================
   6. PAGE D'ACCUEIL
   ============================================================================ */
// Remplit les cartes « fonctionnalités » et « tarifs » de l'accueil.
function renderLanding() {
  const F = [
    [
      'chat',
      'Prof IA 24 h/24',
      'Posez n’importe quelle question de cours : le Prof IA explique pas à pas, avec des exemples.'
    ],
    [
      'book',
      'Cours et exercices',
      'Des cours clairs pour chaque chapitre, suivis d’exercices corrigés avec explications.'
    ],
    [
      'quiz',
      'Examens notés sur 20',
      'Des examens blancs chronométrés, avec la note, la mention et la correction détaillée.'
    ],
    ['parent', 'Espace parent', 'Le parent suit chaque enfant et reçoit un rapport clair rédigé par l’IA.'],
    [
      'chart',
      'Un programme par niveau',
      'L’élève choisit son niveau, de la 7e année de base à la 4e année (Bac), et suit ses progrès.'
    ],
    ['card', 'Paiement sécurisé', 'Carte bancaire, carte e-Dinar, Flouci ou D17, en dinars tunisiens.']
  ];
  $('#featGrid').innerHTML = F.map(
    ([i, t, d], n) =>
      `<div class="card tilt feat reveal" style="transition-delay:${(n % 3) * 0.08}s"><div class="ic">${ic(i)}</div><h3>${t}</h3><p>${d}</p></div>`
  ).join('');
  const P = [
    [
      'gratuit',
      'Pour découvrir',
      ['Tous les cours et exercices', '5 questions au Prof IA par jour', 'Suivi des progrès']
    ],
    ['eleve', 'Pour un élève', ['Examens blancs notés sur 20', 'Prof IA illimité', 'Espace parent inclus']],
    [
      'famille',
      'Jusqu’à 3 enfants',
      ['Prof IA illimité pour chaque enfant', 'Rapports IA pour les parents', 'Support prioritaire']
    ]
  ];
  $('#priceGrid').innerHTML = P.map(
    (
      [k, sub, l],
      n
    ) => `<div class="card tilt price reveal ${k === 'famille' ? 'best' : ''}" style="transition-delay:${n * 0.08}s"><h3 style="margin:0">${PLANS[k].name}</h3><span class="muted small">${sub}</span>
   <div class="amt">${PLANS[k].price} <small>DT / mois</small></div>${PLANS[k].price ? `<span class="small muted" style="margin-top:-8px">ou ${PLANS[k].price * 10} DT par an (2 mois offerts)</span>` : ''}
   <ul>${l.map(x => `<li>${ic('check', 2.5)}${x}</li>`).join('')}</ul><button class="btn ${k === 'famille' ? '' : 'ghost'}" data-go="inscription">${k === 'gratuit' ? 'Essayer gratuitement' : 'Choisir ' + PLANS[k].name}</button></div>`
  ).join('');
}

/* ============================================================================
   7. CONNEXION
   ============================================================================ */
// Comptes de démonstration proposés sur la page de connexion.
const DEMO = {
  eleve: ['awa@eduprof.app', 'Awa, 9e année de base'],
  parent: ['parent@eduprof.app', 'Fatou, mère d’Awa'],
  admin: ['admin@eduprof.app', 'Administrateur']
};
// Affiche le formulaire de connexion selon le profil choisi.
function renderLogin() {
  $$('[data-lrole]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lrole === S.lrole));
  const d = DEMO[S.lrole];
  const has = Object.values(S.users).some(u => u.email === d[0]);
  $('#demoBox').innerHTML =
    has || !S.ready
      ? `<span>Compte de démonstration : <code>${esc(d[0])}</code> · mot de passe <code>demo1234</code></span><button class="btn sm ghost" type="button" data-act="fillDemo">Remplir</button>`
      : `<span>${Object.keys(S.users).length ? 'Pas de compte de démonstration pour ce profil.' : 'La base est vide : créez le premier compte (il sera administrateur).'}</span>`;
  $('#dbState').textContent = !S.ready
    ? S.slow
      ? 'La base de données ne répond pas encore…'
      : 'Connexion à la base de données…'
    : S.mode === 'db'
      ? 'Comptes enregistrés en ligne.'
      : 'Mode hors ligne : les comptes restent dans ce navigateur.';
  $('#lBtn').disabled = !S.ready;
}
// Vérifie l'e-mail et le mot de passe (chiffré), puis ouvre l'espace de l'utilisateur.
async function doLogin(f) {
  const email = $('#lEmail').value.trim().toLowerCase(),
    pw = $('#lPass').value,
    err = $('#lErr');
  err.textContent = '';
  if (!email || !pw) {
    err.textContent = 'Saisissez votre e-mail et votre mot de passe.';
    return;
  }
  const u = Object.values(S.users).find(x => x.email === email);
  if (!u || (await hashPw(u.salt, pw)) !== u.hash) {
    err.textContent = 'E-mail ou mot de passe incorrect.';
    return;
  }
  if (u.disabled) {
    err.textContent = 'Ce compte a été désactivé par l’administrateur.';
    return;
  }
  S.meId = u.id;
  SS.set('kal_sess', u.id);
  f.reset();
  S.tab = 'home';
  S.aTab = 'overview';
  S.chat = [];
  S.quiz = null;
  S.course = null;
  S.exam = null;
  S.pSel = null;
  toast('Bienvenue, ' + u.name.split(' ')[0] + ' !');
  go(u.role);
}

/* ============================================================================
   8. INSCRIPTION
   ============================================================================ */
// Affiche le formulaire d'inscription et la liste des niveaux.
function renderRegister() {
  const noAdmin = S.ready && !Object.values(S.users).some(u => u.role === 'admin');
  const R = [
    ['eleve', 'Élève', 'J’apprends'],
    ['parent', 'Parent', 'Je suis mon enfant']
  ];
  if (noAdmin) R.push(['admin', 'Admin', 'Premier compte']);
  if (!noAdmin && S.rrole === 'admin') S.rrole = 'eleve';
  const box = $('#regRoles');
  box.className = 'choice' + (R.length === 3 ? ' three' : '');
  box.innerHTML = R.map(
    ([k, t, s]) =>
      `<button type="button" data-rrole="${k}" aria-pressed="${S.rrole === k}"><b>${t}</b><span>${s}</span></button>`
  ).join('');
  $('#rLevels').innerHTML = ['Collège', 'Lycée']
    .map(
      cy =>
        `<small class="muted">${cy === 'Collège' ? 'Collège · enseignement de base' : 'Lycée · enseignement secondaire'}</small><div class="lvgrid">${LEVELS.filter(
          l => l.cy === cy
        )
          .map(
            l =>
              `<button type="button" data-rlv="${l.id}" aria-pressed="${S.rlv === l.id}">${esc(l.name)}</button>`
          )
          .join('')}</div>`
    )
    .join('');
  $('#rClassWrap').classList.toggle('hide', S.rrole !== 'eleve');
  $('#rBtn').disabled = !S.ready;
}
// Crée un code élève unique, ex. EDU-4821.
function newCode() {
  let c;
  do {
    c = 'EDU-' + ((1000 + Math.random() * 9000) | 0);
  } while (Object.values(S.users).some(u => u.code === c));
  return c;
}
// Crée un compte (mot de passe chiffré avec un sel).
async function createUser({ name, email, pw, role, lv }) {
  const id = uid(),
    salt = uid();
  const u = {
    id,
    name,
    email,
    role,
    salt,
    hash: await hashPw(salt, pw),
    plan: 'gratuit',
    created: Date.now()
  };
  if (role === 'eleve')
    Object.assign(u, {
      lv: LV[lv] ? lv : '9b',
      code: newCode(),
      xp: 0,
      streak: 0,
      lastDay: '',
      history: [],
      done: {},
      exams: []
    });
  if (role === 'parent') u.children = [];
  await save('users', id, u);
  return u;
}
// Vérifie les champs du formulaire et renvoie le message d'erreur éventuel.
function checkFields(name, email, pw, pw2) {
  if (name.length < 2) return 'Saisissez votre nom complet.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Adresse e-mail invalide.';
  if (Object.values(S.users).some(u => u.email === email)) return 'Un compte existe déjà avec cet e-mail.';
  if (pw.length < 6) return 'Le mot de passe doit contenir au moins 6 caractères.';
  if (pw2 !== undefined && pw !== pw2) return 'Les deux mots de passe ne correspondent pas.';
  return '';
}
// Inscrit le visiteur puis l'emmène dans son espace.
async function doRegister(f) {
  const name = $('#rName').value.trim(),
    email = $('#rEmail').value.trim().toLowerCase(),
    pw = $('#rPass').value,
    pw2 = $('#rPass2').value,
    err = $('#rErr');
  const m = checkFields(name, email, pw, pw2);
  err.textContent = m;
  if (m) return;
  $('#rBtn').disabled = true;
  try {
    const u = await createUser({ name, email, pw, role: S.rrole, lv: S.rlv });
    f.reset();
    S.meId = u.id;
    SS.set('kal_sess', u.id);
    S.tab = 'home';
    toast('Compte créé. Bienvenue !');
    go(u.role);
  } catch (e) {
    err.textContent = 'Impossible de créer le compte.';
  }
  $('#rBtn').disabled = false;
}

/* ============================================================================
   9. COURS, EXERCICES, EXAMENS : ACCÈS AUX DONNÉES
   ============================================================================ */
// Liste des chapitres d'une matière pour un niveau (intégrés + ajoutés par l'admin).
const chapters = (lv, s) =>
  (CH[s][lv] || [])
    .map((title, i) => ({ id: `${lv}_${s}_${i}`, title, i }))
    .concat(
      Object.values(S.courses)
        .filter(c => c.custom && c.lv === lv && c.s === s)
        .sort((a, b) => a.t - b.t)
        .map(c => ({ id: c.id, title: c.title, i: 100 }))
    );
// Renvoie un cours (modifié dans la base, sinon version intégrée).
const getCourse = id => S.courses[id] || STARTER.c[id] || null;
// Identifiant d'un examen : niveau_matière, ex. 9b_maths.
const examId = (lv, s) => `${lv}_${s}`;
// Renvoie un examen (base, sinon version intégrée).
const getExam = id => S.exams[id] || STARTER.x[id] || null;
// Titre d'un chapitre à partir de son identifiant.
const chTitle = id => {
  const c = getCourse(id);
  if (c && c.title) return c.title;
  const [lv, s, i] = id.split('_');
  return (CH[s] && CH[s][lv] && CH[s][lv][+i]) || 'Cours';
};
// Vrai si l'utilisateur a une formule payante.
const paid = u => u.plan && u.plan !== 'gratuit';

/* ============================================================================
   10. STATISTIQUES D'UN ÉLÈVE
   ============================================================================ */
// Calcule les statistiques d'un élève : moyennes, XP, série, matière faible, examens.
function statsOf(u) {
  const h = u.history || [],
    n = h.length,
    per = {},
    lv = lvOf(u),
    done = u.done || {};
  SUBJECTS.forEach(s => {
    const ch = chapters(lv, s.id);
    per[s.id] = {
      n: 0,
      sum: 0,
      best: 0,
      tot: ch.length,
      fin: ch.filter(c => done[c.id] && done[c.id].b != null).length
    };
  });
  h.forEach(x => {
    const p = per[x.s];
    if (p) {
      p.n++;
      p.sum += x.sc / x.n;
      p.best = Math.max(p.best, x.sc / x.n);
    }
  });
  const avg = n ? Math.round((h.reduce((a, x) => a + x.sc / x.n, 0) / n) * 100) : 0,
    xp = u.xp || 0;
  const streak = u.lastDay === today() || u.lastDay === yesterday() ? u.streak || 0 : 0;
  let weak = null;
  SUBJECTS.forEach(s => {
    const p = per[s.id];
    if (p.n && (!weak || p.sum / p.n < per[weak].sum / per[weak].n)) weak = s.id;
  });
  const ex = (u.exams || []).filter(e => e.lv === lv || !e.lv),
    exAvg = ex.length ? Math.round((ex.reduce((a, e) => a + e.note, 0) / ex.length) * 10) / 10 : null;
  const fin = Object.values(per).reduce((a, p) => a + p.fin, 0),
    tot = Object.values(per).reduce((a, p) => a + p.tot, 0);
  return {
    n,
    avg,
    per,
    xp,
    lvl: Math.floor(xp / 100) + 1,
    lp: xp % 100,
    streak,
    weak,
    ex,
    exAvg,
    fin,
    tot,
    lv
  };
}
// Pourcentage de réussite d'une matière.
const pct = p => (p.n ? Math.round((p.sum / p.n) * 100) : 0);
// Écrit une note avec une virgule : 14.5 → 14,5.
const note20 = v => String(v).replace('.', ',');
// Mention selon la note sur 20.
const mention = v =>
  v >= 16 ? 'Très bien' : v >= 14 ? 'Bien' : v >= 12 ? 'Assez bien' : v >= 10 ? 'Passable' : 'Insuffisant';
// Barres de réussite par matière.
function subjBars(st) {
  return SUBJECTS.map(s => {
    const v = pct(st.per[s.id]);
    return `<div class="brow"><span>${s.name}</span><div class="bar"><i style="width:${v}%;background:${s.c}"></i></div><em>${st.per[s.id].n ? v + ' %' : '—'}</em></div>`;
  }).join('');
}
// Liste des derniers exercices faits.
function histList(u, k = 6) {
  const h = (u.history || []).slice().reverse().slice(0, k);
  if (!h.length) return `<div class="empty">Aucun exercice pour l’instant.</div>`;
  return `<div class="list">${h
    .map(x => {
      const s = SUB[x.s] || { name: x.s, g: '?', c: '#888' };
      const v = Math.round((x.sc / x.n) * 100);
      return `<div class="li"><span class="gl" style="background:${s.c}">${esc(s.g)}</span><div>${esc(x.c ? chTitle(x.c) : s.name)}<small>${esc(s.name)} · exercices · ${fdate(x.t)}</small></div><span class="badge ${v >= 70 ? 'ok' : v >= 50 ? 'warn' : 'bad'}">${x.sc}/${x.n}</span></div>`;
    })
    .join('')}</div>`;
}
// Liste des dernières notes d'examen.
function examList(st, k = 6) {
  const L = st.ex.slice().reverse().slice(0, k);
  if (!L.length) return `<div class="empty">Aucun examen passé pour l’instant.</div>`;
  return `<div class="list">${L.map(e => {
    const s = SUB[e.s] || { name: e.s, g: '?', c: '#888' };
    return `<div class="li"><span class="gl" style="background:${s.c}">${esc(s.g)}</span><div>Examen de ${esc(s.name)}<small>${fdate(e.t)} · ${mention(e.note)}</small></div><span class="badge ${e.note >= 12 ? 'ok' : e.note >= 10 ? 'warn' : 'bad'}">${note20(e.note)}/20</span></div>`;
  }).join('')}</div>`;
}
// Badge de la formule (Découverte, Élève, Famille).
const planBadge = u => {
  const p = PLANS[u.plan] || PLANS.gratuit;
  return `<span class="badge ${paid(u) ? 'ok' : ''}">${ic('shield')} ${p.name}</span>`;
};
// Nombre de questions au Prof IA qu'il reste aujourd'hui (illimité si abonné).
const aiLeft = u => (paid(u) ? Infinity : Math.max(0, FREE_AI - (u.ai && u.ai.d === today() ? u.ai.n : 0)));
// Modifie l'utilisateur connecté puis l'enregistre.
async function updMe(fn) {
  const u = clone(me());
  fn(u);
  try {
    await save('users', u.id, u);
  } catch (e) {}
}

/* ============================================================================
   11. ESPACE ÉLÈVE
   Onglets : Accueil, Cours et exercices, Examens, Prof IA, Mes progrès.
   ============================================================================ */
// Dessine l'espace élève et l'onglet choisi.
function renderEleve() {
  const u = me(),
    st = statsOf(u),
    lv = st.lv;
  const T = [
    ['home', 'home', 'Accueil'],
    ['cours', 'book', 'Cours et exercices'],
    ['exam', 'quiz', 'Examens'],
    ['ai', 'chat', 'Prof IA'],
    ['prog', 'chart', 'Mes progrès']
  ];
  let body = '';
  if (S.tab === 'home') {
    const next = nextCourse(u, lv);
    body = `<div class="tiles">
      <div class="tile"><span>Expérience</span><div class="lvl"><div class="ring" style="--p:${st.lp}"><b>${st.lvl}</b></div><small>${st.xp} XP · série de ${st.streak} jour${st.streak > 1 ? 's' : ''}</small></div></div>
      <div class="tile"><span>Cours terminés</span><b>${st.fin} / ${st.tot}</b><small>${esc(LV[lv].name)}</small></div>
      <div class="tile"><span>Moyenne aux exercices</span><b>${st.n ? st.avg + ' %' : '—'}</b><small>${st.n} série${st.n > 1 ? 's' : ''} d’exercices</small></div>
      <div class="tile"><span>Moyenne aux examens</span><b>${st.exAvg != null ? note20(st.exAvg) + '/20' : '—'}</b><small>${st.ex.length} examen${st.ex.length > 1 ? 's' : ''}</small></div></div>
     <div class="cols"><div class="card"><h3>Mes matières</h3><p class="muted small">Programme de ${esc(LV[lv].name)} : 4 chapitres par matière.</p>${subjGrid(st)}</div>
      <div><div class="card"><h3>À faire ensuite</h3>${next ? `<div class="li" style="border:0"><span class="gl" style="background:${SUB[next.s].c}">${esc(SUB[next.s].g)}</span><div>${esc(next.title)}<small>${esc(SUB[next.s].name)} · chapitre ${next.i + 1}</small></div></div><button class="btn" style="width:100%;margin-top:8px" data-open="${esc(next.id)}">Commencer le cours</button>` : '<p class="muted">Tous les cours sont terminés. Bravo ! Passez les examens pour vous évaluer.</p>'}</div>
       <div class="card" style="margin-top:18px"><h3>Activité récente</h3>${histList(u, 4)}</div></div></div>`;
  } else if (S.tab === 'cours')
    body = S.quiz ? quizView() : S.course ? courseView(u, S.course) : coursList(u, lv, st);
  else if (S.tab === 'exam') body = S.exam ? (S.exam.done ? examResult() : examView()) : examList2(u, lv, st);
  else if (S.tab === 'ai') body = chatView(u);
  else
    body = `<div class="cols"><div class="card"><h3>Exercices par matière</h3><p class="muted small">Moyenne de vos séries d’exercices.</p>${subjBars(st)}</div><div class="card"><h3>Mes examens</h3>${examList(st, 10)}</div></div>
    <div class="card" style="margin-top:18px"><h3>Historique des exercices</h3>${histList(u, 12)}</div>`;
  paint(
    $('#v-eleve'),
    `<div class="dash">
   <div class="dhead"><span class="av">${esc(initials(u.name))}</span><div><h2>Bonjour ${esc(u.name.split(' ')[0])}</h2><span class="muted"><b>${esc(LV[lv].name)}</b> · Code élève <b>${esc(u.code || '')}</b> (à donner à vos parents)</span></div><div class="sp"></div><button class="btn sm ghost" data-act="changeLv">Changer de niveau</button>${planBadge(u)}</div>
   <div class="tabs" role="tablist">${T.map(([k, i, l]) => `<button data-tab="${k}" aria-pressed="${S.tab === k}">${ic(i)}${l}</button>`).join('')}</div>${body}</div>`
  );
  if (S.tab === 'ai') scrollLog();
  if (S.exam && !S.exam.done) tick();
  countUp($('#v-eleve'), 'e' + S.tab);
}
// Premier cours pas encore terminé (« À faire ensuite »).
function nextCourse(u, lv) {
  const done = u.done || {};
  for (const s of SUBJECTS)
    for (const c of chapters(lv, s.id)) if (!(done[c.id] && done[c.id].b != null)) return { ...c, s: s.id };
  return null;
}
// Grille des matières avec leur progression.
function subjGrid(st) {
  return `<div class="subj">${SUBJECTS.map(s => {
    const p = st.per[s.id],
      v = p.tot ? Math.round((p.fin / p.tot) * 100) : 0;
    return `<button class="sc tilt" data-csubj="${s.id}"><span class="gl" style="background:${s.c}">${esc(s.g)}</span><b>${s.name}</b><div class="bar"><i style="width:${v}%;background:${s.c}"></i></div><small>${p.fin} / ${p.tot} cours terminés${p.n ? ` · ${pct(p)} %` : ''}</small></button>`;
  }).join('')}</div>`;
}
// Liste des chapitres d'une matière avec leur état.
function coursList(u, lv, st) {
  const s = S.csub || 'maths',
    done = u.done || {};
  return `<div class="card"><div class="chips" style="margin-bottom:18px">${SUBJECTS.map(x => `<button class="chip" data-csubj="${x.id}" aria-pressed="${s === x.id}">${x.name}</button>`).join('')}</div>
   <h3>${esc(SUB[s].name)} · ${esc(LV[lv].name)}</h3><p class="muted small">Lisez le cours, puis faites les exercices corrigés. Un cours est terminé quand ses exercices sont faits.</p>
   <div class="chap">${chapters(lv, s)
     .map((c, k) => {
       const d = done[c.id],
         ready = !!getCourse(c.id);
       const stt =
         d && d.b != null
           ? `<span class="badge ok">${ic('check')} Exercices ${Math.round(d.b * 100)} %</span>`
           : d && d.r
             ? '<span class="badge warn">Cours lu</span>'
             : ready
               ? '<span class="badge">À commencer</span>'
               : '<span class="badge">À préparer</span>';
       return `<button class="chrow" data-open="${esc(c.id)}"><span class="num" style="background:${SUB[s].c}">${k + 1}</span><span class="t">${esc(c.title)}</span>${stt}</button>`;
     })
     .join('')}</div></div>`;
}
// Affiche un cours (ou propose au Prof IA de le rédiger).
function courseView(u, id) {
  const c = getCourse(id),
    [lv, s] = id.split('_'),
    sub = SUB[s],
    list = chapters(lv, s),
    k = list.findIndex(x => x.id === id),
    nx = list[k + 1];
  const top = `<div class="qtop"><button class="btn sm ghost" data-act="backList">${ic('back')} Chapitres</button><span class="badge" style="background:${sub.c};color:#fff">${esc(sub.name)} · chapitre ${k + 1}</span></div>`;
  if (!c) {
    const g = GEN['c:' + id];
    return `<div class="lesson">${top}<div class="card done"><h2>${esc(chTitle(id))}</h2>
     ${
       g
         ? `<div class="spin"></div><p class="muted">Le Prof IA rédige le cours et ses exercices… (environ 30 secondes)</p>`
         : AI
           ? `<p class="muted">Ce cours n’est pas encore rédigé. Le Prof IA peut le préparer maintenant : il restera ensuite disponible pour tous les élèves.</p><button class="btn" data-gen="${esc('c:' + id)}">${ic('spark')} Préparer ce cours</button>`
           : `<p class="muted">Ce cours n’est pas encore disponible. L’administrateur peut l’ajouter${aiReady ? ', ou lancez le site avec son serveur pour que le Prof IA le prépare' : ''}.</p>`
     }</div></div>`;
  }
  const d = (u.done || {})[id];
  return `<div class="lesson">${top}<article class="card">
   <h2>${esc(c.title || chTitle(id))}</h2>${c.intro ? `<p class="lead">${esc(c.intro)}</p>` : ''}
   ${(c.sections || [])
     .map(
       x =>
         `<h3>${esc(x.h)}</h3>${String(x.t)
           .split('\n')
           .filter(Boolean)
           .map(p => `<p>${esc(p)}</p>`)
           .join('')}`
     )
     .join('')}
   ${c.keys && c.keys.length ? `<div class="keys"><b>À retenir</b><ul>${c.keys.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
   <div class="acts-c" style="margin-top:22px">${(c.ex || []).length ? `<button class="btn" data-ex="${esc(id)}">${ic('quiz')} Faire les ${c.ex.length} exercices</button>` : '<span class="muted small">Pas encore d’exercices pour ce cours.</span>'}
    <button class="btn ghost" data-act="askCourse">${ic('chat')} Expliquer autrement</button>${nx ? `<button class="btn ghost" data-open="${esc(nx.id)}">Chapitre suivant</button>` : ''}</div>
   ${d && d.b != null ? `<p class="small muted" style="margin:12px 0 0">Meilleur score aux exercices : ${Math.round(d.b * 100)} %</p>` : ''}
   <p class="small muted" style="margin:14px 0 0">${c.by === 'ia' ? 'Cours rédigé par le Prof IA.' : c.by === 'admin' ? 'Cours ajouté par l’équipe pédagogique.' : 'Cours intégré à EduProf.'}</p></article></div>`;
}
// Ouvre un cours et le marque comme lu.
function openCourse(id) {
  S.tab = 'cours';
  S.quiz = null;
  S.course = id;
  S.csub = id.split('_')[1];
  render();
  scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' });
  const u = me();
  if (getCourse(id) && !((u.done || {})[id] || {}).r)
    updMe(x => {
      x.done = x.done || {};
      x.done[id] = { ...(x.done[id] || {}), r: 1 };
    });
}

/* ============================================================================
   12. EXERCICES (QCM avec carte qui se retourne)
   ============================================================================ */
// Lance les exercices d'un cours (questions et réponses mélangées).
function startEx(id) {
  const c = getCourse(id);
  if (!c || !(c.ex || []).length) return;
  const qs = shuffle(c.ex).map(q => {
    const n = q.o.length,
      idx = shuffle([...Array(n).keys()]);
    return { q: q.q, o: idx.map(k => q.o[k]), a: idx.indexOf(q.a), e: q.e || '' };
  });
  S.quiz = {
    s: id.split('_')[1],
    c: id,
    qs,
    i: 0,
    picked: null,
    flipped: false,
    good: 0,
    done: false,
    gain: 0
  };
  S.course = null;
  S.tab = 'cours';
  render();
}
// Affiche la question en cours ou le score final.
function quizView() {
  const Q = S.quiz,
    s = SUB[Q.s];
  if (Q.done) {
    const v = Math.round((Q.good / Q.qs.length) * 100),
      [lv] = Q.c.split('_'),
      list = chapters(lv, Q.s),
      k = list.findIndex(x => x.id === Q.c),
      nx = list[k + 1];
    return `<div class="qwrap"><div class="card result"><div class="big-ring" style="--p:${v}"><b>${Q.good}/${Q.qs.length}</b></div>
     <h2>${v === 100 ? 'Sans-faute, bravo !' : v >= 60 ? 'Très bien joué !' : 'Continuez, vous progressez !'}</h2><p class="muted">${esc(chTitle(Q.c))} · +${Q.gain} XP gagnés</p>
     <div class="acts-c" style="justify-content:center"><button class="btn ghost" data-ex="${esc(Q.c)}">Recommencer</button><button class="btn ghost" data-open="${esc(Q.c)}">Revoir le cours</button>${nx ? `<button class="btn" data-open="${esc(nx.id)}">Chapitre suivant</button>` : ''}</div></div></div>`;
  }
  const q = Q.qs[Q.i],
    L = 'ABCDEF';
  const ok = Q.picked === q.a;
  return `<div class="qwrap"><div class="qtop"><span class="badge" style="background:${s.c};color:#fff">${esc(s.name)} · exercices</span><span class="muted">Question ${Q.i + 1} sur ${Q.qs.length}</span><button class="btn sm ghost" data-act="quitQuiz">Quitter</button></div>
   <div class="bar" style="margin-bottom:16px"><i style="width:${((Q.i + (Q.picked != null ? 1 : 0)) / Q.qs.length) * 100}%"></i></div>
   <div class="flip ${Q.flipped ? 'on' : ''}" id="flipCard">
    <div class="face"><h3>${esc(q.q)}</h3><div class="opts">${q.o.map((o, k) => `<button class="opt ${Q.picked != null ? (k === q.a ? 'good' : k === Q.picked ? 'wrong' : '') : ''}" data-pick="${k}" ${Q.picked != null ? 'disabled' : ''}><span>${L[k]}</span>${esc(o)}</button>`).join('')}</div></div>
    <div class="face back">${
      Q.picked != null
        ? `<div class="verdict ${ok ? 'g' : 'w'}">${ok ? 'Bonne réponse !' : 'Pas tout à fait…'}</div>
     <p>${ok ? '' : `La bonne réponse est <b>${esc(q.o[q.a])}</b>.<br>`}${esc(q.e)}</p>
     <div class="acts"><button class="btn" data-act="next">${Q.i + 1 < Q.qs.length ? 'Question suivante' : 'Voir mon score'}</button>${!ok ? `<button class="btn ghost" data-act="askWrong">${ic('chat')} Expliquer avec le Prof IA</button>` : ''}</div>`
        : ''
    }</div>
   </div></div>`;
}
// L'élève choisit une réponse : on corrige puis on retourne la carte.
function pick(k) {
  const Q = S.quiz;
  if (!Q || Q.picked != null) return;
  Q.picked = k;
  if (k === Q.qs[Q.i].a) Q.good++;
  render();
  setTimeout(
    () => {
      if (S.quiz !== Q || Q.picked == null) return;
      Q.flipped = true;
      const c = $('#flipCard');
      if (c) c.classList.add('on');
    },
    RM ? 0 : 750
  );
}
// Ajoute des points d'expérience et met à jour la série de jours.
function addXp(u, g) {
  u.xp = (u.xp || 0) + g;
  const t = today();
  if (u.lastDay !== t) {
    u.streak = u.lastDay === yesterday() ? (u.streak || 0) + 1 : 1;
    u.lastDay = t;
  }
}
// Question suivante, ou fin des exercices avec enregistrement du score.
async function nextQ() {
  const Q = S.quiz;
  Q.i++;
  Q.picked = null;
  Q.flipped = false;
  if (Q.i < Q.qs.length) {
    render();
    return;
  }
  Q.done = true;
  Q.gain = Q.good * 10 + (Q.good === Q.qs.length ? 20 : 0);
  const sc = Q.good / Q.qs.length;
  render();
  await updMe(u => {
    addXp(u, Q.gain);
    u.history = (u.history || [])
      .concat({ s: Q.s, c: Q.c, sc: Q.good, n: Q.qs.length, t: Date.now() })
      .slice(-80);
    u.done = u.done || {};
    const d = u.done[Q.c] || {};
    u.done[Q.c] = { ...d, r: 1, b: Math.max(d.b || 0, sc) };
  });
}

/* ============================================================================
   13. EXAMENS CHRONOMÉTRÉS NOTÉS SUR 20
   ============================================================================ */
// Liste des examens (réservés aux abonnés).
function examList2(u, lv, st) {
  const locked = !paid(u);
  return `${locked ? `<div class="notice">Les examens notés sur 20 sont inclus dans les formules Élève et Famille. Donnez votre code <b>${esc(u.code)}</b> à vos parents pour qu’ils activent l’abonnement.</div>` : ''}
  <div class="card" style="margin-bottom:18px"><h3>Examens blancs · ${esc(LV[lv].name)}</h3><p class="muted small" style="margin:0">Un examen par matière, chronométré. Les réponses ne sont corrigées qu’à la fin : vous recevez votre note sur 20 et la correction détaillée.</p></div>
  <div class="subj">${SUBJECTS.map(s => {
    const id = examId(lv, s.id),
      x0 = getExam(id),
      x = x0 && x0.qs && x0.qs.length ? x0 : null,
      best = st.ex.filter(e => e.id === id).reduce((a, e) => Math.max(a, e.note), -1),
      g = GEN['x:' + id];
    return `<div class="card tilt" style="display:flex;flex-direction:column;gap:10px"><span class="gl" style="width:44px;height:44px;border-radius:13px;display:grid;place-items:center;color:#fff;font:700 15px var(--fh);background:${s.c}">${esc(s.g)}</span>
     <b>${esc(s.name)}</b><small class="muted">${x ? `${x.qs.length} questions · ${x.dur} min · noté sur 20` : 'Examen pas encore préparé'}</small>
     ${best >= 0 ? `<span class="badge ${best >= 12 ? 'ok' : best >= 10 ? 'warn' : 'bad'}" style="align-self:flex-start">Meilleure note : ${note20(best)}/20</span>` : ''}
     <div style="margin-top:auto">${g ? '<span class="small muted">Préparation par le Prof IA…</span>' : x ? `<button class="btn sm" data-exam="${esc(id)}" ${locked ? 'disabled' : ''}>${locked ? ic('lock') + ' Réservé aux abonnés' : 'Commencer l’examen'}</button>` : AI && !locked ? `<button class="btn sm ghost" data-gen="${esc('x:' + id)}">${ic('spark')} Préparer l’examen</button>` : '<span class="small muted">Bientôt disponible</span>'}</div></div>`;
  }).join('')}</div>`;
}
// Minuteur de l'examen en cours.
let exTimer = null;
// Démarre un examen et son chronomètre.
function startExam(id) {
  const x = getExam(id);
  if (!x) return;
  const qs = x.qs.map(q => {
    const idx = shuffle([...Array(q.o.length).keys()]);
    return { q: q.q, o: idx.map(k => q.o[k]), a: idx.indexOf(q.a), e: q.e || '' };
  });
  S.exam = {
    id,
    s: id.split('_')[1],
    lv: id.split('_')[0],
    title: x.title || 'Examen',
    qs,
    ans: qs.map(() => null),
    i: 0,
    end: Date.now() + (x.dur || 30) * 60000,
    done: false
  };
  S.tab = 'exam';
  render();
}
// Temps restant au format mm:ss.
function fmtLeft(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return String((s / 60) | 0).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
// Met à jour le chronomètre chaque seconde ; rend la copie à 00:00.
function tick() {
  clearInterval(exTimer);
  exTimer = setInterval(() => {
    const E = S.exam;
    if (!E || E.done) {
      clearInterval(exTimer);
      return;
    }
    const left = E.end - Date.now(),
      t = $('#exTimer');
    if (t) {
      t.textContent = fmtLeft(left);
      t.classList.toggle('bad', left < 60000);
    }
    if (left <= 0) {
      clearInterval(exTimer);
      finishExam(true);
    }
  }, 1000);
}
// Affiche une question de l'examen.
function examView() {
  const E = S.exam,
    q = E.qs[E.i],
    s = SUB[E.s],
    L = 'ABCDEF',
    nA = E.ans.filter(a => a != null).length;
  return `<div class="qwrap"><div class="qtop"><span class="badge" style="background:${s.c};color:#fff">${esc(E.title)}</span><span class="badge timer" id="exTimer">${fmtLeft(E.end - Date.now())}</span></div>
   <div class="bar" style="margin-bottom:16px"><i style="width:${(nA / E.qs.length) * 100}%"></i></div>
   <div class="card exq"><span class="muted small">Question ${E.i + 1} sur ${E.qs.length} · 2 points</span><h3 style="margin:6px 0 18px">${esc(q.q)}</h3>
    <div class="opts">${q.o.map((o, k) => `<button class="opt ${E.ans[E.i] === k ? 'sel' : ''}" data-ans="${k}"><span>${L[k]}</span>${esc(o)}</button>`).join('')}</div>
    <div class="acts-c" style="margin-top:20px;justify-content:space-between"><button class="btn ghost" data-act="exPrev" ${E.i ? '' : 'disabled'}>Précédent</button>
     ${E.i + 1 < E.qs.length ? `<button class="btn" data-act="exNext">Suivant</button>` : `<button class="btn" data-act="exSubmit">Rendre ma copie</button>`}</div></div>
   <div class="qdots" aria-label="Aller à la question">${E.qs.map((_, k) => `<button data-goq="${k}" class="${E.ans[k] != null ? 'ans' : ''} ${k === E.i ? 'cur' : ''}" aria-label="Question ${k + 1}">${k + 1}</button>`).join('')}</div>
   <div style="text-align:center;margin-top:14px"><button class="btn sm ghost" data-act="exSubmit">Rendre ma copie (${nA}/${E.qs.length} réponses)</button></div></div>`;
}
// Corrige l'examen, calcule la note sur 20 et l'enregistre.
async function finishExam(timeout) {
  const E = S.exam;
  if (!E || E.done) return;
  clearInterval(exTimer);
  E.good = E.qs.reduce((a, q, k) => a + (E.ans[k] === q.a ? 1 : 0), 0);
  E.note = Math.round((E.good / E.qs.length) * 40) / 2;
  E.done = true;
  E.timeout = !!timeout;
  if (timeout) toast('Temps écoulé : votre copie a été rendue.');
  render();
  await updMe(u => {
    addXp(u, Math.round(E.note * 5));
    u.exams = (u.exams || [])
      .concat({ id: E.id, s: E.s, lv: E.lv, note: E.note, good: E.good, n: E.qs.length, t: Date.now() })
      .slice(-60);
  });
}
// Affiche la note, la mention et la correction détaillée.
function examResult() {
  const E = S.exam,
    L = 'ABCDEF';
  return `<div class="qwrap"><div class="card result"><div class="big-ring" style="--p:${E.note * 5}"><b>${note20(E.note)}</b></div>
   <h2>${note20(E.note)} / 20 · ${mention(E.note)}</h2><p class="muted">${esc(E.title)} · ${E.good} bonne${E.good > 1 ? 's' : ''} réponse${E.good > 1 ? 's' : ''} sur ${E.qs.length}${E.timeout ? ' · temps écoulé' : ''}</p>
   <div class="acts-c" style="justify-content:center"><button class="btn ghost" data-exam="${esc(E.id)}">Repasser l’examen</button><button class="btn" data-act="exBack">Retour aux examens</button></div></div>
   <div class="card" style="margin-top:18px"><h3>Correction</h3><div class="corr">${E.qs
     .map((q, k) => {
       const a = E.ans[k],
         ok = a === q.a;
       return `<div class="ci ${ok ? 'g' : 'w'}"><b>${k + 1}. ${esc(q.q)}</b><p>${a == null ? '<span class="w">Pas de réponse</span>' : `Votre réponse : <span class="${ok ? 'g' : 'w'}">${L[a]}. ${esc(q.o[a])}</span>`}${ok ? '' : `<br>Bonne réponse : <span class="g">${L[q.a]}. ${esc(q.o[q.a])}</span>`}</p>${q.e ? `<p class="muted small">${esc(q.e)}</p>` : ''}</div>`;
     })
     .join('')}</div></div></div>`;
}

/* ============================================================================
   14. GÉNÉRATION DE COURS ET D'EXAMENS PAR LE PROF IA
   ============================================================================ */
// Cours et examens en cours de préparation par le Prof IA.
const GEN = {};
// Nettoie un texte renvoyé par l'IA et coupe à n caractères.
const str = (x, n) => (typeof x === 'string' ? x.trim().slice(0, n) : typeof x === 'number' ? String(x) : '');
// Garde seulement les QCM valides (4 réponses, une bonne réponse).
function cleanQs(arr, max) {
  return (Array.isArray(arr) ? arr : [])
    .map(q => ({
      q: str(q && q.q, 400),
      o: (Array.isArray(q && q.o) ? q.o : []).slice(0, 4).map(o => str(o, 200)),
      a: Number(q && q.a),
      e: str(q && q.e, 500)
    }))
    .filter(
      q => q.q && q.o.length === 4 && q.o.every(Boolean) && Number.isInteger(q.a) && q.a >= 0 && q.a < 4
    )
    .slice(0, max);
}
// Vérifie et nettoie un cours rédigé par l'IA.
function cleanCourse(v) {
  if (!v || typeof v !== 'object') return null;
  const sections = (Array.isArray(v.sections) ? v.sections : [])
      .map(x => ({ h: str(x && x.h, 120), t: str(x && x.t, 1600) }))
      .filter(x => x.h && x.t)
      .slice(0, 6),
    ex = cleanQs(v.ex, 8);
  if (sections.length < 2 || ex.length < 3) return null;
  return {
    intro: str(v.intro, 500),
    sections,
    keys: (Array.isArray(v.keys) ? v.keys : [])
      .map(k => str(k, 200))
      .filter(Boolean)
      .slice(0, 6),
    ex
  };
}
// Demande à l'IA une réponse au format JSON.
async function aiJSON(prompt) {
  if (typeof AI.json === 'function') {
    try {
      const v = await AI.json(prompt, { modelTier: 'default' });
      if (v && typeof v === 'object') return v;
    } catch (e) {
      if (e && e.code) throw e;
    }
  }
  const r = await AI(prompt, { modelTier: 'default' });
  const m = String(r.text || '').match(/\{[\s\S]*\}/);
  if (!m) throw new Error('format');
  return JSON.parse(m[0]);
}
// Consigne ajoutée aux demandes à l'IA : formules en texte simple.
const NOTEX =
  'Pas de LaTeX ni de Markdown : écris les formules en texte simple (x², √, ×, ÷, ≤). Contenu exact, adapté au niveau et au programme tunisien.';
// Fait rédiger un cours ou un examen par le Prof IA, puis l'enregistre.
async function generate(key) {
  if (!AI || GEN[key]) return;
  const [kind, id] = key.split(':'),
    parts = id.split('_'),
    lv = parts[0],
    s = parts[1];
  GEN[key] = 1;
  render();
  try {
    if (kind === 'c') {
      const title = chTitle(id),
        i = +parts[2];
      const v = await aiJSON(
        `Tu es un professeur expérimenté en Tunisie. Rédige en français un cours de ${SUB[s].name} pour des élèves de ${LV[lv].name}, chapitre « ${title} ». Réponds UNIQUEMENT avec un objet JSON : {"intro":"1 ou 2 phrases","sections":[{"h":"titre court","t":"explication claire de 60 à 120 mots avec un exemple concret ; sépare les paragraphes par \\n"}],"keys":["3 à 5 points à retenir, phrases courtes"],"ex":[{"q":"question","o":["réponse A","réponse B","réponse C","réponse D"],"a":0,"e":"explication courte de la bonne réponse"}]}. 3 ou 4 sections, exactement 5 exercices QCM avec une seule bonne réponse (a = index de 0 à 3). ${s === 'anglais' ? 'Le cours et les exercices sont en anglais simple ; les explications « e » et les points à retenir en français. ' : ''}${NOTEX}`
      );
      const c = cleanCourse(v);
      if (!c) throw new Error('format');
      await save('courses', id, { id, lv, s, i, title, ...c, by: 'ia', t: Date.now() });
      toast('Le cours est prêt.');
    } else {
      const v = await aiJSON(
        `Tu es un professeur expérimenté en Tunisie. Prépare en français un examen blanc de ${SUB[s].name} pour des élèves de ${LV[lv].name}, couvrant ces chapitres : ${(CH[s][lv] || []).join(' ; ')}. Réponds UNIQUEMENT avec un objet JSON : {"title":"Examen blanc de ${SUB[s].name}","qs":[{"q":"question","o":["A","B","C","D"],"a":0,"e":"explication courte"}]} avec exactement 10 questions QCM de difficulté progressive, une seule bonne réponse chacune (a = index de 0 à 3). ${s === 'anglais' ? 'Questions en anglais, explications en français. ' : ''}${NOTEX}`
      );
      const qs = cleanQs(v && v.qs, 12);
      if (qs.length < 6) throw new Error('format');
      await save('exams', id, {
        id,
        lv,
        s,
        title: str(v.title, 120) || 'Examen blanc de ' + SUB[s].name,
        dur: LV[lv].cy === 'Lycée' ? 45 : 30,
        qs,
        by: 'ia',
        t: Date.now()
      });
      toast('L’examen est prêt.');
    }
  } catch (e) {
    toast(
      e && e.code === 'rate_limited'
        ? 'Trop de demandes : réessayez dans une minute.'
        : e && e.code === 'not_granted'
          ? 'Accès au Prof IA refusé.'
          : 'La préparation a échoué. Réessayez.'
    );
    if (e && e.code === 'not_granted') AI = null;
  }
  delete GEN[key];
  render();
}

/* ============================================================================
   15. PROF IA (discussion avec l'élève)
   ============================================================================ */
// Consigne qui décrit le rôle du Prof IA.
const SYS = `Tu es « Prof IA » de EduProf, un professeur particulier bienveillant pour des élèves francophones (collège et lycée, jusqu'au baccalauréat). Réponds toujours en français simple et clair, adapté au niveau de l'élève. Explique étape par étape, donne un exemple concret tiré de la vie quotidienne quand c'est utile, puis termine par une petite question pour vérifier la compréhension. Reste concis (moins de 220 mots). Utilise **gras** pour les mots clés et des tirets pour les listes. Si la question n'a rien à voir avec l'école, ramène gentiment l'élève vers ses études.`;
// Idées de questions proposées pour chaque matière.
const SUGG = {
  maths: [
    'Explique-moi le théorème de Pythagore',
    'Comment résoudre une équation du 1er degré ?',
    'C’est quoi un pourcentage ?'
  ],
  francais: [
    'Quand utiliser l’auxiliaire être ?',
    'Comment faire un bon résumé ?',
    'Qu’est-ce qu’une métaphore ?'
  ],
  pc: [
    'C’est quoi la loi d’Ohm ?',
    'Explique la différence entre masse et poids',
    'Comment équilibrer une équation chimique ?'
  ],
  svt: ['Comment se fait la photosynthèse ?', 'Comment fonctionne un vaccin ?', 'C’est quoi l’ADN ?'],
  anglais: [
    'Present simple ou present continuous ?',
    'Les verbes irréguliers les plus utiles',
    'Comment me présenter en anglais ?'
  ],
  hg: [
    'Quand la Tunisie est-elle devenue indépendante ?',
    'Qui était Hannibal ?',
    'Quels sont les climats de la Tunisie ?'
  ]
};
// Met en forme la réponse de l'IA (gras, listes) sans risque.
function fmt(t) {
  const lines = esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/^#{1,4}\s*(.+)$/gm, '<b>$1</b>')
    .split('\n');
  let out = '',
    inL = false;
  for (const l of lines) {
    const m = l.match(/^\s*[-*•]\s+(.*)/);
    if (m) {
      if (!inL) {
        out += '<ul>';
        inL = true;
      }
      out += '<li>' + m[1] + '</li>';
    } else {
      if (inL) {
        out += '</ul>';
        inL = false;
      }
      out += l + '<br>';
    }
  }
  if (inL) out += '</ul>';
  return out.replace(/(<br>)+$/, '');
}
// HTML d'un message de la discussion.
function msgHtml(m) {
  if (m.err) return `<div class="msg assistant err">${esc(m.err)}</div>`;
  return `<div class="msg ${m.r}">${m.pending && !m.t ? '<span class="dots"><i></i><i></i><i></i></span>' : m.r === 'user' ? esc(m.t) : fmt(m.t)}</div>`;
}
// Affiche la discussion avec le Prof IA.
function chatView(u) {
  const left = aiLeft(u);
  const intro = {
    r: 'assistant',
    t: `Bonjour ${u.name.split(' ')[0]} ! Je suis ton Prof IA. Choisis une matière et pose-moi ta question : je t’explique étape par étape.`
  };
  const off = !AI;
  return `<div class="cols"><div class="card chat">
   <div class="chat-h"><span class="av">${ic('spark')}</span><div><b>Prof IA</b><small class="muted" style="display:block;font-size:13px">${off ? (aiReady ? 'Indisponible dans cet affichage' : 'Connexion…') : 'En ligne'}</small></div><div class="sp"></div>${left === Infinity ? '<span class="badge ok">Illimité</span>' : `<span class="badge ${left ? '' : 'bad'}">${left} question${left > 1 ? 's' : ''} restante${left > 1 ? 's' : ''} aujourd’hui</span>`}</div>
   <div class="log" id="chatLog">${[intro].concat(S.chat).map(msgHtml).join('')}</div>
   <form class="composer" data-form="chat"><textarea class="inp" id="chatIn" placeholder="${off ? 'Le Prof IA n’est pas connecté…' : 'Écris ta question…'}" ${off || !left ? 'disabled' : ''} aria-label="Votre question"></textarea><button class="btn" aria-label="Envoyer" ${off || !left ? 'disabled' : ''}>${ic('send')}</button></form></div>
   <div class="card"><h3>Matière</h3><div class="chips" style="margin-bottom:18px">${SUBJECTS.map(s => `<button class="chip" data-csub="${s.id}" aria-pressed="${S.chatSub === s.id}">${s.name}</button>`).join('')}</div>
    <h3>Idées de questions</h3><div class="chips">${SUGG[S.chatSub].map(q => `<button class="chip" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    ${off && aiReady ? `<div class="notice" style="margin-top:18px">Le Prof IA répond quand le site est lancé avec son serveur (voir le guide README) ou ouvert sur claude.ai.</div>` : ''}
    ${left === 0 ? `<div class="notice" style="margin-top:18px">Vous avez utilisé vos ${FREE_AI} questions gratuites du jour. Demandez à vos parents d’activer l’abonnement avec votre code <b>${esc(u.code)}</b>.</div>` : ''}
    ${S.chat.length ? `<button class="btn sm ghost" style="margin-top:18px" data-act="clearChat">Nouvelle conversation</button>` : ''}</div></div>`;
}
// Fait défiler la discussion jusqu'au dernier message.
function scrollLog() {
  const l = $('#chatLog');
  if (l) l.scrollTop = l.scrollHeight;
}
// Redessine seulement les messages (plus rapide).
function paintLog() {
  const l = $('#chatLog');
  if (!l) {
    render();
    return;
  }
  const u = me();
  const intro = {
    r: 'assistant',
    t: `Bonjour ${u.name.split(' ')[0]} ! Je suis ton Prof IA. Choisis une matière et pose-moi ta question : je t’explique étape par étape.`
  };
  l.innerHTML = [intro].concat(S.chat).map(msgHtml).join('');
  scrollLog();
}
// Vrai pendant que le Prof IA répond.
let busy = false;
// Envoie la question de l'élève au Prof IA et affiche la réponse en direct.
async function ask(text) {
  text = String(text || '').trim();
  const u = me();
  if (!text || busy || !u) return;
  if (!AI) {
    toast('Le Prof IA n’est pas disponible ici.');
    return;
  }
  if (!aiLeft(u)) {
    toast('Plus de questions gratuites aujourd’hui.');
    return;
  }
  busy = true;
  S.tab = 'ai';
  S.chat.push({ r: 'user', t: text });
  const bot = { r: 'assistant', t: '', pending: true };
  S.chat.push(bot);
  if (S.view === 'eleve' && $('#chatLog')) paintLog();
  else render();
  let hist = S.chat.filter(m => m !== bot && !m.err && m.t).slice(-8);
  while (hist.length && hist[0].r !== 'user') hist.shift();
  const msgs = hist.map((m, i) => ({
    role: m.r,
    content:
      i === 0
        ? `${SYS}\n\nMatière choisie : ${SUB[S.chatSub].name}. Niveau de l'élève : ${lvName(u)} (Tunisie).\n\nQuestion de l'élève : ${m.t}`
        : m.t
  }));
  let okk = false;
  try {
    const r = await AI(msgs, {
      modelTier: 'quick',
      cache: false,
      onText: ({ text }) => {
        bot.t = text;
        const ms = $$('#chatLog .msg');
        const last = ms[ms.length - 1];
        if (last) {
          last.innerHTML = fmt(text);
          scrollLog();
        }
      }
    });
    bot.t = r.text;
    okk = !!r.text;
  } catch (e) {
    bot.err =
      e && e.code === 'rate_limited'
        ? 'Trop de questions en peu de temps : réessayez dans une minute.'
        : e && e.code === 'not_granted'
          ? 'L’accès au Prof IA a été refusé.'
          : 'Le Prof IA n’a pas pu répondre. Réessayez.';
    if (e && e.code === 'not_granted') AI = null;
  }
  bot.pending = false;
  busy = false;
  if ((okk && u.plan === 'gratuit') || (okk && !u.plan)) {
    const c = clone(me());
    const n = c.ai && c.ai.d === today() ? c.ai.n : 0;
    c.ai = { d: today(), n: n + 1 };
    try {
      await save('users', c.id, c);
    } catch (e) {}
  }
  if (S.view === 'eleve') render();
}

/* ============================================================================
   16. ESPACE PARENT
   ============================================================================ */
// Dessine l'espace parent : enfants, résultats, rapport IA.
function renderParent() {
  const u = me(),
    kids = (u.children || []).map(id => S.users[id]).filter(Boolean);
  if (!kids.find(k => k.id === S.pSel)) S.pSel = kids[0]?.id || null;
  const k = S.users[S.pSel];
  const pay = (u.payments || []).slice(-1)[0];
  let detail = '';
  if (k) {
    const st = statsOf(k),
      rep = S.reports[k.id];
    detail = `<div class="tiles"><div class="tile"><span>Niveau scolaire</span><b style="font-size:22px;white-space:normal">${esc(LV[st.lv].name)}</b><small>${st.xp} XP · série de ${st.streak} jour${st.streak > 1 ? 's' : ''}</small></div><div class="tile"><span>Cours terminés</span><b>${st.fin} / ${st.tot}</b></div><div class="tile"><span>Moyenne aux exercices</span><b>${st.n ? st.avg + ' %' : '—'}</b></div><div class="tile"><span>Moyenne aux examens</span><b>${st.exAvg != null ? note20(st.exAvg) + '/20' : '—'}</b><small>${st.ex.length} examen${st.ex.length > 1 ? 's' : ''}</small></div></div>
    <div class="cols"><div class="card"><h3>Exercices de ${esc(k.name.split(' ')[0])} par matière</h3>${subjBars(st)}
      ${st.weak ? `<div class="notice" style="margin:8px 0 0">Matière à renforcer : <b>${esc(SUB[st.weak].name)}</b> (${pct(st.per[st.weak])} % de réussite).</div>` : ''}</div>
     <div><div class="card"><h3>Notes d’examens</h3>${examList(st, 5)}</div><div class="card" style="margin-top:18px"><h3>Derniers exercices</h3>${histList(k, 4)}</div></div></div>
    <div class="card" style="margin-top:18px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:space-between"><div><h3 style="margin:0">Rapport du Prof IA</h3><span class="muted small">Un bilan clair et des conseils pour accompagner votre enfant.</span></div>
     <button class="btn" data-act="report" ${!AI || (rep && rep.pending) ? 'disabled' : ''}>${ic('spark')} ${rep && rep.t ? 'Refaire le rapport' : 'Générer le rapport'}</button></div>
     ${rep ? `<div class="report" style="margin-top:14px">${rep.pending && !rep.t ? '<span class="dots"><i></i><i></i><i></i></span>' : rep.err ? `<span style="color:var(--bad)">${esc(rep.err)}</span>` : fmt(rep.t)}</div>` : !AI && aiReady ? '<p class="muted small" style="margin:12px 0 0">Le rapport IA fonctionne quand le site est lancé avec son serveur ou ouvert sur claude.ai.</p>' : ''}</div>`;
  }
  paint(
    $('#v-parent'),
    `<div class="dash">
   <div class="dhead"><span class="av">${esc(initials(u.name))}</span><div><h2>Espace parent</h2><span class="muted">${esc(u.name)} · ${kids.length} enfant${kids.length > 1 ? 's' : ''} suivi${kids.length > 1 ? 's' : ''}</span></div><div class="sp"></div>${planBadge(u)}<button class="btn sm" data-go="paiement">${ic('card')} ${u.plan && u.plan !== 'gratuit' ? 'Gérer l\u2019abonnement' : 'S\u2019abonner'}</button></div>
   ${pay && pay.status === 'pending' ? `<div class="notice">Paiement de ${money(pay.amount)} (${esc(pay.label)}, réf. ${esc(pay.ref)}) en attente de validation par l’administrateur.</div>` : ''}
   ${pay && pay.status === 'refused' ? `<div class="notice" style="color:var(--bad)">Votre dernier paiement (réf. ${esc(pay.ref)}) n’a pas abouti. Vous pouvez réessayer depuis l’espace paiement.</div>` : ''}
   <div class="card" style="margin-bottom:18px"><div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end;justify-content:space-between">
    <div class="chips">${kids.map(c => `<button class="chip" data-kid="${esc(c.id)}" aria-pressed="${c.id === S.pSel}">${esc(c.name)} · ${esc(lvName(c))}</button>`).join('') || '<span class="muted">Ajoutez votre premier enfant avec son code élève.</span>'}</div>
    <form data-form="link" style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" id="kidCode" placeholder="Code élève, ex. EDU-4821" style="width:220px" aria-label="Code élève"><button class="btn">Ajouter un enfant</button></form></div></div>
   ${detail || `<div class="card empty">L’élève trouve son code en haut de son espace. Saisissez-le ci-dessus pour suivre ses résultats.</div>`}</div>`
  );
  countUp($('#v-parent'), 'p' + S.pSel);
}
// Relie un enfant au parent avec son code élève.
async function linkKid() {
  const u = clone(me()),
    code = $('#kidCode').value.trim().toUpperCase();
  const k = Object.values(S.users).find(x => x.role === 'eleve' && x.code === code);
  if (!k) {
    toast('Aucun élève avec ce code.');
    return;
  }
  if ((u.children || []).includes(k.id)) {
    toast('Cet enfant est déjà relié.');
    return;
  }
  if (u.plan === 'eleve' && (u.children || []).length >= 1)
    toast('Astuce : la formule Famille couvre jusqu’à 3 enfants.');
  u.children = (u.children || []).concat(k.id);
  $('#kidCode').value = '';
  S.pSel = k.id;
  try {
    await save('users', u.id, u);
    if (u.plan && u.plan !== 'gratuit' && k.plan !== u.plan) {
      const kk = clone(k);
      kk.plan = u.plan;
      await save('users', kk.id, kk);
    }
    toast(k.name + ' est maintenant relié à votre compte.');
  } catch (e) {}
  render();
}
// Fait rédiger par l'IA un rapport sur l'enfant pour le parent.
async function makeReport() {
  const k = S.users[S.pSel];
  if (!k || !AI) return;
  const st = statsOf(k);
  const rep = { pending: true, t: '' };
  S.reports[k.id] = rep;
  render();
  const data = SUBJECTS.map(
    s =>
      `${s.name}: ${st.per[s.id].fin}/${st.per[s.id].tot} cours terminés, ${st.per[s.id].n ? pct(st.per[s.id]) + ' % aux exercices' : 'pas d’exercices'}`
  ).join('; ');
  const exs = st.ex.map(e => `${SUB[e.s] ? SUB[e.s].name : e.s} ${e.note}/20`).join(', ') || 'aucun examen';
  const prompt = `Tu es le Prof IA de EduProf. Rédige pour un parent un court rapport (moins de 170 mots, en français simple, ton chaleureux) sur son enfant ${k.name.split(' ')[0]}, en ${LV[st.lv].name} (Tunisie). Données : ${st.xp} XP, ${st.n} séries d'exercices, moyenne ${st.avg} %, série de ${st.streak} jour(s). Par matière : ${data}. Examens (notés sur 20) : ${exs}. Structure : 1) points forts, 2) matière à renforcer, 3) trois conseils concrets pour aider à la maison (en tirets). N'invente aucune autre donnée.`;
  try {
    const r = await AI(prompt, {
      modelTier: 'quick',
      cache: false,
      onText: ({ text }) => {
        rep.t = text;
        const el = $('.report');
        if (el) el.innerHTML = fmt(text);
      }
    });
    rep.t = r.text;
  } catch (e) {
    rep.err =
      e && e.code === 'rate_limited'
        ? 'Trop de demandes : réessayez dans une minute.'
        : 'Le rapport n’a pas pu être généré.';
  }
  rep.pending = false;
  render();
}
/* ============================================================================
   17. PAIEMENT (carte bancaire, e-Dinar, Flouci, D17)
   Mode test : seules les cartes de test sont acceptées, aucun débit réel.
   ============================================================================ */
// Moyens de paiement proposés.
const METHODS = [
  ['card', 'Carte bancaire', 'Visa, Mastercard, cartes nationales'],
  ['edinar', 'Carte e-Dinar', 'Carte prépayée de La Poste'],
  ['wallet', 'Flouci ou D17', 'Portefeuille mobile']
];
// Cartes de test acceptées ou refusées (aucune vraie carte).
const TEST = {
  4242424242424242: ['visa', 'ok'],
  5555555555554444: ['mc', 'ok'],
  4000000000000002: ['visa', 'refused'],
  6036000000000005: ['edinar', 'ok']
};
// Noms des types de carte.
const BRAND = { visa: 'Visa', mc: 'Mastercard', nat: 'Carte nationale', edinar: 'e-Dinar' };
// Prix selon la formule et la période (annuel = 10 mois).
const price = (p, per) => (per === 'an' ? PLANS[p].price * 10 : PLANS[p].price);
// Vérifie qu'un numéro de carte est valide (algorithme de Luhn).
const luhn = n => {
  let s = 0;
  [...n].reverse().forEach((d, i) => {
    d = +d;
    if (i % 2) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    s += d;
  });
  return s % 10 === 0;
};
// Devine le type de carte d'après son numéro.
const brandOf = n =>
  S.pay && S.pay.method === 'edinar'
    ? 'edinar'
    : /^4/.test(n)
      ? 'visa'
      : /^(5[1-5]|2[2-7])/.test(n)
        ? 'mc'
        : 'nat';
// Dessine la page de paiement : formule, moyen, formulaire, récapitulatif.
function renderPay() {
  const u = me();
  if (!S.pay)
    S.pay = { plan: u.plan === 'eleve' ? 'eleve' : 'famille', period: 'mois', method: 'card', stage: 'form' };
  const P = S.pay,
    amt = price(P.plan, P.period),
    kids = (u.children || []).map(id => S.users[id]).filter(Boolean);
  let main;
  if (['ok', 'fail', 'pending'].includes(P.stage)) main = doneView(P);
  else
    main = `<div class="card">
    <div class="step"><i>1</i><h3 style="margin:0">Votre formule</h3></div>
    <div class="seg" role="group" aria-label="Période">${[
      ['mois', 'Mensuel'],
      ['an', 'Annuel <small>2 mois offerts</small>']
    ]
      .map(
        ([k, l]) => `<button type="button" data-period="${k}" aria-pressed="${P.period === k}">${l}</button>`
      )
      .join('')}</div>
    <div class="choice">${['eleve', 'famille'].map(p => `<button type="button" data-pplan="${p}" aria-pressed="${P.plan === p}"><b>${PLANS[p].name} · ${money(price(p, P.period))}</b><span>${p === 'eleve' ? '1 enfant' : 'Jusqu’à 3 enfants'} · ${P.period === 'an' ? 'par an' : 'par mois'}</span></button>`).join('')}</div>
    <div class="step" style="margin-top:10px"><i>2</i><h3 style="margin:0">Moyen de paiement</h3></div>
    <div class="methods">${METHODS.map(([k, t, d]) => `<button type="button" data-method="${k}" aria-pressed="${P.method === k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>
    ${P.method === 'wallet' ? walletForm(amt) : cardForm(P, amt)}</div>`;
  const kidsN = Math.min(kids.length, P.plan === 'eleve' ? 1 : 3),
    cap = P.plan === 'eleve' ? 1 : 3;
  paint(
    $('#v-paiement'),
    `<div class="dash">
   <div class="dhead"><button class="btn sm ghost" data-go="parent">${ic('back')} Espace parent</button><div class="sp"></div><span class="badge warn">${ic('lock')} Mode test : aucun débit réel</span></div>
   <h2>Paiement sécurisé</h2><p class="muted" style="margin-bottom:22px">Abonnement EduProf en dinars tunisiens. ${u.plan && u.plan !== 'gratuit' ? `Formule actuelle : <b>${esc(PLANS[u.plan].name)}</b>.` : 'Vous êtes actuellement sur la formule gratuite.'}</p>
   <div class="paygrid">${main}<div class="sum">
    <div class="card"><h3>Récapitulatif</h3>
     <div class="ln"><span>Formule ${PLANS[P.plan].name}</span><span>${money(PLANS[P.plan].price)} / mois</span></div>
     ${P.period === 'an' ? `<div class="ln"><span>12 mois</span><span>${money(PLANS[P.plan].price * 12)}</span></div><div class="ln"><span>2 mois offerts</span><span style="color:var(--ok)">− ${money(PLANS[P.plan].price * 2)}</span></div>` : ''}
     <div class="ln"><span>Enfants couverts</span><span>${kidsN} sur ${cap}</span></div>
     <div class="ln tot"><span>Total</span><span>${money(amt)}</span></div>
     ${kids.length > cap ? `<p class="small" style="color:var(--bad);margin:8px 0 0">Vous suivez ${kids.length} enfants : choisissez la formule Famille.</p>` : ''}
     <div class="secure">${ic('lock')} Connexion chiffrée. Le numéro de carte n’est jamais enregistré.</div>
     <div class="secure">${ic('shield')} Sans engagement, résiliable à tout moment.</div></div>
    <div class="card" style="margin-top:18px"><h3>Historique des paiements</h3>${payHist(u)}</div></div></div></div>`
  );
  syncCard();
}
// Formulaire de carte bancaire ou e-Dinar avec la carte animée.
function cardForm(P, amt) {
  const ed = P.method === 'edinar';
  return `<div class="testnote"><span>Mode test : utilisez ${ed ? 'la carte e-Dinar' : 'une carte'} de test. Aucune carte réelle n’est acceptée ni débitée.</span><button type="button" class="btn sm ghost" data-act="fillCard">Remplir la carte de test</button></div>
  <div class="cc tilt" id="cc" data-b="${ed ? 'edinar' : 'nat'}"><div class="cc-in">
   <div class="cc-f"><span class="cc-bank">${ed ? 'Carte prépayée' : 'Carte bancaire'}</span><span class="cc-brand" id="ccBrand"></span><div class="emv"></div><div class="cc-num" id="ccNumV">•••• •••• •••• ••••</div>
    <div class="cc-row"><div><small>TITULAIRE</small><b id="ccNameV">NOM PRÉNOM</b></div><div><small>EXPIRE</small><b id="ccExpV">MM/AA</b></div></div></div>
   <div class="cc-f back"><div class="strip"></div><div class="cvv"><div></div><b id="ccCvvV">•••</b></div></div></div></div>
  <form data-form="card" novalidate autocomplete="off">
   <label class="f">Numéro de carte<input class="inp" id="ccNum" inputmode="numeric" autocomplete="off" placeholder="1234 5678 9012 3456" maxlength="23"></label>
   <label class="f">Nom du titulaire<input class="inp" id="ccName" autocomplete="off" placeholder="Comme sur la carte"></label>
   <div class="row3"><label class="f">Expiration<input class="inp" id="ccExp" inputmode="numeric" autocomplete="off" placeholder="MM/AA" maxlength="5"></label><label class="f">${ed ? 'Code de la carte' : 'Code CVV'}<input class="inp" id="ccCvv" type="password" inputmode="numeric" autocomplete="off" placeholder="123" maxlength="4"></label></div>
   <div class="err" id="ccErr" role="alert"></div>
   <button class="btn" style="width:100%" ${P.stage === 'processing' ? 'disabled' : ''}>${P.stage === 'processing' ? '<span class="processing"><span class="spin"></span>Paiement en cours…</span>' : `${ic('lock')} Payer ${money(amt)}`}</button>
   <p class="small muted" style="margin:10px 0 0">Cartes de test : 4242 4242 4242 4242 (Visa, acceptée) · 5555 5555 5555 4444 (Mastercard, acceptée) · 4000 0000 0000 0002 (refusée) · 6036 0000 0000 0005 (e-Dinar). Date future, n’importe quel code.</p>
  </form>`;
}
// Formulaire Flouci / D17 (validation par l'administrateur).
function walletForm(amt) {
  return `<div class="notice">Envoyez <b>${money(amt)}</b> depuis votre application Flouci ou D17 au <b>00 000 000</b> (numéro de démonstration), puis saisissez la référence du paiement. L’abonnement est activé après vérification par l’administrateur.</div>
  <form data-form="wallet" novalidate><div class="row3"><label class="f">Application<select class="inp" id="wProv"><option>Flouci</option><option>D17</option></select></label><label class="f">Votre numéro<input class="inp" id="wPhone" inputmode="tel" placeholder="98 123 456"></label></div>
  <label class="f">Référence du paiement<input class="inp" id="wRef" placeholder="ex. D17-90417"></label><div class="err" id="wErr" role="alert"></div>
  <button class="btn" style="width:100%">Envoyer pour validation</button></form>`;
}
// Résultat du paiement : accepté, refusé ou en attente.
function doneView(P) {
  const r = P.res || {};
  const head =
    P.stage === 'fail'
      ? `<div class="check bad"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></div><h2>Paiement refusé</h2><p class="muted">La banque a refusé la carte (carte de test refusée). Aucun montant n’a été débité.</p>`
      : P.stage === 'pending'
        ? `<div class="check"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></div><h2>Demande envoyée</h2><p class="muted">L’administrateur vérifie votre paiement ${esc(r.label)} et active l’abonnement.</p>`
        : `<div class="check"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg></div><h2>Paiement accepté</h2><p class="muted">La formule <b>${esc(PLANS[r.plan].name)}</b> est active : vos enfants ont le Prof IA illimité.</p>`;
  return `<div class="card done">${head}
   <div style="max-width:360px;margin:18px auto 22px;text-align:left">
    <div class="sum" style="position:static"><div class="ln"><span>Montant</span><span>${money(r.amount)}</span></div>
    <div class="ln"><span>Moyen</span><span>${esc(r.label)}${r.last4 ? ' · •••• ' + esc(r.last4) : ''}</span></div>
    <div class="ln"><span>Référence</span><span>${esc(r.ref)}</span></div></div></div>
   <div class="acts-c" style="justify-content:center">${P.stage === 'fail' ? `<button class="btn" data-act="payRetry">Réessayer</button>` : ''}<button class="btn ${P.stage === 'fail' ? 'ghost' : ''}" data-act="payDone">Retour à l’espace parent</button></div></div>`;
}
// Historique des paiements du parent.
function payHist(u) {
  const L = (u.payments || []).slice().reverse();
  if (!L.length) return `<div class="empty">Aucun paiement pour l’instant.</div>`;
  return `<div class="list">${L.map(x => `<div class="li"><span class="gl" style="background:var(--acc2)">${ic('card')}</span><div>${esc(PLANS[x.plan]?.name || '')} · ${x.period === 'an' ? 'annuel' : 'mensuel'}<small>${esc(x.label)}${x.last4 ? ' •••• ' + esc(x.last4) : ''} · ${fdate(x.t)}${x.test ? ' · test' : ''}</small></div><div style="text-align:right;flex:none"><b style="white-space:nowrap">${money(x.amount)}</b><br>${stBadge(x.status)}</div></div>`).join('')}</div>`;
}
// Badge du statut d'un paiement.
const stBadge = s =>
  s === 'ok'
    ? '<span class="badge ok">Payé</span>'
    : s === 'pending'
      ? '<span class="badge warn">En attente</span>'
      : '<span class="badge bad">Refusé</span>';
// Recopie la saisie sur le dessin de la carte.
function syncCard() {
  const c = $('#cc');
  if (!c) return;
  const n = ($('#ccNum').value || '').replace(/\D/g, ''),
    b = n ? brandOf(n) : S.pay.method === 'edinar' ? 'edinar' : 'nat';
  c.dataset.b = b;
  $('#ccBrand').textContent = n ? BRAND[b] : '';
  $('#ccNumV').textContent = (n + '•'.repeat(16))
    .slice(0, Math.max(16, n.length))
    .replace(/(.{4})/g, '$1 ')
    .trim();
  $('#ccNameV').textContent = $('#ccName').value.trim().toUpperCase() || 'NOM PRÉNOM';
  $('#ccExpV').textContent = $('#ccExp').value || 'MM/AA';
  $('#ccCvvV').textContent = '•'.repeat(($('#ccCvv').value || '').length) || '•••';
}
// Active la formule payée pour tous les enfants du parent.
async function activate(u, plan) {
  for (const cid of u.children || []) {
    const c = S.users[cid];
    if (c && c.plan !== plan) {
      const cc = clone(c);
      cc.plan = plan;
      await save('users', cid, cc);
    }
  }
}
// Vérifie la carte puis simule le paiement (mode test).
async function payCard() {
  const P = S.pay;
  if (P.stage === 'processing') return;
  const n = $('#ccNum').value.replace(/\D/g, ''),
    name = $('#ccName').value.trim(),
    exp = $('#ccExp').value,
    cvv = $('#ccCvv').value,
    err = $('#ccErr');
  err.textContent = '';
  const fail = m => {
    err.textContent = m;
    return null;
  };
  if (n.length < 13 || !luhn(n)) return fail('Numéro de carte invalide.');
  if (name.length < 3) return fail('Saisissez le nom du titulaire.');
  const m = exp.match(/^(\d{2})\/(\d{2})$/);
  if (!m || +m[1] < 1 || +m[1] > 12) return fail('Date d’expiration invalide (MM/AA).');
  if (new Date(2000 + +m[2], +m[1], 0, 23, 59) < new Date()) return fail('Cette carte est expirée.');
  if (!/^\d{3,4}$/.test(cvv)) return fail('Code de sécurité invalide.');
  const t = TEST[n];
  if (!t || (P.method === 'edinar') !== (t[0] === 'edinar'))
    return fail(
      P.method === 'edinar'
        ? 'Mode test : utilisez la carte e-Dinar de test (6036 0000 0000 0005).'
        : 'Mode test : seules les cartes de test sont acceptées. Aucune vraie carte n’est débitée ici.'
    );
  P.stage = 'processing';
  renderPay();
  await new Promise(r => setTimeout(r, 1800));
  const u = clone(me()),
    ok = t[1] === 'ok';
  const rec = {
    id: uid(),
    plan: P.plan,
    period: P.period,
    amount: price(P.plan, P.period),
    method: P.method,
    label: P.method === 'edinar' ? 'Carte e-Dinar' : 'Carte bancaire',
    brand: BRAND[t[0]],
    last4: n.slice(-4),
    ref: 'EDU-' + ((10000 + Math.random() * 90000) | 0),
    status: ok ? 'ok' : 'refused',
    t: Date.now(),
    test: true
  };
  u.payments = (u.payments || []).concat(rec).slice(-30);
  if (ok) u.plan = P.plan;
  P.res = rec;
  P.stage = ok ? 'ok' : 'fail';
  try {
    await save('users', u.id, u);
    if (ok) await activate(u, P.plan);
  } catch (e) {}
  if (S.view === 'paiement') renderPay();
}
// Enregistre une demande Flouci / D17 en attente.
async function payWallet() {
  const P = S.pay,
    phone = $('#wPhone').value.replace(/\D/g, ''),
    ref = $('#wRef').value.trim(),
    err = $('#wErr');
  if (phone.length !== 8) {
    err.textContent = 'Numéro tunisien à 8 chiffres attendu.';
    return;
  }
  if (ref.length < 4) {
    err.textContent = 'Saisissez la référence reçue dans l’application.';
    return;
  }
  const u = clone(me()),
    prov = $('#wProv').value;
  const rec = {
    id: uid(),
    plan: P.plan,
    period: P.period,
    amount: price(P.plan, P.period),
    method: prov.toLowerCase(),
    label: prov,
    phone: phone.replace(/(\d{2})(\d{3})(\d{3})/, '$1 $2 $3'),
    ref,
    status: 'pending',
    t: Date.now()
  };
  u.payments = (u.payments || []).concat(rec).slice(-30);
  P.res = rec;
  P.stage = 'pending';
  try {
    await save('users', u.id, u);
  } catch (e) {}
  renderPay();
}
/* ============================================================================
   18. ESPACE ADMINISTRATEUR
   Onglets : Vue d'ensemble, Utilisateurs, Paiements, Cours et examens.
   ============================================================================ */
// Dessine l'espace administrateur et l'onglet choisi.
function renderAdmin() {
  const u = me(),
    all = Object.values(S.users);
  const st = all.filter(x => x.role === 'eleve'),
    pa = all.filter(x => x.role === 'parent');
  const paid = pa.filter(x => x.plan && x.plan !== 'gratuit');
  const rev = paid.reduce((a, x) => a + PLANS[x.plan].price, 0);
  const allPays = pa
    .flatMap(p => (p.payments || []).map(x => ({ ...x, pid: p.id, pname: p.name })))
    .sort((a, b) => b.t - a.t);
  const pend = allPays.filter(x => x.status === 'pending');
  const cashed = allPays.filter(x => x.status === 'ok').reduce((a, x) => a + x.amount, 0);
  const quizzes = st.reduce((a, x) => a + (x.history || []).length, 0),
    nExams = st.reduce((a, x) => a + (x.exams || []).length, 0);
  const T = [
    ['overview', 'chart', 'Vue d’ensemble'],
    ['users', 'users', 'Utilisateurs'],
    ['pay', 'money', 'Paiements' + (pend.length ? ` (${pend.length})` : '')],
    ['content', 'book', 'Cours et examens']
  ];
  let body = '';
  if (S.aTab === 'overview') {
    const per = {};
    SUBJECTS.forEach(s => (per[s.id] = 0));
    st.forEach(x =>
      (x.history || []).forEach(h => {
        if (per[h.s] != null) per[h.s]++;
      })
    );
    const mx = Math.max(1, ...Object.values(per));
    const recent = all
      .slice()
      .sort((a, b) => b.created - a.created)
      .slice(0, 6);
    body = `<div class="tiles"><div class="tile"><span>Élèves</span><b>${st.length}</b></div><div class="tile"><span>Parents</span><b>${pa.length}</b></div><div class="tile"><span>Abonnements actifs</span><b>${paid.length}</b><small>${pend.length} paiement${pend.length > 1 ? 's' : ''} à valider</small></div><div class="tile"><span>Revenu mensuel</span><b>${money(rev)}</b></div></div>
     <div class="cols"><div class="card"><h3>Exercices faits par matière</h3><p class="muted small">${quizzes} séries d’exercices et ${nExams} examens au total.</p>${SUBJECTS.map(s => `<div class="brow"><span>${s.name}</span><div class="bar"><i style="width:${(per[s.id] / mx) * 100}%;background:${s.c}"></i></div><em>${per[s.id]}</em></div>`).join('')}</div>
     <div class="card"><h3>Dernières inscriptions</h3><div class="list">${recent.map(x => `<div class="li"><span class="av" style="width:34px;height:34px;font-size:12px">${esc(initials(x.name))}</span><div>${esc(x.name)}<small>${roleName(x.role)} · ${fdate(x.created)}</small></div></div>`).join('')}</div></div></div>`;
  } else if (S.aTab === 'users') {
    const q = S.q.toLowerCase(),
      rows = all
        .filter(
          x =>
            (S.rf === 'all' || x.role === S.rf) &&
            (!q || (x.name + ' ' + x.email + ' ' + (x.code || '')).toLowerCase().includes(q))
        )
        .sort((a, b) => a.name.localeCompare(b.name));
    body = `<div class="card"><div class="tbar"><input class="inp" id="aSearch" placeholder="Rechercher un nom, un e-mail, un code…" value="${esc(S.q)}" data-nokeep aria-label="Rechercher"><select class="inp" id="aRole" data-nokeep aria-label="Filtrer par rôle">${[
      ['all', 'Tous les rôles'],
      ['eleve', 'Élèves'],
      ['parent', 'Parents'],
      ['admin', 'Admins']
    ]
      .map(([k, l]) => `<option value="${k}" ${S.rf === k ? 'selected' : ''}>${l}</option>`)
      .join('')}</select><button class="btn" data-act="addUser">+ Nouvel utilisateur</button></div>
     <table class="stack"><thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>Détail</th><th>Abonnement</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
     ${
       rows
         .map(
           x => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.email)}</td><td>${roleName(x.role)}</td><td>${x.role === 'eleve' ? esc(lvName(x) + ' · ' + (x.code || '')) : x.role === 'parent' ? esc((x.children || []).length + ' enfant(s)') : ''}</td><td>${esc((PLANS[x.plan] || PLANS.gratuit).name)}</td><td>${x.disabled ? '<span class="badge bad">Désactivé</span>' : '<span class="badge ok">Actif</span>'}</td>
      <td><div class="acts-c">${x.id !== u.id ? `<button class="btn sm ghost" data-toggle="${esc(x.id)}">${x.disabled ? 'Réactiver' : 'Désactiver'}</button><button class="btn sm danger" data-del="${esc(x.id)}">Supprimer</button>` : '<span class="muted small">Vous</span>'}</div></td></tr>`
         )
         .join('') || '<tr><td colspan="7" class="empty">Aucun utilisateur trouvé.</td></tr>'
     }</tbody></table></div>`;
  } else if (S.aTab === 'pay') {
    const hist = allPays.filter(x => x.status !== 'pending');
    body = `<div class="tiles"><div class="tile"><span>Paiements à valider</span><b>${pend.length}</b></div><div class="tile"><span>Paiements acceptés</span><b>${allPays.filter(x => x.status === 'ok').length}</b></div><div class="tile"><span>Total encaissé</span><b>${money(cashed)}</b><small>Paiements de test inclus</small></div><div class="tile"><span>Refusés</span><b>${allPays.filter(x => x.status === 'refused').length}</b></div></div>
     <div class="card"><h3>Paiements Flouci et D17 à valider</h3><p class="muted small">Vérifiez chaque référence dans votre compte avant de valider. Les paiements par carte sont validés automatiquement.</p>
     ${pend.length ? `<table class="stack"><thead><tr><th>Parent</th><th>Formule</th><th>Montant</th><th>Moyen</th><th>Numéro</th><th>Référence</th><th>Date</th><th>Actions</th></tr></thead><tbody>${pend.map(x => `<tr><td><b>${esc(x.pname)}</b></td><td>${esc(PLANS[x.plan].name)} · ${x.period === 'an' ? 'annuel' : 'mensuel'}</td><td class="n">${money(x.amount)}</td><td>${esc(x.label)}</td><td>${esc(x.phone || '')}</td><td><code>${esc(x.ref)}</code></td><td>${fdate(x.t)}</td><td><div class="acts-c"><button class="btn sm" data-okpay="${esc(x.pid + '|' + x.id)}">Valider</button><button class="btn sm ghost" data-nopay="${esc(x.pid + '|' + x.id)}">Refuser</button></div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucun paiement en attente.</div>'}</div>
     <div class="card" style="margin-top:18px"><h3>Historique des transactions</h3>${hist.length ? `<table class="stack"><thead><tr><th>Parent</th><th>Formule</th><th>Montant</th><th>Moyen</th><th>Référence</th><th>Date</th><th>Statut</th></tr></thead><tbody>${hist.map(x => `<tr><td>${esc(x.pname)}</td><td>${esc(PLANS[x.plan].name)} · ${x.period === 'an' ? 'annuel' : 'mensuel'}</td><td class="n">${money(x.amount)}</td><td>${esc(x.label)}${x.last4 ? ' · ' + esc(x.brand || '') + ' •••• ' + esc(x.last4) : ''}</td><td><code>${esc(x.ref)}</code></td><td>${fdate(x.t)}</td><td>${stBadge(x.status)}${x.test ? ' <span class="badge">Test</span>' : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aucune transaction.</div>'}</div>`;
  } else body = contentTab();
  paint(
    $('#v-admin'),
    `<div class="dash"><div class="dhead"><span class="av">${esc(initials(u.name))}</span><div><h2>Administration</h2><span class="muted">${esc(u.name)} · ${S.mode === 'db' ? 'Données en ligne' : 'Mode hors ligne'}</span></div></div>
   <div class="tabs">${T.map(([k, i, l]) => `<button data-atab="${k}" aria-pressed="${S.aTab === k}">${ic(i)}${l}</button>`).join('')}</div>${body}</div>`
  );
  countUp($('#v-admin'), 'a' + S.aTab);
}
// Nom lisible d'un rôle.
const roleName = r => (r === 'eleve' ? 'Élève' : r === 'parent' ? 'Parent' : 'Admin');
// Fenêtre « Nouvel utilisateur ».
function addUserModal() {
  openModal(`<h3>Nouvel utilisateur</h3><form data-form="adduser">
   <label class="f">Nom complet<input class="inp" id="nuName"></label><label class="f">E-mail<input class="inp" id="nuEmail" type="email"></label>
   <div class="row2"><label class="f">Rôle<select class="inp" id="nuRole"><option value="eleve">Élève</option><option value="parent">Parent</option><option value="admin">Admin</option></select></label>
   <label class="f">Niveau<select class="inp" id="nuCls">${LEVELS.map(l => `<option value="${l.id}" ${l.id === '9b' ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>
   <label class="f">Mot de passe provisoire<input class="inp" id="nuPass" type="text"></label><div class="err" id="nuErr"></div>
   <div class="acts-c"><button class="btn">Créer le compte</button><button type="button" class="btn ghost" data-act="close">Annuler</button></div></form>`);
}
// Valide ou refuse un paiement Flouci / D17.
async function approve(key, ok) {
  const [pid, payId] = key.split('|');
  const p = clone(S.users[pid] || {});
  const x = (p.payments || []).find(y => y.id === payId);
  if (!x) return;
  x.status = ok ? 'ok' : 'refused';
  if (ok) p.plan = x.plan;
  try {
    await save('users', pid, p);
    if (ok) await activate(p, x.plan);
    toast(ok ? 'Abonnement activé pour ' + p.name + '.' : 'Paiement refusé.');
  } catch (e) {}
  render();
}
// Supprime un compte après confirmation.
async function delUser(id) {
  const x = S.users[id];
  if (!x) return;
  confirmBox(`Supprimer le compte de <b>${esc(x.name)}</b> ? Cette action est définitive.`, async () => {
    try {
      await removeDoc('users', id);
      for (const p of Object.values(S.users))
        if ((p.children || []).includes(id)) {
          const pp = clone(p);
          pp.children = pp.children.filter(c => c !== id);
          await save('users', pp.id, pp);
        }
      toast('Compte supprimé.');
    } catch (e) {}
    render();
  });
}

/* ============================================================================
   19. ADMINISTRATEUR : GESTION DES COURS ET EXAMENS
   ============================================================================ */
// Onglet de gestion des cours et des examens.
function contentTab() {
  const lv = S.cLv,
    s = S.cS,
    list = chapters(lv, s),
    xid = examId(lv, s),
    x = getExam(xid);
  const src = d =>
    !d
      ? '<span class="badge">À préparer</span>'
      : S.courses[d.id] || S.exams[d.id]
        ? d.by === 'ia'
          ? '<span class="badge warn">Prof IA</span>'
          : '<span class="badge ok">Équipe</span>'
        : '<span class="badge">Intégré</span>';
  return `<div class="card" style="margin-bottom:18px"><div class="tbar" style="margin:0;align-items:center">
    <label class="f" style="margin:0;flex:none">Niveau<select class="inp" id="cLv" data-nokeep>${LEVELS.map(l => `<option value="${l.id}" ${l.id === lv ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
    <div class="chips" style="align-self:flex-end">${SUBJECTS.map(m => `<button class="chip" data-cs="${m.id}" aria-pressed="${s === m.id}">${m.name}</button>`).join('')}</div></div></div>
   <div class="cols"><div class="card"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><h3 style="margin:0">Cours · ${esc(SUB[s].name)}</h3><button class="btn sm" data-act="newCourse">+ Nouveau cours</button></div>
    <table class="stack"><thead><tr><th>Chapitre</th><th>Source</th><th>Exercices</th><th>Actions</th></tr></thead><tbody>
    ${list
      .map((c, k) => {
        const d = getCourse(c.id),
          g = GEN['c:' + c.id];
        return `<tr><td><b>${k + 1}. ${esc(c.title)}</b></td><td>${src(d && { ...d, id: c.id })}</td><td class="n">${d ? (d.ex || []).length : '—'}</td>
     <td><div class="acts-c">${g ? '<span class="small muted">Préparation…</span>' : ''}${d ? `<button class="btn sm ghost" data-manage="${esc('c:' + c.id)}">Exercices</button>` : ''}${AI && !g ? `<button class="btn sm ghost" data-gen="${esc('c:' + c.id)}">${d ? 'Régénérer' : 'Générer'} (IA)</button>` : ''}${S.courses[c.id] ? `<button class="btn sm danger" data-delc="${esc(c.id)}">Supprimer</button>` : ''}</div></td></tr>`;
      })
      .join('')}</tbody></table>
    <p class="small muted" style="margin:12px 0 0">Supprimer un cours modifié remet la version intégrée, s’il y en a une.</p></div>
   <div class="card"><h3>Examen · ${esc(LV[lv].name)}</h3>
    ${x ? `<p style="margin:0 0 6px"><b>${esc(x.title)}</b></p><p class="muted small">${x.qs.length} questions · ${x.dur} min · noté sur 20 · ${S.exams[xid] ? (x.by === 'ia' ? 'préparé par le Prof IA' : 'modifié par l’équipe') : 'intégré'}</p>` : '<p class="muted">Aucun examen pour cette matière et ce niveau.</p>'}
    <div class="acts-c">${x ? `<button class="btn sm ghost" data-manage="${esc('x:' + xid)}">Questions</button>` : `<button class="btn sm ghost" data-act="newExam">Créer un examen vide</button>`}${AI && !GEN['x:' + xid] ? `<button class="btn sm ghost" data-gen="${esc('x:' + xid)}">${x ? 'Régénérer' : 'Générer'} (IA)</button>` : ''}${GEN['x:' + xid] ? '<span class="small muted">Préparation…</span>' : ''}${S.exams[xid] ? `<button class="btn sm danger" data-delx="${esc(xid)}">Supprimer</button>` : ''}</div>
    <div class="notice" style="margin:16px 0 0">Le Prof IA peut préparer les cours et examens manquants. Vérifiez toujours le contenu avant de le proposer aux élèves.</div></div></div>`;
}
// Renvoie le cours ou l'examen désigné par « c:id » ou « x:id ».
function itemOf(t) {
  const [k, id] = t.split(':');
  return k === 'c' ? getCourse(id) : getExam(id);
}
// Fenêtre pour voir, ajouter ou supprimer des questions.
function manageModal(t) {
  const [k, id] = t.split(':'),
    it = itemOf(t);
  if (!it) return;
  const L = k === 'c' ? it.ex || [] : it.qs || [];
  S.mt = t;
  openModal(`<h3>${k === 'c' ? 'Exercices' : 'Questions de l’examen'}</h3><p class="muted small">${esc(k === 'c' ? chTitle(id) : it.title)}</p>
   <div class="list" style="margin-bottom:16px">${L.map((q, i) => `<div class="li"><div>${i + 1}. ${esc(q.q)}<small>Réponse : ${esc(q.o[q.a])}</small></div><button class="btn sm ghost" data-delq="${i}">Supprimer</button></div>`).join('') || '<div class="empty">Aucune question.</div>'}</div>
   <form data-form="addex"><b>Ajouter une question</b>
    <label class="f" style="margin-top:10px">Question<textarea class="inp" id="qQ" rows="2" style="height:auto"></textarea></label>
    <div class="row2">${[0, 1, 2, 3].map(i => `<label class="f">Réponse ${'ABCD'[i]}<input class="inp" id="qO${i}"></label>`).join('')}</div>
    <div class="row2"><label class="f">Bonne réponse<select class="inp" id="qA">${[0, 1, 2, 3].map(i => `<option value="${i}">Réponse ${'ABCD'[i]}</option>`).join('')}</select></label><label class="f">Explication<input class="inp" id="qE"></label></div>
    <div class="err" id="qErr"></div><div class="acts-c"><button class="btn">Ajouter</button><button type="button" class="btn ghost" data-act="close">Fermer</button></div></form>`);
}
// Modifie un cours ou un examen puis l'enregistre.
async function saveItem(t, fn) {
  const [k, id] = t.split(':'),
    it = clone(itemOf(t)),
    parts = id.split('_');
  Object.assign(it, { id, lv: parts[0], s: parts[1] });
  if (k === 'c' && it.i == null && !it.custom) it.i = +parts[2];
  fn(it);
  it.by = it.by === 'ia' ? 'ia' : 'admin';
  it.t = it.t || Date.now();
  try {
    await save(k === 'c' ? 'courses' : 'exams', id, it);
  } catch (e) {}
}
// Fenêtre « Nouveau cours ».
function newCourseModal() {
  openModal(`<h3>Nouveau cours</h3><p class="muted small">${esc(SUB[S.cS].name)} · ${esc(LV[S.cLv].name)}</p><form data-form="newcourse">
   <label class="f">Titre du chapitre<input class="inp" id="ncT"></label>
   <label class="f">Introduction<textarea class="inp" id="ncI" rows="2" style="height:auto"></textarea></label>
   <label class="f">Contenu<textarea class="inp" id="ncC" rows="8" style="height:auto" placeholder="## Première partie&#10;Texte de la partie…&#10;&#10;## Deuxième partie&#10;Texte…"></textarea></label>
   <p class="small muted" style="margin:-6px 0 12px">Commencez chaque partie par « ## » suivi de son titre.</p>
   <label class="f">À retenir (une idée par ligne)<textarea class="inp" id="ncK" rows="3" style="height:auto"></textarea></label>
   <div class="err" id="ncErr"></div><div class="acts-c"><button class="btn">Créer le cours</button><button type="button" class="btn ghost" data-act="close">Annuler</button></div></form>`);
}
// Crée un cours écrit par l'administrateur.
async function createCourse() {
  const title = $('#ncT').value.trim(),
    raw = $('#ncC').value.trim();
  if (title.length < 3 || raw.length < 10) {
    $('#ncErr').textContent = 'Saisissez un titre et un contenu.';
    return;
  }
  const sections = [];
  let cur = null;
  raw.split('\n').forEach(l => {
    const m = l.match(/^##\s*(.+)/);
    if (m) {
      cur = { h: m[1].trim(), t: '' };
      sections.push(cur);
    } else {
      if (!cur) {
        cur = { h: 'Le cours', t: '' };
        sections.push(cur);
      }
      cur.t += (cur.t ? '\n' : '') + l;
    }
  });
  sections.forEach(x => (x.t = x.t.trim()));
  const id = `${S.cLv}_${S.cS}_c${uid()}`;
  try {
    await save('courses', id, {
      id,
      lv: S.cLv,
      s: S.cS,
      custom: true,
      title,
      intro: $('#ncI').value.trim(),
      sections: sections.filter(x => x.t),
      keys: $('#ncK')
        .value.split('\n')
        .map(x => x.trim())
        .filter(Boolean),
      ex: [],
      by: 'admin',
      t: Date.now()
    });
    closeModal();
    toast('Cours créé. Ajoutez-lui des exercices.');
    render();
    manageModal('c:' + id);
  } catch (e) {}
}

/* ============================================================================
   20. FENÊTRES (modales) ET CONFIRMATION
   ============================================================================ */
// Ouvre une fenêtre.
function openModal(h) {
  $('#modalBody').innerHTML = h;
  $('#modal').classList.add('on');
  const f = $('#modalBody input,#modalBody select,#modalBody button');
  f && f.focus();
}
// Ferme la fenêtre.
function closeModal() {
  $('#modal').classList.remove('on');
}
// Action à faire si l'utilisateur confirme.
let confirmCb = null;
// Demande une confirmation avant une action importante.
function confirmBox(html, cb, label = 'Supprimer', cls = 'danger') {
  confirmCb = cb;
  openModal(
    `<h3>Confirmer</h3><p>${html}</p><div class="acts-c"><button class="btn ${cls}" data-act="confirmYes">${label}</button><button class="btn ghost" data-act="close">Annuler</button></div>`
  );
}

/* ============================================================================
   21. ÉVÉNEMENTS (clics, formulaires, clavier)
   Chaque bouton porte un attribut data-… qui dit quoi faire quand on clique.
   ============================================================================ */
// Actions des boutons qui ont un attribut data-act.
const ACT = {
  home: () => go(me() ? me().role : 'accueil'),
  mode: () => {
    const r = document.documentElement;
    const dark = r.dataset.theme
      ? r.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    r.dataset.theme = dark ? 'light' : 'dark';
    LS.set('kal_mode2', r.dataset.theme);
    applyTheme();
  },
  logout: () => {
    clearInterval(exTimer);
    S.meId = null;
    SS.del('kal_sess');
    S.chat = [];
    S.quiz = null;
    S.exam = null;
    S.course = null;
    S.reports = {};
    toast('Vous êtes déconnecté.');
    go('accueil');
  },
  eye: b => {
    const i = $('#lPass');
    i.type = i.type === 'password' ? 'text' : 'password';
    b.textContent = i.type === 'password' ? 'Afficher' : 'Masquer';
  },
  fillDemo: () => {
    $('#lEmail').value = DEMO[S.lrole][0];
    $('#lPass').value = 'demo1234';
    $('#lErr').textContent = '';
  },
  quitQuiz: () => {
    const c = S.quiz && S.quiz.c;
    S.quiz = null;
    S.course = c || null;
    render();
  },
  backList: () => {
    S.course = null;
    render();
  },
  askCourse: () => {
    const id = S.course;
    S.chatSub = id.split('_')[1];
    S.tab = 'ai';
    render();
    ask(
      `Explique-moi autrement le cours « ${chTitle(id)} » (${LV[id.split('_')[0]].name}), avec un exemple simple.`
    );
  },
  exPrev: () => {
    S.exam.i = Math.max(0, S.exam.i - 1);
    render();
  },
  exNext: () => {
    S.exam.i = Math.min(S.exam.qs.length - 1, S.exam.i + 1);
    render();
  },
  exSubmit: () => {
    const E = S.exam,
      n = E.ans.filter(a => a == null).length;
    if (n)
      confirmBox(
        `Il reste ${n} question${n > 1 ? 's' : ''} sans réponse. Rendre la copie quand même ?`,
        () => finishExam(false),
        'Rendre ma copie',
        ''
      );
    else finishExam(false);
  },
  exBack: () => {
    S.exam = null;
    render();
  },
  changeLv: () => {
    const u = me();
    openModal(
      `<h3>Changer de niveau</h3><p class="muted small">Vos résultats sont conservés.</p>${[
        'Collège',
        'Lycée'
      ]
        .map(
          cy =>
            `<small class="muted">${cy}</small><div class="lvgrid">${LEVELS.filter(l => l.cy === cy)
              .map(
                l =>
                  `<button type="button" data-setlv="${l.id}" aria-pressed="${lvOf(u) === l.id}">${esc(l.name)}</button>`
              )
              .join('')}</div>`
        )
        .join(
          ''
        )}<div class="acts-c" style="margin-top:14px"><button class="btn ghost" data-act="close">Fermer</button></div>`
    );
  },
  newCourse: () => newCourseModal(),
  newExam: () => {
    const id = examId(S.cLv, S.cS);
    save('exams', id, {
      id,
      lv: S.cLv,
      s: S.cS,
      title: 'Examen blanc de ' + SUB[S.cS].name,
      dur: LV[S.cLv].cy === 'Lycée' ? 45 : 30,
      qs: [],
      by: 'admin',
      t: Date.now()
    })
      .then(() => {
        render();
        manageModal('x:' + id);
      })
      .catch(() => {});
  },
  next: () => nextQ(),
  askWrong: () => {
    const Q = S.quiz,
      q = Q.qs[Q.i];
    S.chatSub = Q.s;
    const txt = `Je me suis trompé à cette question : « ${q.q} ». J'ai répondu « ${q.o[Q.picked]} » mais la bonne réponse est « ${q.o[q.a]} ». Peux-tu m'expliquer pourquoi ?`;
    S.tab = 'ai';
    render();
    ask(txt);
  },
  askWeak: () => {
    const st = statsOf(me());
    S.chatSub = st.weak;
    S.tab = 'ai';
    render();
    ask(
      `J'ai des difficultés en ${SUB[st.weak].name}. Donne-moi 3 conseils et un petit exercice pour progresser.`
    );
  },
  clearChat: () => {
    S.chat = [];
    render();
  },
  report: () => makeReport(),
  addUser: () => addUserModal(),
  close: () => closeModal(),
  fillCard: () => {
    const ed = S.pay.method === 'edinar';
    $('#ccNum').value = ed ? '6036 0000 0000 0005' : '4242 4242 4242 4242';
    $('#ccName').value = me().name;
    const d = new Date();
    $('#ccExp').value =
      String(d.getMonth() + 1).padStart(2, '0') + '/' + String((d.getFullYear() + 3) % 100).padStart(2, '0');
    $('#ccCvv').value = '123';
    $('#ccErr').textContent = '';
    syncCard();
  },
  payDone: () => {
    S.pay = null;
    go('parent');
  },
  payRetry: () => {
    S.pay.stage = 'form';
    renderPay();
  },
  confirmYes: () => {
    closeModal();
    const c = confirmCb;
    confirmCb = null;
    c && c();
  }
};
// Clic sur un bouton : on regarde ses attributs data-… pour savoir quoi faire.
document.addEventListener('click', e => {
  const t = e.target;
  if (t === $('#modal')) {
    closeModal();
    return;
  }
  const b = t.closest('button,a[data-go]');
  if (!b) return;
  const d = b.dataset;
  if (d.act && ACT[d.act]) {
    ACT[d.act](b, e);
    return;
  }
  if (d.go) {
    go(d.go);
    return;
  }
  if (d.scroll) {
    const el = document.getElementById(d.scroll);
    if (S.view !== 'accueil') {
      go('accueil');
      setTimeout(() => document.getElementById(d.scroll).scrollIntoView({ behavior: 'smooth' }), 80);
    } else el.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
    return;
  }
  if (d.pal) {
    LS.set('kal_pal2', d.pal);
    applyTheme();
    return;
  }
  if (d.lrole) {
    S.lrole = d.lrole;
    renderLogin();
    return;
  }
  if (d.rrole) {
    S.rrole = d.rrole;
    renderRegister();
    return;
  }
  if (d.tab) {
    if (S.tab === d.tab && d.tab === 'cours') {
      S.course = null;
      if (S.quiz && S.quiz.done) S.quiz = null;
    }
    if (S.tab === d.tab && d.tab === 'exam' && S.exam && S.exam.done) S.exam = null;
    S.tab = d.tab;
    render();
    return;
  }
  if (d.open) {
    openCourse(d.open);
    return;
  }
  if (d.ex) {
    startEx(d.ex);
    return;
  }
  if (d.csubj) {
    S.csub = d.csubj;
    S.course = null;
    S.quiz = null;
    S.tab = 'cours';
    render();
    return;
  }
  if (d.exam) {
    if (S.exam && !S.exam.done && S.exam.id !== d.exam) return;
    startExam(d.exam);
    return;
  }
  if (d.ans != null) {
    S.exam.ans[S.exam.i] = +d.ans;
    render();
    return;
  }
  if (d.goq != null) {
    S.exam.i = +d.goq;
    render();
    return;
  }
  if (d.gen) {
    generate(d.gen);
    return;
  }
  if (d.rlv) {
    S.rlv = d.rlv;
    renderRegister();
    return;
  }
  if (d.cs) {
    S.cS = d.cs;
    render();
    return;
  }
  if (d.manage) {
    manageModal(d.manage);
    return;
  }
  if (d.delc) {
    confirmBox('Supprimer ce cours modifié ?', () =>
      removeDoc('courses', d.delc)
        .then(() => {
          toast('Cours supprimé.');
          render();
        })
        .catch(() => {})
    );
    return;
  }
  if (d.delx) {
    confirmBox('Supprimer cet examen ?', () =>
      removeDoc('exams', d.delx)
        .then(() => {
          toast('Examen supprimé.');
          render();
        })
        .catch(() => {})
    );
    return;
  }
  if (d.setlv) {
    updMe(u => {
      u.lv = d.setlv;
    }).then(() => {
      closeModal();
      S.course = null;
      S.quiz = null;
      S.exam = null;
      toast('Niveau mis à jour : ' + LV[d.setlv].name + '.');
      render();
    });
    return;
  }
  if (d.pick != null) {
    pick(+d.pick);
    return;
  }
  if (d.csub) {
    S.chatSub = d.csub;
    render();
    return;
  }
  if (d.ask) {
    ask(d.ask);
    return;
  }
  if (d.kid) {
    S.pSel = d.kid;
    render();
    return;
  }
  if (d.pplan) {
    S.pay.plan = d.pplan;
    renderPay();
    return;
  }
  if (d.period) {
    S.pay.period = d.period;
    renderPay();
    return;
  }
  if (d.method) {
    S.pay.method = d.method;
    renderPay();
    return;
  }
  if (d.atab) {
    S.aTab = d.atab;
    render();
    return;
  }
  if (d.toggle) {
    const x = clone(S.users[d.toggle]);
    x.disabled = !x.disabled;
    save('users', x.id, x)
      .then(() => {
        toast(x.disabled ? 'Compte désactivé.' : 'Compte réactivé.');
        render();
      })
      .catch(() => {});
    return;
  }
  if (d.del) {
    delUser(d.del);
    return;
  }
  if (d.okpay) {
    approve(d.okpay, true);
    return;
  }
  if (d.nopay) {
    approve(d.nopay, false);
    return;
  }
  if (d.delq != null && S.mt) {
    const t = S.mt,
      [k] = t.split(':'),
      i = +d.delq;
    saveItem(t, it => {
      (k === 'c' ? it.ex : it.qs).splice(i, 1);
    }).then(() => {
      manageModal(t);
      render();
    });
    return;
  }
});
// Envoi d'un formulaire (connexion, inscription, paiement, question…).
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target,
    k = f.dataset.form;
  if (k === 'login') doLogin(f);
  else if (k === 'register') doRegister(f);
  else if (k === 'chat') {
    const i = $('#chatIn');
    const v = i.value;
    i.value = '';
    ask(v);
  } else if (k === 'link') linkKid();
  else if (k === 'card') payCard();
  else if (k === 'wallet') payWallet();
  else if (k === 'adduser')
    (async () => {
      const name = $('#nuName').value.trim(),
        email = $('#nuEmail').value.trim().toLowerCase(),
        pw = $('#nuPass').value;
      const m = checkFields(name, email, pw);
      $('#nuErr').textContent = m;
      if (m) return;
      try {
        await createUser({ name, email, pw, role: $('#nuRole').value, lv: $('#nuCls').value });
        closeModal();
        toast('Compte créé pour ' + name + '.');
        render();
      } catch (e) {}
    })();
  else if (k === 'addex')
    (async () => {
      const q = $('#qQ').value.trim(),
        o = [0, 1, 2, 3].map(i => $('#qO' + i).value.trim());
      if (q.length < 3 || o.some(x => !x)) {
        $('#qErr').textContent = 'Remplissez la question et les 4 réponses.';
        return;
      }
      const t = S.mt,
        [kk] = t.split(':');
      await saveItem(t, it => {
        const L = kk === 'c' ? (it.ex = it.ex || []) : (it.qs = it.qs || []);
        L.push({ q, o, a: +$('#qA').value, e: $('#qE').value.trim() });
      });
      toast('Question ajoutée.');
      manageModal(t);
      render();
    })();
  else if (k === 'newcourse') createCourse();
});
// Clavier : Échap ferme une fenêtre, Entrée envoie la question au Prof IA.
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'chatIn') {
    e.preventDefault();
    e.target.form.requestSubmit();
  }
});
// Saisie en direct : mise en forme du numéro de carte, recherche admin…
document.addEventListener('input', e => {
  const id = e.target.id;
  if (id === 'ccNum') {
    const d = e.target.value.replace(/\D/g, '').slice(0, 19);
    e.target.value = d.replace(/(\d{4})(?=\d)/g, '$1 ');
  }
  if (id === 'ccExp') {
    const d = e.target.value.replace(/\D/g, '').slice(0, 4);
    e.target.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
  }
  if (id === 'ccCvv') e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
  if (id && id.startsWith('cc')) syncCard();
  if (e.target.id === 'aSearch') {
    S.q = e.target.value;
    clearTimeout(ACT.sh);
    ACT.sh = setTimeout(() => {
      renderAdmin();
    }, 180);
  }
});
// Changement d'une liste déroulante.
document.addEventListener('change', e => {
  if (e.target.id === 'cLv') {
    S.cLv = e.target.value;
    renderAdmin();
  }
  if (e.target.id === 'aRole') {
    S.rf = e.target.value;
    renderAdmin();
  }
  if (e.target.id === 'nuRole')
    $('#nuCls')
      .closest('label')
      .classList.toggle('hide', e.target.value !== 'eleve');
});
// Retourne la carte quand on tape le code de sécurité.
document.addEventListener('focusin', e => {
  if (e.target.id === 'ccCvv') $('#cc')?.classList.add('flip');
});
// Remet la carte à l'endroit.
document.addEventListener('focusout', e => {
  if (e.target.id === 'ccCvv') $('#cc')?.classList.remove('flip');
});
/* ============================================================================
   22. EFFET 3D DES CARTES
   ============================================================================ */
// Carte actuellement inclinée sous la souris.
let tiltEl = null;
if (!RM && matchMedia('(pointer:fine)').matches) {
  document.addEventListener(
    'pointermove',
    e => {
      const el = e.target.closest && e.target.closest('.tilt');
      if (tiltEl && tiltEl !== el) {
        tiltEl.style.transform = '';
        tiltEl = null;
      }
      if (!el) return;
      tiltEl = el;
      const r = el.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width - 0.5,
        y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg) translateZ(4px)`;
    },
    { passive: true }
  );
}

/* ============================================================================
   23. DÉMARRAGE DE L'APPLICATION
   ============================================================================ */
// Reprend la session ouverte (l'utilisateur reste connecté).
function restore() {
  const id = SS.get('kal_sess');
  if (id && S.users[id] && !S.users[id].disabled) S.meId = id;
  else if (S.meId && !S.users[S.meId]) S.meId = null;
}
// Mode en ligne : écoute la base et met la page à jour à chaque changement.
function subscribe() {
  let gotU = false,
    gotQ = false;
  const t = setTimeout(() => {
    if (!S.ready) {
      S.slow = true;
      render();
    }
  }, 10000);
  const done = () => {
    if (gotU && !S.ready) {
      S.ready = true;
      clearTimeout(t);
      restore();
      route();
    } else render();
  };
  DB.collection(COL.users).onSnapshot(
    snap => {
      const o = {};
      snap.docs.forEach(d => {
        o[d.id] = d.data();
      });
      S.users = o;
      if (!snap.metadata.fromCache) gotU = true;
      // Base PostgreSQL vide (premier lancement) : on y crée les comptes de démonstration.
      if (gotU && !Object.keys(o).length && DB.remplirSiVide && !S.seeding) {
        S.seeding = true;
        localSeed()
          .then(u => Promise.all(Object.values(u).map(x => save('users', x.id, x))))
          .then(() => render())
          .catch(() => {});
      }
      if (S.meId && !o[S.meId] && gotU) {
        S.meId = null;
        SS.del('kal_sess');
        if (PRIV.includes(S.view)) {
          go('accueil');
          return;
        }
      }
      if (S.meId && o[S.meId] && o[S.meId].disabled) {
        S.meId = null;
        SS.del('kal_sess');
        toast('Votre compte a été désactivé.');
        go('connexion');
        return;
      }
      done();
    },
    e => {
      clearTimeout(t);
      S.err = e.code;
      local();
    }
  );
  for (const k of ['courses', 'exams'])
    DB.collection(COL[k]).onSnapshot(
      snap => {
        const o = {};
        snap.docs.forEach(d => {
          o[d.id] = d.data();
        });
        S[k] = o;
        if (S.ready) render();
      },
      () => {}
    );
}
// Mode hors ligne : charge les données du navigateur (ou crée les comptes de démo).
async function local() {
  DB = null;
  S.mode = 'local';
  let data = null;
  try {
    data = JSON.parse(LS.get('kal_local') || 'null');
  } catch (e) {}
  if (data && data.users && Object.keys(data.users).length && data.courses) {
    S.users = data.users;
    S.courses = data.courses || {};
    S.exams = data.exams || {};
  } else {
    S.users = await localSeed();
    S.courses = {};
    S.exams = {};
    persist();
  }
  S.ready = true;
  restore();
  route();
}
// Lancement : thème, accueil, 3D, page demandée.
applyTheme();
renderLanding();
init3D();
route();
// Les blocs de l'accueil apparaissent au défilement.
if ('IntersectionObserver' in window && !RM) {
  const io = new IntersectionObserver(
    es =>
      es.forEach(en => {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      }),
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
  );
  $$('.reveal').forEach(el => io.observe(el));
} else $$('.reveal').forEach(el => el.classList.add('in'));
// Vrai si la page est ouverte sur claude.ai (base en ligne disponible).
const hasClaude = !!(window.claude && typeof window.claude.use === 'function');
// Choix de la base, dans cet ordre :
// 1. PostgreSQL par le backend (site lancé avec Docker ou avec DATABASE_URL) ;
// 2. la base de claude.ai ; 3. sinon le navigateur (localStorage).
async function choisirBase() {
  if (typeof ApiDB !== 'undefined' && (await ApiDB.disponible())) return ApiDB;
  if (hasClaude) return claude.use('db').catch(() => null);
  return null;
}
choisirBase().then(db => {
  if (db) {
    DB = db;
    S.mode = 'db';
    subscribe();
  } else local();
});
// Connexion au Prof IA (fichier ia.js).
chargerIA().then(a => {
  AI = a;
  aiReady = true;
  if (S.ready) render();
});
addEventListener('hashchange', route);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
new MutationObserver(() => {
  const r = document.documentElement,
    w = LS.get('kal_mode2') || 'light';
  if (r.dataset.theme !== w) r.dataset.theme = w;
  else G3.recolor && G3.recolor();
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
