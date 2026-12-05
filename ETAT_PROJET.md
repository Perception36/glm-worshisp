# GLM Worship — état du projet

Document de passation destiné à donner à un autre assistant de code le contexte du projet avant toute modification.

## En bref

GLM Worship est une application mobile Expo / React Native pour organiser un ministère de louange. Elle couvre la bibliothèque de chants, les programmes de culte, les activités et présences, les objectifs mensuels, les groupes, les rapports et le suivi financier. L'interface est en français et les données en ligne sont gérées avec Supabase.

Le dépôt contient déjà de nombreux écrans et services métier. Cela ne garantit pas que chaque parcours soit validé de bout en bout : l'application dépend de tables, de fonctions RPC et d'un bucket configurés côté Supabase, et la configuration serveur n'est pas documentée ici.

## Technologies et organisation

- Expo SDK `~58.0.26`, React Native `0.88.1`, React `19.3.0`, TypeScript `~6.0.3`.
- Navigation par fichiers avec Expo Router. Les écrans sont dans `app/` (et non `src/app/`).
- Backend et authentification : `@supabase/supabase-js`.
- État de session et états légers : Zustand.
- Cache de lecture hors ligne : `expo-sqlite/kv-store`; session sécurisée sur mobile via `expo-secure-store`.
- Audio : `expo-audio`; sélection de documents, partage et export PDF : modules Expo correspondants.
- Thème sombre/clair adaptatif défini dans `src/constants/theme.ts`.
- Configuration Expo/EAS dans `app.json` et `eas.json`; identifiant Android : `com.glm.worship`.

Le code applicatif est principalement réparti entre `app/` (écrans), `src/lib/` (accès aux données et logique métier), `src/components/`, `src/stores/` et `src/constants/`.

## Parcours et fonctionnalités présents dans le code

### Navigation principale

Les onglets authentifiés sont définis dans `app/(tabs)/_layout.tsx` :

- **Accueil** : `app/(tabs)/index.tsx`
- **Bibliothèque** : `app/(tabs)/library.tsx`
- **Compilations** : `app/(tabs)/compilations.tsx`
- **Activités** : `app/(tabs)/activities.tsx`
- **Mon espace** : `app/(tabs)/profile.tsx`

Les layouts redirigent vers la connexion si l'utilisateur n'est pas authentifié, et vers l'accueil si une session existe déjà.

### Connexion et comptes

- Connexion, inscription sur invitation et récupération de mot de passe/code : `app/(auth)/`.
- Changement de mot de passe : `app/change-password.tsx`.
- Rôles présents dans le modèle de profil : `leader` et `minister`; la gestion de bibliothèque peut également être autorisée par `can_manage_library`.
- Logique de session et de profil : `src/stores/sessionStore.ts`.

### Chants et programmes musicaux

- Bibliothèque, détail, ajout, modification et propositions de chants : `app/(tabs)/library.tsx`, `app/song/`.
- Recherche de doublons, catégories, rythmes, validation/rejet et gestion audio : `src/lib/songs.ts`.
- Composants audio/enregistrement : `src/components/AudioPlayer.tsx`, `src/components/VoiceRecorder.tsx`.
- Création, modification, partage et évaluation des compilations : `app/compilation/`, `src/lib/compilations.ts`, `src/lib/ratings.ts`.

### Activités, objectifs et rapports

- Activités, présences et points : `app/(tabs)/activities.tsx`, `app/activity/`, `src/lib/activities.ts`.
- Plans/objectifs mensuels, progression, revendications (« claims »), classements et historique : `app/plan.tsx`, `app/plan-progress.tsx`, `app/claim.tsx`, `app/claims.tsx`, `app/scores.tsx`, `src/lib/plans.ts`.
- Rapports personnels, états des rapports et synthèse mensuelle/export : `app/my-report.tsx`, `app/report.tsx`, `app/summary.tsx`, `src/lib/reports.ts`, `src/lib/summary.ts`, `src/lib/pdf.ts`.

### Groupes et finances

- Groupes, objectifs de groupe et réalisations : `app/groups.tsx`, `app/group.tsx`, `src/lib/groups.ts`.
- Finances personnelles et administration : `app/finance.tsx`, `app/finance-admin.tsx`, `src/lib/finance.ts`.
- Collectes/levées : `app/levies.tsx`, `app/levy.tsx`, avec opérations de données dans `src/lib/finance.ts`.
- Membres, invitations, codes de réinitialisation et statut : `app/members.tsx`, `src/lib/members.ts`.
- Paramétrage des catégories et rythmes : `app/choices.tsx`, `src/lib/choices.ts`.

## Backend et hors ligne

- `src/lib/supabase.ts` lit `EXPO_PUBLIC_SUPABASE_URL` et `EXPO_PUBLIC_SUPABASE_ANON_KEY`; l'application échoue au démarrage si l'une manque.
- La session Supabase est persistée dans SecureStore sur mobile (avec découpage en morceaux) et dans `localStorage` sur le web.
- Les services métier s'appuient sur des tables Supabase et de nombreuses fonctions RPC nommées (par exemple `leader_save_activity`, `get_month_report`, `submit_song`, `finance_overview`). Les schémas SQL correspondants ne sont pas présents dans les fichiers de migration repérés dans ce dépôt : vérifier le projet Supabase associé avant de modifier les contrats de données.
- `src/lib/offline.ts` met en cache des lectures et réutilise la dernière copie sur erreur réseau. Les écritures restent en ligne; le cache local est vidé à la déconnexion. `OfflineBanner` informe l'utilisateur de données potentiellement périmées.
- Le bucket Supabase des fichiers audio est aussi requis pour les fonctions audio; la limite déclarée par le code est de 30 Mo.

## Configuration et commandes

1. Installer les dépendances avec `npm install` (un `package-lock.json` est présent).
2. Créer/configurer un `.env` local avec les deux variables publiques Supabase ci-dessus. Ne jamais copier de clé secrète dans le code ou dans un fichier de passation.
3. Démarrer : `npm run start` ou `npx expo start`.
4. Lint : `npm run lint` (équivalent au script Expo lint).
5. Vérification TypeScript : `npx tsc --noEmit`.

Le script `package.json` ne définit pas de commande de test. Vérifier la disponibilité et la configuration du backend avant de conclure qu'un parcours métier fonctionne de bout en bout. Comme le projet utilise Expo SDK 58, consulter les docs Expo versionnées adaptées avant tout changement d'API Expo/React Native.

## État de travail et précautions immédiates

- Le `README.md` actuel est encore le README générique créé par Expo; il ne décrit pas l'application.
- Au moment de cette passation, `git status` signale une modification locale de `app/levy.tsx`. L'inspection du diff montre que son contenu suivi a été supprimé intégralement dans le worktree (le fichier est vide), alors qu'il contenait l'écran de détail et de validation des collectes. **Ne pas restaurer, écraser ou inclure cette suppression dans un commit sans confirmer l'intention de l'utilisateur.** Préserver cette modification pendant les autres travaux.
- Aucun fichier de migration n'a été trouvé dans `src/supabase/migrations/`; les migrations et la configuration Supabase doivent être recherchées dans le dépôt ou le projet backend approprié avant toute évolution de schéma.
- Aucune suite de tests automatisés n'est déclarée dans `package.json`.

## Consignes pour la suite

Avant de modifier une fonctionnalité, lire l'écran concerné et le service correspondant dans `src/lib/`, puis vérifier les fonctions RPC et les droits attendus côté Supabase. Garder les changements ciblés, préserver le worktree existant, et exécuter au minimum le lint et le contrôle TypeScript pour les changements de code.
