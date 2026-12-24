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
  { name: 'Finland', cc: 'FI', ping: 23, count: 7 },
  { name: 'Germany', cc: 'DE', ping: 33, count: 36 },
  { name: 'France', cc: 'FR', ping: 40, count: 40 },
  { name: 'Netherlands', cc: 'NL', ping: 42, count: 35 },
  { name: 'Switzerland', cc: 'CH', ping: 33, count: 20 },
  { name: 'United Kingdom', cc: 'GB', ping: 44, count: 35 },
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
    }, 3800);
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
      { t: 0.0, speed: 0.004, lane: 'stealth' },
      { t: 0.25, speed: 0.004, lane: 'stealth' },
      { t: 0.5, speed: 0.004, lane: 'stealth' },
      { t: 0.75, speed: 0.004, lane: 'stealth' },
      { t: 0.15, speed: 0.0034, lane: 'direct' },
      { t: 0.55, speed: 0.0034, lane: 'direct' },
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
      ctx.font = '600 9px "JetBrains Mono", monospace';
      const tw = ctx.measureText(text).width;
      const pw = tw + 14;
      const ph = 19;
      roundRectPath(cx - pw / 2, cy - ph / 2, pw, ph, 5);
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
      ringColor: string,
      dotColor: string
    ) => {
      // Subtle matte disc with precision hairline border
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#1E2129';
      ctx.fill();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Inner jewel
      ctx.beginPath();
      ctx.arc(x, y, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F3F4F6';
      ctx.fillText(title, x, y + 31);

      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#9298A8';
      ctx.fillText(sub, x, y + 44);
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

      // Subtle architectural lighting behind edge node
      const stageGlow = ctx.createRadialGradient(
        edgeX,
        topY,
        8,
        edgeX,
        topY,
        width * 0.42
      );
      stageGlow.addColorStop(0, 'rgba(45, 212, 191, 0.08)');
      stageGlow.addColorStop(1, 'rgba(20, 22, 28, 0)');
      ctx.fillStyle = stageGlow;
      ctx.fillRect(0, 0, width, height);

      // Top encrypted rail — clean architectural neutral-to-teal
      const beamGrad = ctx.createLinearGradient(clientX, topY, targetX, topY);
      beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      beamGrad.addColorStop(0.55, 'rgba(45, 212, 191, 0.55)');
      beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0.32)');

      ctx.beginPath();
      ctx.moveTo(clientX, topY);
      ctx.lineTo(targetX, topY);
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Lower direct split-tunnel path (muted slate-grey, calm and readable)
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
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#858B9B';
      ctx.fillText('DIRECT BYPASS  ·  *.RU / SBER / OZON', width * 0.49, botY - 10);

      // Subtle DPI barrier
      const wallTop = topY - 44;
      const wallBot = topY + 44;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.52)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(dpiX, wallTop);
      ctx.lineTo(dpiX, wallBot);
      ctx.stroke();
      ctx.restore();

      const scanY = wallTop + ((Math.sin(phase) + 1) / 2) * (wallBot - wallTop);
      ctx.beginPath();
      ctx.arc(dpiX, scanY, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.fill();

      drawPill(
        dpiX,
        wallTop - 15,
        'TSPU / DPI',
        'rgba(244, 63, 94, 0.32)',
        'rgba(34, 21, 27, 0.92)',
        '#FDA4AF'
      );
      drawPill(
        dpiX,
        wallBot + 15,
        '10–20B FRAGMENT',
        'rgba(255, 255, 255, 0.12)',
        '#1D2028',
        '#C5CAD6'
      );

      // Clean packet flow
      for (const p of packets) {
        if (!reducedMotion) {
          p.t += p.speed;
          if (p.t > 1) p.t = 0;
        }

        if (p.lane === 'stealth') {
          const x = clientX + 18 + p.t * (targetX - clientX - 36);
          const nearDpi = Math.abs(x - dpiX) < width * 0.13;

          if (nearDpi) {
            for (let k = -1; k <= 1; k++) {
              const fx = x + k * 7;
              const fy = topY + k * 6;
              ctx.fillStyle = '#2DD4BF';
              roundRectPath(fx - 3, fy - 1.5, 6, 3, 1);
              ctx.fill();
            }
          } else {
            const grad = ctx.createLinearGradient(x - 20, topY, x + 4, topY);
            grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
            grad.addColorStop(1, '#2DD4BF');
            ctx.strokeStyle = grad;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(x - 20, topY);
            ctx.lineTo(x + 2, topY);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(x + 2, topY, 2.6, 0, Math.PI * 2);
            ctx.fillStyle = '#F3F4F6';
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
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = '#D1D5DF';
          ctx.fill();
        }
      }

      const activeMeta = nodeLabelRef.current;

      drawNode(clientX, topY, 'CLIENT', 'Happ · Xray', 'rgba(255,255,255,0.22)', '#E5E7EB');
      drawNode(
        edgeX,
        topY,
        `REALITY · ${activeMeta.cc}`,
        `TLS 1.3 · ${activeMeta.ping}ms`,
        'rgba(45, 212, 191, 0.65)',
        '#2DD4BF'
      );
      drawNode(targetX, topY, 'GEMINI', 'HTTP 200 OK', 'rgba(255,255,255,0.24)', '#2DD4BF');
      drawNode(targetX, botY, 'RU DIRECT', 'Banks · 8ms', 'rgba(255,255,255,0.18)', '#A1A6B3');

      if (!reducedMotion) {
        phase += 0.032;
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
      {/* Crisp subtle top specular edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent"
      />

      {/* Quiet Editorial Header */}
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#1B1E25] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" />
          <span className="font-mono-tech text-[11px] font-medium tracking-wider text-[#D1D5DF]">
            LIVE TOPOLOGY
          </span>
        </div>

        <span className="font-mono-tech inline-flex items-center gap-2 rounded-md border border-white/[0.09] bg-[#14161B] px-2.5 py-1 text-[11px] font-medium text-[#F3F4F6]">
          <CountryFlag code={currentNode.cc} name={currentNode.name} size="xs" />
          <span>{currentNode.name}</span>
          <span className="text-[#2DD4BF]">{currentNode.ping}ms</span>
        </span>
      </div>

      {/* Graphite Canvas Viewport */}
      <div
        ref={wrapRef}
        className="dot-matrix relative h-[255px] w-full bg-[#14161C] sm:h-[285px]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {/* Interactive Country Strip (Real SVG Flags) */}
      <div className="border-t border-white/[0.08] bg-[#16181F] px-3.5 py-2.5">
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
                className={`font-mono-tech inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10px] font-medium transition ${
                  isSelected
                    ? 'border-white/25 bg-white/[0.09] text-white'
                    : 'border-white/[0.07] bg-white/[0.02] text-[#A1A6B3] hover:border-white/15 hover:text-white'
                }`}
              >
                <CountryFlag code={node.cc} name={node.name} size="xs" />
                <span>{node.name}</span>
                <span className="text-[#2DD4BF]">{node.ping}ms</span>
              </button>
            );
          })}
          {countries && countries.length > 8 && (
            <span className="font-mono-tech shrink-0 rounded-md border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-[#A1A6B3]">
              +{countries.length - 8}
            </span>
          )}
        </div>
      </div>

      {/* Bottom Precision Telemetry Strip */}
      <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] bg-[#1B1E25] font-mono-tech text-[10px]">
        <div className="px-3.5 py-2.5">
          <div className="text-[#7E8494]">PROTOCOL</div>
          <div className="mt-0.5 font-semibold text-[#F3F4F6]">VLESS REALITY</div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[#7E8494]">ACTIVE POOL</div>
          <div className="mt-0.5 font-semibold text-[#F3F4F6]">
            {activeServers > 0 ? `${activeServers} verified` : '350+ nodes'}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[#7E8494]">AVG RU PING</div>
          <div className="mt-0.5 font-semibold text-[#2DD4BF]">
            {avgPing ? `${avgPing} ms` : '~75 ms'}
          </div>
        </div>
      </div>
    </div>
  );
}
