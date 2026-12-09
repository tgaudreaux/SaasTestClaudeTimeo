# PROSPECT FLOW

Plateforme SaaS de prospection commerciale B2B (Next.js 16, TypeScript, Tailwind CSS 4, Supabase).

## État d'avancement

| Module | État |
|---|---|
| Portail de connexion (e-mail, mot de passe, afficher/masquer, « Rester connecté », mot de passe oublié) | ✅ Fonctionnel et testé |
| Mot de passe provisoire à changer obligatoirement à la 1re connexion | ✅ |
| Limitation des tentatives (5 échecs / 15 min par e-mail, 20 par adresse IP) | ✅ |
| Rôles : Administrateur, Responsable commercial, Commercial | ✅ |
| Multi-entreprises avec isolation des données (Row Level Security) | ✅ Testé automatiquement |
| Gestion des membres (ajout, rôle, désactivation, nouveau mot de passe provisoire) | ✅ |
| Journal d'activité | ✅ |
| Tableau de bord : indicateurs réels (prospects, entreprises, e-mails vérifiés, rendez-vous, clients), prochaines actions, répartition par statut | ✅ — les autres indicateurs arriveront avec leurs modules |
| CRM — Entreprises : liste, recherche, filtres, fiche, détection des doublons | ✅ Testé dans le navigateur |
| CRM — Contacts : tableau + Kanban (glisser-déposer ou « Déplacer vers… »), plusieurs e-mails et téléphones avec source, date et statut de vérification, coordonnée principale, historique des échanges, prochaine action | ✅ Testé dans le navigateur |
| Intégrations : Hunter.io, ContactOut, Brave Search API — clé testée auprès du fournisseur puis chiffrée côté serveur | ✅ Code testé ; appels réels à valider avec vos clés |
| Recherche de contacts : par entreprise, par personne, vérification d'adresse ; résultats fusionnés avec toutes leurs sources ; ajout au CRM en un clic | ✅ |
| Automatisation : recherche par lot depuis Entreprises, complétion automatique depuis Contacts, vérification Hunter sur une fiche | ✅ |
| Modèles d'e-mails (variables, aperçu), Pièces jointes (stockage privé, liens de partage), Agenda (tâches) | ✅ Testé dans le navigateur |
| E-mails : préparation, ouverture dans votre messagerie, confirmation d'envoi inscrite dans l'historique | ✅ — envoi direct Gmail / Microsoft 365 : étape suivante |
| Campagnes : destinataires par filtres, brouillons personnalisés, suivi envoyé / a répondu | ✅ |
| Envoi direct Gmail / Microsoft 365, relances automatiques, import CSV, assistant IA… | ⏳ Étapes suivantes |

Tous les menus sont cliquables et ouvrent un module fonctionnel.

## Mettre à jour la base en ligne (Supabase cloud)

À chaque nouveau module, un fichier est ajouté dans `supabase/migrations/`. Pour la version en ligne, exécutez **dans l'ordre**
chaque nouveau fichier dans Supabase → **SQL Editor** (nouveau snippet → coller le contenu → **Run**). Un fichier déjà exécuté
ne doit pas être relancé.

| Fichier | Contenu |
|---|---|
| `20261209100000_foundations.sql` | Entreprises, profils, membres, journal |
| `20261209120000_explicit_grants.sql` | Droits SQL |
| `20261210090000_crm.sql` | CRM : entreprises, contacts, e-mails, téléphones, historique |
| `20261211090000_prospecting_modules.sql` | Intégrations, recherche, modèles, pièces jointes, agenda, e-mails, campagnes |

## Installer et lancer sur votre ordinateur

### 1. Logiciels nécessaires

- **Node.js 22 (LTS)** : https://nodejs.org → vérifier avec `node -v`
- **Git** : https://git-scm.com → vérifier avec `git --version`
- **VS Code** : https://code.visualstudio.com
- **Docker Desktop** (pour la base de données locale) : https://www.docker.com/products/docker-desktop

### 2. Installer les dépendances

```bash
npm install
```

### 3. Démarrer la base de données Supabase locale

```bash
npx supabase start
```

La commande affiche des clés (`PUBLISHABLE_KEY`, `SECRET_KEY`).

### 4. Créer le fichier de configuration

Copiez `.env.example` en `.env.local`, puis collez-y les clés affichées à l'étape 3.
**Ne publiez jamais `.env.local`** (il est déjà exclu de Git).

### 5. Créer l'entreprise de démonstration et le compte administrateur

```bash
npm run setup
```

Le script affiche l'adresse, l'identifiant et un **mot de passe provisoire aléatoire** (affiché une seule fois).
Pour en générer un nouveau : `npm run setup -- --reset-password`.

### 6. Lancer l'application

```bash
npm run dev
```

Ouvrez http://localhost:3000 et connectez-vous.

En local, les e-mails (ex. « Mot de passe oublié ») ne partent pas réellement : ils sont visibles dans Mailpit sur http://127.0.0.1:54324.

## Commandes utiles

| Commande | Rôle |
|---|---|
| `npm run dev` | Lance l'application en mode développement |
| `npm run build` | Vérifie et compile la version de production |
| `npm test` | Lance les tests automatiques (règles de mot de passe, isolation entre entreprises) |
| `npm run lint` / `npm run typecheck` | Contrôle qualité du code |
| `npx supabase db reset` | ⚠️ Réinitialise la base locale (efface toutes les données) |

## Organisation du code

```
src/
  app/(auth)/          Portail : connexion, mot de passe oublié, changement de mot de passe
  app/(app)/           Application protégée : tableau de bord, paramètres
  app/auth/callback/   Retour des liens reçus par e-mail
  components/          Éléments d'interface (logo, barre latérale, champs…)
  lib/supabase/        Connexions à Supabase (navigateur / serveur / administrateur)
  lib/auth/            Session, rôles, limitation des tentatives
  proxy.ts             Contrôle d'accès exécuté avant chaque page
supabase/migrations/   Structure de la base de données + règles de sécurité (RLS)
scripts/setup.ts       Configuration initiale (entreprise + administrateur)
tests/                 Tests automatiques
```

## Sécurité

- Mots de passe hachés par Supabase Auth ; jamais stockés en clair, jamais écrits dans le code.
- Inscription libre désactivée : seuls les administrateurs créent des comptes.
- Chaque table est protégée par Row Level Security : une entreprise ne peut jamais lire les données d'une autre.
- La clé secrète Supabase n'est utilisée que côté serveur, après vérification des droits.
- Protection CSRF intégrée aux actions serveur Next.js ; redirections limitées aux pages internes.
