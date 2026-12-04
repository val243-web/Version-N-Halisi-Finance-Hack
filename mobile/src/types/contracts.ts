export type CurrencyCode = 'USD' | 'CDF';

export type ProjectPathway = 'WITH_EXISTING_CAPITAL' | 'WITHOUT_CAPITAL';

export type ProjectSector =
  | 'COMMERCE'
  | 'AGRICULTURE'
  | 'ARTISANAT'
  | 'SERVICES'
  | 'RESTAURATION'
  | 'TECHNOLOGIE'
  | 'AUTRE';

export type ProjectStatus = 'DRAFT' | 'READY' | 'IN_EVALUATION' | 'FUNDED' | 'ARCHIVED';

export type BiometricStatus = 'NOT_ENROLLED' | 'ENROLLED' | 'FAILED' | 'DELETED';

export type HalisiRiskLevel = 'low' | 'medium' | 'high';

export interface UserProfile {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  preferredCurrency: CurrencyCode;
  phoneVerified: boolean;
  biometricConsent: boolean;
  biometricStatus: BiometricStatus;
  createdAt: string;
}

export interface BiometricStatusResponse {
  enrolled: boolean;
  status: BiometricStatus;
  identifier: string | null;
  retentionExpiresAt: string | null;
  halisiConfigured: boolean;
}

export type ProjectDocumentCategory = 'DEVIS' | 'BUDGET' | 'IDENTITE' | 'AUTRE';

export interface ProjectDocumentItem {
  id: string;
  title: string;
  category: ProjectDocumentCategory;
  fileUriOrNote: string;
  createdAt: string;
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
  financials: {
    currency: CurrencyCode;
    totalProjectCost: number;
    availableCapital: number;
    requestedFinancing: number;
    projectedMonthlyRevenue: number;
    projectedMonthlyExpenses: number;
  } | null;
  documents?: ProjectDocumentItem[];
  createdAt: string;
  updatedAt: string;
}

export interface HalisiAssessmentResult {
  id: string;
  productName?: string;
  currency?: string;
  riskLevel: HalisiRiskLevel;
  final_risk_level: HalisiRiskLevel;
  raw_final_risk_level?: string;
  final_interest_rate: number | null;
  decision_reason: string | null;
  application: Record<string, unknown> | null;
  advisory: Record<string, unknown> | string | null;
  request_id?: string | null;
  indicativeNotice: string;
  createdAt: string;
}

export interface CreditRequestSummary {
  id: string;
  projectId: string;
  projectName?: string;
  projectSector?: string;
  projectLocation?: string;
  loanAmountUsd: number;
  annualIncomeUsd: number;
  purpose: string;
  status: string;
  submittedAt: string;
  creditId?: string | null;
  latestAssessment: HalisiAssessmentResult | null;
}

export interface RepaymentInstallment {
  id: string;
  installmentNumber: number;
  dueDate: string;
  amountDue: number;
  amountPaid: number;
  currency: CurrencyCode;
  status: 'UPCOMING' | 'DUE' | 'PAID' | 'OVERDUE';
}

export interface CreditContract {
  id: string;
  creditRequestId: string;
  partnerName: string;
  principalAmount: number;
  interestRatePercent: number | null;
  partnerFeesAmount: number | null;
  totalRepayableAmount: number;
  remainingBalance: number;
  currency: CurrencyCode;
  durationMonths: number;
  status: 'ACTIVE' | 'COMPLETED' | 'DELINQUENT' | 'CANCELLED';
  disbursedAt: string | null;
  installments: RepaymentInstallment[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
}

export interface DashboardSummary {
  user: UserProfile;
  biometric: BiometricStatusResponse;
  projects: ProjectSummary[];
  creditRequests: CreditRequestSummary[];
  credits: CreditContract[];
  recentNotifications: NotificationItem[];
  unreadNotificationsCount: number;
}
