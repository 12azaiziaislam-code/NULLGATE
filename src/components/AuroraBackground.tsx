export function AuroraBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {/* Subtle arctic grid overlay */}
      <div className="arctic-grid absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />

      {/* Primary deep teal-cyan silk wave */}
      <div
        className="animate-aurora-a absolute -top-44 left-1/2 h-[540px] w-[960px] -translate-x-1/2 rounded-full opacity-55 blur-[115px]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 45%, rgba(0, 229, 255, 0.24) 0%, rgba(4, 47, 61, 0.55) 45%, rgba(5, 7, 10, 0) 76%)',
        }}
      />

      {/* Secondary arctic emerald-cyan ribbon */}
      <div
        className="animate-aurora-b absolute top-10 left-[12%] h-[360px] w-[620px] rounded-full opacity-40 blur-[120px]"
        style={{
          background:
            'radial-gradient(ellipse at 40% 50%, rgba(16, 185, 129, 0.16) 0%, rgba(4, 47, 61, 0.48) 50%, rgba(5, 7, 10, 0) 78%)',
        }}
      />

      {/* Subtle horizon divider sheen */}
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(0, 229, 255, 0.35) 50%, transparent 100%)',
        }}
      />
    </div>
  );
}
