import {
  CreditRequestStatus,
  CreditStatus,
  Currency,
  EvaluationFactorCategory,
  IdentityVerificationStatus,
  NotificationType,
  PaymentTransactionStatus,
  ProjectPathway,
  ProjectSector,
  ProjectStatus,
  RepaymentInstallmentStatus,
} from './enums.ts';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: {
    timestamp: string;
  };
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export interface ExchangeRateQuote {
  baseCurrency: Currency.USD;
  quoteCurrency: Currency.CDF;
  rate: number;
  source: string;
  asOfDate: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  preferredCurrency: Currency;
  identityStatus: IdentityVerificationStatus;
  phoneVerified: boolean;
  createdAt: string;
}

export interface ProjectFinancialData {
  currency: Currency;
  totalProjectCost: number;
  availableCapital: number;
  requestedFinancing: number;
  projectedMonthlyRevenue: number;
  projectedMonthlyExpenses: number;
}

export interface ProjectSummary {
  id: string;
  userId: string;
  name: string;
  pathway: ProjectPathway;
  sector: ProjectSector;
  description: string;
  location: string;
  targetAudience: string;
  status: ProjectStatus;
  financials: ProjectFinancialData;
  createdAt: string;
  updatedAt: string;
}

export interface CreditRequestSummary {
  id: string;
  projectId: string;
  userId: string;
  requestedAmount: number;
  currency: Currency;
  durationMonths: number;
  purpose: string;
  status: CreditRequestStatus;
  submittedAt: string | null;
  createdAt: string;
}

export interface EvaluationFactorItem {
  id: string;
  category: EvaluationFactorCategory;
  title: string;
  explanation: string;
  impactWeight: number;
}

export interface EvaluationReport {
  id: string;
  creditRequestId: string;
  currency: Currency;
  estimatedMonthlyNetCashflow: number;
  estimatedRepaymentCapacity: number;
  debtServiceCoverageRatio: number | null;
  completenessScore: number;
  advisorySummary: string;
  decisionNotice: string;
  factors: EvaluationFactorItem[];
  createdAt: string;
}

export interface CreditContract {
  id: string;
  creditRequestId: string;
  userId: string;
  partnerName: string;
  principalAmount: number;
  interestRatePercent: number | null;
  partnerFeesAmount: number | null;
  totalRepayableAmount: number;
  remainingBalance: number;
  currency: Currency;
  durationMonths: number;
  status: CreditStatus;
  disbursedAt: string | null;
}

export interface RepaymentInstallment {
  id: string;
  creditId: string;
  installmentNumber: number;
  dueDate: string;
  amountDue: number;
  amountPaid: number;
  currency: Currency;
  status: RepaymentInstallmentStatus;
}

export interface PaymentTransactionRecord {
  id: string;
  installmentId: string;
  idempotencyKey: string;
  amount: number;
  currency: Currency;
  partnerReference: string | null;
  status: PaymentTransactionStatus;
  confirmedAt: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}
