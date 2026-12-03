# Architecture Mobile React Native (Expo) & Backend PostgreSQL

Cette documentation décrit la migration complète de FoundCredit vers l'application native **React Native + Expo (`mobile/`)** connectée au backend indépendant **Node.js + Express + Prisma PostgreSQL (`backend/`)**.

---

## 1. Structure du dépôt

- `backend/` : API REST indépendante `/api/v1`, Prisma ORM (PostgreSQL), passerelle sécurisée HALISI Finance API v1.0, JWT + rotation Refresh Token, OTP par e-mail via Resend, chiffrement AES-256-GCM.
- `mobile/` : Application mobile native React Native + Expo SDK 52 + Expo Router (Android & iOS), React Hook Form + Zod, Zustand + Expo SecureStore, TanStack Query, Expo Camera + ImageManipulator (crop carré 640x640 JPEG).
- `archive/web-mvp/` : Ancien prototype web React/Vite archivé.

---

## 2. Démarrage du Backend (`/backend`)

1. Copier les variables d'environnement :
   ```bash
   cp backend/.env.example backend/.env
   ```
2. Renseigner dans `backend/.env` :
   - `DATABASE_URL` (PostgreSQL, ex. `postgresql://postgres:postgres@localhost:5432/foundcredit?schema=public`)
   - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (chaînes aléatoires >= 64 caractères)
   - `BIOMETRIC_ENCRYPTION_KEY` (clé 32 octets / exactement 64 caractères hexadécimaux)
   - `HALISI_SUBSCRIPTION_KEY` (clé officielle `Ocp-Apim-Subscription-Key` fournie par les organisateurs)
   - `RESEND_API_KEY` et `MAIL_FROM` (envoi des OTP 6 chiffres par e-mail)
   - `GEMINI_API_KEY` (optionnel pour l'assistant budgétaire pédagogique `gemini-2.5-flash`)
3. Installer, générer Prisma, migrer et lancer :
   ```bash
   npm --prefix backend ci
   npm --prefix backend run prisma:generate
   npm --prefix backend run prisma:migrate
   npm --prefix backend run dev
   ```
4. Tests et vérification TypeScript du backend :
   ```bash
   npm --prefix backend run lint
   npm --prefix backend test
   npm --prefix backend run build
   ```

---

## 3. Démarrage de l'Application Mobile (`/mobile`)

1. Copier `.env.example` :
   ```bash
   cp mobile/.env.example mobile/.env
   ```
2. Configurer `EXPO_PUBLIC_API_URL` dans `mobile/.env` :
   - Émulateur Android Studio : `http://10.0.2.2:4000/api/v1`
   - Téléphone physique (Expo Go sur même Wi-Fi) : `http://IP_LOCALE_DU_PC:4000/api/v1`
   - Démo distante HTTPS : `https://URL_PUBLIQUE/api/v1`
   - **Important** : ne placez jamais de clé secrète (`HALISI_SUBSCRIPTION_KEY`, `RESEND_API_KEY`, `GEMINI_API_KEY`, JWT) dans `mobile/.env`.
3. Installer et vérifier le typage / compatibilité Expo SDK 52 :
   ```bash
   npm --prefix mobile install
   npm --prefix mobile run lint
   ```
4. Lancer Expo :
   ```bash
   npm --prefix mobile start
   ```

---

## 4. Cartographie des écrans migrés (`mobile/app/`)

| Écran | Fichier Expo Router | Fonctionnalité clé |
|---|---|---|
| Entrée | `app/index.tsx` | Redirection session SecureStore (`/(tabs)` ou `/(onboarding)`) |
| Onboarding | `app/(onboarding)/index.tsx` | 3 diapositives FoundCredit & slogan officiel |
| Connexion | `app/(auth)/login.tsx` | Téléphone + mot de passe (RHF + Zod) |
| Inscription | `app/(auth)/register.tsx` | Création de compte + choix USD / CDF |
| OTP & Récupération | `app/(auth)/otp.tsx`, `recover.tsx` | Validation téléphone & réinitialisation |
| Accueil | `app/(tabs)/index.tsx` | Solde, alerte biométrique, 4 actions rapides, projets, demandes |
| Projets | `app/(tabs)/projects.tsx` | Liste des projets (`FlatList`) |
| Notifications | `app/(tabs)/notifications.tsx` | Centre d'alertes avec lecture |
| Profil | `app/(tabs)/profile.tsx` | Édition profil, suppression biométrique, déconnexion |
| Identité HALISI | `app/identity/enrollment.tsx` | Consentement + caméra JPEG Base64 + `POST /biometric-enrollment` |
| Créer projet | `app/projects/create.tsx` | Wizard 3 étapes, 2 parcours (avec/sans capital) |
| Détail projet | `app/projects/[id].tsx` | Budget, assistant pédagogique, archivage |
| Demande crédit | `app/credit-requests/new.tsx` | Capture faciale bloquante (`match === true`) + USD + 10 questions `q001..q010` |
| Évaluation HALISI | `app/evaluation/[id].tsx` | `riskLevel`, `final_risk_level`, taux indicatif, `advisory`, mention légale |
| Crédits & Paiements | `app/credits/index.tsx` | Anneau SVG `RepaymentRing`, échéances, paiement idempotent |
