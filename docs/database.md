# Architecture Base de Données PostgreSQL — FoundCredit

## 1. Principes de modélisation

- **SGBD** : PostgreSQL (provisionné via Cloud SQL en Phase 3).
- **Montants financiers** : Stockés en `NUMERIC(14, 2)` (Decimal) — jamais en `FLOAT` afin d'éviter toute erreur d'arrondi monétaire.
- **Devises explicites** : Chaque montant financier est accompagné d'une colonne `currency` (`'USD' | 'CDF'`). Aucune conversion silencieuse : toute conversion éventuelle référence un taux daté.
- **Immutabilité historique** : Les données financières historiques (`evaluations`, `payment_transactions`, `audit_logs`) ne sont jamais supprimées lors d'un changement de statut.
- **Traçabilité temporelle** : Colonnes `created_at` et `updated_at` sur toutes les entités principales.

---

## 2. Entités relationnelles (14 tables)

| Table | Rôle | Relations clés |
| :--- | :--- | :--- |
| `users` | Comptes entrepreneurs et préférences | `1:N` vers `projects`, `notifications`, `refresh_tokens`, `identity_verifications` |
| `refresh_tokens` | Jetons de rafraîchissement hachés, rotation et révocation | `N:1` → `users.id` |
| `identity_verifications` | Parcours Halisi (`NOT_STARTED`, `PENDING`, `VERIFIED`, `FAILED`), référence externe | `N:1` → `users.id` |
| `projects` | Projets entrepreneuriaux (`WITH_EXISTING_CAPITAL` / `WITHOUT_CAPITAL`) | `N:1` → `users.id` |
| `project_financials` | Coût total, capital disponible, financement recherché, revenus & dépenses prévisionnels | `1:1` (versionné) → `projects.id` |
| `project_documents` | Métadonnées des justificatifs (devis, attestation, photo activité) | `N:1` → `projects.id` |
| `credit_requests` | Demandes de crédit liées à un projet | `N:1` → `projects.id`, `N:1` → `users.id` |
| `evaluations` | Analyse du projet, capacité estimée de remboursement, complétude, synthèse explicable | `N:1` → `credit_requests.id` |
| `evaluation_factors` | Facteurs détaillés de l'évaluation (points positifs, vigilances, données manquantes) | `N:1` → `evaluations.id` |
| `credits` | Crédits effectivement accordés par un partenaire habilité (taux/frais partenaire) | `1:1` → `credit_requests.id`, `N:1` → `users.id` |
| `repayment_schedules` | Échéances mensuelles d'un crédit (numéro, date due, montant dû, statut) | `N:1` → `credits.id` |
| `payment_transactions` | Tentatives et confirmations de paiement (clé d'idempotence, réf. partenaire, statut) | `N:1` → `repayment_schedules.id`, `N:1` → `users.id` |
| `notifications` | Notifications internes et rappels d'échéance | `N:1` → `users.id` |
| `audit_logs` | Journal immuable des opérations sensibles (auth, KYC, soumission, paiement) | `N:1` → `users.id` (nullable) |

---

## 3. Indexation prévue

- `users`: index unique sur `phone` et index unique partiel sur `email` (non nul).
- `refresh_tokens`: index sur `user_id` et index unique sur `token_hash`.
- `projects`: index composite `(user_id, archived_at, created_at)`.
- `credit_requests`: index composite `(user_id, status)` et index sur `project_id`.
- `repayment_schedules`: index composite `(credit_id, due_date, status)`.
- `payment_transactions`: index unique sur `idempotency_key` et index sur `(installment_id, status)`.
- `notifications`: index composite `(user_id, read_at, created_at)`.
- `audit_logs`: index sur `(entity_type, entity_id, created_at)`.
