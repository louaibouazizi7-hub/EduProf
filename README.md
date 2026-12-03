# EduProf — Plateforme de soutien scolaire avec Prof IA

Site de soutien scolaire pour les élèves de la **7e année de base à la 4e année secondaire (Bac)**. Il comprend des cours, des exercices corrigés, des examens notés sur 20, un **Prof IA** (gratuit avec Ollama, ou avec l'API Claude), un espace parent, un espace admin et le paiement en dinars tunisiens.

## Organisation des fichiers

Chaque langage a son propre fichier.

```
EduProf/
├── server.js                  Serveur Node.js : sert le site et relie le Prof IA à Ollama (gratuit) ou à l'API Claude
├── package.json               Dépendances du serveur (express, @anthropic-ai/sdk, dotenv)
├── package-lock.json          Versions exactes des dépendances
├── .env.example               Modèle de configuration (choix de l'IA, modèles, clé, port)
├── .gitignore                 Empêche d'envoyer .env et node_modules sur Git
├── README.md                  Ce guide
├── donnees/
│   └── base-de-donnees.json   Copie des données de démonstration
└── public/                    Le site lui-même
    ├── index.html             Structure HTML des pages
    ├── css/
    │   └── style.css          Styles, thèmes doux, animations
    ├── js/
    │   ├── utils.js           Outils communs (sélecteurs, sécurité, stockage, icônes)
    │   ├── donnees.js         Matières, niveaux, chapitres, cours et examens intégrés, tarifs
    │   ├── ia.js              Connexion du Prof IA (claude.ai ou serveur EduProf)
    │   ├── scene3d.js         Globe 3D animé
    │   └── app.js             Application : pages, espaces élève/parent/admin, paiement
    └── lib/
        ├── three.min.js       Bibliothèque 3D (copie locale)
        └── LICENSE-three.txt  Licence MIT de three.js
```

## Lancer le site

### 1. Installer Node.js

Téléchargez **Node.js version 18 ou plus récente** sur https://nodejs.org, puis installez-le.

### 2. Installer les dépendances

Ouvrez un terminal dans le dossier `EduProf` (celui qui contient `server.js`), puis tapez :

```
npm install
```

### 3. Créer le fichier de configuration

```
copy .env.example .env
```

(Sur Mac ou Linux : `cp .env.example .env`.)

### 4. Choisir l'IA du Prof IA

#### Option A : IA gratuite avec Ollama (sans clé, sans crédit)

L'IA tourne sur votre ordinateur. Elle est gratuite et fonctionne même sans Internet.

1. Téléchargez et installez **Ollama** sur https://ollama.com, puis ouvrez-le.
2. Dans un terminal, téléchargez le modèle (environ 3,3 Go, une seule fois) :
   ```
   ollama pull gemma3:4b
   ```
3. Dans `.env`, laissez `IA_FOURNISSEUR=ollama`.

**Ordinateur nécessaire :** au moins 8 Go de mémoire vive pour `gemma3:4b`. Avec 16 Go ou une bonne carte graphique, vous pouvez prendre un modèle plus fort : `ollama pull gemma3:12b`, puis mettez `OLLAMA_MODELE=gemma3:12b` dans `.env`.

**À savoir :** une IA locale est plus lente et moins précise que Claude, surtout pour rédiger des cours et des examens complets. Si une préparation échoue, réessayez ou utilisez un modèle plus grand.

#### Option B : API Claude (payante, meilleure qualité)

1. Créez une clé sur **https://platform.claude.com**, dans Settings → API keys. Copiez-la **en entier** au moment de sa création : elle ne s'affiche qu'une fois.
2. Ajoutez du crédit dans la facturation de la Console. L'abonnement Claude Pro ne comprend pas l'API.
3. Dans `.env`, mettez `IA_FOURNISSEUR=claude`, puis collez votre clé après `ANTHROPIC_API_KEY=`.

| Fonction | Modèle Claude utilisé |
|---|---|
| Questions des élèves, explications, rapport pour les parents | `claude-haiku-5-5` (rapide et économique) |
| Rédaction des cours et des examens manquants | `claude-sonnet-5-5` (plus complet) |

### 5. Démarrer

```
npm start
```

Ouvrez **http://localhost:3000**. Le terminal indique quelle IA est active, par exemple « Prof IA activé avec Ollama, gratuit », ou explique ce qui manque.

### En cas de problème

| Message dans le terminal | Solution |
|---|---|
| `Ollama n'est pas lancé` | Ouvrez l'application Ollama, puis relancez `npm start` |
| `le modèle gemma3:4b n'est pas téléchargé` | Tapez `ollama pull gemma3:4b` |
| `401 invalid x-api-key` | La clé Claude est incomplète ou fausse : créez-en une nouvelle et copiez-la en entier |
| `credit balance is too low` | Ajoutez du crédit sur platform.claude.com, ou passez à `IA_FOURNISSEUR=ollama` |
| `EADDRINUSE` | Le port est pris : mettez `PORT=3001` dans `.env` |

Après chaque modification de `.env` : appuyez sur Ctrl + C dans le terminal, puis relancez `npm start`.

**Protections déjà en place dans `server.js` :** l'IA reçoit une consigne qui la limite aux sujets scolaires, chaque adresse IP a droit à 40 demandes toutes les 10 minutes (`LIMITE_REQUETES`), la taille des messages est limitée, et les réponses s'affichent au fur et à mesure.

## Les autres façons d'ouvrir le site

| Façon d'ouvrir | Prof IA | Comptes et progrès |
|---|---|---|
| `npm start` avec Ollama ou une clé d'API Claude | Oui | Dans le navigateur de chaque utilisateur |
| Double-clic sur `public/index.html` | Non | Dans le navigateur |
| Sur claude.ai (version publiée) | Oui, via claude.ai | Base de données en ligne |

## Comptes de démonstration

Mot de passe pour tous : **`demo1234`**

| Espace | E-mail |
|---|---|
| Élève (Awa, 9e année de base) | `awa@eduprof.app` |
| Élève (Moussa, 4e année · Bac) | `moussa@eduprof.app` |
| Parent (Fatou, mère d'Awa) | `parent@eduprof.app` |
| Parent (Ibrahim, père de Moussa) | `ibrahim@eduprof.app` |
| Admin | `admin@eduprof.app` |

Sur la page de connexion, le bouton **« Remplir »** saisit l'e-mail et le mot de passe.

## Modifier le site

| Élément | Fichier | Où chercher |
|---|---|---|
| Prix des abonnements | `public/js/donnees.js` | `const PLANS=` |
| Niveaux | `public/js/donnees.js` | `const LEVELS=` |
| Titres des chapitres | `public/js/donnees.js` | `const CH=` |
| Cours et examens intégrés | `public/js/donnees.js` | `const STARTER=` |
| Questions gratuites au Prof IA par jour | `public/js/donnees.js` | `const FREE_AI=` |
| Consigne générale de l'IA | `server.js` | `const SYSTEME=` |
| Choix de l'IA et des modèles | `.env` | `IA_FOURNISSEUR`, `OLLAMA_MODELE`, `MODELE_RAPIDE`… |
| Consignes du Prof IA pour les élèves | `public/js/app.js` | `const SYS=` |
| Couleurs des thèmes | `public/css/style.css` | `html[data-palette=...]` |
| Numéro de paiement Flouci et D17 | `public/js/app.js` | rechercher `00 000 000` |

## Avant un vrai lancement

Le Prof IA est prêt à l'emploi (Ollama ou API Claude). Le reste de cette version est un **prototype complet**. Pour de vrais élèves et de vrais paiements, il faut encore :

1. **Une base de données sur le serveur** (Supabase, Firebase ou PostgreSQL). Aujourd'hui, hors de claude.ai, les comptes restent dans le navigateur de chaque utilisateur.
2. **Une vraie connexion sécurisée** : mots de passe chiffrés côté serveur et sessions protégées. Le Prof IA doit aussi être réservé aux utilisateurs connectés.
3. **Un compte marchand** (Konnect, ClicToPay ou Flouci) pour encaisser les paiements par carte, qui sont aujourd'hui en mode test.
4. **Une relecture** des cours et examens par des enseignants, surtout ceux rédigés par l'IA. Les titres des chapitres sont indicatifs et s'inspirent du programme tunisien.
5. **Un hébergement Node.js** (Render, Railway, un VPS…) pour mettre le site en ligne avec votre nom de domaine. Avec Ollama, il faut un serveur assez puissant pour faire tourner le modèle ; sinon, utilisez l'API Claude en ligne.

---
© 2026 EduProf — projet de démonstration.


## Présentation

La présentation de la soutenance DevOps : [docs/Presentation_EduProf.pdf](docs/Presentation_EduProf.pdf)
