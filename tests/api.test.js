/* Test 2 : l'API du backend.
   Avec DATABASE_URL (CI, Docker) : vraie base PostgreSQL. Sans : le site doit fonctionner sans base. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const base = require('../base');
const { demarrer } = require('../server');

let serveur, url;
test.before(async () => {
  serveur = demarrer(0);
  await new Promise(r => serveur.once('listening', r));
  url = 'http://127.0.0.1:' + serveur.address().port;
  if (base.active()) for (let i = 0; i < 40 && !base.estPrete(); i++) await new Promise(r => setTimeout(r, 250));
});
test.after(async () => {
  if (base.active() && base.estPrete()) {
    await fetch(url + '/api/data/edu_users/test-u1', { method: 'DELETE' });
    await fetch(url + '/api/data/edu_users/test-u2', { method: 'DELETE' });
  }
  await new Promise(r => serveur.close(r));
  await base.fermer();
});
const envoyer = (methode, chemin, corps) => fetch(url + chemin, {
  method: methode, headers: { 'Content-Type': 'application/json' }, body: corps && JSON.stringify(corps)
});

test('le site est servi', async () => {
  const r = await fetch(url + '/');
  assert.strictEqual(r.status, 200);
  assert.match(await r.text(), /EduProf/);
});

test('la santé du service répond', async () => {
  const r = await fetch(url + '/api/sante');
  const j = await r.json();
  assert.strictEqual(r.status, 200);
  assert.strictEqual(j.statut, 'ok');
  assert.strictEqual(j.base, base.active() ? 'ok' : 'absente');
});

test('les métriques Prometheus sont exposées', async () => {
  const t = await (await fetch(url + '/metrics')).text();
  assert.match(t, /eduprof_http_requetes_total/);
  assert.match(t, /eduprof_base_disponible/);
});

test('sans base de données, l\'API des données répond 503', { skip: base.active() }, async () => {
  assert.strictEqual((await fetch(url + '/api/data/edu_users')).status, 503);
});

test('ajouter, lire, modifier et supprimer un utilisateur', { skip: !base.active() }, async () => {
  const u = { id: 'test-u1', name: 'Élève Test', email: 'test-u1@eduprof.test', role: 'eleve', lv: '9b' };
  assert.strictEqual((await envoyer('PUT', '/api/data/edu_users/test-u1', u)).status, 200);
  let docs = (await (await fetch(url + '/api/data/edu_users')).json()).documents;
  assert.deepStrictEqual(docs.find(d => d.id === 'test-u1').data, u);
  assert.strictEqual((await envoyer('PUT', '/api/data/edu_users/test-u1', { ...u, xp: 50 })).status, 200);
  docs = (await (await fetch(url + '/api/data/edu_users')).json()).documents;
  assert.strictEqual(docs.find(d => d.id === 'test-u1').data.xp, 50);
  assert.strictEqual((await envoyer('DELETE', '/api/data/edu_users/test-u1')).status, 200);
  docs = (await (await fetch(url + '/api/data/edu_users')).json()).documents;
  assert.ok(!docs.some(d => d.id === 'test-u1'));
});

test('deux comptes ne peuvent pas avoir le même e-mail', { skip: !base.active() }, async () => {
  const u = { id: 'test-u1', email: 'double@eduprof.test', role: 'eleve' };
  assert.strictEqual((await envoyer('PUT', '/api/data/edu_users/test-u1', u)).status, 200);
  const r = await envoyer('PUT', '/api/data/edu_users/test-u2', { ...u, id: 'test-u2' });
  assert.strictEqual(r.status, 409);
});

test('les demandes invalides sont refusées', { skip: !base.active() }, async () => {
  assert.strictEqual((await fetch(url + '/api/data/inconnue')).status, 404);
  assert.strictEqual((await envoyer('PUT', '/api/data/edu_users/id%20avec%20espace', { a: 1 })).status, 400);
  assert.strictEqual((await envoyer('PUT', '/api/data/edu_users/test-u2', [1, 2])).status, 400);
});
