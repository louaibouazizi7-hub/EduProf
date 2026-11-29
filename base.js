/* EduProf — base de données PostgreSQL
   Trois tables : utilisateurs, cours, examens.
   Les champs importants ont leur propre colonne (pour les requêtes SQL et les contraintes) ;
   le reste de l'objet est gardé tel quel dans une colonne JSONB « donnees ».
   Sans DATABASE_URL, la base est désactivée et le site garde ses données dans le navigateur. */
'use strict';
const { Pool } = require('pg');

/* Nom de collection utilisé par le site -> table SQL et colonnes extraites de l'objet */
const TABLES = {
  edu_users:   { table: 'utilisateurs', cols: { email: d => d.email || null, role: d => d.role || null, nom: d => d.name || null } },
  edu_courses: { table: 'cours',        cols: { niveau: d => d.lv || null, matiere: d => d.s || null, titre: d => d.title || null } },
  edu_exams:   { table: 'examens',      cols: { niveau: d => d.lv || null, matiere: d => d.s || null, titre: d => d.title || null } }
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS utilisateurs (
  id          TEXT PRIMARY KEY,
  email       TEXT UNIQUE,
  role        TEXT CHECK (role IN ('eleve','parent','admin')),
  nom         TEXT,
  donnees     JSONB NOT NULL,
  cree_le     TIMESTAMPTZ NOT NULL DEFAULT now(),
  modifie_le  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cours (
  id          TEXT PRIMARY KEY,
  niveau      TEXT,
  matiere     TEXT,
  titre       TEXT,
  donnees     JSONB NOT NULL,
  cree_le     TIMESTAMPTZ NOT NULL DEFAULT now(),
  modifie_le  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS examens (
  id          TEXT PRIMARY KEY,
  niveau      TEXT,
  matiere     TEXT,
  titre       TEXT,
  donnees     JSONB NOT NULL,
  cree_le     TIMESTAMPTZ NOT NULL DEFAULT now(),
  modifie_le  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_utilisateurs_role ON utilisateurs (role);
CREATE INDEX IF NOT EXISTS idx_cours_niveau_matiere ON cours (niveau, matiere);
CREATE INDEX IF NOT EXISTS idx_examens_niveau_matiere ON examens (niveau, matiere);

-- Vue : tous les paiements des parents, en lignes et colonnes
CREATE OR REPLACE VIEW vue_paiements AS
SELECT u.id AS parent_id, u.nom AS parent,
       p->>'ref' AS reference, p->>'plan' AS formule, (p->>'amount')::numeric AS montant_dt,
       p->>'label' AS moyen, p->>'status' AS statut,
       to_timestamp((p->>'t')::bigint / 1000) AS date_paiement
FROM utilisateurs u, jsonb_array_elements(COALESCE(u.donnees->'payments', '[]'::jsonb)) AS p
WHERE u.role = 'parent';

-- Vue : toutes les notes d'examens des élèves
CREATE OR REPLACE VIEW vue_notes_examens AS
SELECT u.id AS eleve_id, u.nom AS eleve, u.donnees->>'lv' AS niveau,
       e->>'s' AS matiere, (e->>'note')::numeric AS note_sur_20,
       to_timestamp((e->>'t')::bigint / 1000) AS date_examen
FROM utilisateurs u, jsonb_array_elements(COALESCE(u.donnees->'exams', '[]'::jsonb)) AS e
WHERE u.role = 'eleve';`;

const URL = (process.env.DATABASE_URL || '').trim();
const pool = URL ? new Pool({ connectionString: URL, max: 10, connectionTimeoutMillis: 5000 }) : null;
if (pool) pool.on('error', e => console.error('Base de données :', e.message));

let pret = false;

/* Crée les tables si besoin. Réessaie quelques fois : au démarrage de Docker, PostgreSQL peut être encore en train de démarrer. */
async function initialiser(essais = 15) {
  if (!pool) return false;
  for (let i = 1; i <= essais; i++) {
    try { await pool.query(SCHEMA); pret = true; return true; }
    catch (e) {
      if (i === essais) { console.error('Base de données injoignable :', e.message); return false; }
      await new Promise(r => setTimeout(r, 2000));
    }
  }
}

const active = () => !!pool;
const estPrete = () => pret;
const infos = nom => TABLES[nom] || null;

async function verifier() {
  if (!pool) return { ok: false, raison: 'absente' };
  try { await pool.query('SELECT 1'); return { ok: true }; }
  catch (e) { return { ok: false, raison: e.message }; }
}

/* Liste tous les éléments d'une collection : [{ id, data }] */
async function lister(nom) {
  const t = infos(nom);
  const r = await pool.query(`SELECT id, donnees FROM ${t.table} ORDER BY cree_le, id`);
  return r.rows.map(x => ({ id: x.id, data: x.donnees }));
}

/* Ajoute ou remplace un élément (requête « upsert ») */
async function enregistrer(nom, id, data) {
  const t = infos(nom), cles = Object.keys(t.cols), vals = cles.map(k => t.cols[k](data));
  const colonnes = ['id', ...cles, 'donnees'].join(', ');
  const params = ['$1', ...cles.map((_, i) => '$' + (i + 2)), '$' + (cles.length + 2)].join(', ');
  const maj = [...cles.map(k => `${k} = EXCLUDED.${k}`), 'donnees = EXCLUDED.donnees', 'modifie_le = now()'].join(', ');
  await pool.query(`INSERT INTO ${t.table} (${colonnes}) VALUES (${params}) ON CONFLICT (id) DO UPDATE SET ${maj}`,
    [id, ...vals, JSON.stringify(data)]);
}

async function supprimer(nom, id) {
  const t = infos(nom);
  await pool.query(`DELETE FROM ${t.table} WHERE id = $1`, [id]);
}

/* Petits chiffres pour le monitoring */
async function compter() {
  const r = await pool.query(`SELECT
    (SELECT count(*) FROM utilisateurs WHERE role='eleve')  AS eleves,
    (SELECT count(*) FROM utilisateurs WHERE role='parent') AS parents,
    (SELECT count(*) FROM utilisateurs WHERE role='admin')  AS admins,
    (SELECT count(*) FROM cours)   AS cours,
    (SELECT count(*) FROM examens) AS examens`);
  const x = r.rows[0];
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, Number(v)]));
}

async function fermer() { if (pool) await pool.end(); }

module.exports = { TABLES, SCHEMA, initialiser, active, estPrete, infos, verifier, lister, enregistrer, supprimer, compter, fermer };
