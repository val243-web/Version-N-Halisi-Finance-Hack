# FoundCredit

> **« Financer les idées. Propulser les entrepreneurs. »**

FoundCredit est une plateforme de microfinancement entrepreneurial conçue pour accompagner les porteurs de projets (avec capital initial insuffisant ou sans capital de départ) dans la structuration de leur projet, l'évaluation transparente de leur capacité de remboursement et la mise en relation avec les mécanismes de financement habilités.

---

## État de l'application implémentée

L'application complète fonctionne de bout en bout sur le port `3000` avec :
- **Frontend React + TypeScript + Tailwind CSS v4** (Design System FoundCredit `#8B1E3F`, `#FFFFFF`, `#F8F9FA`, `#10B981`, `#F59E0B`, typographie Poppins) : Onboarding, Inscription/Connexion/OTP/Récupération, Vérification Halisi, Dashboard, Projets (2 parcours en 3 étapes), Assistant de présentation, Demande de crédit (3 étapes), Évaluation explicable, Crédits & Remboursements avec anneau de progression, Notifications et Profil (USD/CDF).
- **Backend modulaire Express `/api/v1` + Swagger `/api/docs`** : `auth`, `users`, `identity`, `projects`, `credit-requests`, `evaluation`, `credits`, `notifications`, `dashboard`, `integrations`.
- **Base de données relationnelle SQLite (`data/foundcredit.db`)** : 15 tables relationnelles avec clés étrangères, transactions atomiques, montants en unités entières (`_cents`) et journal d'audit immuable (`audit_logs`).
- **Tests automatisés (`npm test`)** : Suite de tests d'intégration API couvrant l'authentification, la rotation JWT, les webhooks signés Halisi/Partenaire, les contrôles d'accès et l'idempotence des paiements.

---

## Commandes utiles

```bash
npm run dev      # Lance le serveur API + frontend Vite sur http://localhost:3000
npm run lint     # Vérifie le typage TypeScript (tsc --noEmit)
npm test         # Exécute la suite de tests API de bout en bout
npm run build    # Compile le frontend pour la production
```

Swagger UI (documentation interactive de l'API) : `http://localhost:3000/api/docs`

---

## Documentation disponible

- [`Valdoc.md`](./Valdoc.md) — **Guide complet d'implémentation finale (React Native + Expo, NestJS, PostgreSQL/Prisma, Neotex et prévention de chaque bug)**
- [`docs/mobile-expo.md`](./docs/mobile-expo.md) — **Application mobile React Native Expo (`mobile/`) & Backend PostgreSQL/HALISI (`backend/`)**
- [`docs/halisi-integration.md`](./docs/halisi-integration.md) — **Intégration officielle HALISI Finance API v1.0**
- [`docs/architecture.md`](./docs/architecture.md) — Architecture technique et sécurité
- [`docs/database.md`](./docs/database.md) — Modèle relationnel à 14+ tables
- [`docs/api.md`](./docs/api.md) — Référence API REST `/api/v1`
- [`docs/integrations.md`](./docs/integrations.md) — Contrats des adaptateurs externes Neotex / Halisi

