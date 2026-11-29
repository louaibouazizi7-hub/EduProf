/* EduProf — serveur
   - sert le site (dossier public/)
   - relie le Prof IA à une IA, au choix :
       * claude : l'API Claude (payante, la meilleure qualité) ; la clé reste ici, jamais dans la page
       * ollama : une IA gratuite installée sur votre ordinateur (https://ollama.com), sans clé ni crédit
   Lancement : npm install, puis npm start */
'use strict';
require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');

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
app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.join(__dirname, 'public')));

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
app.post('/api/ia', limiter, async (req, res) => {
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

app.listen(PORT, async () => {
  console.log(`EduProf est lancé : http://localhost:${PORT}`);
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
