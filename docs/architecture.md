# Architecture Technique — FoundCredit

## 1. Vue d'ensemble

FoundCredit est structuré selon une architecture modulaire en couches inspirée de la Clean Architecture et de NestJS, adaptée pour s'exécuter de façon unifiée sur Node.js (Express + Vite en développement sur le port `3000`, build statique + API Node en production).

### Couches principales

1. **Contrats partagés (`src/shared/contracts/`)**
   - Enums métier (`Currency`, `ProjectPathway`, `CreditRequestStatus`, `IdentityVerificationStatus`, etc.).
   - Interfaces de DTO et enveloppes de réponse API standardisées (`ApiResponse<T>`, `ApiErrorResponse`).
   - Zéro dépendance runtime côté client/serveur.

2. **Backend modulaire (`src/server/`)**
   - Point d'entrée : `server.ts` (Express, sécurité HTTP, CORS strict, rate limiting, Swagger `/api/docs`, montage `/api/v1`, Vite middleware en dev).
   - Modules métier indépendants :
     - `auth` : inscription, connexion, OTP, refresh token avec rotation/révocation, récupération.
     - `users` : profil entrepreneur, préférences (devise d'affichage USD/CDF).
     - `identity` : workflow de vérification Halisi et suivi des statuts.
     - `projects` : deux parcours de création (capital existant insuffisant / démarrage sans capital), données financières et justificatifs.
     - `credit-requests` : constitution, validation serveur et soumission des demandes.
     - `evaluation` : moteur d'analyse financière déterministe et explicable + explications IA facultatives (Gemini côté serveur).
     - `credits` : contrats de crédit effectivement approuvés et conditions partenaire.
     - `repayments` : échéanciers, tentatives de paiement idempotentes, confirmation par webhook/partenaire.
     - `notifications` : alertes internes et rappels d'échéances.
     - `integrations` : adaptateurs externes (`HalisiAdapter`, `PaymentAdapter`, `SmsAdapter`).
   - Séparation stricte par module : `*.controller.ts`, `*.service.ts`, `*.dto.ts`, `guards/`, `adapters/`, `*.test.ts`.
   - **Règle d'or** : aucune logique métier ni requête SQL directe dans les controllers.

3. **Frontend mobile-first (`src/client/` / `src/`)**
   - Design system centralisé fidèle à la maquette officielle FoundCredit (`#8B1E3F`, `#FFFFFF`, `#F8F9FA`, `#10B981`, `#F59E0B`, typographie Poppins 400/500/700, pas de dégradés).
   - Ergonomie tactile mobile (zones d'atteinte du pouce, cibles >= 44px, barre de navigation inférieure à 4 onglets) et mise en page desktop multi-colonnes fluide sur grands écrans.
   - Gestion d'état serveur via TanStack Query et formulaires progressifs validés par React Hook Form + Zod.

---

## 2. Sécurité & Gouvernance des données

- **Mots de passe** : Hashage côté serveur avec `scrypt` (sel aléatoire par utilisateur, comparaison à temps constant via `crypto.timingSafeEqual`).
- **Sessions JWT** : Access Token court terme (en mémoire côté client, jamais dans `localStorage` pour les sessions custom) + Refresh Token avec hachage en base (`refresh_tokens`), rotation à chaque renouvellement et révocation immédiate à la déconnexion.
- **Autorisation** : Contrôle systématique de propriété (`userId`) sur chaque ressource protégée (`projects`, `credit-requests`, `credits`, `notifications`).
- **Intégrité financière** :
  - Recalcul côté serveur de tous les montants (`requestedAmount`, `financingGap`, totaux de remboursement) — les montants du frontend ne sont jamais crus aveuglément.
  - Transactions PostgreSQL ACID pour la création d'un crédit, la génération d'échéancier et l'enregistrement d'un paiement.
  - Clé d'idempotence (`Idempotency-Key`) sur les initiations de paiement.
  - Journalisation immuable dans `audit_logs`.
- **Encadrement de l'IA** :
  - L'IA (via `@google/genai` côté serveur uniquement) aide à formuler des conseils budgétaires et expliquer les facteurs de risque.
  - L'IA n'invente jamais de revenus, ne modifie pas les chiffres financiers et n'émet jamais de décision officielle d'octroi de crédit.
