import React from 'react';
import { Check, Minus, Plus } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  fullWidth?: boolean;
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  fullWidth = false,
  loading = false,
  disabled,
  className = '',
  children,
  ...props
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E3F] focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#8B1E3F] text-white hover:bg-[#731834] active:bg-[#62132B]',
    secondary:
      'bg-white text-[#171717] border border-[#E8E8E8] hover:bg-[#F8F9FA]',
    ghost: 'bg-transparent text-[#8B1E3F] hover:bg-[#FAF4F5]',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C]',
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && (
        <span
          className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
};

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => {
  const interactive = onClick
    ? 'cursor-pointer hover:border-[#8B1E3F]/40 transition-colors text-left w-full'
    : '';
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      type={onClick ? 'button' : undefined}
      className={`bg-white border border-[#E8E8E8] rounded-2xl p-4 sm:p-5 shadow-[0_1px_3px_rgba(23,23,23,0.04)] ${interactive} ${className}`}
    >
      {children}
    </Comp>
  );
};

interface FieldProps {
  label: string;
  error?: string;
  helperText?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FieldProps> = ({
  label,
  error,
  helperText,
  children,
}) => (
  <div className="space-y-1.5">
    <label className="block text-sm font-medium text-[#171717]">{label}</label>
    {children}
    {error ? (
      <p className="text-xs text-[#DC2626] font-medium">{error}</p>
    ) : helperText ? (
      <p className="text-xs text-[#777777]">{helperText}</p>
    ) : null}
  </div>
);

export const inputBaseClass =
  'w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#E8E8E8] rounded-xl text-sm text-[#171717] placeholder:text-[#777777]/70 focus:outline-none focus:border-[#8B1E3F] focus:ring-1 focus:ring-[#8B1E3F] transition-colors';

export const StepIndicator: React.FC<{
  currentStep: number;
  totalSteps?: number;
}> = ({ currentStep, totalSteps = 3 }) => {
  const steps = Array.from({ length: totalSteps }, (_, i) => i + 1);
  return (
    <div className="flex items-center justify-center gap-0 my-3" aria-label={`Étape ${currentStep} sur ${totalSteps}`}>
      {steps.map((step, index) => {
        const active = step <= currentStep;
        return (
          <React.Fragment key={step}>
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#8B1E3F] text-white'
                  : 'bg-[#FAF4F5] text-[#8B1E3F] border border-[#E8E8E8]'
              }`}
            >
              {step < currentStep ? <Check className="w-3.5 h-3.5" /> : step}
            </div>
            {index < steps.length - 1 && (
              <div
                className={`w-14 sm:w-20 h-[2px] ${
                  step < currentStep ? 'bg-[#8B1E3F]' : 'bg-[#E8E8E8]'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export const AmountStepper: React.FC<{
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  max?: number;
  currencyLabel: string;
}> = ({ value, onChange, step = 50, min = 0, max = 1000000, currencyLabel }) => {
  const handleDecrement = () => {
    onChange(Math.max(min, Number((value - step).toFixed(2))));
  };
  const handleIncrement = () => {
    onChange(Math.min(max, Number((value + step).toFixed(2))));
  };

  return (
    <div className="flex items-center justify-between bg-white border border-[#E8E8E8] rounded-xl px-3 py-1.5 min-h-[48px]">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <input
          type="number"
          min={min}
          max={max}
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) {
              onChange(Math.max(min, Math.min(max, parsed)));
            }
          }}
          className="w-full text-base font-bold text-[#171717] tabular-nums bg-transparent focus:outline-none"
        />
        <span className="text-sm font-medium text-[#777777] shrink-0">{currencyLabel}</span>
      </div>
      <div className="flex items-center gap-2 ml-3 shrink-0">
        <button
          type="button"
          onClick={handleDecrement}
          aria-label="Diminuer le montant"
          className="w-9 h-9 rounded-full bg-[#F8F9FA] border border-[#E8E8E8] flex items-center justify-center text-[#171717] hover:bg-[#FAF4F5] hover:border-[#8B1E3F]/40 cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleIncrement}
          aria-label="Augmenter le montant"
          className="w-9 h-9 rounded-full bg-[#FAF4F5] border border-[#E8E8E8] flex items-center justify-center text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export const RepaymentRing: React.FC<{
  paid: number;
  total: number;
}> = ({ paid, total }) => {
  const radius = 58;
  const stroke = 10;
  const normalizedRadius = radius - stroke / 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const ratio = total > 0 ? Math.min(1, paid / total) : 0;
  const strokeDashoffset = circumference - ratio * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg height={radius * 2} width={radius * 2} className="-rotate-90">
        <circle
          stroke="#E8E8E8"
          fill="transparent"
          strokeWidth={stroke}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <circle
          stroke="#10B981"
          fill="transparent"
          strokeWidth={stroke}
          strokeDasharray={`${circumference} ${circumference}`}
          style={{ strokeDashoffset }}
          strokeLinecap="round"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-bold text-[#171717] tabular-nums leading-tight">
          {paid}/{total}
        </span>
        <span className="text-xs text-[#777777]">mois</span>
      </div>
    </div>
  );
};
