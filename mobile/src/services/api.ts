import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { HalisiAnswers } from '../constants/halisiQuestionnaire';
import { useAuthStore } from '../store/authStore';
import type {
  BiometricStatusResponse,
  CreditContract,
  CreditRequestSummary,
  CurrencyCode,
  DashboardSummary,
  HalisiAssessmentResult,
  NotificationItem,
  ProjectDocumentCategory,
  ProjectDocumentItem,
  ProjectPathway,
  ProjectSector,
  ProjectSummary,
  UserProfile,
} from '../types/contracts';
import { formatMobileErrorMessage } from '../utils/errors';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://10.0.2.2:4000/api/v1';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly requestId?: string;

  constructor(message: string, code = 'API_ERROR', statusCode = 500, requestId?: string) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.requestId = requestId;
  }
}

export const apiHttp = axios.create({
  baseURL: API_BASE_URL,
  timeout: 25000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const store = useAuthStore.getState();
      if (!store.refreshToken) return null;

      try {
        const res = await axios.post<{
          success: boolean;
          data: { accessToken: string; refreshToken: string; user: UserProfile };
        }>(`${API_BASE_URL}/auth/refresh`, {
          refreshToken: store.refreshToken,
        });
        await store.setSession(res.data.data);
        return res.data.data.accessToken;
      } catch {
        await store.clearSession();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

apiHttp.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiHttp.interceptors.response.use(
  (response) => response,
  async (
    error: AxiosError<{
      error?: { code?: string; message?: string; requestId?: string; request_id?: string };
    }>
  ) => {
    const originalConfig = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (error.response?.status === 401 && originalConfig && !originalConfig._retry) {
      originalConfig._retry = true;
      const nextToken = await refreshAccessTokenSingleFlight();
      if (nextToken) {
        originalConfig.headers.Authorization = `Bearer ${nextToken}`;
        return apiHttp.request(originalConfig);
      }
    }

    const payload = error.response?.data?.error;
    const code = payload?.code || (error.response ? 'UNKNOWN_ERROR' : 'NETWORK_ERROR');
    const requestId = payload?.request_id ?? payload?.requestId;
    const formatted = formatMobileErrorMessage(code, payload?.message, requestId);

    throw new ApiClientError(
      formatted,
      code,
      error.response?.status || 502,
      requestId
    );
  }
);

function unwrap<T>(res: { data: { data: T } }): T {
  return res.data.data;
}

export const mobileApi = {
  async register(body: {
    fullName: string;
    phone: string;
    email: string;
    password: string;
    confirmPassword: string;
    preferredCurrency: CurrencyCode;
  }) {
    const res = await apiHttp.post<{
      data: { user: UserProfile; accessToken: string; refreshToken: string; message: string };
    }>('/auth/register', body);
    return unwrap(res);
  },

  async login(body: { phone: string; password: string }) {
    const res = await apiHttp.post<{
      data: { user: UserProfile; accessToken: string; refreshToken: string };
    }>('/auth/login', body);
    return unwrap(res);
  },

  async verifyOtp(body: { phone: string; code: string; purpose?: 'REGISTER' | 'RECOVER' }) {
    const res = await apiHttp.post<{ data: { verified: boolean } }>('/auth/verify-otp', body);
    return unwrap(res);
  },

  async resendOtp(body: { phone: string; purpose?: 'REGISTER' | 'RECOVER' }) {
    const res = await apiHttp.post<{ data: { sent: boolean; message: string } }>(
      '/auth/resend-otp',
      body
    );
    return unwrap(res);
  },

  async requestRecovery(phone: string) {
    const res = await apiHttp.post<{
      data: { sent: boolean; message: string };
    }>('/auth/recover/request', { phone });
    return unwrap(res);
  },

  async resetPassword(body: { phone: string; code: string; newPassword: string }) {
    const res = await apiHttp.post<{ data: { reset: boolean } }>('/auth/recover/reset', body);
    return unwrap(res);
  },

  async changePassword(body: { currentPassword: string; newPassword: string }) {
    const res = await apiHttp.post<{ data: { changed: boolean } }>('/auth/change-password', body);
    return unwrap(res);
  },

  async logout(refreshToken: string) {
    await apiHttp.post('/auth/logout', { refreshToken }).catch(() => undefined);
  },

  async getMe() {
    const res = await apiHttp.get<{ data: { user: UserProfile } }>('/users/me');
    return unwrap(res).user;
  },

  async updateMe(body: { fullName?: string; email?: string; preferredCurrency?: CurrencyCode }) {
    const res = await apiHttp.patch<{ data: { user: UserProfile } }>('/users/me', body);
    return unwrap(res).user;
  },

  async getDashboard() {
    const res = await apiHttp.get<{ data: DashboardSummary }>('/dashboard');
    return unwrap(res);
  },

  async getBiometricStatus() {
    const res = await apiHttp.get<{ data: BiometricStatusResponse }>('/biometric/status');
    return unwrap(res);
  },

  async enrollBiometric(body: { consentAccepted: boolean; image: string }) {
    const res = await apiHttp.post<{
      data: { status: string; identifier: string; enrolled: boolean; retentionExpiresAt: string };
    }>('/biometric/enroll', body);
    return unwrap(res);
  },

  async verifyBiometric(body: { image: string }) {
    const res = await apiHttp.post<{
      data: { verificationId: string; match: boolean; message: string };
    }>('/biometric/verify', body);
    return unwrap(res);
  },

  async deleteBiometricData() {
    const res = await apiHttp.delete<{ data: { deleted: boolean } }>('/biometric');
    return unwrap(res);
  },

  async listProjects() {
    const res = await apiHttp.get<{ data: { projects: ProjectSummary[] } }>('/projects');
    return unwrap(res).projects;
  },

  async createProject(body: {
    name: string;
    pathway: ProjectPathway;
    sector: ProjectSector;
    description: string;
    location: string;
    targetAudience: string;
    currency: CurrencyCode;
    totalProjectCost: number;
    availableCapital: number;
    projectedMonthlyRevenue: number;
    projectedMonthlyExpenses: number;
  }) {
    const res = await apiHttp.post<{ data: { project: ProjectSummary } }>('/projects', body);
    return unwrap(res).project;
  },

  async getProject(id: string) {
    const res = await apiHttp.get<{ data: { project: ProjectSummary } }>(`/projects/${id}`);
    return unwrap(res).project;
  },

  async updateProject(
    id: string,
    body: Partial<{
      name: string;
      pathway: ProjectPathway;
      sector: ProjectSector;
      description: string;
      location: string;
      targetAudience: string;
      currency: CurrencyCode;
      totalProjectCost: number;
      availableCapital: number;
      projectedMonthlyRevenue: number;
      projectedMonthlyExpenses: number;
    }>
  ) {
    const res = await apiHttp.patch<{ data: { project: ProjectSummary } }>(`/projects/${id}`, body);
    return unwrap(res).project;
  },

  async addProjectDocument(
    projectId: string,
    body: { title: string; category: ProjectDocumentCategory; fileUriOrNote: string }
  ) {
    const res = await apiHttp.post<{ data: { document: ProjectDocumentItem } }>(
      `/projects/${projectId}/documents`,
      body
    );
    return unwrap(res).document;
  },

  async deleteProjectDocument(projectId: string, docId: string) {
    const res = await apiHttp.delete<{ data: { deleted: boolean; id: string } }>(
      `/projects/${projectId}/documents/${docId}`
    );
    return unwrap(res);
  },

  async archiveProject(id: string) {
    const res = await apiHttp.post<{ data: { archived: boolean; id: string } }>(
      `/projects/${id}/archive`
    );
    return unwrap(res);
  },

  async askProjectAssistant(projectId: string, question: string) {
    const res = await apiHttp.post<{
      data: { aiPowered: boolean; answer: string; disclaimer: string };
    }>(`/projects/${projectId}/assistant`, { question });
    return unwrap(res);
  },

  async listCreditRequests() {
    const res = await apiHttp.get<{ data: { creditRequests: CreditRequestSummary[] } }>(
      '/credit-requests'
    );
    return unwrap(res).creditRequests;
  },

  async getCreditRequest(id: string) {
    const res = await apiHttp.get<{ data: { creditRequest: CreditRequestSummary } }>(
      `/credit-requests/${id}`
    );
    return unwrap(res).creditRequest;
  },

  async assessCreditRequest(body: {
    projectId: string;
    biometricVerificationId: string;
    currency: 'USD';
    loan_amount: number;
    annual_income: number;
    purpose: string;
    answers: HalisiAnswers;
  }) {
    const res = await apiHttp.post<{
      data: {
        creditRequest: CreditRequestSummary;
        assessment: HalisiAssessmentResult;
      };
    }>('/credit-requests/assess', body);
    return unwrap(res);
  },

  async activatePartnerCredit(
    creditRequestId: string,
    body?: { durationMonths?: number; partnerName?: string }
  ) {
    const res = await apiHttp.post<{
      data: {
        alreadyActivated: boolean;
        creditRequestId: string;
        credit: CreditContract;
      };
    }>(`/credit-requests/${creditRequestId}/activate-partner-credit`, body ?? {});
    return unwrap(res);
  },

  async listCredits() {
    const res = await apiHttp.get<{ data: { credits: CreditContract[] } }>('/credits');
    return unwrap(res).credits;
  },

  async getCreditRepayments(creditId: string) {
    const res = await apiHttp.get<{
      data: {
        credit: CreditContract;
        transactions: Array<{
          id: string;
          installmentId: string;
          amount: number;
          currency: CurrencyCode;
          partnerReference: string | null;
          status: string;
          confirmedAt: string | null;
          createdAt: string;
        }>;
      };
    }>(`/credits/${creditId}/repayments`);
    return unwrap(res);
  },

  async payInstallment(creditId: string, installmentId: string, idempotencyKey: string, amount?: number) {
    const res = await apiHttp.post<{
      data: {
        transactionId: string;
        partnerReference?: string | null;
        status: string;
        amount?: number;
        idempotentReplay: boolean;
      };
    }>(
      `/credits/${creditId}/repayments/${installmentId}/pay`,
      amount ? { amount } : {},
      {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      }
    );
    return unwrap(res);
  },

  async listNotifications() {
    const res = await apiHttp.get<{ data: { notifications: NotificationItem[] } }>('/notifications');
    return unwrap(res).notifications;
  },

  async markNotificationRead(id: string) {
    const res = await apiHttp.patch<{ data: { notification: NotificationItem } }>(
      `/notifications/${id}/read`
    );
    return unwrap(res).notification;
  },
};
