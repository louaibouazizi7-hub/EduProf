/* ############################################################################
   EduProf — db-api.js : connexion du site à la base de données PostgreSQL

   Le site parle au backend par l'API REST :
     GET    /api/data/<collection>        liste des éléments
     PUT    /api/data/<collection>/<id>   ajouter ou modifier un élément
     DELETE /api/data/<collection>/<id>   supprimer un élément
   Les changements faits par les autres utilisateurs sont relus toutes les 3 secondes.
   Si le serveur n'a pas de base de données, app.js garde les données dans le navigateur.
   ############################################################################ */
'use strict';
const ApiDB = (function () {
  const INTERVALLE = 3000;      // relecture toutes les 3 secondes
  let enVol = 0;                // écritures en cours : on attend qu'elles finissent avant de relire
  const ecouteurs = [];         // fonctions qui relisent chaque collection

  // Envoie une requête au backend ; en cas d'erreur, renvoie une erreur avec un code lisible.
  async function appel(methode, url, corps) {
    let r;
    try {
      r = await fetch(url, {
        method: methode,
        headers: corps ? { 'Content-Type': 'application/json' } : undefined,
        body: corps ? JSON.stringify(corps) : undefined,
        cache: 'no-store'
      });
    } catch (e) {
      throw { code: 'unavailable', message: 'Serveur injoignable' };
    }
    if (!r.ok) {
      let code = 'erreur_' + r.status;
      try { code = (await r.json()).erreur || code; } catch (e) {}
      throw { code, message: 'Erreur ' + r.status };
    }
    return r.json();
  }

  // Relit toutes les collections tout de suite (après une écriture).
  const relireTout = () => ecouteurs.forEach(f => f());

  // Écrit en signalant l'écriture en cours, puis relit.
  async function ecrire(methode, url, corps) {
    enVol++;
    try { return await appel(methode, url, corps); }
    finally { enVol--; if (!enVol) relireTout(); }
  }

  // Même forme que la base de claude.ai : collection(nom).doc(id).set(...), .delete(), .onSnapshot(...)
  function collection(nom) {
    const base = '/api/data/' + encodeURIComponent(nom);
    return {
      doc(id) {
        const url = base + '/' + encodeURIComponent(id);
        return {
          set: data => ecrire('PUT', url, data),
          delete: () => ecrire('DELETE', url)
        };
      },
      // Appelle « surChangement » au début, puis à chaque fois que les données changent.
      onSnapshot(surChangement, surErreur) {
        let dernier = null, premier = true;
        async function lire() {
          if (enVol) return;
          try {
            const j = await appel('GET', base);
            if (enVol) return;
            const texte = JSON.stringify(j.documents);
            if (texte === dernier) return;
            dernier = texte;
            surChangement({
              docs: j.documents.map(d => ({ id: d.id, data: () => d.data })),
              metadata: { fromCache: false }
            });
            premier = false;
          } catch (e) {
            if (premier && surErreur) { premier = false; surErreur(e); }
          }
        }
        ecouteurs.push(lire);
        lire();
        const minuteur = setInterval(() => { if (!document.hidden) lire(); }, INTERVALLE);
        return () => clearInterval(minuteur);
      }
    };
  }

  // Vrai si le backend a une base de données qui répond.
  async function disponible() {
    if (!/^https?:$/.test(location.protocol)) return false;
    try {
      const r = await fetch('/api/sante', { cache: 'no-store' });
      const j = await r.json();
      return j && j.base === 'ok';
    } catch (e) {
      return false;
    }
  }

  return { collection, disponible, remplirSiVide: true };
})();
