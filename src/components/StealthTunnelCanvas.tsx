import { useEffect, useRef, useState } from 'react';
import { ShieldAlert, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import type { PublicCountryStat } from '../lib/api';
import { CountryFlag } from './CountryFlag';

interface StealthTunnelCanvasProps {
  countries?: PublicCountryStat[];
  activeServers: number;
  avgPing: number | null;
}

type SimMode = 'stealth' | 'blocked';
type TargetId = 'gemini' | 'youtube' | 'chatgpt' | 'ru_bank';

interface Packet {
  t: number;
  speed: number;
  lane: 'stealth' | 'direct';
  burst?: boolean;
  dead?: boolean;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

const DEFAULT_EGRESS = [
  { name: 'Finland', cc: 'FI', ping: 23, count: 7 },
  { name: 'Germany', cc: 'DE', ping: 33, count: 36 },
  { name: 'France', cc: 'FR', ping: 40, count: 40 },
  { name: 'Netherlands', cc: 'NL', ping: 42, count: 35 },
  { name: 'Switzerland', cc: 'CH', ping: 33, count: 20 },
  { name: 'Sweden', cc: 'SE', ping: 29, count: 18 },
];

const TARGETS: {
  id: TargetId;
  label: string;
  host: string;
  lane: 'stealth' | 'direct';
}[] = [
  { id: 'gemini', label: 'Gemini AI', host: 'gemini.google.com', lane: 'stealth' },
  { id: 'youtube', label: 'YouTube 4K', host: 'youtube.com', lane: 'stealth' },
  { id: 'chatgpt', label: 'ChatGPT', host: 'chatgpt.com', lane: 'stealth' },
  { id: 'ru_bank', label: 'Sber / Ozon', host: 'sberbank.ru', lane: 'direct' },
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
  const [simMode, setSimMode] = useState<SimMode>('stealth');
  const [targetId, setTargetId] = useState<TargetId>('gemini');
  const [hoveredZone, setHoveredZone] = useState<
    null | 'client' | 'dpi' | 'edge' | 'target' | 'direct'
  >(null);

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
  const currentTarget = TARGETS.find((t) => t.id === targetId) ?? TARGETS[0];

  // Live refs for 60fps canvas loop without re-mounting
  const stateRef = useRef({
    cc: currentNode.cc,
    name: currentNode.name,
    ping: currentNode.ping,
    count: currentNode.count,
    simMode,
    target: currentTarget,
    hoveredZone,
  });
  stateRef.current = {
    cc: currentNode.cc,
    name: currentNode.name,
    ping: currentNode.ping,
    count: currentNode.count,
    simMode,
    target: currentTarget,
    hoveredZone,
  };

  // Trigger burst packets on interactive actions
  const burstQueueRef = useRef<('stealth' | 'direct')[]>([]);
  const pulseRippleRef = useRef<{ zone: 'edge' | 'dpi' | 'target' | 'direct' } | null>(null);

  const triggerBurst = (lane: 'stealth' | 'direct') => {
    burstQueueRef.current.push(lane, lane);
  };

  useEffect(() => {
    if (userPinned) return;
    const id = window.setInterval(() => {
      setEgressIdx((i) => (i + 1) % Math.max(1, nodes.length));
    }, 4500);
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
    let height = 295;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(240, Math.floor(rect.height));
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
      { t: 0.24, speed: 0.0044, lane: 'stealth' },
      { t: 0.48, speed: 0.0044, lane: 'stealth' },
      { t: 0.72, speed: 0.0044, lane: 'stealth' },
      { t: 0.14, speed: 0.0036, lane: 'direct' },
      { t: 0.62, speed: 0.0036, lane: 'direct' },
    ];

    const ripples: Ripple[] = [];
    const sparks: Spark[] = [];
    let phase = 0;

    const getCoords = () => {
      const padX = Math.max(48, width * 0.105);
      const clientX = padX;
      const dpiX = width * 0.36;
      const edgeX = width * 0.65;
      const targetX = width - padX;
      const topY = height * 0.36;
      const botY = height * 0.78;
      return { clientX, dpiX, edgeX, targetX, topY, botY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { clientX, dpiX, edgeX, targetX, topY, botY } = getCoords();

      const dist = (x: number, y: number) => Math.hypot(mx - x, my - y);
      if (dist(clientX, topY) < 30) setHoveredZone('client');
      else if (Math.abs(mx - dpiX) < 26 && my > topY - 60 && my < topY + 60)
        setHoveredZone('dpi');
      else if (dist(edgeX, topY) < 32) setHoveredZone('edge');
      else if (dist(targetX, topY) < 30) setHoveredZone('target');
      else if (dist(targetX, botY) < 30) setHoveredZone('direct');
      else setHoveredZone(null);
    };

    const handlePointerLeave = () => setHoveredZone(null);

    const handleClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { dpiX, edgeX, targetX, topY, botY } = getCoords();

      // Clicking DPI toggles stealth vs blocked demo!
      if (Math.abs(mx - dpiX) < 30 && my > topY - 62 && my < topY + 62) {
        setSimMode((m) => (m === 'stealth' ? 'blocked' : 'stealth'));
        return;
      }
      // Clicking RU Direct node sends direct burst
      if (Math.hypot(mx - targetX, my - botY) < 34) {
        setTargetId('ru_bank');
        triggerBurst('direct');
        return;
      }
      // Clicking Edge rotates to next country
      if (Math.hypot(mx - edgeX, my - topY) < 34) {
        setEgressIdx((i) => (i + 1) % Math.max(1, nodes.length));
        setUserPinned(true);
        triggerBurst('stealth');
        return;
      }
      // Any other click fires a live trace burst + ripple
      triggerBurst(stateRef.current.target.lane);
      ripples.push({
        x: mx,
        y: my,
        r: 4,
        maxR: 38,
        alpha: 0.55,
        color: stateRef.current.simMode === 'stealth' ? '45, 212, 191' : '244, 63, 94',
      });
    };

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('click', handleClick);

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
      dotColor: string,
      highlighted: boolean,
      orbitPhase?: number
    ) => {
      // Optional rotating precision shield ring for REALITY Edge
      if (orbitPhase !== undefined) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(orbitPhase);
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.setLineDash([5, 6]);
        ctx.strokeStyle = highlighted
          ? 'rgba(45, 212, 191, 0.75)'
          : 'rgba(45, 212, 191, 0.34)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      if (highlighted) {
        const glow = ctx.createRadialGradient(x, y, 6, x, y, 30);
        glow.addColorStop(0, 'rgba(45, 212, 191, 0.25)');
        glow.addColorStop(1, 'rgba(45, 212, 191, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, 30, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer disc
      ctx.beginPath();
      ctx.arc(x, y, 17, 0, Math.PI * 2);
      ctx.fillStyle = highlighted ? '#232834' : '#1B1E26';
      ctx.fill();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = highlighted ? 1.8 : 1.4;
      ctx.stroke();

      // Inner jewel
      ctx.beginPath();
      ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F3F4F6';
      ctx.fillText(title, x, y + 33);

      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#9298A8';
      ctx.fillText(sub, x, y + 46);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      const st = stateRef.current;
      const isStealth = st.simMode === 'stealth';
      const isDirectFocus = st.target.lane === 'direct';
      const { clientX, dpiX, edgeX, targetX, topY, botY } = getCoords();

      // Drain queued user bursts
      while (burstQueueRef.current.length > 0) {
        const lane = burstQueueRef.current.shift()!;
        packets.push({
          t: 0.01,
          speed: lane === 'stealth' ? 0.0072 : 0.0062,
          lane,
          burst: true,
        });
      }

      if (pulseRippleRef.current) {
        const z = pulseRippleRef.current.zone;
        pulseRippleRef.current = null;
        const rx = z === 'edge' ? edgeX : z === 'dpi' ? dpiX : targetX;
        const ry = z === 'direct' ? botY : topY;
        ripples.push({
          x: rx,
          y: ry,
          r: 14,
          maxR: 42,
          alpha: 0.6,
          color: z === 'dpi' && !isStealth ? '244, 63, 94' : '45, 212, 191',
        });
      }

      // Subtle architectural radar rings behind REALITY Edge
      const stageGlow = ctx.createRadialGradient(
        edgeX,
        topY,
        6,
        edgeX,
        topY,
        width * 0.4
      );
      stageGlow.addColorStop(
        0,
        isStealth ? 'rgba(45, 212, 191, 0.11)' : 'rgba(244, 63, 94, 0.08)'
      );
      stageGlow.addColorStop(1, 'rgba(20, 22, 28, 0)');
      ctx.fillStyle = stageGlow;
      ctx.fillRect(0, 0, width, height);

      // Subtle coordinate ticks along top edge
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      for (let x = 24; x < width - 20; x += 28) {
        ctx.fillRect(x, 8, 1, x % 112 === 24 ? 6 : 3);
      }

      // Top encrypted rail — subtle dual-lane conduit
      const beamGrad = ctx.createLinearGradient(clientX, topY, targetX, topY);
      if (isStealth) {
        beamGrad.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
        beamGrad.addColorStop(0.5, 'rgba(45, 212, 191, 0.65)');
        beamGrad.addColorStop(1, 'rgba(16, 185, 129, 0.55)');
      } else {
        beamGrad.addColorStop(0, 'rgba(244, 63, 94, 0.45)');
        beamGrad.addColorStop(0.32, 'rgba(244, 63, 94, 0.55)');
        beamGrad.addColorStop(0.36, 'rgba(255, 255, 255, 0.08)');
        beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0.06)');
      }

      ctx.beginPath();
      ctx.moveTo(clientX, topY);
      ctx.lineTo(targetX, topY);
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = isDirectFocus ? 1.2 : 1.75;
      ctx.stroke();

      // Lower direct split-tunnel bezier curve
      ctx.beginPath();
      ctx.moveTo(clientX + 12, topY + 12);
      ctx.bezierCurveTo(
        clientX + width * 0.14,
        botY,
        clientX + width * 0.26,
        botY,
        targetX - 16,
        botY
      );
      ctx.strokeStyle = isDirectFocus
        ? 'rgba(45, 212, 191, 0.62)'
        : 'rgba(255, 255, 255, 0.18)';
      ctx.lineWidth = isDirectFocus ? 1.9 : 1.3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = isDirectFocus ? '#5EEAD4' : '#858B9B';
      ctx.fillText('DIRECT SPLIT-TUNNEL  ·  *.RU / SBER / OZON', width * 0.49, botY - 10);

      // TSPU / DPI Laser Barrier
      const wallTop = topY - 46;
      const wallBot = topY + 46;
      ctx.save();
      ctx.setLineDash(isStealth ? [4, 4] : []);
      ctx.strokeStyle = isStealth
        ? 'rgba(244, 63, 94, 0.52)'
        : 'rgba(244, 63, 94, 0.92)';
      ctx.lineWidth = isStealth ? 1.3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(dpiX, wallTop);
      ctx.lineTo(dpiX, wallBot);
      ctx.stroke();
      ctx.restore();

      const scanY = wallTop + ((Math.sin(phase) + 1) / 2) * (wallBot - wallTop);
      ctx.beginPath();
      ctx.arc(dpiX, scanY, isStealth ? 2.8 : 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.95)';
      ctx.fill();

      drawPill(
        dpiX,
        wallTop - 15,
        isStealth ? 'TSPU / DPI' : 'TSPU · BLOCKING',
        isStealth ? 'rgba(244, 63, 94, 0.35)' : 'rgba(244, 63, 94, 0.7)',
        'rgba(34, 21, 27, 0.95)',
        '#FDA4AF'
      );
      drawPill(
        dpiX,
        wallBot + 15,
        isStealth ? '10–20B FRAGMENT' : 'TCP RST · DROPPED',
        isStealth ? 'rgba(45, 212, 191, 0.28)' : 'rgba(244, 63, 94, 0.4)',
        '#1A1D25',
        isStealth ? '#5EEAD4' : '#FDA4AF'
      );

      // Update & draw packets
      const dpiRatio = (dpiX - (clientX + 18)) / (targetX - clientX - 36);

      for (let i = packets.length - 1; i >= 0; i--) {
        const p = packets[i];
        if (!reducedMotion) {
          p.t += p.speed;
        }

        if (p.lane === 'stealth') {
          // In BLOCKED mode, packets collide with DPI wall and shatter into red sparks
          if (!isStealth && p.t >= dpiRatio - 0.015) {
            if (!reducedMotion) {
              for (let s = 0; s < 5; s++) {
                sparks.push({
                  x: dpiX - 2,
                  y: topY + (Math.random() - 0.5) * 6,
                  vx: -(1.1 + Math.random() * 1.9),
                  vy: (Math.random() - 0.5) * 2.4,
                  life: 1,
                });
              }
              ripples.push({
                x: dpiX,
                y: topY,
                r: 3,
                maxR: 22,
                alpha: 0.55,
                color: '244, 63, 94',
              });
            }
            if (p.burst) {
              packets.splice(i, 1);
            } else {
              p.t = 0;
            }
            continue;
          }

          if (p.t > 1) {
            if (p.burst) {
              packets.splice(i, 1);
              continue;
            }
            p.t = 0;
          }

          const x = clientX + 18 + p.t * (targetX - clientX - 36);
          const nearDpi = isStealth && Math.abs(x - dpiX) < width * 0.135;

          if (nearDpi) {
            // 3 micro-fragments smoothly spreading across the DPI scanner
            const spread = 1 - Math.abs(x - dpiX) / (width * 0.135);
            for (let k = -1; k <= 1; k++) {
              const fx = x + k * (5 + spread * 4);
              const fy = topY + k * (4 + spread * 5.5);
              ctx.fillStyle = p.burst ? '#F3F4F6' : '#2DD4BF';
              roundRectPath(fx - 3.5, fy - 1.6, 7, 3.2, 1.2);
              ctx.fill();
            }
          } else {
            const color = isStealth ? '#2DD4BF' : '#FB7185';
            const tail = p.burst ? 28 : 20;
            const grad = ctx.createLinearGradient(x - tail, topY, x + 4, topY);
            grad.addColorStop(
              0,
              isStealth ? 'rgba(45, 212, 191, 0)' : 'rgba(251, 113, 133, 0)'
            );
            grad.addColorStop(1, color);
            ctx.strokeStyle = grad;
            ctx.lineWidth = p.burst ? 2.8 : 2.1;
            ctx.beginPath();
            ctx.moveTo(x - tail, topY);
            ctx.lineTo(x + 2, topY);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(x + 2, topY, p.burst ? 3.2 : 2.5, 0, Math.PI * 2);
            ctx.fillStyle = '#F3F4F6';
            ctx.fill();
          }
        } else {
          if (p.t > 1) {
            if (p.burst) {
              packets.splice(i, 1);
              continue;
            }
            p.t = 0;
          }

          const t = p.t;
          const x0 = clientX + 12;
          const y0 = topY + 12;
          const x1 = clientX + width * 0.14;
          const y1 = botY;
          const x2 = clientX + width * 0.26;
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
          ctx.arc(x, y, p.burst || isDirectFocus ? 3.2 : 2.4, 0, Math.PI * 2);
          ctx.fillStyle = isDirectFocus || p.burst ? '#2DD4BF' : '#D1D5DF';
          ctx.fill();
        }
      }

      // Update & draw red DPI block sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.045;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(251, 113, 133, ${s.life.toFixed(2)})`;
        ctx.fill();
      }

      // Update & draw pulse ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 1.25;
        rp.alpha -= 0.022;
        if (rp.alpha <= 0 || rp.r >= rp.maxR) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rp.color}, ${rp.alpha.toFixed(2)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // Draw the 4 intelligent nodes
      const displayPing = st.ping >= 10 ? `${st.ping}ms` : `${st.count} nodes`;

      drawNode(
        clientX,
        topY,
        'CLIENT',
        'Happ · Xray',
        st.hoveredZone === 'client' ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.24)',
        '#E5E7EB',
        st.hoveredZone === 'client'
      );

      drawNode(
        edgeX,
        topY,
        `REALITY · ${st.cc}`,
        isStealth ? `TLS 1.3 · ${displayPing}` : 'UNREACHABLE',
        isStealth ? 'rgba(45, 212, 191, 0.72)' : 'rgba(255, 255, 255, 0.14)',
        isStealth ? '#2DD4BF' : '#64748B',
        st.hoveredZone === 'edge',
        isStealth ? phase * 0.45 : undefined
      );

      drawNode(
        targetX,
        topY,
        st.target.lane === 'stealth' ? st.target.label.toUpperCase() : 'GEMINI AI',
        isStealth ? 'HTTP 200 OK' : 'TIMED OUT',
        isStealth ? 'rgba(16, 185, 129, 0.65)' : 'rgba(244, 63, 94, 0.45)',
        isStealth ? '#10B981' : '#FB7185',
        st.hoveredZone === 'target'
      );

      drawNode(
        targetX,
        botY,
        'RU DIRECT',
        'Banks · 8ms',
        isDirectFocus || st.hoveredZone === 'direct'
          ? 'rgba(45, 212, 191, 0.7)'
          : 'rgba(255,255,255,0.18)',
        isDirectFocus ? '#2DD4BF' : '#A1A6B3',
        isDirectFocus || st.hoveredZone === 'direct'
      );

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
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('click', handleClick);
      ro.disconnect();
      io.disconnect();
    };
  }, [nodes.length]);

  const hoverHint =
    hoveredZone === 'dpi'
      ? 'Click TSPU/DPI wall to simulate Stealth Bypass vs DPI Block'
      : hoveredZone === 'edge'
        ? `${currentNode.name} (${currentNode.count} verified nodes) · Click to switch exit`
        : hoveredZone === 'client'
          ? 'Happ Client · Xray-core v25 + Finalmask TCP Fragmentation'
          : hoveredZone === 'target'
            ? `${currentTarget.host} · Verified HTTP 200 OK via real tunnel`
            : hoveredZone === 'direct'
              ? 'Zero-latency native routing for Sber, T-Bank, VTB, Ozon, Gosuslugi'
              : simMode === 'stealth'
                ? currentTarget.lane === 'direct'
                  ? `DIRECT → ${currentTarget.host} · 8ms · Zero VPN overhead`
                  : `TX 14B frag → REALITY [${currentNode.cc}] → ${currentTarget.host} · 200 OK`
                : `TX 517B TLS → TSPU DPI → TCP RST [CONNECTION DROPPED]`;

  return (
    <div dir="ltr" className="hairline-frame relative overflow-hidden rounded-2xl">
      {/* Crisp subtle top specular edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#2DD4BF]/35 to-transparent"
      />

      {/* Interactive Mode Switcher Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#1B1E25] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full ${
              simMode === 'stealth' ? 'bg-[#2DD4BF]' : 'bg-rose-400'
            }`}
          />
          <span className="font-mono-tech text-[11px] font-semibold tracking-wider text-[#E5E7EB]">
            LIVE TOPOLOGY
          </span>
        </div>

        {/* Interactive Stealth vs Blocked Simulator Toggle */}
        <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#12141A] p-0.5 font-mono-tech text-[10px]">
          <button
            type="button"
            onClick={() => {
              setSimMode('stealth');
              pulseRippleRef.current = { zone: 'edge' };
              triggerBurst('stealth');
            }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
              simMode === 'stealth'
                ? 'bg-[#2DD4BF]/15 text-[#5EEAD4] ring-1 ring-[#2DD4BF]/30'
                : 'text-[#8C92A4] hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3 w-3" />
            <span>NULLGATE</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSimMode('blocked');
              pulseRippleRef.current = { zone: 'dpi' };
              triggerBurst('stealth');
            }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
              simMode === 'blocked'
                ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/35'
                : 'text-[#8C92A4] hover:text-white'
            }`}
          >
            <ShieldAlert className="h-3 w-3" />
            <span>NO STEALTH</span>
          </button>
        </div>
      </div>

      {/* Interactive Target Route Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#161820] px-4 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {TARGETS.map((tgt) => {
            const active = tgt.id === targetId;
            return (
              <button
                key={tgt.id}
                type="button"
                onClick={() => {
                  setTargetId(tgt.id);
                  if (tgt.lane === 'stealth' && simMode === 'blocked') {
                    setSimMode('stealth');
                  }
                  pulseRippleRef.current = {
                    zone: tgt.lane === 'direct' ? 'direct' : 'target',
                  };
                  triggerBurst(tgt.lane);
                }}
                className={`font-mono-tech inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                  active
                    ? 'border-[#2DD4BF]/40 bg-[#2DD4BF]/12 text-white'
                    : 'border-white/[0.07] bg-white/[0.02] text-[#9298A8] hover:border-white/15 hover:text-white'
                }`}
              >
                {tgt.lane === 'stealth' ? (
                  <Sparkles className="h-2.5 w-2.5 text-[#2DD4BF]" />
                ) : (
                  <Zap className="h-2.5 w-2.5 text-amber-300" />
                )}
                <span>{tgt.label}</span>
              </button>
            );
          })}
        </div>

        <span className="font-mono-tech hidden items-center gap-1.5 text-[10px] text-[#8C92A4] sm:inline-flex">
          <CountryFlag code={currentNode.cc} name={currentNode.name} size="xs" />
          <span className="text-[#E5E7EB]">{currentNode.name}</span>
        </span>
      </div>

      {/* Interactive Canvas Viewport */}
      <div
        ref={wrapRef}
        className="dot-matrix relative h-[265px] w-full cursor-pointer bg-[#12141A] sm:h-[295px]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />

        {/* Live Intelligent Telemetry Readout Strip */}
        <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#161922]/95 px-3 py-1.5 font-mono-tech text-[10px]">
          <span
            className={`truncate ${
              simMode === 'blocked' && !hoveredZone
                ? 'text-rose-300'
                : 'text-[#C5CAD6]'
            }`}
          >
            {hoverHint}
          </span>
          <span className="shrink-0 text-[9px] text-[#6E7382]">CLICK TO TRACE</span>
        </div>
      </div>

      {/* Interactive Country Exit Selector (Real SVG Flags) */}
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
                  pulseRippleRef.current = { zone: 'edge' };
                  triggerBurst('stealth');
                }}
                className={`font-mono-tech inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10px] font-medium transition ${
                  isSelected
                    ? 'border-[#2DD4BF]/40 bg-[#2DD4BF]/10 text-white'
                    : 'border-white/[0.07] bg-white/[0.02] text-[#A1A6B3] hover:border-white/15 hover:text-white'
                }`}
              >
                <CountryFlag code={node.cc} name={node.name} size="xs" />
                <span>{node.name}</span>
                <span className="text-[#2DD4BF]">
                  {node.ping >= 10 ? `${node.ping}ms` : `${node.count}×`}
                </span>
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
