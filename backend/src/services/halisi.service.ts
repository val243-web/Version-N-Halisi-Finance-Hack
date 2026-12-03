import axios, { type AxiosInstance, AxiosError } from 'axios';
import { env } from '../config/env.ts';
import {
  HALISI_OFFICIAL_CURRENCY,
  type HalisiAnswersPayload,
} from '../constants/halisi.ts';
import { AppError } from '../utils/errors.ts';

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
  riskLevel: 'low' | 'medium' | 'high';
  final_risk_level: 'low' | 'medium' | 'high';
  final_interest_rate: number | null;
  decision_reason: string | null;
  application: Record<string, unknown> | null;
  advisory: Record<string, unknown> | string | null;
  requestId?: string;
}

const RETRYABLE_STATUS_CODES = new Set([429, 502, 503, 504]);
const MAX_RETRY_ATTEMPTS = 2;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractRequestId(headers: Record<string, unknown> | undefined, data: unknown): string | undefined {
  const fromBody =
    typeof data === 'object' && data !== null && 'request_id' in data
      ? String((data as { request_id?: unknown }).request_id ?? '')
      : '';
  if (fromBody) return fromBody;

  if (!headers) return undefined;
  const h =
    headers['x-request-id'] ??
    headers['request-id'] ??
    headers['x-ms-request-id'] ??
    headers['apim-request-id'];
  return typeof h === 'string' && h.trim() ? h.trim() : undefined;
}

function extractErrorCode(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const record = data as Record<string, unknown>;
  if (typeof record.error === 'string') return record.error;
  if (typeof record.code === 'string') return record.code;
  if (typeof record.detail === 'string' && record.detail.includes('face_not_detected')) {
    return 'face_not_detected';
  }
  return undefined;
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
      throw new AppError(
        "La clé d'abonnement HALISI (Ocp-Apim-Subscription-Key) n'est pas configurée sur le serveur.",
        503,
        'HALISI_KEY_MISSING'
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
      const errCode = extractErrorCode(data);

      // Handle face_not_detected regardless of 422 or JSON detail
      if (status === 422 || errCode === 'face_not_detected') {
        return new AppError(
          'Aucun visage détecté clairement sur la photo. Veuillez reprendre une photo de face bien éclairée.',
          422,
          'FACE_NOT_DETECTED',
          undefined,
          requestId
        );
      }

      switch (status) {
        case 400:
          return new AppError(
            'Les données transmises à HALISI sont invalides ou incomplètes.',
            400,
            'HALISI_BAD_REQUEST',
            undefined,
            requestId
          );
        case 401:
          return new AppError(
            "Échec d'authentification auprès de HALISI (clé d'abonnement absente, invalide ou inactive).",
            502,
            'HALISI_UNAUTHORIZED',
            undefined,
            requestId
          );
        case 404:
          return new AppError(
            'Endpoint HALISI introuvable. Vérifiez la configuration HALISI_API_BASE_URL.',
            502,
            'HALISI_ENDPOINT_NOT_FOUND',
            undefined,
            requestId
          );
        case 429:
          return new AppError(
            'Le service HALISI est temporairement saturé (limite de requêtes atteinte). Veuillez patienter un instant.',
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
        case 503:
        case 504:
          return new AppError(
            'Le service HALISI est momentanément indisponible ou a dépassé le délai de réponse.',
            503,
            'HALISI_UNAVAILABLE',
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
            'HALISI_NETWORK_ERROR',
            undefined,
            requestId
          );
      }
    }

    return new AppError('Erreur inattendue lors de la communication HALISI.', 502, 'HALISI_UNKNOWN_ERROR');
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
        const isTransient =
          (status !== undefined && RETRYABLE_STATUS_CODES.has(status)) ||
          axiosErr?.code === 'ECONNABORTED' ||
          axiosErr?.code === 'ETIMEDOUT';

        if (isTransient && attempt < MAX_RETRY_ATTEMPTS) {
          attempt += 1;
          const backoffMs = 400 * 2 ** (attempt - 1);
          await sleep(backoffMs);
          continue;
        }

        throw this.translateHalisiError(err);
      }
    }
  }

  /**
   * Official Endpoint A: POST /biometric-enrollment
   * Never logs image or signature.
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
        'Aucun visage détecté clairement. Reprenez la capture face à la caméra.',
        422,
        'FACE_NOT_DETECTED',
        undefined,
        requestId
      );
    }

    if (!data.identifier || !data.signature) {
      throw new AppError(
        "Réponse incomplète de HALISI lors de l'enrôlement biométrique.",
        502,
        'HALISI_INVALID_RESPONSE',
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
   * Official Endpoint B: POST /biometric-verification
   * Strictly checks `match === true`. Never exposes similarity score as identity probability.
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
        'Aucun visage détecté sur la nouvelle photo. Veuillez recommencer la capture.',
        422,
        'FACE_NOT_DETECTED',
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
   * Official Endpoint C: POST /credit-risk-assessment
   * Sends ONLY currency ("USD"), loan_amount, annual_income, and answers q001..q010.
   * Never sends loan_type, q011, or q012.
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
      riskLevel?: 'low' | 'medium' | 'high';
      final_risk_level?: 'low' | 'medium' | 'high';
      final_interest_rate?: number | null;
      decision_reason?: string | null;
      application?: Record<string, unknown> | null;
      advisory?: Record<string, unknown> | string | null;
    }>('/credit-risk-assessment', strictBody);

    const riskLevel = data.riskLevel ?? data.final_risk_level;
    const finalRiskLevel = data.final_risk_level ?? data.riskLevel;

    if (!riskLevel || !finalRiskLevel) {
      throw new AppError(
        "Réponse incomplète de HALISI lors de l'évaluation du risque.",
        502,
        'HALISI_INVALID_ASSESSMENT',
        undefined,
        requestId
      );
    }

    return {
      riskLevel,
      final_risk_level: finalRiskLevel,
      final_interest_rate:
        typeof data.final_interest_rate === 'number' ? data.final_interest_rate : null,
      decision_reason: data.decision_reason ?? null,
      application: data.application ?? null,
      advisory: data.advisory ?? null,
      requestId,
    };
  }
}

export const halisiApiService = new HalisiApiService();
