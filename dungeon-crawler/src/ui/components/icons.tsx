import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const base: IconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export function HeartIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 20.5s-7.5-4.6-10-9.3C.4 7.8 2 4 5.8 4c2 0 3.5 1 6.2 3.8C14.7 5 16.2 4 18.2 4 22 4 23.6 7.8 22 11.2c-2.5 4.7-10 9.3-10 9.3Z" />
    </svg>
  );
}

export function SparkIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 2v6M12 16v6M4.9 4.9l4.2 4.2M14.9 14.9l4.2 4.2M2 12h6M16 12h6M4.9 19.1l4.2-4.2M14.9 9.1l4.2-4.2" />
    </svg>
  );
}

export function BoltIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" strokeLinejoin="round" />
    </svg>
  );
}

export function PauseIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}

export function SkullIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 2a8 8 0 0 0-8 8c0 3 1.5 5 3 6.3V19a1 1 0 0 0 1 1h1v1.5a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5V20h2v1.5a.5.5 0 0 0 .5.5h1a.5.5 0 0 0 .5-.5V20h1a1 1 0 0 0 1-1v-2.7c1.5-1.3 3-3.3 3-6.3a8 8 0 0 0-8-8Z" />
      <circle cx="9" cy="11" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function TrophyIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 3h8v5a4 4 0 0 1-8 0V3Z" />
      <path d="M8 4H5a3 3 0 0 0 3 5M16 4h3a3 3 0 0 1-3 5" />
      <path d="M12 12v4M9 20h6M9 20c0-2 1-2.5 1.5-3h3c.5.5 1.5 1 1.5 3" />
    </svg>
  );
}

export function SwordIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m14.5 3.5 6 6-8 8-3-3-3 3-2-2 3-3-3-3 2-2 3 3 5-5Z" strokeLinejoin="round" />
      <path d="m4 20 2.5-2.5" />
    </svg>
  );
}

export function WandIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="m4 20 11-11" />
      <path d="M15 2v3M19.5 4.5 17.5 6.5M22 8h-3M13 9l2 2" strokeLinecap="round" />
    </svg>
  );
}

export function MapIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M9 4 4 6v14l5-2 6 2 5-2V4l-5 2-6-2Z" strokeLinejoin="round" />
      <path d="M9 4v14M15 6v14" />
    </svg>
  );
}

export function BagIcon(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M7 8V6a5 5 0 0 1 10 0v2" />
      <path d="M5 8h14l1 12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2L5 8Z" strokeLinejoin="round" />
      <path d="M9 11v2M15 11v2" />
    </svg>
  );
}
