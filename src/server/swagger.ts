export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'FoundCredit API v1',
    version: '1.0.0',
    description:
      'API REST de microfinancement entrepreneurial FoundCredit — « Financer les idées. Propulser les entrepreneurs. »',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: "État de santé de l'API",
        responses: { '200': { description: 'Serveur opérationnel' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Inscription entrepreneur et émission OTP',
        responses: { '201': { description: 'Compte créé' } },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Connexion par téléphone et mot de passe',
        responses: { '200': { description: 'Jetons émis' } },
      },
    },
    '/auth/verify-otp': {
      post: {
        summary: 'Vérification du code OTP',
        responses: { '200': { description: 'Téléphone vérifié' } },
      },
    },
    '/auth/refresh': {
      post: {
        summary: 'Rotation sécurisée du refresh token',
        responses: { '200': { description: 'Nouvelle paire de jetons' } },
      },
    },
    '/users/me': {
      get: {
        security: [{ bearerAuth: [] }],
        summary: 'Profil utilisateur authentifié',
        responses: { '200': { description: 'Profil récupéré' } },
      },
      patch: {
        security: [{ bearerAuth: [] }],
        summary: 'Mise à jour du profil',
        responses: { '200': { description: 'Profil mis à jour' } },
      },
    },
    '/identity/verify': {
      post: {
        security: [{ bearerAuth: [] }],
        summary: 'Initiation de vérification Halisi',
        responses: { '201': { description: 'Session créée' } },
      },
    },
    '/identity/status': {
      get: {
        security: [{ bearerAuth: [] }],
        summary: 'Statut Halisi',
        responses: { '200': { description: 'Statut retourné' } },
      },
    },
    '/projects': {
      get: {
        security: [{ bearerAuth: [] }],
        summary: 'Liste des projets',
        responses: { '200': { description: 'Liste des projets' } },
      },
      post: {
        security: [{ bearerAuth: [] }],
        summary: 'Création de projet (2 parcours)',
        responses: { '201': { description: 'Projet créé' } },
      },
    },
    '/projects/{id}/assistant': {
      post: {
        security: [{ bearerAuth: [] }],
        summary: 'Assistant structuration budgétaire (sans décision crédit)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Conseil retourné' } },
      },
    },
    '/credit-requests': {
      get: {
        security: [{ bearerAuth: [] }],
        summary: 'Liste des demandes de crédit',
        responses: { '200': { description: 'Liste' } },
      },
      post: {
        security: [{ bearerAuth: [] }],
        summary: 'Création brouillon de demande',
        responses: { '201': { description: 'Créée' } },
      },
    },
    '/credit-requests/{id}/submit': {
      post: {
        security: [{ bearerAuth: [] }],
        summary: 'Soumission officielle de la demande',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Soumise' } },
      },
    },
    '/credit-requests/{id}/evaluate': {
      post: {
        security: [{ bearerAuth: [] }],
        summary: 'Évaluation financière explicable',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '201': { description: 'Évaluation générée' } },
      },
    },
    '/credits': {
      get: {
        security: [{ bearerAuth: [] }],
        summary: 'Crédits accordés par partenaires',
        responses: { '200': { description: 'Liste des crédits' } },
      },
    },
    '/credits/{id}/repayments': {
      get: {
        security: [{ bearerAuth: [] }],
        summary: 'Échéancier et historique des paiements',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Échéancier' } },
      },
    },
    '/credits/{id}/repayments/{installmentId}/pay': {
      post: {
        security: [{ bearerAuth: [] }],
        summary: 'Initiation idempotente de paiement',
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'installmentId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } },
        ],
        responses: { '201': { description: 'Paiement en attente de confirmation' } },
      },
    },
    '/notifications': {
      get: {
        security: [{ bearerAuth: [] }],
        summary: 'Notifications utilisateur',
        responses: { '200': { description: 'Notifications' } },
      },
    },
  },
};
