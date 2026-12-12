import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { safeDisplay, tabletCompat } from '../compat';

export interface CoverStageProps {
  trackKey: string;
  src?: string;
  playing: boolean;
  breathOn?: boolean;
  /** Skip starting wind dispersal when the music view is hidden. */
  visible?: boolean;
  /** Reports the sampled cover tint as an "r,g,b" string (null when unavailable). */
  onTintChange?: (tint: string | null) => void;
}

type RGB = [number, number, number];
type Entry = 'emerge' | 'wind' | 'fade';
interface Dispersal { raf: number; t: number; last: number; speed: number; end: number }

const GRID = 20;          // dispersal grid (20×20 ≈ 400 square shards)
const SNAP = 224;         // pre-baked center-cropped snapshot (px)
const STRIDE = 14;        // Float32Array fields per fragment
const INHALE = 180;       // ms the old cover holds & contracts before the wavefront
const WAVE_END = 700;     // last detach time of the jagged BL→TR front
const PAD_TOP = 124;      // shards may drift up to ~120px above the cover…
const PAD_RIGHT = 34;     // …but never more than 34px right of it (lyrics column)
const EMPTY_DEBOUNCE = 400;
const MOSAIC = 24;
const RADIUS = 30;
const EASE = 'cubic-bezier(0.22,1,0.36,1)';
const GRAIN =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0.55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

const dprCap = () => Math.min(tabletCompat ? 1 : 1.5, window.devicePixelRatio || 1);
const reducedMotion = () => safeDisplay || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
const smooth = (q: number) => (q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q));

function roundPath(ctx: CanvasRenderingContext2D, w: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(0, 0, w, w, r);
}

/** One-time 224×224 center-cropped snapshot: shards then blit from a tiny canvas, never the full JPEG. */
function bakeSnapshot(img: HTMLImageElement, size: number): HTMLCanvasElement | null {
  const iw = img.naturalWidth, ih = img.naturalHeight, side = Math.min(iw, ih);
  if (!side || size <= 0) return null;
  const c = document.createElement('canvas');
  c.width = c.height = SNAP;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  roundPath(ctx, SNAP, (RADIUS * SNAP) / size);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, SNAP, SNAP);
  return c;
}

/** Cheap palette: 6×6 smoothed downsample, keep reasonably lit swatches. */
function samplePalette(img: HTMLImageElement): RGB[] {
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 6;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(img, 0, 0, 6, 6);
    const d = ctx.getImageData(0, 0, 6, 6).data;
    const out: RGB[] = [];
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > 40) out.push([d[i], d[i + 1], d[i + 2]]);
    }
    return out;
  } catch {
    return []; // tainted canvas (cross-origin) → neutral fallback
  }
}

export default function CoverStage({ trackKey, src, playing, visible = true, onTintChange }: CoverStageProps) {
  const [art, setArt] = useState<{ key: string; src: string } | null>(null);
  const [slumber, setSlumber] = useState(false);
  const [dispersing, setDispersing] = useState(false);
  const [shadow, setShadow] = useState<RGB | null>(null);

  const boxRef = useRef<HTMLDivElement>(null);
  const coreRef = useRef<HTMLImageElement>(null);
  const dispRef = useRef<HTMLCanvasElement>(null);
  const emptyTimer = useRef(0);
  const mosaicRef = useRef<HTMLCanvasElement>(null);
  const curImg = useRef<HTMLImageElement | null>(null);
  const palette = useRef<RGB[]>([]);
  const disp = useRef<Dispersal | null>(null);
  const lastSwap = useRef(0);
  const entry = useRef<Entry>('emerge');

  /* ── Wind dispersal: pre-baked 224² snapshot → ~400 square shards along a jagged BL→TR front ── */
  const startDispersalUnsafe = (img: HTMLImageElement): boolean => {
    const cv = dispRef.current, box = boxRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !box || !ctx) return false;
    const size = box.clientWidth, dpr = dprCap();
    const snap = bakeSnapshot(img, size);
    if (!snap || size <= 0) return false;
    cv.width = Math.round((size + PAD_RIGHT) * dpr);
    cv.height = Math.round((size + PAD_TOP) * dpr);
    const cell = size / GRID, sc = SNAP / GRID;
    const maxRight = size + PAD_RIGHT - 1;
    // [sx, sy, ss, x, y, ds, delay, dur, driftX, driftY, swayAmp, phase, tilt, sizeVar]
    const buf = new Float32Array(GRID * GRID * 4 * STRIDE);
    let n = 0, end = 0;
    const push = (sx: number, sy: number, ss: number, x: number, y: number, ds: number, diag: number, fleck: boolean) => {
      const o = n++ * STRIDE;
      const noise = Math.sin(x * 0.071 + y * 0.113) * 0.5 + Math.sin(x * 0.023 - y * 0.041) * 0.3 + (Math.random() - 0.5) * 0.4;
      const delay = INHALE + (WAVE_END - INHALE) * Math.max(0, Math.min(1, diag * 0.84 + noise * 0.12 + 0.04));
      const dur = (fleck ? 760 : 800) + Math.random() * 150;
      const sway = 6 + Math.random() * 6;
      const sizeVar = fleck ? 0.7 + Math.random() * 0.4 : 0.75 + Math.random() * 0.5;
      const reach = ds * sizeVar * 0.75 + sway * 0.71 + 2;
      const driftX = Math.max(0, Math.min(55 + Math.random() * 60, maxRight - x - reach));
      const driftY = Math.max(-(60 + Math.random() * 45), -(y + PAD_TOP - reach - 10));
      buf[o] = sx; buf[o + 1] = sy; buf[o + 2] = ss;
      buf[o + 3] = x; buf[o + 4] = y; buf[o + 5] = ds;
      buf[o + 6] = delay; buf[o + 7] = dur;
      buf[o + 8] = driftX; buf[o + 9] = driftY;
      buf[o + 10] = sway; buf[o + 11] = Math.random() * 6.2832;
      buf[o + 12] = (Math.random() * 2 - 1) * 0.244; // ±14°
      buf[o + 13] = sizeVar;
      end = Math.max(end, delay + dur);
    };
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
      const diag = (c + (GRID - 1 - r)) / (2 * (GRID - 1)); // 0 bottom-left → 1 top-right
      if (Math.random() < 0.12) {
        // split into 2×2 smaller flecks
        for (let q = 0; q < 4; q++) {
          const fx = q & 1, fy = q >> 1;
          push(c * sc + fx * sc / 2, r * sc + fy * sc / 2, sc / 2,
            c * cell + (fx + 0.5) * cell / 2, r * cell + (fy + 0.5) * cell / 2, cell / 2, diag, true);
        }
      } else {
        push(c * sc, r * sc, sc, (c + 0.5) * cell, (r + 0.5) * cell, cell, diag, false);
      }
    }
    const state: Dispersal = { raf: 0, t: 0, last: performance.now(), speed: 1, end };
    disp.current = state;
    setDispersing(true);
    const half = size / 2;
    const drawFrame = (now: number) => {
      if (tabletCompat && now > state.last && now - state.last < 32) {
        state.raf = requestAnimationFrame(frame);
        return;
      }
      state.t += Math.min(48, now - state.last) * state.speed;
      state.last = now;
      const t = state.t;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (t >= state.end) {
        disp.current = null;
        setDispersing(false);
        return;
      }
      const K = 1 - 0.015 * smooth(t / INHALE); // inhale: contract to 0.985 and hold
      const oy = PAD_TOP * dpr;
      if (t < INHALE) {
        ctx.setTransform(dpr * K, 0, 0, dpr * K, half * (1 - K) * dpr, oy + half * (1 - K) * dpr);
        ctx.drawImage(snap, 0, 0, SNAP, SNAP, 0, 0, size, size);
        const sheen = 0.09 * Math.sin(Math.PI * t / INHALE);
        const g = ctx.createLinearGradient(0, size, size, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, `rgba(255,255,255,${sheen.toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        ctx.globalCompositeOperation = 'source-over';
      } else {
        for (let i = 0; i < n; i++) {
          const o = i * STRIDE;
          const p = (t - buf[o + 6]) / buf[o + 7];
          if (p >= 1) continue;
          const bx = half + (buf[o + 3] - half) * K, by = half + (buf[o + 4] - half) * K;
          if (p <= 0) {
            const s = buf[o + 5] * K + 0.6; // slight overlap: no seams while attached
            ctx.setTransform(dpr, 0, 0, dpr, bx * dpr, oy + by * dpr);
            ctx.globalAlpha = 1;
            ctx.drawImage(snap, buf[o], buf[o + 1], buf[o + 2], buf[o + 2], -s / 2, -s / 2, s, s);
            continue;
          }
          const e = p * p; // ease-in-quad: unhurried release
          const env = Math.sin(Math.PI * p) * Math.sin(buf[o + 11] + p * 5.0) * buf[o + 10] * 0.71;
          const x = bx + buf[o + 8] * e + env;
          const y = by + buf[o + 9] * e - 8 * p + env;
          const s = buf[o + 5] * K * (1 + (buf[o + 13] - 1) * smooth(p * 3)) * (1 - 0.3 * e);
          const a = buf[o + 12] * (0.3 + 0.7 * e);
          const cs = Math.cos(a) * dpr, sn = Math.sin(a) * dpr;
          ctx.setTransform(cs, sn, -sn, cs, x * dpr, oy + y * dpr);
          ctx.globalAlpha = p < 0.55 ? 1 : 1 - smooth((p - 0.55) / 0.45);
          ctx.drawImage(snap, buf[o], buf[o + 1], buf[o + 2], buf[o + 2], -s / 2, -s / 2, s, s);
        }
        ctx.globalAlpha = 1;
      }
      state.raf = requestAnimationFrame(frame);
    };
    const frame = (now: number) => {
      try {
        drawFrame(now);
      } catch (error) {
        console.warn('[AirDesk] Particle animation stopped:', error);
        disp.current = null;
        setDispersing(false);
      }
    };
    frame(state.last); // Draw the intact snapshot at t = 0 before swapping the cover.
    return disp.current !== null;
  };

  const startDispersal = (img: HTMLImageElement): boolean => {
    try {
      return startDispersalUnsafe(img);
    } catch (error) {
      console.warn('[AirDesk] Using cover fade after particle error:', error);
      if (disp.current) cancelAnimationFrame(disp.current.raf);
      disp.current = null;
      setDispersing(false);
      return false;
    }
  };

  const commit = (next: { key: string; src: string } | null, img: HTMLImageElement | null) => {
    const now = performance.now();
    const quick = now - lastSwap.current < 300;
    lastSwap.current = now;
    const old = curImg.current;
    curImg.current = img;
    palette.current = img ? samplePalette(img) : [];
    const p = palette.current;
    setShadow(p.length ? (p.reduce((a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]], [0, 0, 0]).map((v) => Math.round(v / p.length)) as RGB) : null);
    if (disp.current) {
      disp.current.speed = 1.8; // mid-flight skip: hurry remaining shards along
      entry.current = quick ? 'fade' : 'wind';
    } else if (old && !quick && visible && !reducedMotion() && startDispersal(old)) {
      entry.current = 'wind';
    } else {
      entry.current = old ? 'fade' : 'emerge';
    }
    setArt(next);
  };

  /* ── Decode-before-swap (empty src debounced 400ms so old → undefined → new never cuts abruptly) ── */
  useEffect(() => {
    window.clearTimeout(emptyTimer.current);
    if (!src) {
      if (curImg.current) emptyTimer.current = window.setTimeout(() => commit(null, null), EMPTY_DEBOUNCE);
      return () => window.clearTimeout(emptyTimer.current);
    }
    if (art && art.src === src) { if (art.key !== trackKey) setArt({ key: trackKey, src }); return; } // same artwork: no dispersal
    let cancelled = false;
    const img = new Image();
    img.src = src;
    const done = () => { if (!cancelled) commit({ key: trackKey, src }, img.naturalWidth ? img : null); };
    (typeof img.decode === 'function' ? img.decode() : Promise.reject()).then(done, () => {
      if (img.complete) done(); else { img.onload = done; img.onerror = done; }
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackKey, src]);

  /* ── Emergence of the incoming cover (blur/scale → crisp, or quick 200ms crossfade) ── */
  useLayoutEffect(() => {
    const el = coreRef.current;
    if (!el || !art) return;
    if (safeDisplay) { /* Keep the cover visible without starting animations. */ }
    else if (tabletCompat) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650, easing: 'ease-out' });
    else if (entry.current === 'fade') el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
    else if (entry.current === 'wind') el.animate([{ transform: 'scale(0.985)', filter: 'blur(7px)', opacity: 0 }, { transform: 'scale(1)', filter: 'blur(0px)', opacity: 1 }], { duration: 1000, delay: 320, easing: EASE, fill: 'backwards' });
    else el.animate([{ transform: 'scale(1.025)', filter: 'blur(6px)', opacity: 0.4 }, { transform: 'scale(1)', filter: 'blur(0px)', opacity: 1 }], { duration: 800, easing: EASE });
    // Pre-render the slumber mosaic for this cover.
    const m = mosaicRef.current?.getContext('2d');
    if (m && curImg.current) {
      const img = curImg.current, side = Math.min(img.naturalWidth, img.naturalHeight);
      m.imageSmoothingEnabled = false;
      m.clearRect(0, 0, MOSAIC, MOSAIC);
      m.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, MOSAIC, MOSAIC);
    }
  }, [art?.src]);

  /* ── Pause pixel slumber: 3s idle → mosaic ── */
  useEffect(() => {
    if (playing || !art) { setSlumber(false); return; }
    const id = window.setTimeout(() => setSlumber(true), 3000);
    return () => window.clearTimeout(id);
  }, [playing, art]);

  /* ── Share the sampled cover tint (e.g. for the active lyric glow) ── */
  useEffect(() => {
    onTintChange?.(shadow ? `${shadow[0]},${shadow[1]},${shadow[2]}` : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shadow]);

  /* ── Cleanup any in-flight dispersal on unmount ── */
  useEffect(() => () => { if (disp.current) cancelAnimationFrame(disp.current.raf); }, []);

  const pending = !!art && art.key !== trackKey; // old cover under new key: recede, never sit statically
  const activeArt = art?.src;
  const tint = shadow ? `${shadow[0]},${shadow[1]},${shadow[2]}` : '0,0,0';

  return (
    <div
      ref={boxRef}
      className="relative aspect-square w-full transition-transform duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={{ transform: playing ? 'translate3d(0,-3px,0) scale(1)' : 'translate3d(0,3px,0) scale(0.93)' }}
    >
      {activeArt && tabletCompat && (
        <div aria-hidden className={`pointer-events-none absolute -inset-[14%] rounded-full ${playing ? 'ad-cover-tide' : ''}`}
          style={{ background: `radial-gradient(ellipse, rgba(${tint},0.85) 0%, rgba(${tint},0.4) 38%, transparent 70%)`, opacity: playing ? 0.39 : 0.2 }} />
      )}
      {activeArt && !tabletCompat && (
        <img src={activeArt} alt="" aria-hidden draggable={false}
          className={`pointer-events-none absolute -inset-[10%] h-[120%] w-[120%] rounded-full object-cover transition-opacity duration-[1200ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${playing ? 'ad-cover-tide' : ''}`}
          style={{ filter: 'blur(52px) saturate(140%)', opacity: playing ? 0.39 : 0.2 }} />
      )}
      <div
        className="relative h-full w-full overflow-hidden rounded-[30px] transition-shadow duration-[1100ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ boxShadow: playing ? `0 24px 56px -26px rgba(${tint},0.42)` : `0 14px 36px -24px rgba(${tint},0.22)` }}
      >
        {activeArt ? (
          <img ref={coreRef} key={activeArt} src={activeArt} alt="专辑封面" draggable={false}
            className="h-full w-full object-cover transition-opacity duration-300"
            style={{ opacity: pending ? 0.32 : 1 }} />
        ) : (
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,#1c2030_0%,rgba(14,16,22,0.72)_34%,transparent_68%)]" />
        )}
        <canvas ref={mosaicRef} width={MOSAIC} height={MOSAIC} aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{ imageRendering: 'pixelated', filter: 'saturate(0.72) brightness(0.92)',
            opacity: slumber && activeArt && !pending ? 1 : 0,
            transition: `opacity ${slumber ? 1500 : 400}ms ${EASE}` }} />
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.045] mix-blend-overlay" style={{ backgroundImage: GRAIN }} />
      </div>
      <canvas ref={dispRef} aria-hidden className="pointer-events-none absolute left-0"
        style={{ top: -PAD_TOP, width: `calc(100% + ${PAD_RIGHT}px)`, height: `calc(100% + ${PAD_TOP}px)`, visibility: dispersing ? 'visible' : 'hidden' }} />
    </div>
  );
}
