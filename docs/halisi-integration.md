# Intégration officielle HALISI Finance API v1.0

FoundCredit intègre les 3 endpoints officiels de **HALISI Finance API v1.0** exclusivement depuis le backend Node.js (`/backend/src/services/halisi.service.ts`).

---

## 1. Sécurité et architecture passerelle

- **Base URL** : `https://api.halisi.ai/v1` (`HALISI_API_BASE_URL`)
- **En-têtes obligatoires** :
  - `Content-Type: application/json`
  - `Ocp-Apim-Subscription-Key: <HALISI_SUBSCRIPTION_KEY>` (variable serveur uniquement — **jamais** dans `/mobile/`, **jamais** préfixée `EXPO_PUBLIC_`).
- **Chiffrement au repos** : le champ `signature` retourné par `/biometric-enrollment` est chiffré en AES-256-GCM (`BIOMETRIC_ENCRYPTION_KEY`) dans la table PostgreSQL `biometric_references`.
- **Aucune fuite dans les logs** : ni l'image Base64, ni la `signature` biométrique, ni `Ocp-Apim-Subscription-Key` ne sont écrits dans la console ou `audit_logs`.
- **Consentement & rétention** : l'utilisateur valide un consentement explicite avant capture, et une expiration (`BIOMETRIC_RETENTION_DAYS`) ainsi qu'une route `DELETE /api/v1/biometric` permettent la suppression immédiate des données biométriques.

---

## 2. Les 3 endpoints HALISI intégrés

### A. Enrôlement biométrique — `POST /biometric-enrollment`
- Route passerelle FoundCredit : `POST /api/v1/biometric/enroll`
- Contraintes respectées côté mobile (`FaceCaptureModal.tsx`) et validateur backend (`biometric.validator.ts`) :
  - Caméra frontale via `expo-camera`, redimensionnement `640px` et encodage **JPEG** via `expo-image-manipulator`.
  - Base64 standard **sans préfixe** `data:image/jpeg;base64,`.
  - Vérification des magic bytes JPEG (`FF D8 FF`), rejet PNG/HEIC, limite `8 000 000` caractères.
- Réponse HALISI persistée côté backend : `{ status, identifier, signature }`.

### B. Vérification biométrique — `POST /biometric-verification`
- Route passerelle FoundCredit : `POST /api/v1/biometric/verify`
- Le mobile envoie uniquement `{ image }`; le backend déchiffre `signature` et envoie `{ image, identifier, signature }` à HALISI.
- **Règle bloquante fondamentale** :
  - La demande de crédit (`POST /api/v1/credit-requests/assess` et UI mobile) est **strictement bloquée** si `match !== true`.
  - En cas de `match === false` ou HTTP `422` (`face_not_detected`), l'application affiche un message français clair et propose immédiatement la reprise de photo.
  - Aucun score de similarité n'est affiché comme probabilité d'identité.

### C. Évaluation du risque de crédit — `POST /credit-risk-assessment`
- Route passerelle FoundCredit : `POST /api/v1/credit-requests/assess`
- Règles strictes :
  - Produit officiel fixé côté backend : `Small Business Growth`
  - Devise officielle fixée : `USD`
  - Aucun champ `loan_type`, `q011` ou `q012` envoyé
  - Exactement les 10 questions `q001` à `q010` (`HALISI_QUESTIONS`) avec libellés UI français mappés vers les chaînes anglaises exactes attendues par HALISI.
- Résultats affichés avec mention obligatoire :
  > *« Cette évaluation est indicative. Elle ne constitue ni une approbation ni un refus de prêt. »*

---

## 3. Gestion des erreurs & retries

- `400` : message de validation clair en français.
- `401` : erreur d'authentification HALISI (aucun retry).
- `404` : endpoint HALISI introuvable.
- `422` (`face_not_detected`) : demande immédiate de nouvelle capture faciale.
- `429` / `502` / `503` / `504` / timeout : maximum 2 retries exponentiels automatiques côté backend, puis message français utilisateur avec conservation du `requestId`.
