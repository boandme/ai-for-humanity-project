/** A pill organizer lid strip: four compartments, the first one open. */
export function Logo({ className = "h-7 w-11" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 44 28" className={className}>
      {["#f2c230", "#e98a2c", "#c4553a", "#4a5fa8"].map((c, i) => (
        <rect key={c} x={1 + i * 11} y={i === 0 ? 2 : 6} width="9" height={i === 0 ? 24 : 20} rx="3" fill={c} stroke="#111" strokeWidth="1.6" />
      ))}
    </svg>
  );
}
