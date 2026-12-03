# FoundCredit — Prototype Mobile Hackathon Finance HALISI (Bukavu)

> **« Financer les idées. Propulser les entrepreneurs. »**

**FoundCredit** est une application mobile native (**React Native / Expo SDK 52, TypeScript**) accompagnée d'un backend passerelle sécurisé (**Node.js / Express / Prisma / PostgreSQL**). Elle permet aux porteurs de projets en RDC (avec capital partiel ou sans capital de départ) de structurer leur projet, de vérifier leur identité par biométrie faciale via **HALISI Finance API v1.0**, et d'obtenir une évaluation indicative et transparente de leur risque de crédit.

> *Mention importante : les exemples de montants, projets, soldes et échéanciers présentés en démonstration reposent sur des données financières fictives. L'évaluation de crédit HALISI est strictement indicative : elle ne constitue ni une approbation ni un refus de prêt.*

---

## 1. Architecture du dépôt

| Dossier | Rôle | Statut |
|---|---|---|
| `mobile/` | **Livrable principal** — Application mobile native Expo SDK 52, React Native `0.76.9`, React `18.3.1`, Expo Router, TypeScript. Ne contient **aucun secret** et n'appelle jamais `api.halisi.ai` directement. | Actif |
| `backend/` | **API passerelle & métier (port `4000`)** — Express, TypeScript, Prisma ORM, PostgreSQL. Gère l'authentification JWT + OTP par e-mail (Resend), le chiffrement AES-256-GCM des signatures biométriques et les appels vers HALISI avec `Ocp-Apim-Subscription-Key`. | Actif |
| `docs/` | Documentation technique (architecture, API REST, base de données, intégration HALISI v1.0, guide Expo). | Actif |
| `archive/web-mvp/` | Ancien prototype web React/Vite archivé (conservé pour référence historique, non utilisé pour le livrable mobile). | Archivé |

---

## 2. Prérequis

- **Node.js** : `20 LTS` ou `22+` (vérifié sur `v22.23.5`) et `npm`
- **PostgreSQL** : `15+` (local ou managé)
- **Application Expo Go** (compatible **Expo SDK 52**) sur Android / iOS ou émulateur Android Studio

---

## 3. Démarrage pas-à-pas du Backend (`backend/`)

1. **Installer les dépendances et générer le client Prisma** :
   ```bash
   cd backend
   npm ci
   npx prisma generate
   ```
2. **Configurer les variables d'environnement** :
   ```bash
   cp .env.example .env
   ```
   Complétez `backend/.env` selon le tableau ci-dessous (ne jamais commiter `.env`).
3. **Appliquer les migrations PostgreSQL** :
   ```bash
   # PostgreSQL local / TCP 5432 :
   npx prisma migrate dev
   # Ou Neon Serverless (via WebSocket port 443) :
   npm run db:push:neon
   ```
   *(Optionnel en démonstration : `npm run db:seed:demo` pour générer un crédit fictif et son échéancier de test.)*
4. **Lancer le serveur sur le port `4000`** :
   ```bash
   npm run dev
   ```
   Le serveur affiche `http://localhost:4000/api/v1/health` et les URL LAN pour Expo Go (vérifiez `GET http://localhost:4000/api/v1/health`).

---

## 4. Démarrage pas-à-pas du Mobile (`mobile/`)

1. **Installer les dépendances** :
   ```bash
   cd mobile
   npm install
   ```
2. **Configurer l'URL du backend** :
   ```bash
   cp .env.example .env
   ```
   Modifiez `EXPO_PUBLIC_API_URL` dans `mobile/.env` selon votre appareil :
   - Émulateur Android Studio : `http://10.0.2.2:4000/api/v1`
   - Téléphone physique (même Wi-Fi que le PC) : `http://IP_LOCALE_DU_PC:4000/api/v1`
   - Démo distante HTTPS : `https://URL_PUBLIQUE/api/v1`
3. **Lancer Expo** :
   ```bash
   npx expo start
   ```
   Scannez le QR Code avec **Expo Go (SDK 52)**.

---

## 5. Variables d'environnement

### A. Backend (`backend/.env`) — Côté serveur uniquement

| Variable | Obligatoire | Description & Valeur attendue | Où l'obtenir |
|---|---|---|---|
| `DATABASE_URL` | Oui | Chaîne de connexion PostgreSQL (`postgresql://...`) | Votre serveur PostgreSQL local ou hébergeur |
| `PORT` | Non (`4000`) | Port HTTP du serveur Express | Configuration locale |
| `NODE_ENV` | Oui | `development` ou `production` | Configuration locale |
| `CORS_ALLOWED_ORIGINS` | Non | Origines autorisées séparées par virgule | Configuration locale / Expo |
| `JWT_ACCESS_SECRET` | Oui (prod) | Secret HMAC >= 64 caractères pour les JWT d'accès | Générer via `openssl rand -hex 32` |
| `JWT_REFRESH_SECRET` | Oui (prod) | Secret HMAC >= 64 caractères (différent du précédent) | Générer via `openssl rand -hex 32` |
| `BIOMETRIC_ENCRYPTION_KEY` | **Oui (toujours)** | Clé AES-256-GCM **exactement 64 caractères hexadécimaux** | Générer via `openssl rand -hex 32` |
| `HALISI_API_BASE_URL` | Oui | URL officielle HALISI (`https://api.halisi.ai/v1`) | Documentation HALISI Finance API v1.0 |
| `HALISI_SUBSCRIPTION_KEY` | Oui | Clé secrète envoyée dans `Ocp-Apim-Subscription-Key` | **Organisateurs du Hackathon HALISI** |
| `HALISI_TIMEOUT_MS` | Non (`15000`) | Délai d'expiration des appels HALISI en millisecondes | Configuration locale |
| `RESEND_API_KEY` | Oui (prod/OTP) | Clé API Resend pour l'envoi des codes OTP à 6 chiffres par e-mail | Compte **Resend** (`resend.com`) |
| `MAIL_FROM` | Oui (prod/OTP) | Adresse expéditeur vérifiée (`FoundCredit <onboarding@resend.dev>`) | Compte **Resend** |
| `GEMINI_API_KEY` | Non | Clé Gemini (`gemini-2.5-flash`) pour l'assistant budgétaire | Google AI Studio (optionnel, fallback local inclus) |
| `BIOMETRIC_RETENTION_DAYS` | Non (`30`) | Durée de conservation des références biométriques (jours) | Politique de confidentialité |

### B. Mobile (`mobile/.env`) — Aucun secret autorisé

| Variable | Obligatoire | Description |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | Oui | URL publique/locale du backend FoundCredit (`/api/v1`). **Ne jamais ajouter de clé API ou secret avec le préfixe `EXPO_PUBLIC_`.** |

---

## 6. Vérification et tests

```bash
# Backend : typage TypeScript, tests unitaires/mockés HALISI (9 tests), build
npm --prefix backend run lint
npm --prefix backend test
npm --prefix backend run build

# Mobile : alignement Expo SDK 52, typage TypeScript, bundle Metro Android
cd mobile && npx expo install --check && npx expo-doctor
npm --prefix mobile run lint
cd mobile && npx expo export --platform android --output-dir dist-check
```

---

## 7. Checklist avant démonstration (Hackathon Bukavu)

- [ ] `backend/.env` renseigné avec `HALISI_SUBSCRIPTION_KEY`, `RESEND_API_KEY`, `BIOMETRIC_ENCRYPTION_KEY` (64 hex), `JWT_*` (64+ chars) et `DATABASE_URL` PostgreSQL actif.
- [ ] `npx prisma migrate deploy` (ou `npm run db:push:neon` pour Neon WebSocket 443) exécuté sans erreur sur PostgreSQL.
- [ ] `mobile/.env` pointe vers l'IP locale du PC (`http://IP_LOCALE:4000/api/v1`) ou l'URL HTTPS publique si le téléphone et le PC sont sur le même réseau.
- [ ] Vérifier qu'aucun fichier `.env` réel n'est suivi par Git (`git ls-files | grep '\.env$'` vide).
- [ ] Tester le parcours complet sur Expo Go : Inscription (e-mail + téléphone RDC `+243`) -> OTP reçu par e-mail -> Enrôlement facial carré 640x640 -> Création de projet -> Demande de crédit (vérification faciale bloquante -> USD + 10 questions `q001`..`q010`) -> Résultat HALISI avec mention indicative.
