-- EduProf — création des tables PostgreSQL
-- Exécuté automatiquement au premier démarrage du conteneur « db » (dossier /docker-entrypoint-initdb.d).
-- Le backend crée aussi ces tables s'il ne les trouve pas.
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
WHERE u.role = 'eleve';
