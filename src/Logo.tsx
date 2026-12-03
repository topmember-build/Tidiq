export default function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#0b7a53" />
      <g fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        <circle className="draw" pathLength="1" cx="28" cy="28" r="14" stroke="#fff" />
        <path className="draw tail" pathLength="1" d="M42 28V47L52 39" stroke="#c6f24e" />
      </g>
    </svg>
  );
}
