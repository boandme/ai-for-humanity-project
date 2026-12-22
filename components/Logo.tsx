export function Logo({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className}>
      <rect width="32" height="32" rx="8" fill="#1d4ed8" />
      <rect x="9" y="6" width="14" height="20" rx="3" fill="#fff" />
      <rect x="9" y="6" width="14" height="5" rx="2" fill="#93c5fd" />
      <path d="M12 16h8M12 20h5" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
