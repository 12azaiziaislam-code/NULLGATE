import { useEffect, useRef } from 'react';

interface GeodesicComet {
  arcIdx: number;
  t: number;
  speed: number;
  teal: boolean;
}

/**
 * High-craft, dimensional architectural backdrop engineered for NULLGATE.
 * Combines:
 *  1. Sculpted volumetric studio light curtains (glacier teal, deep oceanic slate, silver key light)
 *  2. Flowing topographic silk contour waves + precision Portal Ring vector geometry
 *  3. Ultra-lightweight 30fps-capped live geodesic comet canvas (pauses off-tab, <2% CPU even on weak devices)
 */
export function SiteBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastFrame = 0;
    let mouseX = -999;
    let mouseY = -999;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        mouseX = e.clientX;
        mouseY = e.clientY;
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    // 5 sweeping geodesic network arcs across the viewport
    const getArcs = () => [
      {
        x0: -width * 0.05,
        y0: height * 0.24,
        cx: width * 0.42,
        cy: height * 0.04,
        x1: width * 1.05,
        y1: height * 0.36,
      },
      {
        x0: -width * 0.06,
        y0: height * 0.68,
        cx: width * 0.48,
        cy: height * 0.32,
        x1: width * 1.06,
        y1: height * 0.58,
      },
      {
        x0: width * 0.08,
        y0: height * 0.96,
        cx: width * 0.54,
        cy: height * 0.54,
        x1: width * 1.04,
        y1: height * 0.16,
      },
      {
        x0: width * 0.18,
        y0: -height * 0.04,
        cx: width * 0.68,
        cy: height * 0.48,
        x1: width * 0.95,
        y1: height * 1.04,
      },
      {
        x0: -width * 0.04,
        y0: height * 0.44,
        cx: width * 0.35,
        cy: height * 0.78,
        x1: width * 0.88,
        y1: height * 0.96,
      },
    ];

    const comets: GeodesicComet[] = [
      { arcIdx: 0, t: 0.08, speed: 0.0014, teal: true },
      { arcIdx: 0, t: 0.62, speed: 0.0011, teal: false },
      { arcIdx: 1, t: 0.25, speed: 0.0012, teal: true },
      { arcIdx: 1, t: 0.78, speed: 0.001, teal: false },
      { arcIdx: 2, t: 0.15, speed: 0.0013, teal: true },
      { arcIdx: 3, t: 0.42, speed: 0.0011, teal: true },
      { arcIdx: 4, t: 0.55, speed: 0.0012, teal: false },
    ];

    // Fixed deterministic starfield / relay coordinate beacons (26 tiny crisp points)
    const beacons = Array.from({ length: 26 }, (_, i) => ({
      rx: ((i * 37 + 13) % 94 + 3) / 100,
      ry: ((i * 53 + 19) % 92 + 4) / 100,
      phase: i * 0.9,
      accent: i % 3 === 0,
    }));

    const quadPt = (
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x1: number,
      y1: number,
      t: number
    ) => {
      const mt = 1 - t;
      return {
        x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
        y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
      };
    };

    const render = (now: number) => {
      // Smooth 30fps cap for background ambiance = silky visual + negligible battery/CPU
      if (now - lastFrame < 32) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      lastFrame = now;

      if (document.hidden) {
        rafId = window.requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // Interactive subtle desktop cursor ambient light
      if (mouseX > 0 && mouseY > 0) {
        const g = ctx.createRadialGradient(mouseX, mouseY, 0, mouseX, mouseY, 260);
        g.addColorStop(0, 'rgba(45, 212, 191, 0.065)');
        g.addColorStop(0.5, 'rgba(56, 189, 248, 0.025)');
        g.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(mouseX - 260, mouseY - 260, 520, 520);
      }

      const arcs = getArcs();

      // Draw crisp subtle geodesic flight paths
      for (let i = 0; i < arcs.length; i++) {
        const a = arcs[i];
        const grad = ctx.createLinearGradient(a.x0, a.y0, a.x1, a.y1);
        grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
        grad.addColorStop(0.35, i % 2 === 0 ? 'rgba(45, 212, 191, 0.14)' : 'rgba(148, 163, 184, 0.10)');
        grad.addColorStop(0.65, i % 2 === 0 ? 'rgba(56, 189, 248, 0.12)' : 'rgba(45, 212, 191, 0.11)');
        grad.addColorStop(1, 'rgba(45, 212, 191, 0)');

        ctx.beginPath();
        ctx.moveTo(a.x0, a.y0);
        ctx.quadraticCurveTo(a.cx, a.cy, a.x1, a.y1);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Draw gentle breathing coordinate beacons
      const sec = now * 0.0012;
      for (const b of beacons) {
        const bx = b.rx * width;
        const by = b.ry * height;
        const pulse = 0.22 + 0.32 * ((Math.sin(sec + b.phase) + 1) * 0.5);
        ctx.beginPath();
        ctx.arc(bx, by, b.accent ? 1.7 : 1.15, 0, Math.PI * 2);
        ctx.fillStyle = b.accent
          ? `rgba(45, 212, 191, ${pulse.toFixed(2)})`
          : `rgba(226, 232, 240, ${(pulse * 0.65).toFixed(2)})`;
        ctx.fill();
      }

      // Draw glowing encrypted data comets gliding along geodesic paths
      for (const c of comets) {
        if (!reducedMotion) {
          c.t += c.speed;
          if (c.t > 1.08) c.t = -0.06;
        }
        if (c.t < 0 || c.t > 1) continue;
        const a = arcs[c.arcIdx];
        const head = quadPt(a.x0, a.y0, a.cx, a.cy, a.x1, a.y1, c.t);
        const tailT = Math.max(0, c.t - 0.065);
        const tail = quadPt(a.x0, a.y0, a.cx, a.cy, a.x1, a.y1, tailT);

        const trailGrad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        trailGrad.addColorStop(0, 'rgba(45, 212, 191, 0)');
        trailGrad.addColorStop(1, c.teal ? 'rgba(45, 212, 191, 0.72)' : 'rgba(186, 230, 253, 0.52)');

        ctx.beginPath();
        ctx.moveTo(tail.x, tail.y);
        ctx.lineTo(head.x, head.y);
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(head.x, head.y, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = c.teal ? '#5EEAD4' : '#E2E8F0';
        ctx.fill();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    render(0);
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(render);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{
        background:
          'linear-gradient(165deg, #0D121A 0%, #10151F 42%, #0C1018 100%)',
      }}
    >
      {/* 1. Sculpted Volumetric Studio Aurora Ribbons (rich, dimensional, zero blur lag) */}
      <div
        className="site-aurora-drift absolute inset-0"
        style={{
          background: [
            'radial-gradient(ellipse 68% 48% at 74% 12%, rgba(45, 212, 191, 0.165) 0%, rgba(15, 76, 102, 0.14) 36%, transparent 70%)',
            'radial-gradient(ellipse 56% 42% at 18% 18%, rgba(148, 163, 184, 0.105) 0%, rgba(30, 58, 95, 0.08) 42%, transparent 72%)',
            'radial-gradient(ellipse 62% 46% at 84% 72%, rgba(16, 185, 129, 0.09) 0%, rgba(14, 116, 144, 0.07) 40%, transparent 72%)',
            'radial-gradient(ellipse 52% 44% at 14% 82%, rgba(56, 189, 248, 0.08) 0%, transparent 68%)',
          ].join(', '),
        }}
      />

      {/* 2. Architectural Topographic Silk Waves + Portal Ring Vector Geometry */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.55]"
        viewBox="0 0 1600 960"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ngRibbonA" x1="0" y1="220" x2="1600" y2="540" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0" />
            <stop offset="28%" stopColor="#2DD4BF" stopOpacity="0.28" />
            <stop offset="62%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ngRibbonFill" x1="800" y1="60" x2="800" y2="740" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.09" />
            <stop offset="55%" stopColor="#0E4E6E" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#0D121A" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ngPortalRing" x1="780" y1="60" x2="1480" y2="720" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.26" />
            <stop offset="48%" stopColor="#2DD4BF" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Sculpted Translucent Silk Strata Waves */}
        <path
          d="M-80 390 C 260 220, 560 470, 940 290 C 1220 155, 1440 250, 1680 180 L 1680 960 L -80 960 Z"
          fill="url(#ngRibbonFill)"
        />
        <path
          d="M-80 390 C 260 220, 560 470, 940 290 C 1220 155, 1440 250, 1680 180"
          stroke="url(#ngRibbonA)"
          strokeWidth="1.35"
        />
        <path
          d="M-80 445 C 290 285, 580 515, 965 345 C 1245 220, 1455 305, 1680 245"
          stroke="url(#ngRibbonA)"
          strokeWidth="0.9"
          strokeOpacity="0.65"
        />
        <path
          d="M-80 510 C 310 370, 610 565, 995 410 C 1265 300, 1470 375, 1680 325"
          stroke="url(#ngRibbonA)"
          strokeWidth="0.7"
          strokeOpacity="0.4"
        />

        {/* Monumental Off-Center NULLGATE Portal Ring Architecture (Frames Right Hero & Flow) */}
        <circle cx="1140" cy="360" r="260" stroke="url(#ngPortalRing)" strokeWidth="1.2" />
        <circle
          cx="1140"
          cy="360"
          r="390"
          stroke="url(#ngPortalRing)"
          strokeWidth="1"
          strokeDasharray="6 10"
          strokeOpacity="0.7"
        />
        <circle cx="1140" cy="360" r="540" stroke="url(#ngPortalRing)" strokeWidth="0.8" strokeOpacity="0.42" />

        {/* Subtle Architectural Grid Hairlines & Precision Registration Crosshairs */}
        {[240, 520, 800, 1080, 1360].map((x) => (
          <line
            key={`v-${x}`}
            x1={x}
            y1="0"
            x2={x}
            y2="960"
            stroke="#FFFFFF"
            strokeOpacity="0.032"
            strokeWidth="1"
          />
        ))}
        {[180, 420, 660].map((y) => (
          <line
            key={`h-${y}`}
            x1="0"
            y1={y}
            x2="1600"
            y2={y}
            stroke="#FFFFFF"
            strokeOpacity="0.028"
            strokeWidth="1"
          />
        ))}
        {[
          [240, 180],
          [800, 180],
          [1360, 180],
          [520, 420],
          [1080, 420],
          [240, 660],
          [1360, 660],
        ].map(([cx, cy], idx) => (
          <g key={idx} opacity="0.45">
            <line x1={cx - 6} y1={cy} x2={cx + 6} y2={cy} stroke="#2DD4BF" strokeWidth="1.1" />
            <line x1={cx} y1={cy - 6} x2={cx} y2={cy + 6} stroke="#2DD4BF" strokeWidth="1.1" />
          </g>
        ))}
      </svg>

      {/* 3. Living Geodesic Telemetry Comets + Soft Interactive Cursor Field */}
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />

      {/* 4. Subtle Micro-Perspective Horizon Floor Fade */}
      <div
        className="absolute inset-x-0 bottom-0 h-56"
        style={{
          background:
            'linear-gradient(to top, rgba(11, 15, 22, 0.92) 0%, rgba(11, 15, 22, 0.35) 55%, transparent 100%)',
        }}
      />
    </div>
  );
}
