import React from 'react';

export const FarmAssistLogo: React.FC<{ size?: number; inverted?: boolean }> = ({ size = 40, inverted = false }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Farm-Assist Logo"
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill={inverted ? '#FFFFFF' : '#0A0A0A'}
        stroke={inverted ? '#E5E7EB' : '#0A0A0A'}
        strokeWidth="2"
      />
      {/* Stylized crop furrow lines */}
      <path
        d="M14 48C21 43 43 43 50 48"
        stroke={inverted ? '#0A0A0A' : '#FFFFFF'}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M19 53C25 49.5 39 49.5 45 53"
        stroke={inverted ? '#525252' : '#A3A3A3'}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Sprout stem */}
      <path
        d="M32 45V23"
        stroke={inverted ? '#0A0A0A' : '#FFFFFF'}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Left leaf */}
      <path
        d="M32 32C24 32 19 26 20 19C27 19 32 24 32 32Z"
        fill="#16A34A"
      />
      {/* Right leaf */}
      <path
        d="M32 27C40 27 45 21 44 14C37 14 32 19 32 27Z"
        fill={inverted ? '#0A0A0A' : '#FFFFFF'}
      />
    </svg>
  );
};
