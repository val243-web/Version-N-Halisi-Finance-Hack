# Architecture Base de Données PostgreSQL — FoundCredit

## 1. Principes de modélisation

- **SGBD** : PostgreSQL (`prisma/schema.prisma`), compatible PostgreSQL local/managé et **Neon Serverless** (via `@prisma/adapter-neon` / WebSocket port `443`).
- **Montants financiers** : Stockés en `NUMERIC(14, 2)` (`Decimal`) — jamais en `FLOAT` afin d'éviter toute erreur d'arrondi monétaire.
- **Devises explicites** : Les entités financières portent une colonne `currency` (`USD` | `CDF`). L'évaluation HALISI utilise strictement `USD`.
- **Immutabilité historique** : Les évaluations (`halisi_risk_assessments`), transactions (`payment_transactions`) et journaux (`audit_logs`) sont conservés pour traçabilité.
- **Traçabilité temporelle** : Colonnes `created_at` (et `updated_at` sur les entités mutables).

---

## 2. Entités relationnelles (15 tables)

| Table | Rôle | Relations clés |
| :--- | :--- | :--- |
| `users` | Comptes entrepreneurs, devise préférée et consentement biométrique | `1:1` → `biometric_references`, `1:N` → `projects`, `credits`, `notifications` |
| `otp_codes` | Codes OTP à 6 chiffres hachés (`REGISTER`, `RECOVER`), tentatives et expiration | `N:1` → `users.id` |
| `refresh_tokens` | Jetons de rafraîchissement hachés, rotation et révocation | `N:1` → `users.id` |
| `biometric_references` | Identifiant HALISI et signature chiffrée AES-256-GCM, rétention | `1:1` → `users.id` |
| `biometric_verification_attempts` | Historique des vérifications faciales (`matched`, `consumed_for_request_id`, `expires_at`) | `N:1` → `users.id` |
| `projects` | Projets entrepreneuriaux (`WITH_EXISTING_CAPITAL` / `WITHOUT_CAPITAL`) | `N:1` → `users.id` |
| `project_financials` | Coût total, capital disponible, financement recherché, revenus & dépenses prévisionnels | `N:1` → `projects.id` |
| `project_documents` | Métadonnées des justificatifs liés à un projet | `N:1` → `projects.id` |
| `credit_requests` | Demandes de crédit liées à un projet et à une vérification biométrique valide | `N:1` → `projects.id`, `N:1` → `users.id` |
| `halisi_risk_assessments` | Résultats HALISI (`risk_level`, `final_risk_level`, `final_interest_rate`, `advisory_json`, `request_id`) | `N:1` → `credit_requests.id` |
| `credits` | Crédits accordés par un partenaire habilité (taux, frais, solde restant) | `1:1` → `credit_requests.id`, `N:1` → `users.id` |
| `repayment_schedules` | Échéances mensuelles d'un crédit (numéro, date due, montant dû/payé, statut) | `N:1` → `credits.id` |
| `payment_transactions` | Tentatives et confirmations de paiement (clé d'idempotence, réf. partenaire, statut) | `N:1` → `repayment_schedules.id`, `N:1` → `users.id` |
| `notifications` | Notifications internes et rappels d'échéance | `N:1` → `users.id` |
| `audit_logs` | Journal des opérations sensibles (biométrie, actions critiques) | `N:1` → `users.id` (nullable) |

---

## 3. Commandes de schéma & seed

- **PostgreSQL standard (TCP 5432)** : `npm --prefix backend run prisma:migrate` ou `prisma:deploy`.
- **Neon Serverless (WebSocket 443)** : `npm --prefix backend run db:push:neon` (applique les migrations SQL et enregistre `_prisma_migrations`).
- **Données de démo (optionnel)** : `npm --prefix backend run db:seed:demo` pour générer un crédit fictif de démonstration et son échéancier.
