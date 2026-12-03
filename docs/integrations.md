# Intégrations Externes — FoundCredit

Toutes les intégrations externes sont exécutées **exclusivement côté backend** (`backend/src/services/`). Le client mobile (`mobile/`) n'appelle jamais directement ces services et ne contient aucun secret.

---

## 1. HALISI Finance API v1.0 (`backend/src/services/halisi.service.ts`)

- **Base URL** : `HALISI_API_BASE_URL` (`https://api.halisi.ai/v1`)
- **Authentification** : en-tête `Ocp-Apim-Subscription-Key: <HALISI_SUBSCRIPTION_KEY>`
- **Endpoints utilisés** :
  - `POST /biometric-enrollment`
  - `POST /biometric-verification`
  - `POST /credit-risk-assessment`
- Voir le détail complet dans [docs/halisi-integration.md](file:///C:/Users/JUST%20Val/Desktop/Hackathon%20Halisi/Version-N-Halisi-Finance-Hack/docs/halisi-integration.md).

---

## 2. Resend — Envoi des OTP par e-mail (`backend/src/services/mail.service.ts`)

- **Endpoint** : `POST https://api.resend.com/emails`
- **Variables attendues** : `RESEND_API_KEY`, `MAIL_FROM`
- **Rôle** : Envoi des codes OTP à 6 chiffres (`REGISTER` et `RECOVER`), valables 10 minutes.
- **Note environnement Sandbox** : Avec `onboarding@resend.dev`, Resend n'autorise l'envoi qu'à l'adresse e-mail du compte Resend tant qu'un domaine personnalisé (ex. `just.dev`) n'est pas vérifié via DNS.

---

## 3. Google Gemini — Assistant budgétaire (`backend/src/controllers/api.controller.ts`)

- **SDK** : `@google/genai` (`gemini-2.5-flash`)
- **Variable attendue** : `GEMINI_API_KEY` (optionnelle)
- **Fallback** : Si `GEMINI_API_KEY` est absente, invalide ou en erreur réseau/API, le backend bascule automatiquement sur un calcul budgétaire local sans bloquer l'application.

---

## 4. Paiements & Partenaires financiers (`backend/src/services/credits.service.ts`)

- Les contrats de crédit (`credits`) et échéances (`repayment_schedules`) sont lus depuis PostgreSQL.
- `POST /api/v1/credits/:id/repayments/:installmentId/pay` exige un en-tête `Idempotency-Key` pour éviter tout double enregistrement.
- **Mode démonstration hackathon** : en l'absence d'API partenaire Mobile Money / banque branchée, les paiements initiés dans l'écran de suivi enregistrent une référence `PAY-...` de démonstration et mettent à jour le solde de test ; `npm --prefix backend run db:seed:demo` permet de créer un contrat de test fictif.
