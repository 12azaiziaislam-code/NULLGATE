import { useEffect, useRef } from 'react';

interface SiteBackdropProps {
  /** Quieter intensity for dense workspace views like /profile and /admin */
  subtle?: boolean;
}

interface Point {
  x: number;
  y: number;
}

interface GridPulse {
  x: number;
  y: number;
  dx: number;
  dy: number;
  speed: number;
  length: number;
  nextTurnCoord: number;
  trail: Point[];
  r: number;
  g: number;
  b: number;
  peakAlpha: number;
}

const MAJOR_CELL = 64;
const PIN_PITCH = 32;

const PULSE_PALETTE: ReadonlyArray<{ r: number; g: number; b: number; alpha: number }> = [
  { r: 56, g: 189, b: 248, alpha: 0.36 },  // Arctic Cyan
  { r: 226, g: 232, b: 240, alpha: 0.30 }, // Brushed Platinum
  { r: 16, g: 185, b: 129, alpha: 0.32 },  // Signal Emerald
  { r: 125, g: 211, b: 252, alpha: 0.32 }, // Ice Sky
  { r: 52, g: 211, b: 153, alpha: 0.28 },  // Mint Signal
];

function stageMask(nx: number, ny: number, subtle: boolean): number {
  // Smooth elliptical falloff: richest across upper/center stage, dissolving cleanly into deep obsidian at edges
  const cx = 0.5;
  const cy = subtle ? 0.28 : 0.34;
  const rx = subtle ? 0.54 : 0.62;
  const ry = subtle ? 0.52 : 0.64;
  const dx = (nx - cx) / rx;
  const dy = (ny - cy) / ry;
  const d2 = dx * dx + dy * dy;
  if (d2 >= 1.25) return 0;
  const t = Math.max(0, 1 - d2 / 1.25);
  return t * t * (3 - 2 * t);
}

/**
 * NULLGATE Architectural Fiber-Optic Matrix & Photonic Circuit Backdrop
 *
 * Engineered for flagship 60fps Retina clarity even on low-power devices:
 *  1. Static DPR-matched canvas (redrawn ONLY on resize -> 0% ongoing CPU):
 *     razor-sharp 64px architectural blueprint lattice, 32px machined micro-pins,
 *     and concentric portal blueprint arcs echoing the NULLGATE ring emblem.
 *  2. Active culled DPR canvas (<0.35ms/frame):
 *     interactive optical cursor refraction lens + 90-degree grid-locked photonic
 *     filaments gliding along the 64px rails and illuminating pins as they pass.
 *  3. Scroll-parallax overhead studio skylight (zero muddy low-res smears).
 */
export function SiteBackdrop({ subtle = false }: SiteBackdropProps) {
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const skylightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const staticCanvas = staticCanvasRef.current;
    const activeCanvas = activeCanvasRef.current;
    if (!staticCanvas || !activeCanvas) return;

    const sCtx = staticCanvas.getContext('2d', { alpha: true });
    const aCtx = activeCanvas.getContext('2d', { alpha: true });
    if (!sCtx || !aCtx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const intensity = subtle ? 0.58 : 1;

    // Cursor optical lens state
    let pointerActive = false;
    let targetMx = vw * 0.58;
    let targetMy = vh * 0.34;
    let curMx = targetMx;
    let curMy = targetMy;
    let cursorPresence = 0;

    // Orthogonal grid-locked photonic filaments
    const pulseCount = subtle ? 3 : 5;
    const pulses: GridPulse[] = [];

    const spawnPulse = (index: number, initialScatter = false): GridPulse => {
      const cols = Math.max(4, Math.floor(vw / MAJOR_CELL));
      const rows = Math.max(4, Math.floor(vh / MAJOR_CELL));
      const horizontal = index % 2 === 0;
      const palette = PULSE_PALETTE[index % PULSE_PALETTE.length];
      const speed = (subtle ? 64 : 84) + ((index * 19) % 44);
      const length = (subtle ? 88 : 116) + ((index * 23) % 48);

      if (horizontal) {
        const row = 1 + Math.floor(Math.random() * Math.max(1, rows - 1));
        const dir = Math.random() < 0.5 ? 1 : -1;
        const startX = initialScatter
          ? Math.floor(Math.random() * cols) * MAJOR_CELL
          : dir > 0
            ? -MAJOR_CELL
            : (cols + 1) * MAJOR_CELL;
        const y = row * MAJOR_CELL;
        const nextCol =
          dir > 0
            ? Math.ceil((startX + 1) / MAJOR_CELL)
            : Math.floor((startX - 1) / MAJOR_CELL);
        return {
          x: startX,
          y,
          dx: dir,
          dy: 0,
          speed,
          length,
          nextTurnCoord: nextCol * MAJOR_CELL,
          trail: [{ x: startX - dir * length, y }],
          r: palette.r,
          g: palette.g,
          b: palette.b,
          peakAlpha: palette.alpha * intensity,
        };
      }

      const col = 1 + Math.floor(Math.random() * Math.max(1, cols - 1));
      const dir = Math.random() < 0.55 ? 1 : -1;
      const startY = initialScatter
        ? Math.floor(Math.random() * rows) * MAJOR_CELL
        : dir > 0
          ? -MAJOR_CELL
          : (rows + 1) * MAJOR_CELL;
      const x = col * MAJOR_CELL;
      const nextRow =
        dir > 0
          ? Math.ceil((startY + 1) / MAJOR_CELL)
          : Math.floor((startY - 1) / MAJOR_CELL);
      return {
        x,
        y: startY,
        dx: 0,
        dy: dir,
        speed,
        length,
        nextTurnCoord: nextRow * MAJOR_CELL,
        trail: [{ x, y: startY - dir * length }],
        r: palette.r,
        g: palette.g,
        b: palette.b,
        peakAlpha: palette.alpha * intensity,
      };
    };

    const drawStaticArchitecture = () => {
      sCtx.setTransform(1, 0, 0, 1, 0, 0);
      sCtx.clearRect(0, 0, staticCanvas.width, staticCanvas.height);

      // 1. Segmented 64px architectural blueprint hairlines weighted by smooth stage mask
      const cols = Math.ceil(vw / MAJOR_CELL);
      const rows = Math.ceil(vh / MAJOR_CELL);

      sCtx.lineWidth = 1;

      // Vertical hairlines
      for (let c = 1; c < cols; c++) {
        const xCss = c * MAJOR_CELL;
        const xPx = Math.round(xCss * dpr) + 0.5;
        for (let r = 0; r < rows; r++) {
          const y0 = r * MAJOR_CELL;
          const y1 = Math.min(vh, (r + 1) * MAJOR_CELL);
          const m = stageMask(xCss / vw, (y0 + y1) * 0.5 / vh, subtle);
          if (m <= 0.03) continue;
          sCtx.strokeStyle = `rgba(148, 163, 184, ${(0.042 * m * intensity).toFixed(4)})`;
          sCtx.beginPath();
          sCtx.moveTo(xPx, Math.round(y0 * dpr));
          sCtx.lineTo(xPx, Math.round(y1 * dpr));
          sCtx.stroke();
        }
      }

      // Horizontal hairlines
      for (let r = 1; r < rows; r++) {
        const yCss = r * MAJOR_CELL;
        const yPx = Math.round(yCss * dpr) + 0.5;
        for (let c = 0; c < cols; c++) {
          const x0 = c * MAJOR_CELL;
          const x1 = Math.min(vw, (c + 1) * MAJOR_CELL);
          const m = stageMask((x0 + x1) * 0.5 / vw, yCss / vh, subtle);
          if (m <= 0.03) continue;
          sCtx.strokeStyle = `rgba(148, 163, 184, ${(0.038 * m * intensity).toFixed(4)})`;
          sCtx.beginPath();
          sCtx.moveTo(Math.round(x0 * dpr), yPx);
          sCtx.lineTo(Math.round(x1 * dpr), yPx);
          sCtx.stroke();
        }
      }

      // 2. Concentric Portal Blueprint Rings (subtle watchmaker geometry echoing NULLGATE's portal ring)
      if (!subtle) {
        const pcx = Math.round(vw * 0.5 * dpr);
        const pcy = Math.round(vh * 0.28 * dpr);
        const baseR = Math.min(vw, vh) * dpr;

        const radii = [baseR * 0.34, baseR * 0.52, baseR * 0.72];
        radii.forEach((rad, idx) => {
          sCtx.save();
          if (idx === 1) {
            sCtx.setLineDash([Math.round(3 * dpr), Math.round(9 * dpr)]);
          }
          const ringGrad = sCtx.createLinearGradient(pcx - rad, pcy - rad * 0.6, pcx + rad, pcy + rad * 0.6);
          ringGrad.addColorStop(0, 'rgba(56, 189, 248, 0.015)');
          ringGrad.addColorStop(0.35, 'rgba(186, 230, 253, 0.055)');
          ringGrad.addColorStop(0.65, 'rgba(16, 185, 129, 0.045)');
          ringGrad.addColorStop(1, 'rgba(16, 185, 129, 0.01)');
          sCtx.strokeStyle = ringGrad;
          sCtx.lineWidth = 1;
          sCtx.beginPath();
          sCtx.arc(pcx, pcy, rad, 0, Math.PI * 2);
          sCtx.stroke();
          sCtx.restore();
        });
      }

      // 3. Precision 32px Machined Fiber-Optic Micro-Pins
      const pinCols = Math.ceil(vw / PIN_PITCH);
      const pinRows = Math.ceil(vh / PIN_PITCH);
      for (let r = 1; r < pinRows; r++) {
        const yCss = r * PIN_PITCH;
        const ny = yCss / vh;
        const majorRow = r % 2 === 0;
        for (let c = 1; c < pinCols; c++) {
          const xCss = c * PIN_PITCH;
          const m = stageMask(xCss / vw, ny, subtle);
          if (m <= 0.025) continue;
          const isMajor = majorRow && c % 2 === 0;
          const alpha = (isMajor ? 0.24 : 0.115) * m * intensity;
          const rad = (isMajor ? 1.15 : 0.85) * dpr;
          sCtx.fillStyle = isMajor
            ? `rgba(203, 213, 225, ${alpha.toFixed(4)})`
            : `rgba(148, 163, 184, ${alpha.toFixed(4)})`;
          sCtx.beginPath();
          sCtx.arc(Math.round(xCss * dpr) + 0.5, Math.round(yCss * dpr) + 0.5, rad, 0, Math.PI * 2);
          sCtx.fill();
        }
      }
    };

    const resize = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.max(1, Math.round(vw * dpr));
      const ph = Math.max(1, Math.round(vh * dpr));

      staticCanvas.width = pw;
      staticCanvas.height = ph;
      activeCanvas.width = pw;
      activeCanvas.height = ph;

      drawStaticArchitecture();
    };

    resize();
    for (let i = 0; i < pulseCount; i++) {
      pulses.push(spawnPulse(i, true));
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
        targetMx = e.clientX;
        targetMy = e.clientY;
        pointerActive = true;
      }
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    const onScroll = () => {
      if (skylightRef.current && !subtle) {
        const y = Math.min(480, window.scrollY);
        skylightRef.current.style.transform = `translate3d(0, ${(-y * 0.24).toFixed(1)}px, 0)`;
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    const trimTrail = (pts: Point[], maxLen: number): Point[] => {
      let acc = 0;
      const out: Point[] = [pts[pts.length - 1]];
      for (let i = pts.length - 1; i > 0; i--) {
        const curr = pts[i];
        const prev = pts[i - 1];
        const seg = Math.hypot(curr.x - prev.x, curr.y - prev.y);
        if (seg <= 0.001) continue;
        if (acc + seg >= maxLen) {
          const remain = maxLen - acc;
          const ratio = remain / seg;
          out.unshift({
            x: curr.x + (prev.x - curr.x) * ratio,
            y: curr.y + (prev.y - curr.y) * ratio,
          });
          return out;
        }
        out.unshift(prev);
        acc += seg;
      }
      return out;
    };

    const stepPulse = (p: GridPulse, dt: number, idx: number) => {
      let distLeft = p.speed * dt;
      while (distLeft > 0) {
        const distToNode =
          p.dx !== 0
            ? (p.nextTurnCoord - p.x) * p.dx
            : (p.nextTurnCoord - p.y) * p.dy;

        if (distToNode > 0.001 && distLeft >= distToNode) {
          p.x += p.dx * distToNode;
          p.y += p.dy * distToNode;
          distLeft -= distToNode;

          // At a 64px intersection: 34% chance to make a crisp 90-degree architectural turn
          if (
            p.x >= MAJOR_CELL &&
            p.x <= vw - MAJOR_CELL &&
            p.y >= MAJOR_CELL &&
            p.y <= vh - MAJOR_CELL &&
            Math.random() < 0.34
          ) {
            p.trail.push({ x: p.x, y: p.y });
            const sign = Math.random() < 0.5 ? 1 : -1;
            if (p.dx !== 0) {
              p.dx = 0;
              p.dy = sign;
              p.nextTurnCoord = p.y + sign * MAJOR_CELL;
            } else {
              p.dy = 0;
              p.dx = sign;
              p.nextTurnCoord = p.x + sign * MAJOR_CELL;
            }
          } else {
            p.nextTurnCoord += (p.dx !== 0 ? p.dx : p.dy) * MAJOR_CELL;
          }
        } else {
          p.x += p.dx * distLeft;
          p.y += p.dy * distLeft;
          distLeft = 0;
        }
      }

      const fullPts = [...p.trail, { x: p.x, y: p.y }];
      const trimmed = trimTrail(fullPts, p.length);
      p.trail = trimmed.slice(0, -1);

      const margin = p.length + MAJOR_CELL * 2;
      if (p.x < -margin || p.x > vw + margin || p.y < -margin || p.y > vh + margin) {
        pulses[idx] = spawnPulse(idx, false);
      }
    };

    const drawOpticalLens = (
      lx: number,
      ly: number,
      radius: number,
      strength: number,
      drawBlueprintCells: boolean
    ) => {
      if (strength <= 0.015) return;

      // Soft ambient halo inside active lens
      const haloR = radius * 0.92;
      const halo = aCtx.createRadialGradient(lx, ly, 0, lx, ly, haloR);
      halo.addColorStop(0, `rgba(56, 189, 248, ${(0.052 * strength).toFixed(4)})`);
      halo.addColorStop(0.48, `rgba(16, 185, 129, ${(0.022 * strength).toFixed(4)})`);
      halo.addColorStop(1, 'rgba(6, 8, 14, 0)');
      aCtx.fillStyle = halo;
      aCtx.beginPath();
      aCtx.arc(lx, ly, haloR, 0, Math.PI * 2);
      aCtx.fill();

      // Blueprint cell edge reveal near cursor (Geist / Fluent precision craft)
      if (drawBlueprintCells) {
        const cellR = radius * 0.85;
        const minC = Math.max(1, Math.floor((lx - cellR) / MAJOR_CELL));
        const maxC = Math.min(Math.floor(vw / MAJOR_CELL), Math.ceil((lx + cellR) / MAJOR_CELL));
        const minR = Math.max(1, Math.floor((ly - cellR) / MAJOR_CELL));
        const maxR = Math.min(Math.floor(vh / MAJOR_CELL), Math.ceil((ly + cellR) / MAJOR_CELL));

        aCtx.lineWidth = 1 / dpr;
        for (let r = minR; r <= maxR; r++) {
          const y = r * MAJOR_CELL;
          for (let c = minC; c <= maxC; c++) {
            const x = c * MAJOR_CELL;
            const d = Math.hypot(x - lx, y - ly);
            if (d >= cellR) continue;
            const f = 1 - d / cellR;
            const edgeAlpha = f * f * 0.16 * strength;
            aCtx.strokeStyle = `rgba(125, 211, 252, ${edgeAlpha.toFixed(4)})`;
            const arm = 18 * f;
            aCtx.beginPath();
            aCtx.moveTo(x - arm, y + 0.5 / dpr);
            aCtx.lineTo(x + arm, y + 0.5 / dpr);
            aCtx.moveTo(x + 0.5 / dpr, y - arm);
            aCtx.lineTo(x + 0.5 / dpr, y + arm);
            aCtx.stroke();
          }
        }
      }

      // Culled fiber-optic micro-pin illumination & subtle sapphire lens refraction
      const minCol = Math.max(1, Math.floor((lx - radius) / PIN_PITCH));
      const maxCol = Math.min(Math.floor(vw / PIN_PITCH) - 1, Math.ceil((lx + radius) / PIN_PITCH));
      const minRow = Math.max(1, Math.floor((ly - radius) / PIN_PITCH));
      const maxRow = Math.min(Math.floor(vh / PIN_PITCH) - 1, Math.ceil((ly + radius) / PIN_PITCH));
      const r2 = radius * radius;

      for (let row = minRow; row <= maxRow; row++) {
        const py = row * PIN_PITCH;
        const dy = py - ly;
        const dy2 = dy * dy;
        const majorRow = row % 2 === 0;

        for (let col = minCol; col <= maxCol; col++) {
          const px = col * PIN_PITCH;
          const dx = px - lx;
          const dist2 = dx * dx + dy2;
          if (dist2 >= r2) continue;

          const dist = Math.sqrt(dist2);
          const u = 1 - dist / radius;
          const smooth = u * u * (3 - 2 * u) * strength;
          if (smooth <= 0.02) continue;

          // Gentle outward optical lens refraction (max ~2.1px)
          const invD = dist > 0.5 ? 1 / dist : 0;
          const displace = Math.sin(u * Math.PI) * 2.1 * strength;
          const rx = px + dx * invD * displace;
          const ry = py + dy * invD * displace;

          const isMajor = majorRow && col % 2 === 0;
          const isEmeraldNode = isMajor && (row + col) % 4 === 0;
          const pinRadius = (isMajor ? 1.15 : 0.85) + smooth * (isMajor ? 1.05 : 0.65);
          const alpha = Math.min(0.85, (isMajor ? 0.62 : 0.40) * smooth);

          if (u > 0.72 && isMajor) {
            aCtx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(4)})`;
          } else if (isEmeraldNode) {
            aCtx.fillStyle = `rgba(52, 211, 153, ${alpha.toFixed(4)})`;
          } else {
            aCtx.fillStyle = `rgba(56, 189, 248, ${alpha.toFixed(4)})`;
          }

          aCtx.beginPath();
          aCtx.arc(rx, ry, pinRadius, 0, Math.PI * 2);
          aCtx.fill();
        }
      }
    };

    const drawPulse = (p: GridPulse) => {
      const pts = [...p.trail, { x: p.x, y: p.y }];
      if (pts.length < 2) return;

      const tail = pts[0];
      const head = pts[pts.length - 1];
      const m = stageMask(head.x / Math.max(1, vw), head.y / Math.max(1, vh), subtle);
      const vis = 0.35 + 0.65 * m;
      const alpha = p.peakAlpha * vis;
      if (alpha <= 0.02) return;

      const grad = aCtx.createLinearGradient(tail.x, tail.y, head.x, head.y);
      grad.addColorStop(0, `rgba(${p.r}, ${p.g}, ${p.b}, 0)`);
      grad.addColorStop(0.55, `rgba(${p.r}, ${p.g}, ${p.b}, ${(alpha * 0.45).toFixed(4)})`);
      grad.addColorStop(1, `rgba(${p.r}, ${p.g}, ${p.b}, ${alpha.toFixed(4)})`);

      aCtx.save();
      aCtx.strokeStyle = grad;
      aCtx.lineWidth = 1.25;
      aCtx.lineCap = 'round';
      aCtx.lineJoin = 'round';
      aCtx.beginPath();
      aCtx.moveTo(pts[0].x + 0.5 / dpr, pts[0].y + 0.5 / dpr);
      for (let i = 1; i < pts.length; i++) {
        aCtx.lineTo(pts[i].x + 0.5 / dpr, pts[i].y + 0.5 / dpr);
      }
      aCtx.stroke();

      // Jewel-crisp 1.6px photonic tip
      aCtx.fillStyle = `rgba(248, 250, 252, ${Math.min(0.85, alpha * 1.9).toFixed(4)})`;
      aCtx.beginPath();
      aCtx.arc(head.x + 0.5 / dpr, head.y + 0.5 / dpr, 1.5, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();

      // Softly illuminate the nearest 32px pin as the photonic head glides past
      const nearX = Math.round(head.x / PIN_PITCH) * PIN_PITCH;
      const nearY = Math.round(head.y / PIN_PITCH) * PIN_PITCH;
      const dPin = Math.hypot(head.x - nearX, head.y - nearY);
      if (dPin < 22 && nearX > 0 && nearX < vw && nearY > 0 && nearY < vh) {
        const pf = (1 - dPin / 22) * alpha * 1.6;
        aCtx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${Math.min(0.75, pf).toFixed(4)})`;
        aCtx.beginPath();
        aCtx.arc(nearX + 0.5 / dpr, nearY + 0.5 / dpr, 1.8, 0, Math.PI * 2);
        aCtx.fill();
      }
    };

    let rafId = 0;
    let prevTime = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      if (!document.hidden) {
        curMx += (targetMx - curMx) * 0.14;
        curMy += (targetMy - curMy) * 0.14;
        cursorPresence += ((pointerActive ? 1 : 0) - cursorPresence) * 0.08;

        aCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        aCtx.clearRect(0, 0, vw, vh);
        aCtx.globalCompositeOperation = 'lighter';

        // 1. Slow autonomous Lissajous ambient lens (keeps mobile & idle desktop gracefully alive)
        const t = now * 0.00032;
        const autoX = vw * (0.52 + Math.sin(t) * 0.24);
        const autoY = vh * (0.30 + Math.cos(t * 0.78) * 0.14);
        drawOpticalLens(
          autoX,
          autoY,
          subtle ? 190 : 230,
          (subtle ? 0.34 : 0.52) * (1 - cursorPresence * 0.35),
          false
        );

        // 2. Interactive cursor optical sapphire lens & blueprint cell reveal
        if (cursorPresence > 0.02) {
          drawOpticalLens(
            curMx,
            curMy,
            subtle ? 200 : 250,
            cursorPresence * (subtle ? 0.72 : 1),
            true
          );
        }

        // 3. Orthogonal 64px-grid photonic circuit filaments
        if (!reducedMotion) {
          for (let i = 0; i < pulses.length; i++) {
            stepPulse(pulses[i], dt, i);
            drawPulse(pulses[i]);
          }
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame(performance.now());

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('scroll', onScroll);
    };
  }, [subtle]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#06080E]"
    >
      {/* 1. Overhead Architectural Studio Skylight & Portal Corona (scroll-parallaxed, zero smudges) */}
      <div
        ref={skylightRef}
        className="absolute inset-x-0 -top-24 h-[78vh] will-change-transform"
        style={{
          background: subtle
            ? 'radial-gradient(ellipse 68% 48% at 50% 6%, rgba(56, 189, 248, 0.075) 0%, rgba(16, 185, 129, 0.028) 42%, transparent 78%)'
            : 'radial-gradient(ellipse 76% 54% at 50% 8%, rgba(56, 189, 248, 0.145) 0%, rgba(226, 232, 240, 0.045) 26%, rgba(16, 185, 129, 0.055) 48%, transparent 82%)',
        }}
      />

      {/* 2. Static Native-DPR Machined Blueprint Lattice & Fiber-Optic Pins (0% ongoing CPU) */}
      <canvas ref={staticCanvasRef} className="absolute inset-0 h-full w-full" />

      {/* 3. Active Interactive Optical Lens & 90° Grid Photonic Filaments */}
      <canvas ref={activeCanvasRef} className="absolute inset-0 h-full w-full" />

      {/* 4. Top Optical Aperture Glint beneath Navbar */}
      <div
        className="absolute inset-x-0 top-16 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 10%, rgba(56,189,248,0.16) 35%, rgba(241,245,249,0.28) 50%, rgba(16,185,129,0.16) 65%, transparent 90%)',
        }}
      />

      {/* 5. Whisper-Subtle Optical Micro-Dither (prevents 8-bit monitor gradient banding) */}
      <div
        className="absolute inset-0 opacity-[0.018] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
          backgroundSize: '180px 180px',
        }}
      />

      {/* 6. Perimeter Velvet Vignette (keeps deep obsidian contrast behind cards & typography) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 92% 88% at 50% 38%, transparent 52%, rgba(4, 6, 11, 0.76) 100%)',
        }}
      />
    </div>
  );
}
