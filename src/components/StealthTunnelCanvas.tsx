import { useEffect, useRef, useState } from 'react';
import { Activity, ShieldAlert, ShieldCheck } from 'lucide-react';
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
  lane: 'stealth' | 'return' | 'direct';
  strand: -1 | 0 | 1;
  burst?: boolean;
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

interface FloatingTag {
  x: number;
  y: number;
  vy: number;
  text: string;
  life: number;
  color: string;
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

const SNI_MASKS = ['yandex.ru', 'microsoft.com', 'apple.com', 'icloud.com', 'vk.com'];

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
  const currentSni = SNI_MASKS[activeIndex % SNI_MASKS.length];

  const stateRef = useRef({
    cc: currentNode.cc,
    name: currentNode.name,
    ping: currentNode.ping,
    count: currentNode.count,
    sni: currentSni,
    simMode,
    target: currentTarget,
    hoveredZone,
  });
  stateRef.current = {
    cc: currentNode.cc,
    name: currentNode.name,
    ping: currentNode.ping,
    count: currentNode.count,
    sni: currentSni,
    simMode,
    target: currentTarget,
    hoveredZone,
  };

  const burstQueueRef = useRef<('stealth' | 'direct')[]>([]);
  const pulseRippleRef = useRef<{ zone: 'edge' | 'dpi' | 'target' | 'direct' } | null>(null);

  const triggerBurst = (lane: 'stealth' | 'direct') => {
    burstQueueRef.current.push(lane, lane, lane);
  };

  useEffect(() => {
    if (userPinned) return;
    const id = window.setInterval(() => {
      setEgressIdx((i) => (i + 1) % Math.max(1, nodes.length));
      pulseRippleRef.current = { zone: 'edge' };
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
    let height = 290;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(245, Math.floor(rect.height));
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
      { t: 0.0, speed: 0.0046, lane: 'stealth', strand: 0 },
      { t: 0.25, speed: 0.0044, lane: 'stealth', strand: -1 },
      { t: 0.5, speed: 0.0046, lane: 'stealth', strand: 1 },
      { t: 0.75, speed: 0.0044, lane: 'stealth', strand: 0 },
      // Bidirectional return ACK stream (Target -> Client)
      { t: 0.15, speed: 0.0038, lane: 'return', strand: 1 },
      { t: 0.65, speed: 0.0038, lane: 'return', strand: -1 },
      // Russian local direct split-tunnel packets
      { t: 0.12, speed: 0.0037, lane: 'direct', strand: 0 },
      { t: 0.58, speed: 0.0037, lane: 'direct', strand: 0 },
    ];

    const ripples: Ripple[] = [];
    const sparks: Spark[] = [];
    const tags: FloatingTag[] = [];
    let phase = 0;
    let wallImpactFlash = 0;

    const getCoords = () => {
      const padX = Math.max(48, width * 0.105);
      const clientX = padX;
      const dpiX = width * 0.36;
      const edgeX = width * 0.65;
      const targetX = width - padX;
      const topY = height * 0.34;
      const botY = height * 0.76;
      return { clientX, dpiX, edgeX, targetX, topY, botY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { clientX, dpiX, edgeX, targetX, topY, botY } = getCoords();

      const dist = (x: number, y: number) => Math.hypot(mx - x, my - y);
      if (dist(clientX, topY) < 32) setHoveredZone('client');
      else if (Math.abs(mx - dpiX) < 28 && my > topY - 62 && my < topY + 62)
        setHoveredZone('dpi');
      else if (dist(edgeX, topY) < 34) setHoveredZone('edge');
      else if (dist(targetX, topY) < 32) setHoveredZone('target');
      else if (dist(targetX, botY) < 32) setHoveredZone('direct');
      else setHoveredZone(null);
    };

    const handlePointerLeave = () => setHoveredZone(null);

    const handleClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const { dpiX, edgeX, targetX, topY, botY } = getCoords();

      if (Math.abs(mx - dpiX) < 30 && my > topY - 62 && my < topY + 62) {
        setSimMode((m) => (m === 'stealth' ? 'blocked' : 'stealth'));
        return;
      }
      if (Math.hypot(mx - targetX, my - botY) < 34) {
        setTargetId('ru_bank');
        pulseRippleRef.current = { zone: 'direct' };
        triggerBurst('direct');
        return;
      }
      if (Math.hypot(mx - edgeX, my - topY) < 36) {
        setEgressIdx((i) => (i + 1) % Math.max(1, nodes.length));
        setUserPinned(true);
        pulseRippleRef.current = { zone: 'edge' };
        triggerBurst('stealth');
        return;
      }

      triggerBurst(stateRef.current.target.lane);
      ripples.push({
        x: mx,
        y: my,
        r: 4,
        maxR: 42,
        alpha: 0.65,
        color: stateRef.current.simMode === 'stealth' ? '45, 212, 191' : '244, 63, 94',
      });
    };

    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerleave', handlePointerLeave);
    canvas.addEventListener('click', handleClick);

    const roundRectPath = (x: number, y: number, w: number, h: number, r: number) => {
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
      const ph = 18;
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

    // Custom crisp vector glyphs drawn inside each node pod
    const drawNodeGlyph = (
      x: number,
      y: number,
      kind: 'client' | 'portal' | 'target' | 'bank',
      color: string,
      targetIdVal?: TargetId
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (kind === 'client') {
        // Sleek mobile/device frame
        roundRectPath(x - 4.5, y - 7, 9, 14, 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y + 4.2, 0.9, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'portal') {
        // Precision Shield + Lock Core
        ctx.beginPath();
        ctx.moveTo(x, y - 7.5);
        ctx.lineTo(x + 6.2, y - 4.2);
        ctx.lineTo(x + 5.5, y + 2.2);
        ctx.quadraticCurveTo(x, y + 7.5, x, y + 7.5);
        ctx.quadraticCurveTo(x, y + 7.5, x - 5.5, y + 2.2);
        ctx.lineTo(x - 6.2, y - 4.2);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y - 0.5, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'target') {
        if (targetIdVal === 'youtube') {
          // Crisp Play Triangle
          ctx.beginPath();
          ctx.moveTo(x - 3.5, y - 5);
          ctx.lineTo(x + 5.5, y);
          ctx.lineTo(x - 3.5, y + 5);
          ctx.closePath();
          ctx.fill();
        } else {
          // 4-point Gemini / AI Star Spark
          ctx.beginPath();
          ctx.moveTo(x, y - 7.5);
          ctx.quadraticCurveTo(x + 1.2, y - 1.2, x + 7.5, y);
          ctx.quadraticCurveTo(x + 1.2, y + 1.2, x, y + 7.5);
          ctx.quadraticCurveTo(x - 1.2, y + 1.2, x - 7.5, y);
          ctx.quadraticCurveTo(x - 1.2, y - 1.2, x, y - 7.5);
          ctx.closePath();
          ctx.fill();
        }
      } else if (kind === 'bank') {
        // Minimalist Bank Temple / Direct Pillar Icon
        ctx.beginPath();
        ctx.moveTo(x - 6.5, y - 2.5);
        ctx.lineTo(x, y - 6.8);
        ctx.lineTo(x + 6.5, y - 2.5);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 4.2, y - 1.5);
        ctx.lineTo(x - 4.2, y + 4.5);
        ctx.moveTo(x, y - 1.5);
        ctx.lineTo(x, y + 4.5);
        ctx.moveTo(x + 4.2, y - 1.5);
        ctx.lineTo(x + 4.2, y + 4.5);
        ctx.moveTo(x - 6.5, y + 5.2);
        ctx.lineTo(x + 6.5, y + 5.2);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawPod = (
      x: number,
      y: number,
      title: string,
      sub: string,
      ringColor: string,
      glyphColor: string,
      kind: 'client' | 'portal' | 'target' | 'bank',
      highlighted: boolean,
      isPortalCenterpiece = false,
      targetIdVal?: TargetId
    ) => {
      // Ambient radial halo
      const haloR = isPortalCenterpiece ? 40 : highlighted ? 32 : 24;
      const halo = ctx.createRadialGradient(x, y, 4, x, y, haloR);
      if (isPortalCenterpiece) {
        halo.addColorStop(0, ringColor.replace(/[\d.]+\)$/, '0.26)'));
        halo.addColorStop(1, 'rgba(45, 212, 191, 0)');
      } else if (highlighted) {
        halo.addColorStop(0, 'rgba(45, 212, 191, 0.24)');
        halo.addColorStop(1, 'rgba(45, 212, 191, 0)');
      } else {
        halo.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
        halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Dual Counter-Rotating NULLGATE Portal Rings on REALITY Edge
      if (isPortalCenterpiece) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(phase * 0.55);
        ctx.beginPath();
        ctx.arc(0, 0, 27, 0, Math.PI * 2);
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-phase * 0.85);
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0.2, Math.PI * 1.45);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.restore();
      }

      // Sculpted Pod Disc
      const r = isPortalCenterpiece ? 18 : 16.5;
      const fillGrad = ctx.createLinearGradient(x, y - r, x, y + r);
      fillGrad.addColorStop(0, highlighted ? '#272E3D' : '#202532');
      fillGrad.addColorStop(1, '#141720');
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = fillGrad;
      ctx.fill();
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = highlighted || isPortalCenterpiece ? 1.8 : 1.35;
      ctx.stroke();

      drawNodeGlyph(x, y, kind, glyphColor, targetIdVal);

      // Crisp Non-Overlapping Labels
      ctx.textAlign = 'center';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F3F4F6';
      ctx.fillText(title, x, y + (isPortalCenterpiece ? 38 : 33));

      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(sub, x, y + (isPortalCenterpiece ? 51 : 45));
    };

    // Smooth curved point along upper stealth fiber strand (-1, 0, +1)
    const stealthFiberPoint = (
      x0: number,
      x1: number,
      yBase: number,
      t: number,
      strand: -1 | 0 | 1
    ) => {
      const x = x0 + t * (x1 - x0);
      const bow = strand * Math.sin(t * Math.PI) * 14;
      return { x, y: yBase + bow };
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
        const strand = ([-1, 0, 1] as const)[Math.floor(Math.random() * 3)];
        packets.push({
          t: 0.01,
          speed: lane === 'stealth' ? 0.0074 : 0.0066,
          lane,
          strand,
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
          maxR: 48,
          alpha: 0.7,
          color: z === 'dpi' && !isStealth ? '244, 63, 94' : '45, 212, 191',
        });
      }

      // Subtle atmospheric illumination behind the REALITY Portal Ring
      const stageGlow = ctx.createRadialGradient(edgeX, topY, 8, edgeX, topY, width * 0.44);
      stageGlow.addColorStop(
        0,
        isStealth ? 'rgba(45, 212, 191, 0.14)' : 'rgba(244, 63, 94, 0.10)'
      );
      stageGlow.addColorStop(0.55, isStealth ? 'rgba(14, 78, 110, 0.06)' : 'rgba(244, 63, 94, 0.03)');
      stageGlow.addColorStop(1, 'rgba(18, 20, 26, 0)');
      ctx.fillStyle = stageGlow;
      ctx.fillRect(0, 0, width, height);

      // Subtle Radar Horizon Arcs inside the viewport
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;
      for (const rad of [62, 108, 158]) {
        ctx.beginPath();
        ctx.arc(edgeX, topY, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Precision ruler ticks along top
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      for (let x = 20; x < width - 16; x += 24) {
        ctx.fillRect(x, 7, 1, x % 96 === 20 ? 6 : 3);
      }

      // 1. MULTI-STRAND OPTICAL FIBER CONDUIT (Client -> REALITY -> Target)
      const fiberStart = clientX + 18;
      const fiberEnd = targetX - 18;
      const strands: (-1 | 0 | 1)[] = [-1, 0, 1];

      for (const strand of strands) {
        ctx.beginPath();
        for (let s = 0; s <= 32; s++) {
          const t = s / 32;
          const pt = stealthFiberPoint(fiberStart, fiberEnd, topY, t, strand);
          if (s === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }

        const grad = ctx.createLinearGradient(fiberStart, topY, fiberEnd, topY);
        if (isStealth) {
          const alphaScale = strand === 0 ? 1 : 0.42;
          grad.addColorStop(0, `rgba(226, 232, 240, ${(0.24 * alphaScale).toFixed(2)})`);
          grad.addColorStop(0.5, `rgba(45, 212, 191, ${(0.68 * alphaScale).toFixed(2)})`);
          grad.addColorStop(1, `rgba(16, 185, 129, ${(0.58 * alphaScale).toFixed(2)})`);
        } else {
          const alphaScale = strand === 0 ? 1 : 0.35;
          grad.addColorStop(0, `rgba(244, 63, 94, ${(0.55 * alphaScale).toFixed(2)})`);
          grad.addColorStop(0.32, `rgba(244, 63, 94, ${(0.65 * alphaScale).toFixed(2)})`);
          grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.06)');
          grad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = strand === 0 ? (isDirectFocus ? 1.3 : 1.9) : 1;
        ctx.stroke();
      }

      // 2. LOWER DIRECT SPLIT-TUNNEL BYPASS HIGHWAY (Clean S-Curve underneath DPI)
      ctx.beginPath();
      ctx.moveTo(clientX + 12, topY + 14);
      ctx.bezierCurveTo(
        clientX + width * 0.14,
        botY,
        clientX + width * 0.28,
        botY,
        targetX - 18,
        botY
      );
      const dirGrad = ctx.createLinearGradient(clientX, topY, targetX, botY);
      dirGrad.addColorStop(0, isDirectFocus ? 'rgba(45, 212, 191, 0.45)' : 'rgba(255,255,255,0.16)');
      dirGrad.addColorStop(1, isDirectFocus ? 'rgba(16, 185, 129, 0.78)' : 'rgba(148,163,184,0.28)');
      ctx.strokeStyle = dirGrad;
      ctx.lineWidth = isDirectFocus ? 2.1 : 1.35;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '500 9px "JetBrains Mono", monospace';
      ctx.fillStyle = isDirectFocus ? '#5EEAD4' : '#858B9B';
      ctx.fillText('DIRECT BYPASS  ·  *.RU / SBER / OZON', width * 0.49, botY - 10);

      // 3. TRANSLUCENT VERTICAL TSPU / DPI PRISM GATE
      const wallTop = topY - 48;
      const wallBot = topY + 48;
      const prismW = isStealth ? 16 : 22;
      const wallShake = !isStealth && wallImpactFlash > 0 ? Math.sin(phase * 18) * 1.5 : 0;
      const wx = dpiX + wallShake;

      // Glowing prism body
      const prismGrad = ctx.createLinearGradient(wx - prismW / 2, wallTop, wx + prismW / 2, wallTop);
      prismGrad.addColorStop(0, 'rgba(244, 63, 94, 0)');
      prismGrad.addColorStop(
        0.5,
        isStealth
          ? 'rgba(244, 63, 94, 0.14)'
          : `rgba(244, 63, 94, ${(0.24 + wallImpactFlash * 0.24).toFixed(2)})`
      );
      prismGrad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = prismGrad;
      ctx.fillRect(wx - prismW / 2, wallTop, prismW, wallBot - wallTop);

      // Core vertical DPI laser beam
      ctx.save();
      ctx.setLineDash(isStealth ? [4, 4] : []);
      ctx.strokeStyle = isStealth ? 'rgba(244, 63, 94, 0.62)' : 'rgba(251, 113, 133, 0.95)';
      ctx.lineWidth = isStealth ? 1.4 : 2.3;
      ctx.beginPath();
      ctx.moveTo(wx, wallTop);
      ctx.lineTo(wx, wallBot);
      ctx.stroke();
      ctx.restore();

      // Sweeping optical DPI scanner bead
      const scanY = wallTop + ((Math.sin(phase * 1.15) + 1) / 2) * (wallBot - wallTop);
      ctx.beginPath();
      ctx.arc(wx, scanY, isStealth ? 3 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FB7185';
      ctx.fill();

      if (wallImpactFlash > 0) wallImpactFlash = Math.max(0, wallImpactFlash - 0.05);

      drawPill(
        wx,
        wallTop - 15,
        isStealth ? 'TSPU / DPI PRISM' : 'TSPU · BLOCKING',
        isStealth ? 'rgba(244, 63, 94, 0.38)' : 'rgba(244, 63, 94, 0.78)',
        'rgba(32, 18, 25, 0.95)',
        '#FDA4AF'
      );
      drawPill(
        wx,
        wallBot + 15,
        isStealth ? '10–20B FRAGMENT' : 'TCP RST · DROPPED',
        isStealth ? 'rgba(45, 212, 191, 0.34)' : 'rgba(244, 63, 94, 0.48)',
        '#171B24',
        isStealth ? '#5EEAD4' : '#FDA4AF'
      );

      // 4. ANIMATE BIDIRECTIONAL + FRAGMENTING PACKETS
      const dpiRatio = (dpiX - fiberStart) / (fiberEnd - fiberStart);

      for (let i = packets.length - 1; i >= 0; i--) {
        const p = packets[i];
        if (!reducedMotion) {
          p.t += p.speed;
        }

        if (p.lane === 'stealth') {
          // Collision against DPI Prism in NO STEALTH mode
          if (!isStealth && p.t >= dpiRatio - 0.02) {
            if (!reducedMotion) {
              wallImpactFlash = 1;
              for (let s = 0; s < 6; s++) {
                sparks.push({
                  x: dpiX - 3,
                  y: topY + (Math.random() - 0.5) * 10,
                  vx: -(1.2 + Math.random() * 2.2),
                  vy: (Math.random() - 0.5) * 2.8,
                  life: 1,
                });
              }
              ripples.push({
                x: dpiX,
                y: topY,
                r: 4,
                maxR: 26,
                alpha: 0.65,
                color: '244, 63, 94',
              });
              if (tags.length < 4) {
                tags.push({
                  x: dpiX - 18,
                  y: topY - 12,
                  vy: -0.55,
                  text: Math.random() > 0.5 ? 'RST' : 'DROP',
                  life: 1,
                  color: '#FDA4AF',
                });
              }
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
              ripples.push({
                x: targetX,
                y: topY,
                r: 14,
                maxR: 34,
                alpha: 0.55,
                color: '16, 185, 129',
              });
              packets.splice(i, 1);
              continue;
            }
            p.t = 0;
          }

          const pt = stealthFiberPoint(fiberStart, fiberEnd, topY, p.t, p.strand);
          const distToDpi = Math.abs(pt.x - dpiX);
          const nearDpi = isStealth && distToDpi < width * 0.14;

          if (nearDpi) {
            // Shatter dynamically into 4 staggered micro-fragments weaving past DPI!
            const intensity = 1 - distToDpi / (width * 0.14);
            for (let k = -1.5; k <= 1.5; k += 1) {
              const fx = pt.x + k * (4.5 + intensity * 4.5);
              const fy = pt.y + k * (3.5 + intensity * 6.5);
              ctx.fillStyle = p.burst ? '#FFFFFF' : '#2DD4BF';
              roundRectPath(fx - 3.6, fy - 1.6, 7.2, 3.2, 1.3);
              ctx.fill();
            }
          } else {
            const tailPt = stealthFiberPoint(
              fiberStart,
              fiberEnd,
              topY,
              Math.max(0, p.t - (p.burst ? 0.08 : 0.055)),
              p.strand
            );
            const grad = ctx.createLinearGradient(tailPt.x, tailPt.y, pt.x, pt.y);
            grad.addColorStop(
              0,
              isStealth ? 'rgba(45, 212, 191, 0)' : 'rgba(251, 113, 133, 0)'
            );
            grad.addColorStop(1, isStealth ? '#2DD4BF' : '#FB7185');
            ctx.strokeStyle = grad;
            ctx.lineWidth = p.burst ? 2.8 : 2.1;
            ctx.beginPath();
            ctx.moveTo(tailPt.x, tailPt.y);
            ctx.lineTo(pt.x, pt.y);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(pt.x, pt.y, p.burst ? 3.2 : 2.4, 0, Math.PI * 2);
            ctx.fillStyle = '#F8FAFC';
            ctx.fill();
          }
        } else if (p.lane === 'return') {
          if (!isStealth) continue;
          if (p.t > 1) p.t = 0;
          const rt = 1 - p.t;
          const pt = stealthFiberPoint(fiberStart, fiberEnd, topY, rt, p.strand);
          const tailPt = stealthFiberPoint(
            fiberStart,
            fiberEnd,
            topY,
            Math.min(1, rt + 0.045),
            p.strand
          );
          const rGrad = ctx.createLinearGradient(tailPt.x, tailPt.y, pt.x, pt.y);
          rGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
          rGrad.addColorStop(1, 'rgba(52, 211, 153, 0.72)');
          ctx.strokeStyle = rGrad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(tailPt.x, tailPt.y);
          ctx.lineTo(pt.x, pt.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.9, 0, Math.PI * 2);
          ctx.fillStyle = '#6EE7B7';
          ctx.fill();
        } else {
          if (p.t > 1) {
            if (p.burst) {
              ripples.push({
                x: targetX,
                y: botY,
                r: 14,
                maxR: 34,
                alpha: 0.55,
                color: '45, 212, 191',
              });
              packets.splice(i, 1);
              continue;
            }
            p.t = 0;
          }
          const t = p.t;
          const x0 = clientX + 12;
          const y0 = topY + 14;
          const x1 = clientX + width * 0.14;
          const y1 = botY;
          const x2 = clientX + width * 0.28;
          const y2 = botY;
          const x3 = targetX - 18;
          const y3 = botY;
          const mt = 1 - t;
          const x =
            mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3;
          const y =
            mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3;

          ctx.beginPath();
          ctx.arc(x, y, p.burst || isDirectFocus ? 3.2 : 2.3, 0, Math.PI * 2);
          ctx.fillStyle = isDirectFocus || p.burst ? '#2DD4BF' : '#CBD5E1';
          ctx.fill();
        }
      }

      // Update & draw sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.042;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(251, 113, 133, ${s.life.toFixed(2)})`;
        ctx.fill();
      }

      // Update & draw floating micro-tags (RST / DROP)
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (let i = tags.length - 1; i >= 0; i--) {
        const tg = tags[i];
        tg.y += tg.vy;
        tg.life -= 0.025;
        if (tg.life <= 0) {
          tags.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(253, 164, 175, ${tg.life.toFixed(2)})`;
        ctx.fillText(tg.text, tg.x, tg.y);
      }

      // Update & draw ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 1.3;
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

      // 5. DRAW THE 4 HIGH-CRAFT VECTOR PODS
      const displayPing = st.ping >= 10 ? `${st.ping}ms` : `${st.count} nodes`;

      drawPod(
        clientX,
        topY,
        'CLIENT',
        'Happ · Xray',
        st.hoveredZone === 'client' ? 'rgba(255,255,255,0.68)' : 'rgba(226,232,240,0.3)',
        '#F1F5F9',
        'client',
        st.hoveredZone === 'client'
      );

      drawPod(
        edgeX,
        topY,
        `REALITY · ${st.cc}`,
        isStealth ? `Mask: ${st.sni} · ${displayPing}` : 'UNREACHABLE',
        isStealth ? 'rgba(45, 212, 191, 0.78)' : 'rgba(148, 163, 184, 0.22)',
        isStealth ? '#2DD4BF' : '#64748B',
        'portal',
        st.hoveredZone === 'edge',
        isStealth
      );

      drawPod(
        targetX,
        topY,
        st.target.lane === 'stealth' ? st.target.label.toUpperCase() : 'GEMINI AI',
        isStealth ? 'HTTP 200 OK' : 'TIMED OUT',
        isStealth ? 'rgba(16, 185, 129, 0.7)' : 'rgba(244, 63, 94, 0.55)',
        isStealth ? '#34D399' : '#FB7185',
        'target',
        st.hoveredZone === 'target',
        false,
        st.target.id
      );

      drawPod(
        targetX,
        botY,
        'RU DIRECT',
        'Banks · 8ms',
        isDirectFocus || st.hoveredZone === 'direct'
          ? 'rgba(45, 212, 191, 0.75)'
          : 'rgba(148, 163, 184, 0.26)',
        isDirectFocus ? '#2DD4BF' : '#CBD5E1',
        'bank',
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
      ? 'Click TSPU/DPI Prism to compare NULLGATE Stealth vs Blocked DPI'
      : hoveredZone === 'edge'
        ? `${currentNode.name} (${currentNode.count} verified) · SNI Mask: ${currentSni} · Click to switch`
        : hoveredZone === 'client'
          ? 'Happ Client · Xray-core v26 + Finalmask 10–20B Fragmentation'
          : hoveredZone === 'target'
            ? `${currentTarget.host} · Verified HTTP 200 OK via live Xray tunnel`
            : hoveredZone === 'direct'
              ? 'Native zero-latency bypass for Sber, T-Bank, VTB, Ozon, Gosuslugi'
              : simMode === 'stealth'
                ? currentTarget.lane === 'direct'
                  ? `DIRECT → ${currentTarget.host} · 8ms · Zero VPN overhead`
                  : `TX 14B frag → REALITY [${currentNode.cc}] → ${currentTarget.host} · 200 OK`
                : `TX 517B TLS → TSPU DPI → TCP RST [CONNECTION DROPPED]`;

  return (
    <div
      dir="ltr"
      className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0B0E15]/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_32px_80px_-28px_rgba(0,0,0,0.92)]"
    >
      {/* Crisp subtle platinum-ice top specular edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
      />

      {/* Interactive Mode Switcher Header (macOS / Linear instrument chrome) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-[#0F131C] px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2 w-2 rounded-full ${
              simMode === 'stealth' ? 'bg-[#10B981]' : 'bg-rose-400'
            }`}
          />
          <span className="font-sans text-xs font-medium text-zinc-200">
            Stealth Packet Inspector
          </span>
          <span className="font-mono-tech hidden rounded bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-400 sm:inline">
            :443
          </span>
        </div>

        {/* Clean Monochrome Segmented Simulator Toggle */}
        <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#080A10] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setSimMode('stealth');
              pulseRippleRef.current = { zone: 'edge' };
              triggerBurst('stealth');
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
              simMode === 'stealth'
                ? 'bg-white/[0.11] text-white shadow-xs'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            <ShieldCheck className="h-3 w-3 text-[#2DD4BF]" />
            <span>NULLGATE</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSimMode('blocked');
              pulseRippleRef.current = { zone: 'dpi' };
              triggerBurst('stealth');
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
              simMode === 'blocked'
                ? 'bg-rose-500/18 text-rose-200 ring-1 ring-rose-500/35'
                : 'text-zinc-500 hover:text-zinc-200'
            }`}
          >
            <ShieldAlert className="h-3 w-3" />
            <span>Unprotected</span>
          </button>
        </div>
      </div>

      {/* Quiet Segmented Target Route Bar (Zero repetitive Sparkles/Zap icon clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0C0F17] px-4 py-2">
        <div className="flex flex-wrap items-center gap-1">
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
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'bg-white/[0.09] text-white ring-1 ring-white/[0.14]'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    tgt.lane === 'stealth' ? 'bg-[#38BDF8]' : 'bg-zinc-400'
                  }`}
                />
                <span>{tgt.label}</span>
              </button>
            );
          })}
        </div>

        <span className="font-mono-tech hidden items-center gap-1.5 text-[11px] text-zinc-400 sm:inline-flex">
          <CountryFlag code={currentNode.cc} name={currentNode.name} size="xs" />
          <span className="text-zinc-200">{currentNode.name}</span>
        </span>
      </div>

      {/* Unobstructed Interactive Canvas Viewport */}
      <div
        ref={wrapRef}
        className="dot-matrix relative h-[275px] w-full cursor-pointer bg-[#090C12] sm:h-[295px]"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {/* Live Packet Telemetry + Oscilloscope Bar */}
      <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-[#0D1018] px-4 py-2 font-mono-tech text-[10.5px]">
        <div className="flex min-w-0 items-center gap-2">
          <Activity
            className={`h-3.5 w-3.5 shrink-0 ${
              simMode === 'stealth' ? 'text-zinc-400' : 'text-rose-400'
            }`}
          />
          <span
            className={`truncate ${
              simMode === 'blocked' && !hoveredZone ? 'text-rose-300' : 'text-zinc-300'
            }`}
          >
            {hoverHint}
          </span>
        </div>

        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <svg width="52" height="14" viewBox="0 0 56 16" fill="none" aria-hidden="true">
            {simMode === 'stealth' ? (
              <path
                d="M1 9 L8 9 L12 4 L16 12 L20 7 L25 9 L31 9 L35 3 L39 13 L43 8 L48 9 L55 9"
                stroke="#38BDF8"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="oscilloscope-pulse"
              />
            ) : (
              <path
                d="M1 8 L22 8 L25 3 L28 13 L31 8 L55 8"
                stroke="#FB7185"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="2 2"
              />
            )}
          </svg>
          <span
            className={`text-[9.5px] font-medium ${
              simMode === 'stealth' ? 'text-zinc-300' : 'text-rose-300'
            }`}
          >
            {simMode === 'stealth' ? 'VISION · TLS 1.3' : 'RST DROPPED'}
          </span>
        </div>
      </div>

      {/* Interactive Country Exit Selector with Smooth Right-Edge Fade (no clipped flags!) */}
      <div className="border-t border-white/[0.06] bg-[#0F131C] px-4 py-2.5">
        <div className="edge-fade-x no-scrollbar flex items-center gap-1.5 overflow-x-auto pe-6">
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
                className={`font-mono-tech inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10.5px] font-medium transition ${
                  isSelected
                    ? 'border-white/25 bg-white/[0.1] text-white'
                    : 'border-white/[0.06] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-100'
                }`}
              >
                <CountryFlag code={node.cc} name={node.name} size="xs" />
                <span>{node.name}</span>
                <span className={isSelected ? 'text-[#34D399]' : 'text-zinc-500'}>
                  {node.ping >= 10 ? `${node.ping}ms` : `${node.count}×`}
                </span>
              </button>
            );
          })}
          {countries && countries.length > 8 && (
            <span className="font-mono-tech shrink-0 rounded-md border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[10px] font-medium text-zinc-400">
              +{countries.length - 8}
            </span>
          )}
        </div>
      </div>

      {/* Bottom Precision Spec Bar (Restrained monochrome typography) */}
      <div className="grid grid-cols-3 divide-x divide-white/[0.06] border-t border-white/[0.07] bg-[#0B0E15] px-1 text-[11px]">
        <div className="px-3.5 py-2.5">
          <div className="text-[10px] text-zinc-500">Transport</div>
          <div className="font-mono-tech mt-0.5 font-medium text-zinc-100">REALITY · Vision</div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[10px] text-zinc-500">Verified Fleet</div>
          <div className="font-mono-tech mt-0.5 font-medium text-zinc-100">
            {activeServers > 0 ? `${activeServers} online` : 'Live pool'}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[10px] text-zinc-500">Russia RTT</div>
          <div className="font-mono-tech mt-0.5 inline-flex items-center gap-1.5 font-medium text-zinc-100">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            <span>{avgPing ? `${avgPing} ms` : '~110 ms'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
