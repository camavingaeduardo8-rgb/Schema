// Schema brand assets — an inline SVG mark (tactic notebook + pitch) and the wordmark.
// Colors come from CSS brand tokens so the logo stays in sync with the theme.

export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* Notebook page with folded corner */}
      <path
        d="M11 5h21l7 7v31a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"
        stroke="var(--brand)"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M32 5v7h7" stroke="var(--brand)" strokeWidth="2.4" strokeLinejoin="round" />
      {/* Spiral rings */}
      {[14, 23, 32].map((y) => (
        <g key={y} stroke="var(--brand)" strokeWidth="2.2" strokeLinecap="round">
          <line x1="5" y1={y} x2="13" y2={y} />
        </g>
      ))}
      {/* Pitch */}
      <g stroke="var(--brand-green)" strokeWidth="1.5">
        <rect x="14.5" y="11.5" width="13" height="25" rx="1" />
        <line x1="14.5" y1="24" x2="27.5" y2="24" />
        <circle cx="21" cy="24" r="3" />
      </g>
      {/* Tactic moves */}
      <g stroke="var(--brand-green)" strokeWidth="1.6" strokeLinecap="round">
        <path d="M30 33c5-1 7-5 5-9" strokeDasharray="2 2.4" />
        <path d="M34 23l1.6-2.2 2 1.6" fill="none" strokeLinejoin="round" />
        <line x1="30" y1="18" x2="33" y2="21" />
        <line x1="33" y1="18" x2="30" y2="21" />
        <line x1="30" y1="32" x2="33" y2="35" />
        <line x1="33" y1="32" x2="30" y2="35" />
        <circle cx="34.5" cy="14.5" r="2" fill="none" />
      </g>
    </svg>
  );
}

export function Brand({ small, tagline }: { small?: boolean; tagline?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark className={small ? "size-7" : "size-10"} />
      <div className="flex flex-col leading-none">
        <span
          className={`${small ? "text-lg" : "text-2xl"} font-black tracking-[0.18em] text-brand`}
          style={{ fontVariant: "small-caps" }}
        >
          schema
        </span>
        {tagline && (
          <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-brand-green">
            Planifica · Organiza · Tu plantilla
          </span>
        )}
      </div>
    </div>
  );
}
