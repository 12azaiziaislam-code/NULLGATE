export function AuroraBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden contain-paint"
    >
      {/* Subtle architectural cyber grid */}
      <div className="arctic-grid absolute inset-0 opacity-55 [mask-image:radial-gradient(ellipse_75%_60%_at_50%_0%,black_30%,transparent_80%)]" />

      {/* Zero-blur pure radial gradient silk aura (60fps even on budget mobile GPUs) */}
      <div
        className="animate-aurora-a absolute -top-40 left-1/2 h-[640px] w-[1120px] -translate-x-1/2"
        style={{
          background:
            'radial-gradient(ellipse 52% 46% at 50% 35%, rgba(0, 229, 255, 0.19) 0%, rgba(6, 78, 102, 0.22) 38%, rgba(5, 7, 10, 0) 74%)',
        }}
      />

      {/* Secondary emerald-teal harmonic ribbon */}
      <div
        className="animate-aurora-b absolute top-12 left-1/2 h-[480px] w-[900px] -translate-x-1/2"
        style={{
          background:
            'radial-gradient(ellipse 46% 42% at 62% 45%, rgba(16, 185, 129, 0.13) 0%, rgba(4, 47, 61, 0.18) 42%, rgba(5, 7, 10, 0) 72%)',
        }}
      />

      {/* Subtle specular horizon beam */}
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 10%, rgba(0, 229, 255, 0.42) 50%, transparent 90%)',
        }}
      />
    </div>
  );
}
