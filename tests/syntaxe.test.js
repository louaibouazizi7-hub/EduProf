/* Test 1 : tous les fichiers JavaScript du projet sont écrits sans erreur de syntaxe. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const racine = path.join(__dirname, '..');
const fichiers = ['server.js', 'base.js', ...fs.readdirSync(path.join(racine, 'public/js')).map(f => 'public/js/' + f)]
  .filter(f => f.endsWith('.js'));

for (const f of fichiers) {
  test(`syntaxe correcte : ${f}`, () => {
    const code = fs.readFileSync(path.join(racine, f), 'utf8');
    assert.doesNotThrow(() => new vm.Script(code, { filename: f }));
  });
}

test('index.html charge tous les scripts du site', () => {
  const html = fs.readFileSync(path.join(racine, 'public/index.html'), 'utf8');
  for (const s of ['utils.js', 'donnees.js', 'ia.js', 'db-api.js', 'scene3d.js', 'app.js', 'animations.js'])
    assert.ok(html.includes(`js/${s}`), `script manquant : ${s}`);
});
