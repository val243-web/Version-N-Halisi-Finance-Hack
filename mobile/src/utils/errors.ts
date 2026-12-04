const ERROR_MESSAGE_MAP: Record<string, string> = {
  invalid_answer: 'Une ou plusieurs réponses au questionnaire HALISI sont invalides.',
  invalid_ratio:
    'Le montant demandé et le revenu annuel forment un ratio incompatible avec les règles HALISI.',
  invalid_image_format: "Le format de l'image est invalide. Seule une photo JPEG est acceptée.",
  image_too_large: "L'image dépasse la taille maximale autorisée. Veuillez reprendre la photo.",
  invalid_jpeg: "L'image capturée n'est pas un JPEG valide. Reprenez la photo.",
  invalid_base64: "L'encodage de l'image est invalide. Reprenez la photo.",
  invalid_currency: 'Seule la devise USD est acceptée pour cette demande.',
  invalid_number: 'Veuillez saisir des montants numériques valides et positifs.',
  invalid_question_ids: 'Le questionnaire doit contenir exactement les 10 questions officielles.',
  face_not_detected:
    'Aucun visage détecté clairement. Reprenez une photo de face, bien éclairée.',
  FACE_NOT_DETECTED:
    'Aucun visage détecté clairement. Reprenez une photo de face, bien éclairée.',
  BIOMETRIC_MATCH_REQUIRED:
    "Impossible de poursuivre : la vérification biométrique n'a pas confirmé votre identité.",
  BIOMETRIC_VERIFICATION_EXPIRED:
    'La vérification biométrique a expiré. Veuillez reprendre une photo de vérification.',
  BIOMETRIC_VERIFICATION_ALREADY_USED:
    'Cette vérification biométrique a déjà été utilisée. Veuillez reprendre une photo.',
  BIOMETRIC_NOT_ENROLLED:
    "Aucune inscription biométrique trouvée. Enregistrez d'abord votre visage.",
  BIOMETRIC_EXPIRED:
    'Vos données biométriques ont expiré. Veuillez renouveler votre inscription faciale.',
  HALISI_UNAVAILABLE:
    'Le service HALISI est temporairement indisponible. Réessayez dans un instant.',
  HALISI_TIMEOUT:
    'Le service HALISI met trop de temps à répondre. Vérifiez votre connexion et réessayez.',
  HALISI_RATE_LIMITED:
    'Trop de requêtes envoyées à HALISI. Patientez quelques secondes avant de réessayer.',
  NETWORK_ERROR:
    'Impossible de contacter le serveur FoundCredit. Vérifiez votre connexion réseau et EXPO_PUBLIC_API_URL.',
  MAIL_SEND_FAILED: "Impossible d'envoyer le code pour le moment. Réessayez.",
  MAIL_SERVICE_UNAVAILABLE: "Impossible d'envoyer le code pour le moment. Réessayez.",
  OTP_EXPIRED: 'Code expiré ou introuvable. Demandez un nouveau code.',
  OTP_INVALID: 'Code OTP invalide. Vérifiez le code reçu par e-mail.',
  OTP_MAX_ATTEMPTS:
    'Nombre maximal de tentatives atteint (5). Veuillez demander un nouveau code.',
  OTP_COOLDOWN: 'Veuillez patienter 60 secondes avant de renvoyer un code.',
  EMAIL_VERIFICATION_REQUIRED:
    "Veuillez d'abord vérifier votre adresse e-mail via le code OTP avant d'effectuer cette action.",
  PARTNER_CREDIT_DECLINED:
    'Le niveau de risque élevé évalué par HALISI ne permet pas une activation directe sans garanties complémentaires auprès du partenaire.',
  ASSESSMENT_REQUIRED:
    "La demande doit d'abord passer l'évaluation indicative HALISI.",
  INVALID_CURRENT_PASSWORD: 'Le mot de passe actuel saisi est incorrect.',
  PROJECT_ARCHIVED: 'Ce projet est archivé et ne peut plus être modifié.',
  INVALID_REPAYMENT_AMOUNT:
    'Le montant saisi est invalide ou dépasse le solde restant dû sur cette échéance.',
};

const KNOWN_ERROR_CODES = new Set(Object.keys(ERROR_MESSAGE_MAP));

export function formatMobileErrorMessage(
  code?: string,
  serverMessage?: string,
  requestId?: string
): string {
  const mapped =
    (code && KNOWN_ERROR_CODES.has(code) ? ERROR_MESSAGE_MAP[code] : undefined) ||
    (serverMessage && serverMessage.trim()
      ? serverMessage.trim()
      : 'Une erreur est survenue. Réessayez.');

  if (requestId && requestId.trim()) {
    return `${mapped}\n(Réf. requête : ${requestId.trim()})`;
  }
  return mapped;
}

export function getErrorMessage(err: unknown, fallback = 'Une erreur est survenue. Réessayez.'): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}
