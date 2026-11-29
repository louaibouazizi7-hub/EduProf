/* EduProf — serveur (backend)
   - sert le site (dossier public/) quand il est lancé sans Docker
   - API des données : /api/data/... enregistrées dans PostgreSQL (fichier base.js)
   - santé du service : /api/sante ; métriques Prometheus : /metrics
   - relie le Prof IA à une IA, au choix :
       * claude : l'API Claude (payante, la meilleure qualité) ; la clé reste ici, jamais dans la page
       * ollama : une IA gratuite installée sur votre ordinateur (https://ollama.com), sans clé ni crédit
   Lancement : npm install, puis npm start */
'use strict';
require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const prom = require('prom-client');
const base = require('./base');

const PORT = Number(process.env.PORT) || 3000;
const CLE = (process.env.ANTHROPIC_API_KEY || '').trim();
const MODELES = {
  rapide: process.env.MODELE_RAPIDE || 'claude-haiku-5-5',   // questions des élèves, rapports
  complet: process.env.MODELE_COMPLET || 'claude-sonnet-5-5' // rédaction des cours et des examens
};
const MAX_JETONS = { rapide: 1500, complet: 6000 };
const LIMITE = Number(process.env.LIMITE_REQUETES) || 40;   // requêtes IA par adresse IP
const FENETRE = 10 * 60 * 1000;                              // sur 10 minutes

const FOURNISSEUR = (process.env.IA_FOURNISSEUR || (CLE ? 'claude' : 'ollama')).trim().toLowerCase();
const OLLAMA_URL = (process.env.OLLAMA_URL || 'http://localhost:11434').replace(/\/+$/, '');
const OLLAMA_MODELE = process.env.OLLAMA_MODELE || 'gemma3:4b';
const client = FOURNISSEUR === 'claude' && CLE ? new Anthropic({ apiKey: CLE }) : null;

/* Vérifie qu'Ollama tourne et que le modèle est téléchargé. */
async function etatOllama() {
  try {
    const r = await fetch(OLLAMA_URL + '/api/tags', { signal: AbortSignal.timeout(2000) });
    if (!r.ok) return { ok: false, raison: 'Ollama ne répond pas correctement.' };
    const j = await r.json();
    const noms = (j.models || []).map(m => m.name);
    const present = noms.some(n => n === OLLAMA_MODELE || n === OLLAMA_MODELE + ':latest');
    return present ? { ok: true } : { ok: false, raison: `le modèle ${OLLAMA_MODELE} n'est pas téléchargé : tapez « ollama pull ${OLLAMA_MODELE} ».` };
  } catch (e) {
    return { ok: false, raison: `Ollama n'est pas lancé (${OLLAMA_URL}). Installez-le depuis https://ollama.com puis ouvrez-le.` };
  }
}
async function iaDisponible() {
  if (FOURNISSEUR === 'ollama') return (await etatOllama()).ok;
  return !!client;
}
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback, uniquelocal');   // derrière nginx (Docker) : vraie adresse IP du visiteur

/* ---------- Monitoring : métriques lues par Prometheus ---------- */
const registre = new prom.Registry();
prom.collectDefaultMetrics({ register: registre, prefix: 'eduprof_' });   // mémoire, processeur, boucle d'événements…
const requetesHttp = new prom.Counter({ name: 'eduprof_http_requetes_total', help: 'Requêtes HTTP reçues',
  labelNames: ['methode', 'route', 'code'], registers: [registre] });
const dureeHttp = new prom.Histogram({ name: 'eduprof_http_duree_secondes', help: 'Durée de traitement des requêtes HTTP',
  labelNames: ['methode', 'route'], buckets: [0.005, 0.02, 0.05, 0.1, 0.3, 1, 3, 10, 30], registers: [registre] });
const questionsIA = new prom.Counter({ name: 'eduprof_ia_questions_total', help: 'Demandes envoyées au Prof IA',
  labelNames: ['resultat'], registers: [registre] });
questionsIA.inc({ resultat: 'ok' }, 0); questionsIA.inc({ resultat: 'erreur' }, 0);   // les compteurs partent de 0
const baseDisponible = new prom.Gauge({ name: 'eduprof_base_disponible', help: '1 si PostgreSQL répond, 0 sinon',
  registers: [registre], async collect() { this.set((await base.verifier()).ok ? 1 : 0); } });
const utilisateurs = new prom.Gauge({ name: 'eduprof_utilisateurs', help: 'Comptes enregistrés, par rôle',
  labelNames: ['role'], registers: [registre], async collect() {
    if (!base.estPrete()) return;
    try { const c = await base.compter(); this.set({ role: 'eleve' }, c.eleves); this.set({ role: 'parent' }, c.parents); this.set({ role: 'admin' }, c.admins); } catch (e) {}
  } });
const contenus = new prom.Gauge({ name: 'eduprof_contenus', help: 'Cours et examens enregistrés',
  labelNames: ['type'], registers: [registre], async collect() {
    if (!base.estPrete()) return;
    try { const c = await base.compter(); this.set({ type: 'cours' }, c.cours); this.set({ type: 'examens' }, c.examens); } catch (e) {}
  } });
app.use((req, res, next) => {
  const fin = dureeHttp.startTimer();
  res.on('finish', () => {
    const route = req.route ? req.baseUrl + req.route.path : (req.path.startsWith('/api/') ? 'api_inconnue' : 'fichiers');
    requetesHttp.inc({ methode: req.method, route, code: res.statusCode });
    fin({ methode: req.method, route });
  });
  next();
});
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', registre.contentType);
  res.end(await registre.metrics());
});

app.use(express.static(path.join(__dirname, 'public')));

/* ---------- Santé du service (utilisée par Docker et la CI) ---------- */
app.get('/api/sante', async (req, res) => {
  const b = await base.verifier();
  const ia = await iaDisponible();
  const ok = !base.active() || b.ok;
  res.status(ok ? 200 : 503).json({
    statut: ok ? 'ok' : 'degrade',
    base: base.active() ? (b.ok ? 'ok' : 'injoignable') : 'absente',
    ia, fournisseur: FOURNISSEUR, version: require('./package.json').version
  });
});

/* ---------- API des données (PostgreSQL) ---------- */
const json2mo = express.json({ limit: '2mb' });
function collection(req, res, next) {
  if (!base.active()) return res.status(503).json({ erreur: 'base_absente' });
  if (!base.estPrete()) return res.status(503).json({ erreur: 'base_en_demarrage' });
  if (!base.infos(req.params.col)) return res.status(404).json({ erreur: 'collection_inconnue' });
  if (req.params.id !== undefined && !/^[\w.:-]{1,120}$/.test(req.params.id)) return res.status(400).json({ erreur: 'id_invalide' });
  next();
}
app.get('/api/data/:col', collection, async (req, res) => {
  try { res.set('Cache-Control', 'no-store').json({ documents: await base.lister(req.params.col) }); }
  catch (e) { console.error('Lecture :', e.message); res.status(500).json({ erreur: 'lecture_impossible' }); }
});
app.put('/api/data/:col/:id', json2mo, collection, async (req, res) => {
  const data = req.body;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ erreur: 'donnees_invalides' });
  try { await base.enregistrer(req.params.col, req.params.id, data); res.json({ ok: true }); }
  catch (e) {
    if (e.code === '23505') return res.status(409).json({ erreur: 'email_deja_utilise' });
    console.error('Écriture :', e.message); res.status(500).json({ erreur: 'ecriture_impossible' });
  }
});
app.delete('/api/data/:col/:id', collection, async (req, res) => {
  try { await base.supprimer(req.params.col, req.params.id); res.json({ ok: true }); }
  catch (e) { console.error('Suppression :', e.message); res.status(500).json({ erreur: 'suppression_impossible' }); }
});

/* Consigne ajoutée à chaque demande : l'IA reste un assistant scolaire. */
const SYSTEME = "Tu es l'assistant pédagogique de la plateforme EduProf, pour des élèves francophones du collège et du lycée en Tunisie. " +
  "Réponds uniquement à des demandes scolaires (cours, exercices, examens, conseils d'étude, rapports pour les parents). " +
  "Pour toute autre demande, refuse poliment en une phrase et ramène l'élève vers ses études. Reste exact, bienveillant et adapté au niveau.";

/* Limite simple par adresse IP pour protéger votre clé et votre budget. */
const visites = new Map();
function limiter(req, res, next) {
  const ip = req.ip, maintenant = Date.now();
  const liste = (visites.get(ip) || []).filter(t => maintenant - t < FENETRE);
  if (liste.length >= LIMITE) return res.status(429).json({ erreur: 'trop_de_requetes' });
  liste.push(maintenant);
  visites.set(ip, liste);
  next();
}
setInterval(() => { const m = Date.now(); for (const [ip, l] of visites) if (!l.some(t => m - t < FENETRE)) visites.delete(ip); }, FENETRE).unref();

/* La page demande si le Prof IA est disponible. */
app.get('/api/statut', async (req, res) => res.json({ ia: await iaDisponible(), fournisseur: FOURNISSEUR }));

/* Le Prof IA : reçoit la conversation, renvoie le texte au fur et à mesure. */
app.post('/api/ia', express.json({ limit: '64kb' }), limiter, async (req, res) => {
  res.on('finish', () => questionsIA.inc({ resultat: res.statusCode < 400 ? 'ok' : 'erreur' }));
  if (FOURNISSEUR !== 'ollama' && !client) return res.status(503).json({ erreur: 'ia_non_configuree' });
  const { messages, niveau } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 12)
    return res.status(400).json({ erreur: 'messages_invalides' });
  const propres = messages.map(m => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String((m && m.content) || '').slice(0, 8000)
  })).filter(m => m.content);
  if (!propres.length || propres[propres.length - 1].role !== 'user')
    return res.status(400).json({ erreur: 'messages_invalides' });
  const n = niveau === 'complet' ? 'complet' : 'rapide';

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  let commence = false;
  if (FOURNISSEUR === 'ollama') return repondreOllama(res, propres, n);
  try {
    const flux = client.messages.stream({
      model: MODELES[n],
      max_tokens: MAX_JETONS[n],
      system: SYSTEME,
      messages: propres
    });
    res.on('close', () => { if (!res.writableEnded) flux.abort(); });   // l'élève a quitté la page
    flux.on('text', texte => { commence = true; res.write(texte); });
    await flux.finalMessage();
    res.end();
  } catch (e) {
    if (res.writableEnded) return;
    console.error('Erreur du Prof IA :', e.status || '', e.message);
    if (!commence) {
      const code = e.status === 429 ? 429 : 502;
      res.status(code).json({ erreur: code === 429 ? 'limite_api' : 'service_indisponible' });
    } else {
      res.end('\u0000ERREUR');
    }
  }
});

/* Réponse avec Ollama (gratuit, sur votre ordinateur). Ollama renvoie une ligne JSON par morceau de texte. */
async function repondreOllama(res, messages, n) {
  const arret = new AbortController();
  res.on('close', () => { if (!res.writableEnded) arret.abort(); });
  let commence = false;
  try {
    const r = await fetch(OLLAMA_URL + '/api/chat', {
      method: 'POST', signal: arret.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODELE, stream: true,
        messages: [{ role: 'system', content: SYSTEME }, ...messages],
        format: n === 'complet' ? 'json' : undefined,          // les cours et examens sont demandés en JSON
        options: { num_predict: MAX_JETONS[n], num_ctx: 8192 }
      })
    });
    if (!r.ok) throw Object.assign(new Error(await r.text()), { status: r.status });
    let reste = '';
    for await (const morceau of r.body) {
      reste += Buffer.from(morceau).toString('utf8');
      const lignes = reste.split('\n'); reste = lignes.pop();
      for (const l of lignes) {
        if (!l.trim()) continue;
        const j = JSON.parse(l);
        if (j.error) throw new Error(j.error);
        if (j.message && j.message.content) { commence = true; res.write(j.message.content); }
      }
    }
    res.end();
  } catch (e) {
    if (res.writableEnded || arret.signal.aborted) return;
    console.error('Erreur du Prof IA (Ollama) :', e.status || '', e.message);
    if (!commence) res.status(502).json({ erreur: 'service_indisponible' });
    else res.end('\u0000ERREUR');
  }
}

/* ---------- Démarrage ---------- */
if (require.main === module) demarrer();
function demarrer(port = PORT) {
  const serveur = app.listen(port, async () => {
    console.log(`EduProf est lancé : http://localhost:${serveur.address().port}`);
    if (base.active()) {
      console.log((await base.initialiser()) ? 'Base de données PostgreSQL prête (tables : utilisateurs, cours, examens).'
        : 'Base de données injoignable : vérifiez DATABASE_URL.');
    } else console.log('Pas de base de données (DATABASE_URL vide) : les données restent dans le navigateur.');
    if (FOURNISSEUR === 'ollama') {
      const e = await etatOllama();
      console.log(e.ok
        ? `Prof IA activé avec Ollama, gratuit (modèle : ${OLLAMA_MODELE}).`
        : `Prof IA désactivé : ${e.raison}`);
    } else {
      console.log(client
        ? `Prof IA activé avec l'API Claude (modèles : ${MODELES.rapide} et ${MODELES.complet}).`
        : 'Prof IA désactivé : ajoutez votre clé ANTHROPIC_API_KEY dans le fichier .env, puis relancez.');
    }
  });
  /* Arrêt propre quand Docker arrête le conteneur */
  const arreter = () => serveur.close(() => base.fermer().finally(() => process.exit(0)));
  process.once('SIGTERM', arreter); process.once('SIGINT', arreter);
  return serveur;
}
module.exports = { app, demarrer };
