# Intégrations Externes Neotex & Partenaires — FoundCredit

## 1. Principe d'isolation (Pattern Adapter)

Les services Neotex sont traités comme des dépendances externes strictement découplées de la logique métier FoundCredit :

```text
[Service Métier FoundCredit]
          │
          ▼ (Interface contrat interne)
[IdentityProvider]              [PaymentProvider]              [SmsProvider]
          │                             │                            │
          ▼                             ▼                            ▼
  [HalisiAdapter]               [PaymentAdapter]               [SmsAdapter]
          │                             │                            │
          ▼                             ▼                            ▼
[API Neotex Halisi]            [API Paiement Partenaire]     [API SMS Neotex]
```

**Règles strictes :**
- Aucun appel HTTP direct aux API externes depuis les controllers ou services métier.
- Aucune donnée personnelle envoyée sans consentement ni vérification de signature sur les webhooks entrants.
- **Aucune simulation trompeuse** : si les identifiants ou endpoints Neotex réels ne sont pas configurés dans l'environnement (`HALISI_API_BASE_URL`, `PAYMENT_PARTNER_BASE_URL`), l'adaptateur retourne explicitement un état `PROVIDER_NOT_CONFIGURED` / `PENDING` et ne marque jamais une identité comme vérifiée ou un paiement comme réussi sans confirmation réelle du fournisseur.

---

## 2. Adaptateur Halisi (`IdentityProvider` → `HalisiAdapter`)

- **Variables attendues** : `HALISI_API_BASE_URL`, `HALISI_CLIENT_ID`, `HALISI_CLIENT_SECRET`, `HALISI_WEBHOOK_SECRET`.
- **Méthodes du contrat** :
  - `initiateVerification(input: { userId, fullName, phone, selfieProvided })` → retourne `{ referenceId, status, providerConfigured, instructions }`.
  - `getVerificationStatus(referenceId: string)` → interroge le statut réel auprès de Halisi.
  - `verifyWebhookSignature(payload: string, signature: string)` → valide HMAC-SHA256 avant toute mise à jour en base.
- **Statut actuel** : Interface et adaptateur prêts à être branchés dès réception de la documentation et des identifiants API Neotex Halisi.

---

## 3. Adaptateur Paiement (`PaymentProvider` → `PaymentAdapter`)

- **Variables attendues** : `PAYMENT_PARTNER_BASE_URL`, `PAYMENT_PARTNER_API_KEY`, `PAYMENT_WEBHOOK_SECRET`.
- **Méthodes du contrat** :
  - `initiateRepayment(input: { transactionId, idempotencyKey, amount, currency, phone })` → initie l'ordre de paiement côté partenaire.
  - `verifyPaymentCallback(payload: string, signature: string)` → confirme de façon cryptographique qu'un paiement est effectivement réglé avant de passer l'échéance à `PAID`.
- **Idempotence** : Chaque requête utilise une clé unique persistée dans `payment_transactions.idempotency_key` pour empêcher tout double débit.

---

## 4. Adaptateur SMS OTP (`SmsProvider` → `SmsAdapter`)

- **Variables attendues** : `SMS_PROVIDER_BASE_URL`, `SMS_PROVIDER_API_KEY`.
- En environnement de développement sans passerelle SMS active, les codes OTP sont journalisés de façon sécurisée côté serveur uniquement pour les tests, avec indication claire dans la réponse de développement que la passerelle SMS externe n'est pas encore connectée.
