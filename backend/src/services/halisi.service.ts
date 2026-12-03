import axios, { type AxiosInstance, AxiosError } from 'axios';
import { env } from '../config/env.ts';
import {
  HALISI_OFFICIAL_CURRENCY,
  type HalisiAnswersPayload,
} from '../constants/halisi.ts';
import { AppError } from '../utils/errors.ts';

export type NormalizedHalisiRiskLevel = 'low' | 'medium' | 'high';

export interface HalisiEnrollmentResponse {
  status: string;
  identifier: string;
  signature: string;
  requestId?: string;
}

export interface HalisiVerificationResponse {
  match: boolean;
  status?: string;
  requestId?: string;
}

export interface HalisiCreditAssessmentPayload {
  currency: typeof HALISI_OFFICIAL_CURRENCY;
  loan_amount: number;
  annual_income: number;
  answers: HalisiAnswersPayload;
}

export interface HalisiCreditAssessmentResponse {
  riskLevel: NormalizedHalisiRiskLevel;
  final_risk_level: NormalizedHalisiRiskLevel;
  raw_final_risk_level: string;
  raw_risk_level?: string;
  final_interest_rate: number | null;
  decision_reason: string | null;
  application: Record<string, unknown> | null;
  advisory: Record<string, unknown> | string | null;
  requestId?: string;
}

const RETRYABLE_5XX_CODES = new Set([500, 502, 503, 504]);
const MAX_RETRY_ATTEMPTS = 2;

const HALISI_400_MESSAGES: Record<string, string> = {
  invalid_answer: 'Une ou plusieurs réponses au questionnaire HALISI sont invalides.',
  invalid_image_format: "Le format de l'image biométrique est invalide (JPEG Base64 requis).",
  image_too_large: "L'image biométrique dépasse la taille maximale autorisée par HALISI.",
  invalid_jpeg: "Le fichier image fourni n'est pas un JPEG valide.",
  invalid_base64: "L'encodage Base64 de l'image est invalide.",
  invalid_ratio: 'Le ratio financier calculé par HALISI est hors limites autorisées.',
  invalid_currency: 'Seule la devise USD est acceptée par HALISI.',
  invalid_number: 'Un montant numérique envoyé à HALISI est invalide.',
  invalid_question_ids: 'Les identifiants de questions doivent être exactement q001 à q010.',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeHalisiRiskLevel(raw: unknown): NormalizedHalisiRiskLevel | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (cleaned === 'low' || cleaned === 'low risk') return 'low';
  if (cleaned === 'medium' || cleaned === 'medium risk') return 'medium';
  if (cleaned === 'high' || cleaned === 'high risk') return 'high';
  return null;
}

export function parseHalisiInterestRate(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/%/g, '').replace(/\s+/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseRetryAfterMs(headers: Record<string, unknown> | undefined): number {
  const raw = headers?.['retry-after'] ?? headers?.['Retry-After'];
  if (typeof raw === 'string' || typeof raw === 'number') {
    const seconds = Number(String(raw).trim());
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 10_000);
    }
    const asDate = Date.parse(String(raw));
    if (!Number.isNaN(asDate)) {
      const diff = asDate - Date.now();
      if (diff > 0) return Math.min(diff, 10_000);
    }
  }
  return 2000;
}

function extractRequestId(headers: Record<string, unknown> | undefined, data: unknown): string | undefined {
  const fromBody =
    typeof data === 'object' && data !== null && 'request_id' in data
      ? String((data as { request_id?: unknown }).request_id ?? '').trim()
      : '';
  if (fromBody) return fromBody;

  if (!headers) return undefined;
  const h =
    headers['x-request-id'] ??
    headers['X-Request-ID'] ??
    headers['request-id'] ??
    headers['x-ms-request-id'] ??
    headers['apim-request-id'];
  return typeof h === 'string' && h.trim() ? h.trim() : undefined;
}

function extractHalisiErrorInfo(data: unknown): { code?: string; field?: string } {
  if (typeof data !== 'object' || data === null) return {};
  const record = data as Record<string, unknown>;
  const code =
    typeof record.error === 'string'
      ? record.error
      : typeof record.code === 'string'
        ? record.code
        : typeof record.detail === 'string' && record.detail.includes('face_not_detected')
          ? 'face_not_detected'
          : undefined;
  const field = typeof record.field === 'string' ? record.field : undefined;
  return { code, field };
}

export class HalisiApiService {
  private readonly http: AxiosInstance;

  constructor(httpClient?: AxiosInstance) {
    this.http =
      httpClient ??
      axios.create({
        baseURL: env.halisi.baseUrl,
        timeout: env.halisi.timeoutMs,
      });
  }

  public isConfigured(): boolean {
    return Boolean(env.halisi.subscriptionKey && env.halisi.subscriptionKey.trim().length > 0);
  }

  private buildHeaders(): Record<string, string> {
    if (!this.isConfigured()) {
      console.error('clé HALISI absente ou inactive');
      throw new AppError(
        'Service biométrique indisponible. Contactez les organisateurs.',
        503,
        'HALISI_UNAVAILABLE'
      );
    }

    return {
      'Content-Type': 'application/json',
      'Ocp-Apim-Subscription-Key': env.halisi.subscriptionKey,
    };
  }

  private translateHalisiError(error: unknown): AppError {
    if (error instanceof AppError) return error;

    if (axios.isAxiosError(error)) {
      const axiosErr = error as AxiosError;
      const status = axiosErr.response?.status;
      const data = axiosErr.response?.data;
      const requestId = extractRequestId(
        axiosErr.response?.headers as Record<string, unknown> | undefined,
        data
      );
      const { code: halisiCode, field } = extractHalisiErrorInfo(data);

      if (status === 422 || halisiCode === 'face_not_detected') {
        return new AppError(
          'Aucun visage détecté clairement. Reprenez une photo de face, bien éclairée.',
          422,
          'face_not_detected',
          field ? [{ field, message: 'Visage non détecté' }] : undefined,
          requestId
        );
      }

      switch (status) {
        case 400: {
          const code = halisiCode || 'HALISI_BAD_REQUEST';
          const message =
            (halisiCode && HALISI_400_MESSAGES[halisiCode]) ||
            'Les données transmises à HALISI sont invalides ou incomplètes.';
          return new AppError(
            message,
            400,
            code,
            field ? [{ field, message }] : undefined,
            requestId
          );
        }
        case 401:
          console.error('clé HALISI absente ou inactive');
          return new AppError(
            'Service biométrique indisponible. Contactez les organisateurs.',
            503,
            'HALISI_UNAVAILABLE',
            undefined,
            requestId
          );
        case 404:
          console.error('Service HALISI introuvable. Vérifiez la configuration.');
          return new AppError(
            'Service HALISI introuvable. Vérifiez la configuration.',
            502,
            'HALISI_ENDPOINT_NOT_FOUND',
            undefined,
            requestId
          );
        case 429:
          return new AppError(
            'Le service HALISI est temporairement saturé. Patientez quelques secondes avant de réessayer.',
            429,
            'HALISI_RATE_LIMITED',
            undefined,
            requestId
          );
        case 500:
          return new AppError(
            'Erreur interne du service HALISI lors du traitement.',
            502,
            'HALISI_SERVER_ERROR',
            undefined,
            requestId
          );
        case 502:
          return new AppError(
            'Passerelle HALISI temporairement injoignable (502).',
            502,
            'HALISI_UNAVAILABLE',
            undefined,
            requestId
          );
        case 503:
          return new AppError(
            'Le service HALISI est momentanément indisponible (503).',
            503,
            'HALISI_UNAVAILABLE',
            undefined,
            requestId
          );
        case 504:
          return new AppError(
            'Le service HALISI a mis trop de temps à répondre (504).',
            504,
            'HALISI_TIMEOUT',
            undefined,
            requestId
          );
        default:
          if (axiosErr.code === 'ECONNABORTED' || axiosErr.code === 'ETIMEDOUT') {
            return new AppError(
              'Délai de connexion dépassé avec le service HALISI.',
              504,
              'HALISI_TIMEOUT',
              undefined,
              requestId
            );
          }
          return new AppError(
            'Impossible de communiquer avec le service HALISI.',
            502,
            'HALISI_UNAVAILABLE',
            undefined,
            requestId
          );
      }
    }

    return new AppError(
      'Erreur inattendue lors de la communication HALISI.',
      502,
      'HALISI_UNAVAILABLE'
    );
  }

  private async postWithRetry<T>(path: string, body: unknown): Promise<{ data: T; requestId?: string }> {
    const headers = this.buildHeaders();
    let attempt = 0;

    while (true) {
      try {
        const response = await this.http.post<T>(path, body, { headers });
        const requestId = extractRequestId(
          response.headers as Record<string, unknown> | undefined,
          response.data
        );
        return { data: response.data, requestId };
      } catch (err) {
        const axiosErr = axios.isAxiosError(err) ? err : null;
        const status = axiosErr?.response?.status;
        const isTimeout = axiosErr?.code === 'ECONNABORTED' || axiosErr?.code === 'ETIMEDOUT';

        // Never retry 400, 401, 404, 422
        if (status === 429 && attempt < MAX_RETRY_ATTEMPTS) {
          attempt += 1;
          const waitMs = parseRetryAfterMs(
            axiosErr?.response?.headers as Record<string, unknown> | undefined
          );
          await sleep(waitMs);
          continue;
        }

        if (((status !== undefined && RETRYABLE_5XX_CODES.has(status)) || isTimeout) && attempt < MAX_RETRY_ATTEMPTS) {
          attempt += 1;
          const backoffMs = 400 * 2 ** (attempt - 1); // 400ms then 800ms
          await sleep(backoffMs);
          continue;
        }

        throw this.translateHalisiError(err);
      }
    }
  }

  /**
   * Endpoint 1 : POST /biometric-enrollment ({ image })
   */
  public async enrollBiometric(imageBase64Jpeg: string): Promise<HalisiEnrollmentResponse> {
    const { data, requestId } = await this.postWithRetry<{
      status?: string;
      identifier?: string;
      signature?: string;
      error?: string;
    }>('/biometric-enrollment', {
      image: imageBase64Jpeg,
    });

    if (data.error === 'face_not_detected') {
      throw new AppError(
        'Aucun visage détecté clairement. Reprenez une photo de face, bien éclairée.',
        422,
        'face_not_detected',
        undefined,
        requestId
      );
    }

    if (!data.identifier || !data.signature) {
      throw new AppError(
        "Réponse incomplète de HALISI lors de l'enrôlement biométrique.",
        502,
        'HALISI_UNAVAILABLE',
        undefined,
        requestId
      );
    }

    return {
      status: data.status || 'enrolled',
      identifier: data.identifier,
      signature: data.signature,
      requestId,
    };
  }

  /**
   * Endpoint 2 : POST /biometric-verification ({ image, identifier, signature })
   * Décision strictement basée sur match === true.
   */
  public async verifyBiometric(params: {
    imageBase64Jpeg: string;
    identifier: string;
    signature: string;
  }): Promise<HalisiVerificationResponse> {
    const { data, requestId } = await this.postWithRetry<{
      match?: boolean;
      status?: string;
      error?: string;
    }>('/biometric-verification', {
      image: params.imageBase64Jpeg,
      identifier: params.identifier,
      signature: params.signature,
    });

    if (data.error === 'face_not_detected') {
      throw new AppError(
        'Aucun visage détecté clairement. Reprenez une photo de face, bien éclairée.',
        422,
        'face_not_detected',
        undefined,
        requestId
      );
    }

    return {
      match: data.match === true,
      status: data.status,
      requestId,
    };
  }

  /**
   * Endpoint 3 : POST /credit-risk-assessment
   * Corps strict : { currency: "USD", loan_amount, annual_income, answers: q001..q010 }.
   * Normalise final_risk_level ("Low Risk" -> "low") et final_interest_rate ("16%" -> 16).
   */
  public async assessCreditRisk(
    payload: HalisiCreditAssessmentPayload
  ): Promise<HalisiCreditAssessmentResponse> {
    const strictBody: HalisiCreditAssessmentPayload = {
      currency: HALISI_OFFICIAL_CURRENCY,
      loan_amount: payload.loan_amount,
      annual_income: payload.annual_income,
      answers: {
        q001: payload.answers.q001,
        q002: payload.answers.q002,
        q003: payload.answers.q003,
        q004: payload.answers.q004,
        q005: payload.answers.q005,
        q006: payload.answers.q006,
        q007: payload.answers.q007,
        q008: payload.answers.q008,
        q009: payload.answers.q009,
        q010: payload.answers.q010,
      },
    };

    const { data, requestId } = await this.postWithRetry<{
      riskLevel?: string;
      final_risk_level?: string;
      final_interest_rate?: number | string | null;
      decision_reason?: string | null;
      application?: Record<string, unknown> | null;
      advisory?: Record<string, unknown> | string | null;
    }>('/credit-risk-assessment', strictBody);

    const normalizedFinal =
      normalizeHalisiRiskLevel(data.final_risk_level) ??
      normalizeHalisiRiskLevel(data.riskLevel);
    const normalizedRisk =
      normalizeHalisiRiskLevel(data.riskLevel) ?? normalizedFinal;

    if (!normalizedRisk || !normalizedFinal) {
      throw new AppError(
        "Réponse incomplète de HALISI lors de l'évaluation du risque.",
        502,
        'HALISI_UNAVAILABLE',
        undefined,
        requestId
      );
    }

    return {
      riskLevel: normalizedRisk,
      final_risk_level: normalizedFinal,
      raw_final_risk_level: String(data.final_risk_level ?? data.riskLevel ?? normalizedFinal),
      raw_risk_level: typeof data.riskLevel === 'string' ? data.riskLevel : undefined,
      final_interest_rate: parseHalisiInterestRate(data.final_interest_rate),
      decision_reason: data.decision_reason ?? null,
      application: data.application ?? null,
      advisory: data.advisory ?? null,
      requestId,
    };
  }
}

export const halisiApiService = new HalisiApiService();
