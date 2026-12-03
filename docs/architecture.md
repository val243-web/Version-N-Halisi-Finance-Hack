# Architecture Technique — FoundCredit

## 1. Vue d'ensemble

FoundCredit repose sur une architecture découplée en deux applications principales :
- **`backend/`** : API REST indépendante Node.js + Express + TypeScript + Prisma ORM + PostgreSQL (Neon Serverless via WebSocket ou PostgreSQL standard), écoutant sur le port `4000` (`/api/v1`).
- **`mobile/`** : Application mobile native React Native + Expo SDK 52 + Expo Router + TypeScript, qui communique uniquement avec le backend FoundCredit (aucun secret embarqué côté mobile).
- **`archive/web-mvp/`** : Ancien prototype web React/Vite archivé (non utilisé).

### Couches du Backend (`backend/src/`)

1. **Configuration & Sécurité (`config/env.ts`, `utils/crypto.ts`, `utils/errors.ts`, `middlewares/`)**
   - Validation stricte des variables d'environnement au démarrage (`PORT`, `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `BIOMETRIC_ENCRYPTION_KEY`, etc.).
   - `helmet`, `cors` configurable, `express-rate-limit` sur `/auth/*`, `requireAuth` (JWT Bearer), `parseBody` (Zod) et enveloppe JSON uniforme `{ success, data | error, meta }`.
2. **Accès aux données (`repositories/prisma.ts`, `prisma/schema.prisma`)**
   - Client Prisma partagé avec détection automatique des URLs `.neon.tech` pour utiliser `@prisma/adapter-neon` + `ws` (WebSocket port `443`).
   - Script de migration/vérification Neon : `npm run db:push:neon` (`src/scripts/applyNeonSchema.ts`).
3. **Services métier & passerelles (`services/`)**
   - `auth.service.ts` : inscription, connexion, OTP par e-mail, rotation/révocation des refresh tokens, récupération de compte.
   - `mail.service.ts` : envoi d'OTP à 6 chiffres via l'API Resend (`https://api.resend.com/emails`).
   - `halisi.service.ts` : adaptateur officiel HALISI Finance API v1.0 (`Ocp-Apim-Subscription-Key` serveur uniquement, retries `429`/`5xx`, normalisation des réponses).
   - `biometric.service.ts` : enrôlement facial, chiffrement AES-256-GCM des signatures biométriques, vérification faciale et journalisation `audit_logs`.
   - `projects.service.ts` : création, consultation et archivage des projets (`WITH_EXISTING_CAPITAL` / `WITHOUT_CAPITAL`).
   - `credit.service.ts` : soumission et évaluation HALISI (`Small Business Growth`, `USD`, `q001..q010`) bloquée tant que la vérification biométrique n'est pas validée (`match === true`).
   - `credits.service.ts` : suivi des crédits accordés, échéanciers, paiements idempotents (`Idempotency-Key`) et notifications.
4. **Contrôleurs & Routes (`controllers/api.controller.ts`, `routes/v1.routes.ts`)**
   - Délégation stricte aux validateurs Zod et aux services métier, plus assistant budgétaire pédagogique (`@google/genai` avec fallback local).

---

## 2. Sécurité & Gouvernance des données

- **Mots de passe** : Hashage côté serveur avec `scrypt` (sel aléatoire par utilisateur, comparaison à temps constant via `crypto.timingSafeEqual`).
- **Sessions JWT** : Access Token court terme (`15m`, stocké en mémoire Zustand côté mobile) + Refresh Token (`7d`, stocké dans `Expo SecureStore` côté mobile et haché SHA-256 dans `refresh_tokens` côté serveur) avec rotation et révocation en cas de réutilisation.
- **Biométrie** : Signatures HALISI chiffrées au repos en `AES-256-GCM` (`BIOMETRIC_ENCRYPTION_KEY`, 64 caractères hexadécimaux), politique de rétention (`BIOMETRIC_RETENTION_DAYS`) et suppression immédiate via `DELETE /api/v1/biometric`.
- **Encadrement de l'IA** : L'assistant budgétaire Gemini (`gemini-2.5-flash`) aide à structurer le budget du projet avec repli automatique sur un résumé local en cas d'indisponibilité, sans jamais émettre de décision de crédit.
