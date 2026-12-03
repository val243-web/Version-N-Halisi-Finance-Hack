# Spécification API REST `/api/v1` — FoundCredit

Base URL : `/api/v1` (ex. `http://localhost:4000/api/v1`)  
Healthcheck : `GET /api/v1/health`

---

## 1. Format de réponse standardisé

### Succès
```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "2026-12-03T21:00:00.000Z"
  }
}
```

### Erreur
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Les données fournies sont invalides.",
    "requestId": "...",
    "details": []
  }
}
```

---

## 2. Endpoints implémentés (`backend/src/routes/v1.routes.ts`)

### Santé (`/api/v1/health`)
- `GET /health` — Vérification de disponibilité du service.

### Auth (`/api/v1/auth`)
- `POST /auth/register` — Inscription (nom complet, téléphone RDC `+243`/`0...`, e-mail obligatoire, mot de passe, devise `USD`/`CDF`) + envoi OTP par e-mail (Resend).
- `POST /auth/login` — Connexion (téléphone + mot de passe) → `accessToken` + `refreshToken`.
- `POST /auth/verify-otp` — Validation du code OTP (`REGISTER` / `RECOVER`).
- `POST /auth/resend-otp` — Renvoi d'un code OTP par e-mail (cooldown 60 s).
- `POST /auth/refresh` — Rotation du refresh token et émission d'une nouvelle paire de jetons.
- `POST /auth/logout` — Révocation du refresh token actif.
- `POST /auth/recover/request` — Envoi d'un code OTP de récupération par e-mail.
- `POST /auth/recover/reset` — Réinitialisation du mot de passe via OTP.

### Utilisateurs (`/api/v1/users`)
- `GET /users/me` — Profil de l'utilisateur authentifié et statut biométrique.
- `PATCH /users/me` — Mise à jour du nom, e-mail et devise préférée (`USD`/`CDF`).

### Biométrie HALISI (`/api/v1/biometric`)
- `GET /biometric/status` — Statut d'enrôlement biométrique (`NOT_ENROLLED`, `ENROLLED`, `FAILED`, `DELETED`) et disponibilité de la clé serveur HALISI.
- `POST /biometric/enroll` — Consentement explicite + photo JPEG Base64 → appel serveur `POST /biometric-enrollment` HALISI + stockage chiffré AES-256-GCM de la signature.
- `POST /biometric/verify` — Photo JPEG Base64 → appel serveur `POST /biometric-verification` HALISI → enregistrement de `BiometricVerificationAttempt` (`match === true` requis pour toute demande de crédit).
- `DELETE /biometric` — Suppression immédiate des données biométriques de l'utilisateur.

### Projets (`/api/v1/projects`)
- `POST /projects` — Création d'un projet (`WITH_EXISTING_CAPITAL` ou `WITHOUT_CAPITAL`) et de ses prévisions financières initiales.
- `GET /projects` — Liste des projets actifs (non archivés) de l'utilisateur authentifié.
- `GET /projects/:id` — Détail complet d'un projet, données financières et justificatifs.
- `POST /projects/:id/archive` — Archivage logique (conservation de l'historique).
- `POST /projects/:id/assistant` — Assistant budgétaire pédagogique (Gemini côté serveur avec fallback budgétaire local).

### Demandes de crédit & Évaluation HALISI (`/api/v1/credit-requests`)
- `GET /credit-requests` — Liste des demandes et dernière évaluation HALISI associée.
- `GET /credit-requests/:id` — Détail d'une demande et de son évaluation indicative HALISI.
- `POST /credit-requests/assess` — Vérification biométrique bloquante (`match === true`, non expirée, non réutilisée) + soumission et appel officiel `POST /credit-risk-assessment` (`USD`, `Small Business Growth`, `q001`..`q010`).

### Tableau de bord, Crédits & Notifications
- `GET /dashboard` — Synthèse utilisateur, statut biométrique, projets, demandes, crédits et notifications récentes.
- `GET /credits` — Crédits associés à l'utilisateur et échéanciers.
- `GET /credits/:id/repayments` — Détail contractuel d'un crédit, échéances et historique des paiements.
- `POST /credits/:id/repayments/:installmentId/pay` — Enregistrement d'un paiement d'échéance avec en-tête obligatoire `Idempotency-Key` (mode démo hackathon si aucun partenaire de paiement externe n'est branché).
- `GET /notifications` — Liste des notifications de l'utilisateur.
- `PATCH /notifications/:id/read` — Marquage d'une notification comme lue.
