import type { Slot } from "@/lib/sig";

export function SlotIcon({ slot, className = "h-12 w-12" }: { slot: Slot; className?: string }) {
  if (slot === "morning")
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path d="M6 34h36" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M14 34a10 10 0 0 1 20 0" fill="#fbbf24" stroke="currentColor" strokeWidth="2.5" />
        {[[24, 14, 24, 19], [11, 20, 14.5, 23.5], [37, 20, 33.5, 23.5]].map(([a, b, c, d], i) => <path key={i} d={`M${a} ${b}L${c} ${d}`} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />)}
      </svg>
    );
  if (slot === "midday")
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <circle cx="24" cy="24" r="9" fill="#f59e0b" stroke="currentColor" strokeWidth="2.5" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          return <path key={i} d={`M${24 + 13 * Math.cos(a)} ${24 + 13 * Math.sin(a)}L${24 + 18 * Math.cos(a)} ${24 + 18 * Math.sin(a)}`} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />;
        })}
      </svg>
    );
  if (slot === "evening")
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
        <path d="M6 34h36" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M14 34a10 10 0 0 1 20 0" fill="#fb923c" stroke="currentColor" strokeWidth="2.5" />
        <path d="M24 12v8m-4-4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path d="M30 8a16 16 0 1 0 10 26A13 13 0 0 1 30 8z" fill="#818cf8" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="36" cy="12" r="1.8" fill="currentColor" />
      <circle cx="40" cy="20" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function DoseIcon({ form, fraction = 1, className = "h-9 w-9" }: { form: string; fraction?: number; className?: string }) {
  const half = fraction < 1;
  if (form === "capsule" || form === "softgel")
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <g transform="rotate(-35 20 20)">
          <rect x="6" y="13" width="28" height="14" rx="7" fill="#fff" stroke="currentColor" strokeWidth="2" />
          <path d="M20 13h7a7 7 0 0 1 0 14h-7z" fill="#60a5fa" stroke="currentColor" strokeWidth="2" />
        </g>
      </svg>
    );
  if (form === "drop")
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <path d="M20 5c6 9 11 15 11 21a11 11 0 0 1-22 0c0-6 5-12 11-21z" fill="#7dd3fc" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  if (form === "puff")
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <rect x="12" y="8" width="12" height="22" rx="3" fill="#a5b4fc" stroke="currentColor" strokeWidth="2" />
        <path d="M24 26h8v6h-8z" fill="#c7d2fe" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  if (form === "mL" || form === "teaspoon" || form === "tablespoon" || form === "dropperful" || form === "capful")
    return (
      <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
        <path d="M8 8h24l-3 26H11z" fill="#fde68a" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        <path d="M10 18h20" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      {half && fraction <= 0.3 ? (
        <path d="M20 20V6A14 14 0 0 0 6 20z" fill="#fff" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      ) : half && fraction >= 0.7 ? (
        <path d="M20 20V6A14 14 0 1 0 34 20z" fill="#fff" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      ) : half ? (
        <path d="M20 6a14 14 0 0 0 0 28z" fill="#fff" stroke="currentColor" strokeWidth="2" />
      ) : (
        <>
          <circle cx="20" cy="20" r="14" fill="#fff" stroke="currentColor" strokeWidth="2" />
          <path d="M9 20h22" stroke="currentColor" strokeWidth="1.5" />
        </>
      )}
    </svg>
  );
}

/** A loudspeaker with sound waves, for the read-aloud buttons. */
export function SpeakerIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** The triangle printed on auxiliary warning stickers. */
export function WarnIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 3l10 18H2z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M12 10v5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="12" cy="18" r="1.3" fill="currentColor" />
    </svg>
  );
}
