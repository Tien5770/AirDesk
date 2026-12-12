import { useEffect, useMemo, useState } from 'react';
import { tabletCompat } from '../compat';
import type { AiTaskStatus } from '../types/airdesk';

type Rgb = readonly [number, number, number];

interface FluidAmbientProps {
  /** Album art used for palette extraction. Ignored when `useCover` is false. */
  coverDataUrl?: string;
  /** Whether the ambient should follow the cover (music view) or rest in the midnight fallback. */
  useCover: boolean;
  /** Attention tint, from the active AI task when it needs attention. */
  attention: AiTaskStatus | null;
  ecoMode?: boolean;
}

function getCircadianPhase(date = new Date()): 'day' | 'dusk' | 'night' {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes >= 8 * 60 && minutes < 17 * 60 + 30) return 'day';
  if (minutes >= 17 * 60 + 30 && minutes < 20 * 60 + 30) return 'dusk';
  return 'night';
}

const CIRCADIAN_FILTER = {
  day: 'brightness(1.08) saturate(1.05)',
  dusk: 'brightness(1.02) saturate(1.04)',
  night: 'brightness(0.96)',
};

/** Serene midnight-indigo / slate / warm-dusk fallback. */
const FALLBACK: readonly [Rgb, Rgb, Rgb] = [
  [44, 52, 104],
  [38, 54, 72],
  [96, 64, 70],
];

const ATTENTION_TINT: Partial<Record<AiTaskStatus, string>> = {
  waiting_user: 'rgba(245, 170, 80, 0.13)',
  completed: 'rgba(72, 200, 150, 0.11)',
  error: 'rgba(240, 96, 120, 0.12)',
};

/* ── colour math ─────────────────────────────────────────── */

function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue = (p: number, q: number, t0: number): number => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue(p, q, h + 1 / 3) * 255),
    Math.round(hue(p, q, h) * 255),
    Math.round(hue(p, q, h - 1 / 3) * 255),
  ];
}

/** Mute a colour into the nocturnal register: restrained saturation, low lightness. */
function mute(c: Rgb): Rgb {
  const [h, s, l] = rgbToHsl(c);
  return hslToRgb(h, Math.min(0.55, s * 0.78 + 0.06), Math.min(0.4, Math.max(0.2, l * 0.62)));
}

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, 1 - d);
}

/** Tiny offscreen-canvas palette extraction (quantised histogram, 2–3 distinct hues). */
function extractPalette(src: string): Promise<readonly [Rgb, Rgb, Rgb] | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }
        // Explicit dest size makes SVGs without intrinsic dimensions rasterise correctly.
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          const bucket = buckets.get(key);
          if (bucket) {
            bucket.r += r;
            bucket.g += g;
            bucket.b += b;
            bucket.n += 1;
          } else {
            buckets.set(key, { r, g, b, n: 1 });
          }
        }
        if (buckets.size === 0) {
          resolve(null);
          return;
        }

        const ranked = [...buckets.values()]
          .map((bk) => {
            const c: Rgb = [bk.r / bk.n, bk.g / bk.n, bk.b / bk.n];
            const [h, s, l] = rgbToHsl(c);
            // favour populous, reasonably saturated, mid-light colours
            const lightPenalty = l < 0.08 || l > 0.92 ? 0.25 : 1;
            return { c, h, s, score: bk.n * (0.35 + s) * lightPenalty };
          })
          .sort((a, b) => b.score - a.score);

        const picked: { c: Rgb; h: number; s: number }[] = [];
        for (const cand of ranked) {
          if (picked.length >= 3) break;
          const distinct = picked.every((p) => hueDistance(p.h, cand.h) > 0.07 || Math.abs(p.s - cand.s) > 0.3);
          if (distinct) picked.push(cand);
        }
        while (picked.length < 3) {
          const base = picked[0] ?? ranked[0];
          const [h, s, l] = rgbToHsl(base.c);
          const shift = picked.length === 1 ? 0.08 : -0.1;
          const c = hslToRgb((h + shift + 1) % 1, s * 0.9, l * 0.9);
          picked.push({ c, h: (h + shift + 1) % 1, s });
        }
        resolve([mute(picked[0].c), mute(picked[1].c), mute(picked[2].c)]);
      } catch {
        // Tainted canvas (e.g. SVG with foreignObject) or decode issues.
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const rgba = (c: Rgb, a: number): string => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

const NOISE_SVG =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")";

export default function FluidAmbient({ coverDataUrl, useCover, attention, ecoMode = false }: FluidAmbientProps) {
  const [phase, setPhase] = useState(getCircadianPhase);
  useEffect(() => {
    const timer = window.setInterval(() => setPhase(getCircadianPhase()), 600_000);
    return () => window.clearInterval(timer);
  }, []);

  const [extracted, setExtracted] = useState<{ src: string; palette: readonly [Rgb, Rgb, Rgb] } | null>(null);

  useEffect(() => {
    if (!coverDataUrl) return;
    if (extracted?.src === coverDataUrl) return;
    let cancelled = false;
    void extractPalette(coverDataUrl).then((palette) => {
      if (!cancelled && palette) setExtracted({ src: coverDataUrl, palette });
    });
    return () => {
      cancelled = true;
    };
  }, [coverDataUrl, extracted?.src]);

  const palette = useMemo<readonly [Rgb, Rgb, Rgb]>(() => {
    if (useCover && coverDataUrl && extracted && extracted.src === coverDataUrl) return extracted.palette;
    return FALLBACK;
  }, [useCover, coverDataUrl, extracted]);

  const circadianClass = 'pointer-events-none fixed inset-0 transition-[filter,opacity] duration-[2000ms]';
  const filter = CIRCADIAN_FILTER[phase];
  const duskGlaze = (
    <div
      className="absolute inset-0 transition-opacity duration-[2000ms]"
      style={{
        background: 'radial-gradient(ellipse at 68% 10%, rgba(235, 165, 95, 0.045), transparent 68%)',
        opacity: phase === 'dusk' ? 1 : 0,
      }}
    />
  );

  if (ecoMode || tabletCompat) {
    return (
      <div
        aria-hidden
        className={circadianClass}
        style={{
          filter: tabletCompat ? undefined : filter,
          background: `radial-gradient(ellipse at 18% 8%, ${rgba(palette[0], 0.46)}, transparent 62%),
            radial-gradient(ellipse at 85% 28%, ${rgba(palette[1], 0.36)}, transparent 60%),
            radial-gradient(ellipse at 50% 108%, ${rgba(palette[2], 0.32)}, transparent 55%), #07080b`,
        }}
      >
        {duskGlaze}
      </div>
    );
  }

  const tint = attention ? ATTENTION_TINT[attention] : undefined;
  const colorTransition = 'background 2.4s cubic-bezier(0.22, 1, 0.36, 1)';

  return (
    <div aria-hidden className={circadianClass + " overflow-hidden bg-[#07080b]"} style={{ filter }}>
      {/* Ambient blobs */}
      <div className="absolute inset-0" style={{ filter: 'blur(90px) saturate(115%)', transform: 'translateZ(0)' }}>
        <div
          className="ad-drift-a absolute rounded-full will-change-transform"
          style={{
            left: '-12%',
            top: '-18%',
            width: '68vmax',
            height: '68vmax',
            background: `radial-gradient(circle at 50% 50%, ${rgba(palette[0], 0.85)} 0%, ${rgba(palette[0], 0)} 66%)`,
            transition: colorTransition,
          }}
        />
        <div
          className="ad-drift-b absolute rounded-full will-change-transform"
          style={{
            right: '-16%',
            top: '6%',
            width: '62vmax',
            height: '62vmax',
            background: `radial-gradient(circle at 50% 50%, ${rgba(palette[1], 0.75)} 0%, ${rgba(palette[1], 0)} 66%)`,
            transition: colorTransition,
          }}
        />
        <div
          className="ad-drift-c absolute rounded-full will-change-transform"
          style={{
            left: '18%',
            bottom: '-34%',
            width: '70vmax',
            height: '70vmax',
            background: `radial-gradient(circle at 50% 50%, ${rgba(palette[2], 0.62)} 0%, ${rgba(palette[2], 0)} 66%)`,
            transition: colorTransition,
          }}
        />
      </div>

      {/* Attention whisper tint */}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(120% 90% at 50% 0%, ${tint ?? 'rgba(0,0,0,0)'} 0%, rgba(0,0,0,0) 70%)`,
          opacity: tint ? 1 : 0,
          transition: 'opacity 1.6s cubic-bezier(0.22, 1, 0.36, 1), background 1.6s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />

      {/* Calm darkening + vignette */}
      <div className="absolute inset-0 bg-[#07080b]/35" />
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(130% 110% at 50% 45%, rgba(7,8,11,0) 40%, rgba(7,8,11,0.55) 78%, rgba(7,8,11,0.92) 100%)',
        }}
      />

      {duskGlaze}

      {/* Grain to kill gradient banding on high-DPI */}
      <div
        className="absolute inset-0 mix-blend-overlay"
        style={{ backgroundImage: NOISE_SVG, backgroundSize: '220px 220px', opacity: 0.075 }}
      />
    </div>
  );
}
