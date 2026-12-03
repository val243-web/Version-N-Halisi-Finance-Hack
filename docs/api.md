# Spécification API REST `/api/v1` — FoundCredit

Base URL : `/api/v1`  
Documentation interactive (Phase 2+) : `/api/docs` (OpenAPI 3.0 / Swagger)

---

## 1. Format de réponse standardisé

### Succès
```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "2026-12-02T23:00:00.000Z"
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
    "details": []
  }
}
```

---

## 2. Endpoints par module

### Auth (`/api/v1/auth`)
- `POST /auth/register` — Inscription (téléphone, mot de passe, nom complet, e-mail facultatif) + génération OTP.
- `POST /auth/login` — Connexion (téléphone + mot de passe) → access token + refresh token.
- `POST /auth/verify-otp` — Validation du code OTP.
- `POST /auth/refresh` — Rotation du refresh token et émission d'une nouvelle paire de jetons.
- `POST /auth/logout` — Révocation du refresh token actif.
- `POST /auth/recover` — Demande / réinitialisation de compte sécurisée par OTP.

### Utilisateurs (`/api/v1/users`)
- `GET /users/me` — Profil de l'utilisateur authentifié et statut de vérification.
- `PATCH /users/me` — Mise à jour des informations personnelles et préférences (devise par défaut `USD`/`CDF`).

### Identité Halisi (`/api/v1/identity`)
- `POST /identity/verify` — Démarrage d'une session de vérification d'identité auprès de l'adaptateur Halisi.
- `GET /identity/status` — Consultation de l'état réel de vérification (`NOT_STARTED`, `PENDING`, `VERIFIED`, `FAILED`).
- `POST /identity/webhook` — Réception signée des callbacks de statut Halisi (vérification de signature).

### Projets (`/api/v1/projects`)
- `POST /projects` — Création d'un projet (parcours `WITH_EXISTING_CAPITAL` ou `WITHOUT_CAPITAL`).
- `GET /projects` — Liste des projets de l'utilisateur authentifié (hors archivés par défaut).
- `GET /projects/:id` — Détail complet d'un projet, données financières et justificatifs.
- `PATCH /projects/:id` — Mise à jour du projet et des prévisions financières.
- `POST /projects/:id/archive` — Archivage logique (conservation de l'historique).
- `POST /projects/:id/assistant` — Assistant intelligent facultatif pour structurer le dossier (sans modifier ni garantir le financement).

### Demandes de crédit (`/api/v1/credit-requests`)
- `POST /credit-requests` — Création d'un brouillon de demande lié à un projet.
- `GET /credit-requests` — Liste des demandes de l'utilisateur.
- `GET /credit-requests/:id` — Détail et récapitulatif d'une demande.
- `POST /credit-requests/:id/submit` — Validation serveur complète et soumission officielle.

### Évaluation (`/api/v1/credit-requests/:id/evaluate`)
- `POST /credit-requests/:id/evaluate` — Exécution de l'analyse explicable du projet et sauvegarde dans `evaluations` + `evaluation_factors`.
- `GET /credit-requests/:id/evaluations` — Historique des évaluations d'une demande.

### Crédits & Remboursements (`/api/v1/credits`)
- `GET /credits` — Crédits accordés à l'utilisateur.
- `GET /credits/:id` — Détail contractuel (montant accordé, taux/frais partenaire, durée, restant dû).
- `GET /credits/:id/repayments` — Liste des échéances et historique des paiements.
- `POST /credits/:id/repayments/:installmentId/pay` — Initiation d'un paiement avec en-tête obligatoire `Idempotency-Key` (marqué `PAID` uniquement sur confirmation du partenaire).

### Notifications (`/api/v1/notifications`)
- `GET /notifications` — Liste des notifications et rappels.
- `PATCH /notifications/:id/read` — Marquage comme lu.
