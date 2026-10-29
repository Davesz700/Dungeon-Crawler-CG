import { keyframes } from "@emotion/react";

export const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(6px) scale(0.99); }
  to { opacity: 1; transform: none; }
`;

export const pulseCritical = keyframes`
  0%, 100% { box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.6), 0 0 0 rgba(209, 85, 74, 0); }
  50% { box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.6), 0 0 10px rgba(209, 85, 74, 0.65); }
`;

export const emberDriftA = keyframes`
  0%, 100% { transform: translate(-10%, -10%) scale(1); }
  50% { transform: translate(6%, 8%) scale(1.15); }
`;

export const emberDriftB = keyframes`
  0%, 100% { transform: translate(8%, 6%) scale(1.1); }
  50% { transform: translate(-6%, -8%) scale(0.95); }
`;
