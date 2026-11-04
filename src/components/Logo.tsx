export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="k-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#k-logo)" />
      <path
        d="M22 16h20a3 3 0 0 1 3 3v29.5a1.5 1.5 0 0 1-2.4 1.2L32 42l-10.6 7.7A1.5 1.5 0 0 1 19 48.5V19a3 3 0 0 1 3-3Z"
        fill="#fff"
        fillOpacity="0.95"
      />
      <path d="M32 23v11m0 0-4.5-4.5M32 34l4.5-4.5" stroke="url(#k-logo)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}
