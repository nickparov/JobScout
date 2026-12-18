import type { ReactNode } from 'react';

// Inline 18px stroke icons for the sidebar nav; they inherit color from the link.
function NavIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export function BriefcaseIcon() {
  return (
    <NavIcon>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
      <path d="M3 13h18" />
    </NavIcon>
  );
}

export function PenIcon() {
  return (
    <NavIcon>
      <path d="M4 20h4L19 9a2.12 2.12 0 0 0-3-3L5 17v3z" />
      <path d="M14.5 7.5l2 2" />
    </NavIcon>
  );
}

export function UploadIcon() {
  return (
    <NavIcon>
      <path d="M12 15V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </NavIcon>
  );
}

export function ChartIcon() {
  return (
    <NavIcon>
      <path d="M4 20V10" />
      <path d="M10 20V4" />
      <path d="M16 20v-7" />
      <path d="M22 20H2" />
    </NavIcon>
  );
}

export function CompassIcon() {
  return (
    <NavIcon>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" />
    </NavIcon>
  );
}
