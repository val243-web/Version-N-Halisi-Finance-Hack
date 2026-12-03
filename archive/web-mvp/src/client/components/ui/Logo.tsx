import React from 'react';

interface LogoProps {
  variant?: 'bordeaux' | 'white';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

export const FoundCreditLogo: React.FC<LogoProps> = ({
  variant = 'bordeaux',
  size = 'md',
  showWordmark = true,
}) => {
  const fill = variant === 'white' ? '#FFFFFF' : '#8B1E3F';
  const iconDimensions =
    size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-7 h-7' : 'w-10 h-10';
  const textSize =
    size === 'lg' ? 'text-3xl' : size === 'sm' ? 'text-lg' : 'text-2xl';

  return (
    <div className="inline-flex flex-col items-center gap-1.5 select-none">
      <svg
        viewBox="0 0 64 56"
        className={iconDimensions}
        fill="none"
        aria-hidden="true"
      >
        <rect x="8" y="34" width="11" height="16" rx="2.5" fill={fill} />
        <rect x="25" y="25" width="11" height="25" rx="2.5" fill={fill} />
        <rect x="42" y="16" width="11" height="34" rx="2.5" fill={fill} />
        <path
          d="M9 28C22 26 36 17 50 7M50 7L41 7.5M50 7L49.5 16"
          stroke={fill}
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span
          className={`${textSize} font-bold tracking-tight whitespace-nowrap`}
          style={{ color: fill }}
        >
          FoundCredit
        </span>
      )}
    </div>
  );
};
