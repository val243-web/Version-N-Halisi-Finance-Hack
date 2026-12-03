export const HALISI_OFFICIAL_PRODUCT = 'Small Business Growth' as const;
export const HALISI_OFFICIAL_CURRENCY = 'USD' as const;
export const HALISI_MAX_IMAGE_BASE64_CHARS = 8_000_000;
export const HALISI_MAX_IMAGE_PIXELS = 16_000_000;

export const HALISI_Q001_VALUES = [
  'less than 12 months',
  '12-24 months',
  'Over 24 months',
] as const;

export const HALISI_Q002_VALUES = ['Owner', 'Tenant'] as const;

export const HALISI_Q003_VALUES = [
  'Always repaid on time',
  'Occasional late repayments',
  'Previous default',
] as const;

export const HALISI_Q004_VALUES = [
  'No existing debt',
  'Moderate existing debt',
  'High existing debt',
] as const;

export const HALISI_Q005_VALUES = [
  'Stable throughout the year',
  'Seasonal but predictable',
  'Irregular or unpredictable',
] as const;

export const HALISI_Q006_VALUES = [
  'More than 6 months of expenses',
  '1-6 months of expenses',
  'No meaningful reserve',
] as const;

export const HALISI_Q007_VALUES = [
  'Multiple independent income sources',
  'Two income sources',
  'Single income source',
] as const;

export const HALISI_Q008_VALUES = ['Increasing', 'Stable', 'Declining'] as const;

export const HALISI_Q009_VALUES = [
  'Consistently positive',
  'Variable but generally positive',
  'Frequently negative',
] as const;

export const HALISI_Q010_VALUES = [
  'Diversified customer base',
  'Moderately concentrated',
  'Highly dependent on one or few customers',
] as const;

export interface HalisiAnswersPayload {
  q001: (typeof HALISI_Q001_VALUES)[number];
  q002: (typeof HALISI_Q002_VALUES)[number];
  q003: (typeof HALISI_Q003_VALUES)[number];
  q004: (typeof HALISI_Q004_VALUES)[number];
  q005: (typeof HALISI_Q005_VALUES)[number];
  q006: (typeof HALISI_Q006_VALUES)[number];
  q007: (typeof HALISI_Q007_VALUES)[number];
  q008: (typeof HALISI_Q008_VALUES)[number];
  q009: (typeof HALISI_Q009_VALUES)[number];
  q010: (typeof HALISI_Q010_VALUES)[number];
}
