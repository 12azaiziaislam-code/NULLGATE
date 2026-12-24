/**
 * Lightweight, zero-CPU architectural backdrop inspired by the NULLGATE Portal Ring.
 * Uses pure inline SVG precision geometry + subtle studio radial light fields (zero CSS blur filters)
 * so it stays locked at 60fps even on low-end mobile devices.
 */
export function SiteBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* 1. Primary Studio Overhead Light Field */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 45% at 50% -8%, rgba(45, 212, 191, 0.085) 0%, rgba(16, 185, 129, 0.03) 38%, transparent 72%), radial-gradient(ellipse 55% 40% at 85% 32%, rgba(45, 212, 191, 0.045) 0%, transparent 65%), radial-gradient(ellipse 50% 45% at 15% 78%, rgba(56, 189, 248, 0.035) 0%, transparent 70%)',
        }}
      />

      {/* 2. Subtle Precision Architectural Coordinate Grid (faded toward edges) */}
      <div
        className="absolute inset-0 opacity-[0.38]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.032) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.032) 1px, transparent 1px)',
          backgroundSize: '72px 72px',
          maskImage:
            'radial-gradient(ellipse 90% 80% at 50% 28%, black 15%, transparent 88%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 90% 80% at 50% 28%, black 15%, transparent 88%)',
        }}
      />

      {/* 3. Signature NULLGATE Orbital Portal Geometry (hairline vector arcs + registration marks) */}
      <svg
        className="absolute left-1/2 top-[-140px] h-[980px] w-[1440px] -translate-x-1/2 opacity-[0.22]"
        viewBox="0 0 1440 980"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ngArcTeal" x1="220" y1="80" x2="1220" y2="760" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0" />
            <stop offset="35%" stopColor="#2DD4BF" stopOpacity="0.45" />
            <stop offset="65%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ngArcSubtle" x1="720" y1="0" x2="720" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="70%" stopColor="#2DD4BF" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Concentric Portal Rings */}
        <circle cx="720" cy="360" r="290" stroke="url(#ngArcTeal)" strokeWidth="1" />
        <circle
          cx="720"
          cy="360"
          r="430"
          stroke="url(#ngArcSubtle)"
          strokeWidth="1"
          strokeDasharray="4 8"
        />
        <circle cx="720" cy="360" r="590" stroke="url(#ngArcSubtle)" strokeWidth="0.75" />

        {/* Subtle Diagonal Vector Sightlines */}
        <line x1="120" y1="80" x2="1320" y2="640" stroke="url(#ngArcSubtle)" strokeWidth="0.6" />
        <line x1="1320" y1="80" x2="120" y2="640" stroke="url(#ngArcSubtle)" strokeWidth="0.6" />

        {/* Precision Engineering Crosshair Marks (+) */}
        {[
          [288, 216],
          [1152, 216],
          [288, 576],
          [1152, 576],
          [720, 72],
        ].map(([cx, cy], idx) => (
          <g key={idx} opacity="0.55">
            <line x1={cx - 6} y1={cy} x2={cx + 6} y2={cy} stroke="#2DD4BF" strokeWidth="1" />
            <line x1={cx} y1={cy - 6} x2={cx} y2={cy + 6} stroke="#2DD4BF" strokeWidth="1" />
          </g>
        ))}

        {/* Delicate Orbital Nodes */}
        <circle cx="1010" cy="360" r="3" fill="#2DD4BF" fillOpacity="0.65" />
        <circle cx="430" cy="360" r="2.5" fill="#FFFFFF" fillOpacity="0.4" />
        <circle cx="720" cy="70" r="2.5" fill="#2DD4BF" fillOpacity="0.5" />
      </svg>

      {/* 4. Subtle Bottom Horizon Vignette for Depth */}
      <div
        className="absolute inset-x-0 bottom-0 h-64"
        style={{
          background: 'linear-gradient(to top, rgba(11, 12, 16, 0.85) 0%, transparent 100%)',
        }}
      />
    </div>
  );
}
