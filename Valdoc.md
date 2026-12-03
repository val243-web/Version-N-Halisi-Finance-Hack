# Valdoc.md — Guide complet de finalisation FoundCredit (Expo React Native, NestJS, PostgreSQL & Prévention des bugs)

Ce document est votre feuille de route technique complète pour passer du **MVP fonctionnel actuel** (Web mobile-first + Express API `/api/v1` + SQLite relationnel) à l'**architecture cible finale** avec **application mobile React Native + Expo (Android & iOS)**, **backend NestJS + PostgreSQL + Prisma** et **intégrations réelles Neotex (Halisi, Paiement partenaire, SMS)**.

---

## 1. Ce qui est déjà prêt et validé dans ce repository

Vous disposez déjà d'un socle métier complet et testé :
- **Contrats TypeScript partagés** : `src/shared/contracts/enums.ts` et `src/shared/contracts/api.ts` (réutilisables directement dans `packages/contracts` d'un monorepo Expo + NestJS).
- **Logique métier complète côté serveur** (`src/server/modules/*`) :
  - `auth` : hashage `scrypt`, JWT access (15 min) + refresh tokens (7 jours) avec rotation et détection de réutilisation, OTP 6 chiffres, récupération de mot de passe.
  - `identity` : adaptateur `HalisiAdapter` + webhook signé HMAC-SHA256.
  - `projects` : deux parcours (`WITH_EXISTING_CAPITAL` / `WITHOUT_CAPITAL`), calcul serveur du financement manquant, assistant budgétaire (`@google/genai` côté serveur uniquement, sans jamais inventer de chiffres ni promettre un crédit).
  - `credit-requests` & `evaluation` : validation des montants côté serveur, analyse financière explicable avec mention non décisionnelle.
  - `credits` & `repayments` : contrats partenaire, échéancier transactionnel, paiements protégés par `Idempotency-Key` et confirmation uniquement via webhook signé.
- **Design system & parcours complets** (`src/client/*`) fidèles à la maquette officielle (`#8B1E3F`, `#FFFFFF`, `#F8F9FA`, `#10B981`, `#F59E0B`, police Poppins).

---

## 2. Ce que vous devez implémenter pour la version finale complète

### Étape A — Application Mobile React Native + Expo (Obligatoire)

Créez le projet mobile dans `apps/mobile` avec **Expo SDK** (compatible Android et iOS) :

```bash
npx create-expo-app@latest apps/mobile --template blank-typescript
cd apps/mobile
npx expo install expo-secure-store expo-camera expo-image-picker expo-font @expo-google-fonts/poppins react-native-safe-area-context react-native-screens react-native-svg
npm install @react-navigation/native @react-navigation/native-stack @react-navigation/bottom-tabs axios @tanstack/react-query react-hook-form @hookform/resolvers zod zustand
```

#### Structure recommandée dans `apps/mobile/src/`
1. **`theme/tokens.ts`** : Reprenez exactement `src/client/theme/tokens.ts` (couleurs, espacements, rayons, poids Poppins `400`, `500`, `700`).
2. **`store/authStore.ts` + `expo-secure-store`** :
   - Stockez l'`accessToken` en **mémoire Zustand** uniquement.
   - Stockez le `refreshToken` dans `SecureStore.setItemAsync('fc_refresh_token', token)` (chiffré via Keychain iOS / Keystore Android). **N'utilisez jamais `AsyncStorage` pour un token.**
3. **`services/apiClient.ts` (Axios + Intercepteur Refresh verrouillé)** :
   - Pointez `baseURL` vers `process.env.EXPO_PUBLIC_API_URL` (jamais `localhost` en dur — voir section 3).
   - Ajoutez un intercepteur sur les erreurs `401` qui utilise une promesse partagée (`refreshPromise`) exactement comme dans `src/client/services/api.ts`.
4. **`navigation/`** :
   - `RootNavigator` : bascule entre `OnboardingStack`, `AuthStack` et `MainTabs` (`Accueil`, `Projets`, `Notifications`, `Profil`) + écrans modaux/stack (`IdentityScreen`, `ProjectWizardScreen`, `CreditRequestScreen`, `EvaluationScreen`, `CreditsScreen`).
5. **Composants natifs clés à porter** :
   - `RepaymentRing` (`src/client/components/ui/Primitives.tsx`) → utilisez `react-native-svg` (`<Svg>`, `<Circle>`).
   - Capture selfie Halisi → utilisez `expo-camera` (`CameraView` avec `facing="front"`) + gestion explicite des permissions.
   - Formulaires progressifs → utilisez `react-hook-form` + `zod` + `KeyboardAvoidingView` + `ScrollView`.

---

### Étape B — Migration Backend vers NestJS + PostgreSQL + Prisma

Si votre cible finale exige NestJS + PostgreSQL :

1. **Initialiser NestJS** dans `apps/api` :
   ```bash
   npx @nestjs/cli new apps/api
   cd apps/api
   npm install @prisma/client zod jsonwebtoken argon2 @nestjs/swagger @nestjs/throttler helmet
   npm install -D prisma @types/jsonwebtoken
   ```
2. **Transposer chaque module déjà écrit** :
   - `src/server/modules/auth/` → `AuthModule`, `AuthController`, `AuthService`, `JwtAuthGuard`
   - `src/server/modules/users/` → `UsersModule`
   - `src/server/modules/identity/` → `IdentityModule` + `HalisiAdapter`
   - `src/server/modules/projects/` → `ProjectsModule` + `AssistantService`
   - `src/server/modules/credit-requests/` → `CreditRequestsModule`
   - `src/server/modules/evaluation/` → `EvaluationModule`
   - `src/server/modules/credits/` → `CreditsModule` + `PartnerPaymentAdapter`
   - `src/server/modules/notifications/` → `NotificationsModule`
3. **Schéma PostgreSQL Prisma (`apps/api/prisma/schema.prisma`)** :
   - Reprenez les 15 tables de `src/server/db/database.ts` et `docs/database.md`.
   - Utilisez **`Decimal @db.Decimal(14, 2)`** pour tous les montants (jamais `Float`).
   - Utilisez `prisma.$transaction(async (tx) => { ... })` pour remplacer `withTransaction(...)` lors des paiements, approbations de crédit et rotations de refresh tokens.
   - Lancez `npx prisma migrate dev --name init` pour versionner les migrations.

---

### Étape C — Branchement des API réelles Neotex (Halisi, Paiement, SMS)

Fichier concerné actuellement : `src/server/modules/integrations/adapters.ts` (ou `apps/api/src/modules/integrations/` sous NestJS).

1. **Halisi Identity (`HalisiAdapter`)** :
   - Renseignez `HALISI_API_BASE_URL`, `HALISI_CLIENT_ID`, `HALISI_CLIENT_SECRET`, `HALISI_WEBHOOK_SECRET` dans les secrets serveur.
   - Vérifiez le format exact d'authentification demandé par Neotex (OAuth2 `client_credentials`, Basic Auth ou API Key header) et ajustez `initiateVerification()`.
   - Configurez l'URL de callback Halisi vers `POST /api/v1/identity/webhook`.
2. **Paiement partenaire (`PartnerPaymentAdapter`)** :
   - Renseignez `PAYMENT_PARTNER_BASE_URL`, `PAYMENT_PARTNER_API_KEY`, `PAYMENT_WEBHOOK_SECRET`.
   - Transmettez systématiquement l'`Idempotency-Key` vers l'API partenaire.
   - Supprimez ou désactivez `sandbox.controller.ts` dès que `NODE_ENV=production` (déjà bloqué par `ensureSandboxAllowed()`).
3. **Passerelle SMS OTP (`SmsAdapter`)** :
   - Renseignez `SMS_PROVIDER_BASE_URL`, `SMS_PROVIDER_API_KEY`.
   - **Important** : en production (`NODE_ENV=production`), `devOtpPreview` n'est jamais renvoyé dans la réponse HTTP (déjà protégé dans `auth.service.ts`).

---

## 3. Prévention des bugs critiques (Android / iOS / Expo / FinTech / Sécurité)

Voici tous les pièges réels que vous rencontrerez lors du développement final, avec leur solution exacte :

### Bug 1 — `Network Error` sur téléphone ou émulateur avec `localhost:3000`
- **Cause** : Sur un émulateur Android, `localhost` désigne l'émulateur lui-même, pas votre PC. Sur un téléphone physique via Expo Go, `localhost` désigne le téléphone.
- **Solution** :
  - Émulateur Android : utilisez `http://10.0.2.2:3000/api/v1`.
  - Simulateur iOS : `http://localhost:3000/api/v1` fonctionne.
  - Téléphone physique (Android/iOS) : utilisez l'IP locale de votre PC sur le même Wi-Fi (`http://192.168.X.X:3000/api/v1`) ou un tunnel HTTPS (`ngrok` / URL Cloud Run).
  - En production : **HTTPS obligatoire** (Android 9+ et iOS ATS bloquent les requêtes HTTP non chiffrées par défaut).

### Bug 2 — `401` en boucle ou révocation brutale de session lors d'appels parallèles
- **Cause** : Au chargement du Dashboard, plusieurs requêtes partent en parallèle (`GET /dashboard`, `GET /projects`, `GET /notifications`). Si l'`accessToken` vient d'expirer et que chaque requête appelle `/auth/refresh` séparément, la 2e requête réutilise l'ancien refresh token déjà révoqué → le serveur détecte une réutilisation et révoque toute la session.
- **Solution** : Conservez impérativement un verrou unique `refreshPromise` dans l'intercepteur Axios (exactement comme implémenté dans `src/client/services/api.ts`).

### Bug 3 — Signature Webhook HMAC rejetée en production (`401 Signature invalide`)
- **Cause** : `express.json()` parse le JSON puis `JSON.stringify(req.body)` peut changer l'ordre des clés ou les espaces par rapport au payload brut envoyé par Halisi/Neotex.
- **Solution** : En Express ou NestJS, capturez le `rawBody` (`Buffer`) avant parsing :
  ```ts
  app.use(express.json({
    limit: '1mb',
    verify: (req: any, _res, buf) => { req.rawBody = buf.toString('utf8'); }
  }));
  ```
  Puis vérifiez la signature HMAC sur `req.rawBody`, pas sur `JSON.stringify(req.body)`.

### Bug 4 — Erreurs d'arrondi financier (`0.1 + 0.2 = 0.30000000000000004`)
- **Cause** : Manipuler des montants USD/CDF en flottants JavaScript ou `FLOAT` SQL.
- **Solution** : Stockez tous les montants en **centimes entiers (`_cents`)** comme dans `src/server/db/database.ts`, ou en `NUMERIC(14, 2)` / `Prisma.Decimal`. Répartissez toujours le reste de division entière sur la première ou dernière échéance (voir `processPartnerDecisionWebhook` dans `credits.service.ts`).

### Bug 5 — Double paiement sur réseau 3G instable
- **Cause** : L'utilisateur appuie deux fois sur « Payer maintenant » ou la réponse HTTP timeout alors que le serveur a bien initié le paiement.
- **Solution** :
  1. Générez l'`Idempotency-Key` (UUID) **au moment où l'utilisateur ouvre l'écran ou clique**, et réutilisez cette même clé en cas de retry réseau.
  2. Désactivez le bouton pendant `isPending`.
  3. Ne passez jamais l'échéance à `PAID` depuis le mobile : attendez le webhook signé du partenaire.

### Bug 6 — `expo-secure-store` échoue sur Android (> 2048 octets)
- **Cause** : Certaines versions Android limitent la taille d'une clé dans `SecureStore`. Si vous y mettez tout le profil utilisateur + tokens, l'écriture échoue silencieusement ou lève une exception.
- **Solution** : Ne stockez dans `SecureStore` **que le `refreshToken`**. Chargez le profil utilisateur via `GET /api/v1/users/me` après reconnexion.

### Bug 7 — Clavier mobile qui cache les boutons « Suivant » / « Soumettre »
- **Cause** : Sur Android et iOS, les formulaires en 3 étapes (`ProjectWizard`, `CreditRequest`) sont recouverts par le clavier virtuel.
- **Solution** : Enveloppez les écrans de formulaire dans :
  ```tsx
  <SafeAreaView style={{ flex: 1 }}>
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView keyboardShouldPersistTaps="handled">
        {/* Champs du formulaire */}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>
  ```

### Bug 8 — Saisie de montants avec virgule (`,`) sur clavier français Android/iOS
- **Cause** : En locale `fr-FR`, le clavier numérique affiche parfois `,` au lieu de `.`, ce qui fait échouer `Number("12,5")` → `NaN`.
- **Solution** : Normalisez toute saisie numérique avant conversion : `Number(rawText.replace(',', '.').trim())`.

### Bug 9 — Permissions Caméra Halisi refusées définitivement sur iOS/Android
- **Cause** : Si l'utilisateur refuse 2 fois la permission caméra sur Android ou 1 fois sur iOS, `requestCameraPermissionsAsync()` ne réaffiche plus la fenêtre système.
- **Solution** : Vérifiez `permission.canAskAgain`. Si `false`, affichez un message clair et un bouton ouvrant les réglages système via `Linking.openSettings()`.

### Bug 10 — Police Poppins absente au démarrage sur Expo
- **Cause** : React Native affiche la police système si les polices ne sont pas chargées avant le rendu.
- **Solution** : Utilisez `useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold })` avec `expo-splash-screen` pour masquer le splash uniquement lorsque `fontsLoaded === true`.

### Bug 11 — Conversion USD ↔ CDF trompeuse
- **Cause** : Multiplier USD par un taux fixe codé en dur.
- **Solution** : Conservez la devise choisie sur chaque projet/crédit (`currency: 'USD' | 'CDF'`). Si vous affichez une équivalence, récupérez un taux daté depuis une source officielle côté serveur et affichez la date et la source du taux à l'utilisateur.

### Bug 12 — Rate limiting bloquant plusieurs utilisateurs derrière un proxy/CGNAT mobile
- **Cause** : En RDC/Afrique centrale, plusieurs abonnés mobiles partagent parfois la même IP publique opérateur (CGNAT). Un `rateLimit` trop strict par IP peut bloquer des utilisateurs légitimes.
- **Solution** : Activez `app.set('trust proxy', 1)` (déjà configuré dans `src/server/app.ts`) et limitez les tentatives critiques (OTP / Login) par combinaison `IP + numéro de téléphone` plutôt que par IP seule en production.

---

## 4. Checklist finale avant mise en production / démo hackathon

- [ ] Configurer `JWT_ACCESS_SECRET` et `JWT_REFRESH_SECRET` (chaînes aléatoires de 64+ caractères) dans les variables d'environnement serveur.
- [ ] Configurer `CORS_ALLOWED_ORIGINS` avec le domaine exact de l'application (jamais `*` en prod).
- [ ] Vérifier `NODE_ENV=production` (désactive automatiquement `devOtpPreview` et `/api/v1/integrations/sandbox/*`).
- [ ] Connecter PostgreSQL avec sauvegardes automatiques et migrations Prisma/SQL versionnées.
- [ ] Renseigner les clés Halisi, Paiement partenaire et SMS Neotex et tester les webhooks avec capture de `rawBody`.
- [ ] Vérifier sur téléphone réel Android (APK/EAS Build) et iOS (TestFlight/Expo Go) que tous les champs, steppers et caméras fonctionnent sans débordement.
