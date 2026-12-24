import { useEffect, useRef, useState } from 'react';
import type { PublicCountryStat } from '../lib/api';
import { CountryFlag } from './CountryFlag';

interface StealthTunnelCanvasProps {
  countries?: PublicCountryStat[];
  activeServers: number;
  avgPing: number | null;
}

interface Packet {
  t: number; // 0..1 progress
  speed: number;
  lane: 'stealth' | 'direct';
  jitter: number;
}

const DEFAULT_EGRESS = [
  { flag: '🇸🇪', name: 'Stockholm', cc: 'SE', ping: 138 },
  { flag: '🇪🇪', name: 'Tallinn', cc: 'EE', ping: 116 },
  { flag: '🇳🇱', name: 'Amsterdam', cc: 'NL', ping: 164 },
  { flag: '🇩🇪', name: 'Frankfurt', cc: 'DE', ping: 152 },
];

export function StealthTunnelCanvas({
  countries,
  activeServers,
  avgPing,
}: StealthTunnelCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [egressIdx, setEgressIdx] = useState(0);

  const nodes =
    countries && countries.length > 0
      ? countries.slice(0, 8).map((c) => ({
          flag: c.flag,
          name: c.country_name,
          cc: c.country_code,
          ping: c.min_ping_ms,
        }))
      : DEFAULT_EGRESS;

  const currentNode = nodes[egressIdx % nodes.length];

  // Cycle active exit display cleanly every 4 seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      setEgressIdx((i) => (i + 1) % Math.max(1, nodes.length));
    }, 4000);
    return () => window.clearInterval(id);
  }, [nodes.length]);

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
    let height = 270;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(220, Math.floor(rect.height));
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
      { t: 0.04, speed: 0.0044, lane: 'stealth', jitter: -5 },
      { t: 0.28, speed: 0.0041, lane: 'stealth', jitter: 4 },
      { t: 0.56, speed: 0.0046, lane: 'stealth', jitter: -3 },
      { t: 0.81, speed: 0.0043, lane: 'stealth', jitter: 5 },
      { t: 0.16, speed: 0.0054, lane: 'direct', jitter: 0 },
      { t: 0.64, speed: 0.0052, lane: 'direct', jitter: 0 },
    ];

    let scanPhase = 0;

    const drawNode = (
      x: number,
      y: number,
      title: string,
      sub: string,
      accent: string
    ) => {
      // Subtle ring
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fillStyle = '#0A0D13';
      ctx.fill();
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = accent;
      ctx.stroke();

      // Core dot
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      // Labels
      ctx.textAlign = 'center';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#f4f4f5';
      ctx.fillText(title, x, y + 30);

      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#71717a';
      ctx.fillText(sub, x, y + 43);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      const padX = Math.max(46, width * 0.11);
      const clientX = padX;
      const dpiX = width * 0.38;
      const edgeX = width * 0.68;
      const targetX = width - padX;

      const topY = height * 0.34;
      const botY = height * 0.74;

      // Subtle architectural guide lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;

      // Stealth tunnel rail (Client -> DPI -> Edge -> Gemini)
      ctx.beginPath();
      ctx.moveTo(clientX + 16, topY);
      ctx.lineTo(targetX - 16, topY);
      ctx.stroke();

      // Direct local rail (Client curves smoothly down to Direct RU Services)
      ctx.beginPath();
      ctx.moveTo(clientX + 12, topY + 12);
      ctx.bezierCurveTo(
        clientX + width * 0.12,
        botY,
        clientX + width * 0.22,
        botY,
        targetX - 16,
        botY
      );
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.stroke();

      // DPI / TSPU Firewall vertical barrier across top lane ONLY
      const wallTop = topY - 46;
      const wallBot = topY + 46;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(dpiX, wallTop);
      ctx.lineTo(dpiX, wallBot);
      ctx.stroke();
      ctx.restore();

      // Animated DPI scanner bead along firewall barrier
      const scanY = wallTop + ((Math.sin(scanPhase) + 1) / 2) * (wallBot - wallTop);
      ctx.beginPath();
      ctx.arc(dpiX, scanY, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(244, 63, 94, 0.75)';
      ctx.fillText('TSPU / DPI', dpiX, wallTop - 8);
      ctx.fillStyle = '#52525b';
      ctx.font = '500 8.5px "JetBrains Mono", monospace';
      ctx.fillText('10–20B FRAGMENT', dpiX, wallBot + 14);

      // Draw animated packets
      for (const p of packets) {
        if (!reducedMotion) {
          p.t += p.speed;
          if (p.t > 1) p.t = 0;
        }

        if (p.lane === 'stealth') {
          const x = clientX + 16 + p.t * (targetX - clientX - 32);
          const nearDpi = Math.abs(x - dpiX) < width * 0.14;

          if (nearDpi) {
            // Packet visibly splits into 3 micro-fragments bypassing DPI wall!
            for (let k = -1; k <= 1; k++) {
              const fx = x + k * 7;
              const fy = topY + k * 5.5;
              ctx.fillStyle = '#06D6F2';
              ctx.fillRect(fx - 2.5, fy - 1.5, 5, 3);
            }
          } else {
            // Reassembled high-speed encrypted pulse
            const pastEdge = x > edgeX;
            const color = pastEdge ? '#10B981' : '#06D6F2';
            const grad = ctx.createLinearGradient(x - 18, topY, x + 4, topY);
            grad.addColorStop(0, 'rgba(6, 214, 242, 0)');
            grad.addColorStop(1, color);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(x - 18, topY);
            ctx.lineTo(x + 2, topY);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(x + 2, topY, 2.8, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
          }
        } else {
          // Direct RU split-tunnel bezier interpolation
          const t = p.t;
          const x0 = clientX + 12;
          const y0 = topY + 12;
          const x1 = clientX + width * 0.12;
          const y1 = botY;
          const x2 = clientX + width * 0.22;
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
          ctx.arc(x, y, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = '#10B981';
          ctx.fill();
        }
      }

      // Draw crisp topology nodes
      drawNode(clientX, topY, 'CLIENT', 'Happ • Xray', '#e4e4e7');
      drawNode(edgeX, topY, 'REALITY', 'TLS 1.3 Edge', '#06D6F2');
      drawNode(targetX, topY, 'GEMINI', '200 OK', '#10B981');
      drawNode(targetX, botY, 'RU DIRECT', 'Banks • 8ms', '#10B981');

      if (!reducedMotion) {
        scanPhase += 0.035;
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
      {/* Top subtle specular highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 5%, rgba(6, 214, 242, 0.45) 50%, transparent 95%)',
        }}
      />

      {/* Minimal Technical Header Bar */}
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#090D16] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
          <span className="font-mono-tech text-[11px] font-medium text-zinc-300">
            LIVE TOPOLOGY
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono-tech inline-flex items-center gap-2 rounded-md border border-white/[0.09] bg-white/[0.04] px-2.5 py-1 text-[10px] text-zinc-200">
            <CountryFlag code={currentNode.cc} name={currentNode.name} size="xs" />
            <span>{currentNode.name}</span>
            <span className="text-[#10B981]">{currentNode.ping}ms</span>
          </span>
        </div>
      </div>

      {/* Interactive 60fps Canvas Viewport */}
      <div ref={wrapRef} className="dot-matrix relative h-[245px] w-full sm:h-[275px]">
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {/* Bottom Precision Telemetry Strip */}
      <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-t border-white/[0.08] bg-[#090D16] font-mono-tech text-[10px]">
        <div className="px-3.5 py-2.5">
          <div className="text-zinc-500">PROTOCOL</div>
          <div className="mt-0.5 font-semibold text-zinc-200">VLESS REALITY</div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-zinc-500">ACTIVE POOL</div>
          <div className="mt-0.5 font-semibold text-[#06D6F2]">
            {activeServers > 0 ? `${activeServers} verified` : '100+ nodes'}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-zinc-500">AVG RU PING</div>
          <div className="mt-0.5 font-semibold text-[#10B981]">
            {avgPing ? `${avgPing} ms` : '~60 ms'}
          </div>
        </div>
      </div>
    </div>
  );
}
