import { useEffect, useRef, useState } from 'react';
import type { PublicCountryStat } from '../lib/api';
import { CountryFlag } from './CountryFlag';

interface StealthTunnelCanvasProps {
  countries?: PublicCountryStat[];
  activeServers: number;
  avgPing: number | null;
}

interface Packet {
  t: number;
  speed: number;
  lane: 'stealth' | 'direct';
}

const DEFAULT_EGRESS = [
  { name: 'Finland', cc: 'FI', ping: 17, count: 7 },
  { name: 'Sweden', cc: 'SE', ping: 20, count: 5 },
  { name: 'Germany', cc: 'DE', ping: 33, count: 9 },
  { name: 'Netherlands', cc: 'NL', ping: 42, count: 9 },
  { name: 'France', cc: 'FR', ping: 42, count: 7 },
  { name: 'United Kingdom', cc: 'GB', ping: 43, count: 6 },
];

export function StealthTunnelCanvas({
  countries,
  activeServers,
  avgPing,
}: StealthTunnelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [egressIdx, setEgressIdx] = useState(0);
  const [userPinned, setUserPinned] = useState(false);

  const nodes =
    countries && countries.length > 0
      ? countries.slice(0, 8).map((c) => ({
          name: c.country_name,
          cc: c.country_code,
          ping: c.min_ping_ms,
          count: c.count,
        }))
      : DEFAULT_EGRESS;

  const activeIndex = egressIdx % nodes.length;
  const currentNode = nodes[activeIndex];
  const nodeLabelRef = useRef({ cc: currentNode.cc, ping: currentNode.ping });
  nodeLabelRef.current = { cc: currentNode.cc, ping: currentNode.ping };

  useEffect(() => {
    if (userPinned) return;
    const id = window.setInterval(() => {
      setEgressIdx((i) => (i + 1) % Math.max(1, nodes.length));
    }, 3600);
    return () => window.clearInterval(id);
  }, [nodes.length, userPinned]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let isVisible = true;
    let width = 540;
    let height = 285;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(230, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(wrap);

    const packets: Packet[] = [
      { t: 0.0, speed: 0.0044, lane: 'stealth' },
      { t: 0.2, speed: 0.0044, lane: 'stealth' },
      { t: 0.4, speed: 0.0044, lane: 'stealth' },
      { t: 0.6, speed: 0.0044, lane: 'stealth' },
      { t: 0.8, speed: 0.0044, lane: 'stealth' },
      { t: 0.12, speed: 0.0036, lane: 'direct' },
      { t: 0.46, speed: 0.0036, lane: 'direct' },
      { t: 0.78, speed: 0.0036, lane: 'direct' },
    ];

    let phase = 0;

    const roundRectPath = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    const drawPill = (
      cx: number,
      cy: number,
      text: string,
      borderColor: string,
      bgColor: string,
      textColor: string
    ) => {
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      const tw = ctx.measureText(text).width;
      const pw = tw + 16;
      const ph = 20;
      roundRectPath(cx - pw / 2, cy - ph / 2, pw, ph, 6);
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = textColor;
      ctx.fillText(text, cx, cy + 0.5);
      ctx.textBaseline = 'alphabetic';
    };

    const drawNode = (
      x: number,
      y: number,
      title: string,
      sub: string,
      accent: string,
      glowRgba: string,
      pulse: boolean
    ) => {
      // Soft illuminated halo
      const halo = ctx.createRadialGradient(x, y, 4, x, y, 30);
      halo.addColorStop(0, glowRgba);
      halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // Animated subtle pulse ring
      if (pulse && !reducedMotion) {
        const pRad = 15 + ((phase * 7) % 14);
        const pAlpha = Math.max(0, 1 - (pRad - 15) / 14) * 0.4;
        ctx.beginPath();
        ctx.arc(x, y, pRad, 0, Math.PI * 2);
        ctx.strokeStyle = glowRgba.replace(/[\d.]+\)$/, `${pAlpha.toFixed(2)})`);
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Elevated disc
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#15223B';
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Inner jewel dot
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      // Crisp high-contrast typography
      ctx.textAlign = 'center';
      ctx.font = '700 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(title, x, y + 32);

      ctx.font = '500 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(sub, x, y + 46);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      const padX = Math.max(52, width * 0.11);
      const clientX = padX;
      const dpiX = width * 0.37;
      const edgeX = width * 0.66;
      const targetX = width - padX;
      const topY = height * 0.35;
      const botY = height * 0.77;

      // Subtle internal luminous stage spotlight behind tunnel
      const stageGlow = ctx.createRadialGradient(
        edgeX,
        topY,
        10,
        edgeX,
        topY,
        width * 0.48
      );
      stageGlow.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
      stageGlow.addColorStop(0.55, 'rgba(16, 185, 129, 0.06)');
      stageGlow.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = stageGlow;
      ctx.fillRect(0, 0, width, height);

      // Luminous top encrypted tunnel ribbon (outer glow + bright core)
      const beamGrad = ctx.createLinearGradient(clientX, topY, targetX, topY);
      beamGrad.addColorStop(0, 'rgba(226, 232, 240, 0.35)');
      beamGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.75)');
      beamGrad.addColorStop(1, 'rgba(52, 211, 153, 0.75)');

      ctx.beginPath();
      ctx.moveTo(clientX, topY);
      ctx.lineTo(targetX, topY);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(clientX, topY);
      ctx.lineTo(targetX, topY);
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Lower Russian Direct split-tunnel highway curve
      ctx.beginPath();
      ctx.moveTo(clientX + 12, topY + 12);
      ctx.bezierCurveTo(
        clientX + width * 0.14,
        botY,
        clientX + width * 0.25,
        botY,
        targetX - 16,
        botY
      );
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.12)';
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(clientX + 12, topY + 12);
      ctx.bezierCurveTo(
        clientX + width * 0.14,
        botY,
        clientX + width * 0.25,
        botY,
        targetX - 16,
        botY
      );
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Direct highway subtle label
      ctx.textAlign = 'center';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(110, 231, 183, 0.78)';
      ctx.fillText('SPLIT-TUNNEL BYPASS  •  *.RU / SBER / OZON', width * 0.49, botY - 11);

      // TSPU / DPI Firewall glowing shield gate across top lane
      const wallTop = topY - 46;
      const wallBot = topY + 46;

      // Translucent crimson glow behind gate
      const wallGlow = ctx.createLinearGradient(dpiX - 18, topY, dpiX + 18, topY);
      wallGlow.addColorStop(0, 'rgba(244, 63, 94, 0)');
      wallGlow.addColorStop(0.5, 'rgba(244, 63, 94, 0.16)');
      wallGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = wallGlow;
      ctx.fillRect(dpiX - 18, wallTop, 36, wallBot - wallTop);

      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dpiX, wallTop);
      ctx.lineTo(dpiX, wallBot);
      ctx.stroke();
      ctx.restore();

      // Animated DPI scanner laser bead
      const scanY = wallTop + ((Math.sin(phase) + 1) / 2) * (wallBot - wallTop);
      ctx.beginPath();
      ctx.arc(dpiX, scanY, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = '#FB7185';
      ctx.fill();

      // Crisp legible pill tags above & below DPI wall
      drawPill(
        dpiX,
        wallTop - 15,
        'TSPU / DPI',
        'rgba(251, 113, 133, 0.45)',
        'rgba(136, 19, 55, 0.55)',
        '#FDA4AF'
      );
      drawPill(
        dpiX,
        wallBot + 16,
        '10–20B FRAGMENT',
        'rgba(56, 189, 248, 0.35)',
        'rgba(12, 74, 110, 0.55)',
        '#7DD3FC'
      );

      // Animated encrypted packets & micro-fragments
      for (const p of packets) {
        if (!reducedMotion) {
          p.t += p.speed;
          if (p.t > 1) p.t = 0;
        }

        if (p.lane === 'stealth') {
          const x = clientX + 18 + p.t * (targetX - clientX - 36);
          const nearDpi = Math.abs(x - dpiX) < width * 0.135;

          if (nearDpi) {
            // Packet visibly splits into 3 bright cyan micro-shards bypassing DPI
            for (let k = -1; k <= 1; k++) {
              const fx = x + k * 8;
              const fy = topY + k * 6.5;
              ctx.fillStyle = '#38BDF8';
              roundRectPath(fx - 3.5, fy - 2, 7, 4, 1.5);
              ctx.fill();
            }
          } else {
            const pastEdge = x > edgeX;
            const color = pastEdge ? '#34D399' : '#38BDF8';
            const grad = ctx.createLinearGradient(x - 24, topY, x + 4, topY);
            grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
            grad.addColorStop(1, color);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(x - 24, topY);
            ctx.lineTo(x + 2, topY);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(x + 2, topY, 3.2, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
          }
        } else {
          const t = p.t;
          const x0 = clientX + 12;
          const y0 = topY + 12;
          const x1 = clientX + width * 0.14;
          const y1 = botY;
          const x2 = clientX + width * 0.25;
          const y2 = botY;
          const x3 = targetX - 16;
          const y3 = botY;
          const mt = 1 - t;
          const x =
            mt * mt * mt * x0 +
            3 * mt * mt * t * x1 +
            3 * mt * t * t * x2 +
            t * t * t * x3;
          const y =
            mt * mt * mt * y0 +
            3 * mt * mt * t * y1 +
            3 * mt * t * t * y2 +
            t * t * t * y3;

          ctx.beginPath();
          ctx.arc(x, y, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = '#34D399';
          ctx.fill();
        }
      }

      const activeMeta = nodeLabelRef.current;

      // Illuminated topology nodes
      drawNode(clientX, topY, 'CLIENT', 'Happ • Xray', '#E2E8F0', 'rgba(226, 232, 240, 0.28)', false);
      drawNode(
        edgeX,
        topY,
        `REALITY • ${activeMeta.cc}`,
        `TLS 1.3 • ${activeMeta.ping}ms`,
        '#38BDF8',
        'rgba(56, 189, 248, 0.35)',
        true
      );
      drawNode(targetX, topY, 'GEMINI', 'HTTP 200 OK', '#34D399', 'rgba(52, 211, 153, 0.35)', true);
      drawNode(targetX, botY, 'RU DIRECT', 'Banks • 8ms', '#34D399', 'rgba(52, 211, 153, 0.28)', false);

      if (!reducedMotion) {
        phase += 0.04;
      }
    };

    const loop = () => {
      if (isVisible) draw();
      rafId = window.requestAnimationFrame(loop);
    };

    draw();
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <div dir="ltr" className="hairline-frame relative overflow-hidden rounded-2xl">
      {/* Crisp luminous Cyan->Emerald specular rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 4%, #38BDF8 38%, #34D399 68%, transparent 96%)',
        }}
      />

      {/* Luminous Top Status Bar */}
      <div className="flex items-center justify-between border-b border-slate-400/15 bg-[#131E36]/90 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34D399] opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#34D399]" />
          </span>
          <span className="font-mono-tech text-[11px] font-semibold tracking-wider text-slate-100">
            LIVE TOPOLOGY
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono-tech inline-flex items-center gap-2 rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-white">
            <CountryFlag code={currentNode.cc} name={currentNode.name} size="xs" />
            <span>{currentNode.name}</span>
            <span className="font-semibold text-[#34D399]">{currentNode.ping}ms</span>
          </span>
        </div>
      </div>

      {/* Illuminated 60fps Canvas Viewport */}
      <div
        ref={wrapRef}
        className="dot-matrix relative h-[255px] w-full bg-[#0D1527] sm:h-[285px]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {/* Interactive Clickable Country Selector Strip (Real SVG Flags!) */}
      <div className="border-t border-slate-400/15 bg-[#10192D] px-3.5 py-2.5">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {nodes.map((node, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={node.cc}
                type="button"
                onClick={() => {
                  setEgressIdx(idx);
                  setUserPinned(true);
                }}
                className={`font-mono-tech inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-medium transition ${
                  isSelected
                    ? 'border-sky-400/50 bg-sky-500/18 text-white'
                    : 'border-slate-400/15 bg-slate-800/45 text-slate-300 hover:border-slate-300/35 hover:text-white'
                }`}
              >
                <CountryFlag code={node.cc} name={node.name} size="xs" />
                <span>{node.name}</span>
                <span className="text-[#34D399]">{node.ping}ms</span>
              </button>
            );
          })}
          {countries && countries.length > 8 && (
            <span className="font-mono-tech shrink-0 rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[10px] font-semibold text-sky-300">
              +{countries.length - 8}
            </span>
          )}
        </div>
      </div>

      {/* Bottom Precision Telemetry Strip */}
      <div className="grid grid-cols-3 divide-x divide-slate-400/15 border-t border-slate-400/15 bg-[#131E36]/90 font-mono-tech text-[10px]">
        <div className="px-3.5 py-2.5">
          <div className="text-slate-400">PROTOCOL</div>
          <div className="mt-0.5 font-semibold text-white">VLESS REALITY</div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-slate-400">ACTIVE POOL</div>
          <div className="mt-0.5 font-semibold text-[#38BDF8]">
            {activeServers > 0 ? `${activeServers} verified` : '100+ nodes'}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-slate-400">AVG RU PING</div>
          <div className="mt-0.5 font-semibold text-[#34D399]">
            {avgPing ? `${avgPing} ms` : '~60 ms'}
          </div>
        </div>
      </div>
    </div>
  );
}
