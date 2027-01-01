import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, ReactNode, RefObject } from 'react';

export type AnnotationVariant =
  | 'wavy' | 'underline' | 'doubleUnderline' | 'dottedUnderline' | 'line'
  | 'arrow' | 'highlight' | 'circle' | 'box' | 'bracket'
  | 'strikethrough' | 'crossOut'
  | 'zigzag' | 'scribble' | 'doubleCircle' | 'cloud'
  | 'star' | 'burst' | 'curlyBrace' | 'checkmark';

export const ANNOTATION_VARIANTS: { variant: AnnotationVariant; label: string }[] = [
  { variant: 'wavy', label: 'Wavy' },
  { variant: 'underline', label: 'Underline' },
  { variant: 'doubleUnderline', label: 'Double underline' },
  { variant: 'dottedUnderline', label: 'Dotted underline' },
  { variant: 'line', label: 'Line' },
  { variant: 'arrow', label: 'Arrow' },
  { variant: 'highlight', label: 'Highlight' },
  { variant: 'circle', label: 'Circle' },
  { variant: 'box', label: 'Box' },
  { variant: 'bracket', label: 'Bracket' },
  { variant: 'strikethrough', label: 'Strikethrough' },
  { variant: 'crossOut', label: 'Cross out' },
  { variant: 'zigzag', label: 'Zigzag' },
  { variant: 'scribble', label: 'Scribble' },
  { variant: 'doubleCircle', label: 'Double circle' },
  { variant: 'cloud', label: 'Cloud' },
  { variant: 'star', label: 'Star' },
  { variant: 'burst', label: 'Burst' },
  { variant: 'curlyBrace', label: 'Curly brace' },
  { variant: 'checkmark', label: 'Checkmark' },
];

export interface AnnotatedTextProps {
  children: ReactNode;
  variant: AnnotationVariant;
  /** Animate the draw-on effect. Default true. */
  animate?: boolean;
  /** Delay before the animation starts, in ms. Default 0. */
  delay?: number;
  /** Animation duration in ms. Default 700. */
  duration?: number;
  /** Ink colour. Default '#1f66c9'. */
  color?: string;
  /** Extra class name appended to the wrapper span. */
  className?: string;
  /** Stroke width in px. Default 2. */
  strokeWidth?: number;
}

/** Result of a variant generator: stroke subpaths, filled subpaths, animation mode. */
interface Drawing {
  strokes: string[];
  fills: string[];
  mode: 'draw' | 'fade';
}

/**
 * Generators work in "text space": (0,0)-(w,h) is the measured text box.
 * The SVG box equals the text box but has `overflow: visible`, so marks are
 * free to draw outside it — below the line, around the word, past its ends —
 * which is what keeps strokes off the letters themselves.
 * `fs` is the computed font size, used to scale all outside offsets.
 */
type Gen = (w: number, h: number, fs: number, seed: string) => Drawing;
type Pt = [number, number];

/* ------------------------------------------------------------------ */
/* Deterministic pseudo-random jitter (stable across re-renders)       */
/* ------------------------------------------------------------------ */

function makeRng(seed: string): () => number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random offset in [-amp, amp]. */
function off(r: () => number, amp: number): number {
  return (r() - 0.5) * 2 * amp;
}

/** Hand-drawn straight-ish segment: jittered polyline, optional sag. */
function wobbly(
  r: () => number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amp: number,
  segs: number,
  sag = 0,
  start: 'M' | 'L' = 'M',
): string {
  const parts: string[] = [];
  const n = Math.max(1, Math.round(segs));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t + off(r, amp);
    const y = y1 + (y2 - y1) * t + off(r, amp) + Math.sin(Math.PI * t) * sag;
    parts.push(`${i === 0 ? start : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return parts.join('');
}

/** Jittered polyline through points. */
function polyD(pts: Pt[], r: () => number, amp: number): string {
  return pts
    .map(
      ([x, y], i) =>
        `${i === 0 ? 'M' : 'L'}${(x + off(r, amp)).toFixed(2)} ${(y + off(r, amp)).toFixed(2)}`,
    )
    .join('');
}

/** Rough, slightly overshooting loop (hand-drawn oval). */
function roughLoop(
  r: () => number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  amp: number,
  overshoot = 0.3,
): string {
  const start = -0.35;
  const end = Math.PI * 2 + overshoot;
  const segs = Math.max(16, Math.round((rx + ry) / 3.5));
  const parts: string[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = start + ((end - start) * i) / segs;
    const x = cx + Math.cos(t) * (rx + off(r, amp));
    const y = cy + Math.sin(t) * (ry + off(r, amp));
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return parts.join('');
}

/* ------------------------------------------------------------------ */
/* Variant generators                                                  */
/* ------------------------------------------------------------------ */

const wavy: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const steps = Math.max(12, Math.round(w / 7));
  const waves = Math.max(2, Math.round(w / 55));
  const base = h + fs * 0.22;
  const amp = fs * 0.18;
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([3 + t * (w - 6), base + Math.sin(t * waves * Math.PI * 2) * amp]);
  }
  return { strokes: [polyD(pts, r, 0.9)], fills: [], mode: 'draw' };
};

const underline: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const y = h + fs * 0.2;
  return {
    strokes: [wobbly(r, 3, y, w - 3, y, 1.1, Math.max(4, Math.round(w / 22)), fs * 0.1)],
    fills: [],
    mode: 'draw',
  };
};

const doubleUnderline: Gen = (w, h, fs, seed) => ({
  strokes: [
    wobbly(
      makeRng(seed + '#0'),
      4,
      h + fs * 0.1,
      w - 4,
      h + fs * 0.1,
      1,
      Math.max(4, Math.round(w / 24)),
      fs * 0.09,
    ),
    wobbly(
      makeRng(seed + '#1'),
      3,
      h + fs * 0.4,
      w - 3,
      h + fs * 0.4,
      1.3,
      Math.max(4, Math.round(w / 20)),
      fs * 0.06,
    ),
  ],
  fills: [],
  mode: 'draw',
});

const dottedUnderline: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const strokes: string[] = [];
  const base = h + fs * 0.2;
  let x = 4;
  while (x < w - 5) {
    const len = Math.max(3, 5 + off(r, 2));
    const y = base + off(r, 1.1);
    const x2 = Math.min(w - 3, x + len);
    strokes.push(
      `M${x.toFixed(2)} ${y.toFixed(2)} L${x2.toFixed(2)} ${(y + off(r, 1)).toFixed(2)}`,
    );
    x = x2 + Math.max(3, 4.5 + off(r, 1.8));
  }
  return { strokes, fills: [], mode: 'draw' };
};

const line: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const y = h + fs * 0.24;
  return {
    strokes: [wobbly(r, 4, y, w - 4, y, 0.8, Math.max(3, Math.round(w / 30)), fs * 0.05)],
    fills: [],
    mode: 'draw',
  };
};

const arrow: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const tipX = Math.max(fs * 2, w - 4);
  const tipY = h + fs * 0.12;
  const shaft = wobbly(
    r,
    3,
    h + fs * 0.45,
    tipX,
    tipY,
    1,
    Math.max(4, Math.round(w / 25)),
    fs * 0.08,
  );
  const barbA = wobbly(
    makeRng(seed + '#b1'),
    tipX,
    tipY,
    tipX - fs * 0.6,
    tipY + fs * 0.14,
    0.8,
    2,
    0,
    'M',
  );
  const barbB = wobbly(
    makeRng(seed + '#b2'),
    tipX,
    tipY,
    tipX - fs * 0.12,
    tipY + fs * 0.62,
    0.8,
    2,
    0,
    'M',
  );
  return { strokes: [shaft, barbA, barbB], fills: [], mode: 'draw' };
};

const highlight: Gen = (w, h, _fs, seed) => {
  const r = makeRng(seed);
  const steps = Math.max(6, Math.round(w / 14));
  const t1 = h * 0.2 + off(r, 1);
  const t2 = h * 0.12 + off(r, 1);
  const b1 = h * 0.9 + off(r, 1);
  const b2 = h * 0.97 + off(r, 1);
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    parts.push(
      `${i === 0 ? 'M' : 'L'}${(2 + t * (w - 4)).toFixed(2)} ${(
        t1 +
        (t2 - t1) * t +
        off(r, 1.4)
      ).toFixed(2)}`,
    );
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    parts.push(
      `L${(2 + t * (w - 4)).toFixed(2)} ${(b1 + (b2 - b1) * t + off(r, 1.4)).toFixed(2)}`,
    );
  }
  parts.push('Z');
  return { strokes: [], fills: [parts.join('')], mode: 'fade' };
};

const circle: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  return {
    strokes: [
      roughLoop(
        r,
        w / 2,
        h / 2,
        w / 2 + fs * 0.38,
        h / 2 + fs * 0.26,
        Math.min(2.5, Math.max(1.2, fs * 0.14)),
      ),
    ],
    fills: [],
    mode: 'draw',
  };
};

const box: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const x1 = -fs * 0.3;
  const y1 = -fs * 0.22;
  const x2 = Math.max(8, w + fs * 0.3);
  const y2 = Math.max(8, h + fs * 0.26);
  const seg = (xa: number, ya: number, xb: number, yb: number, start: 'M' | 'L'): string =>
    wobbly(
      r,
      xa,
      ya,
      xb,
      yb,
      1.2,
      Math.max(2, Math.round(Math.hypot(xb - xa, yb - ya) / 22)),
      0,
      start,
    );
  const d =
    `M${x1 + 4} ${y1 + 1}` +
    seg(x1 + 4, y1 + 1, x2, y1, 'L') +
    seg(x2, y1, x2 - 1, y2, 'L') +
    seg(x2 - 1, y2, x1, y2 - 1, 'L') +
    seg(x1, y2 - 1, x1 + 9, y1 + 2, 'L');
  return { strokes: [d], fills: [], mode: 'draw' };
};

const bracket: Gen = (w, h, fs, seed) => {
  void w;
  const r = makeRng(seed);
  const mid = h / 2;
  const tipX = -fs * 0.5;
  const belly = -fs * 0.1;
  const pts: Pt[] = [];
  pts.push([tipX, -fs * 0.08]);
  pts.push([belly + fs * 0.1, fs * 0.14]);
  const n = Math.max(12, Math.round(h / 2.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const y = fs * 0.2 + (h - fs * 0.4) * t;
    const u = Math.abs((y - mid) / Math.max(1, mid));
    const x = belly + (tipX - belly) * Math.pow(Math.min(1, u), 0.55);
    pts.push([x, y]);
  }
  pts.push([belly + fs * 0.1, h - fs * 0.14]);
  pts.push([tipX, h + fs * 0.08]);
  return { strokes: [polyD(pts, r, 0.7)], fills: [], mode: 'draw' };
};

const strikethrough: Gen = (w, h, _fs, seed) => {
  const r = makeRng(seed);
  return {
    strokes: [wobbly(r, 3, h / 2, w - 3, h / 2, 1.2, Math.max(5, Math.round(w / 20)), 1.1)],
    fills: [],
    mode: 'draw',
  };
};

const crossOut: Gen = (w, h, _fs, seed) => ({
  strokes: [
    wobbly(makeRng(seed + '#0'), 4, 3, w - 4, h - 3, 1.2, Math.max(4, Math.round(w / 25)), 0),
    wobbly(makeRng(seed + '#1'), w - 4, 3, 4, h - 3, 1.2, Math.max(4, Math.round(w / 25)), 0),
  ],
  fills: [],
  mode: 'draw',
});

const zigzag: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const pts: Pt[] = [];
  const n = Math.max(4, Math.round((w - 6) / 9));
  const lo = h + fs * 0.08;
  const hi = h + fs * 0.45;
  for (let i = 0; i <= n; i++) {
    const x = 3 + ((w - 6) * i) / n;
    pts.push([x, i % 2 === 0 ? hi : lo]);
  }
  return { strokes: [polyD(pts, r, 1)], fills: [], mode: 'draw' };
};

const scribble: Gen = (w, h, _fs, seed) => {
  const r = makeRng(seed);
  const top = Math.max(3, h * 0.18);
  const bot = Math.max(top + 6, h * 0.88);
  const steps = Math.max(6, Math.round(w / 12));
  const band: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    band.push([2 + t * (w - 4), top + (i % 2 === 0 ? 0 : 5) + off(r, 1.4)]);
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    band.push([2 + t * (w - 4), bot + (i % 2 === 0 ? 0 : -5) + off(r, 1.4)]);
  }
  const rows = 5;
  const shade: Pt[] = [];
  for (let i = 0; i <= rows; i++) {
    const x = i % 2 === 0 ? 4 + off(r, 2) : w - 4 + off(r, 2);
    const y = top + 4 + (bot - top - 8) * (i / rows) + off(r, 1.5);
    shade.push([x, y]);
  }
  return {
    strokes: [polyD(shade, r, 1.2)],
    fills: [polyD(band, r, 0.6) + ' Z'],
    mode: 'fade',
  };
};

const doubleCircle: Gen = (w, h, fs, seed) => ({
  strokes: [
    roughLoop(makeRng(seed + '#0'), w / 2, h / 2, w / 2 + fs * 0.44, h / 2 + fs * 0.3, 2),
    roughLoop(
      makeRng(seed + '#1'),
      w / 2 + fs * 0.1,
      h / 2 - fs * 0.06,
      w / 2 + fs * 0.24,
      h / 2 + fs * 0.18,
      1.6,
    ),
  ],
  fills: [],
  mode: 'draw',
});

const cloud: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2 + fs * 0.4;
  const ry = h / 2 + fs * 0.3;
  const bumps = Math.min(18, Math.max(6, Math.round(w / 26) + 4));
  const at = (i: number): Pt => {
    const a = (i / bumps) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * (rx + off(r, 1.5)), cy + Math.sin(a) * (ry + off(r, 1.5))];
  };
  const p0 = at(0);
  let d = `M${p0[0].toFixed(2)} ${p0[1].toFixed(2)}`;
  for (let i = 0; i < bumps; i++) {
    const a = at(i);
    const b = at(i + 1);
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const dx = mx - cx;
    const dy = my - cy;
    const len = Math.hypot(dx, dy) || 1;
    const push = fs * 0.4 + off(r, 1.5);
    d += ` Q${(mx + (dx / len) * push).toFixed(2)} ${(my + (dy / len) * push).toFixed(2)} ${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
  }
  return { strokes: [d], fills: [], mode: 'draw' };
};

const star: Gen = (w, h, fs, seed) => {
  const strokes: string[] = [];
  const radius = Math.max(4, Math.min(fs * 0.36, h / 2.6));
  const dx = fs * 0.4;
  const dy = fs * 0.36;
  const corners: Pt[] = [
    [-dx, -dy],
    [w + dx, -dy],
    [-dx, h + dy],
    [w + dx, h + dy],
  ];
  corners.forEach((c, i) => {
    const r = makeRng(`${seed}#${i}`);
    const pts: Pt[] = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rad = (k % 2 === 0 ? radius : radius * 0.45) + off(r, 1);
      pts.push([c[0] + Math.cos(a) * rad, c[1] + Math.sin(a) * rad]);
    }
    pts.push([pts[0][0], pts[0][1]]);
    strokes.push(polyD(pts, r, 0.6) + ' Z');
  });
  return { strokes, fills: [], mode: 'draw' };
};

const burst: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const strokes: string[] = [];
  const cx = w / 2;
  const cy = h / 2;
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + off(r, 0.14);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    // Start each ray just outside the text box: walk out from the centre until
    // we hit the box edge along this direction, so no ray crosses a letter.
    const toX = Math.abs(cos) > 1e-6 ? w / 2 / Math.abs(cos) : Number.POSITIVE_INFINITY;
    const toY = Math.abs(sin) > 1e-6 ? h / 2 / Math.abs(sin) : Number.POSITIVE_INFINITY;
    const edge = Math.min(toX, toY);
    const inner = edge + fs * 0.08;
    const outer = edge + fs * 0.6 + off(r, fs * 0.12);
    strokes.push(
      wobbly(r, cx + cos * inner, cy + sin * inner, cx + cos * outer, cy + sin * outer, 0.9, 2),
    );
  }
  return { strokes, fills: [], mode: 'draw' };
};

const curlyBrace: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const x0 = 3;
  const x1 = Math.max(12, w - 3);
  const endY = h + fs * 0.1;
  const cuspY = h + fs * 0.55;
  const pts: Pt[] = [];
  pts.push([x0 + fs * 0.3, h - fs * 0.04]);
  pts.push([x0, endY]);
  const n = Math.max(16, Math.round(w / 6));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = Math.abs(2 * t - 1);
    const g = Math.pow(Math.max(0, 1 - Math.pow(u, 0.6)), 0.6);
    pts.push([x0 + (x1 - x0) * t, endY + (cuspY - endY) * g]);
  }
  pts.push([x1, endY]);
  pts.push([x1 - fs * 0.3, h - fs * 0.04]);
  return { strokes: [polyD(pts, r, 0.9)], fills: [], mode: 'draw' };
};

const checkmark: Gen = (w, h, fs, seed) => {
  const r = makeRng(seed);
  const x0 = w + fs * 0.1;
  const vx = x0 + fs * 0.3;
  const vy = h * 0.85;
  const d =
    wobbly(r, x0, h * 0.5, vx, vy, 0.8, 3, 0, 'M') +
    wobbly(r, vx, vy, x0 + fs * 0.72, h * 0.12, 0.8, 4, 0, 'L');
  return { strokes: [d], fills: [], mode: 'draw' };
};

const GENERATORS: Record<AnnotationVariant, Gen> = {
  wavy,
  underline,
  doubleUnderline,
  dottedUnderline,
  line,
  arrow,
  highlight,
  circle,
  box,
  bracket,
  strikethrough,
  crossOut,
  zigzag,
  scribble,
  doubleCircle,
  cloud,
  star,
  burst,
  curlyBrace,
  checkmark,
};

const BEHIND_VARIANTS: readonly AnnotationVariant[] = ['highlight', 'scribble'];

function buildDrawing(variant: AnnotationVariant, w: number, h: number, fs: number): Drawing {
  return GENERATORS[variant](w, h, fs, variant);
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

const MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const mql = window.matchMedia(MOTION_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

function snapshotMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(MOTION_QUERY).matches;
}

function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeMotion, snapshotMotion, () => false);
}

function useElementSize(): {
  ref: RefObject<HTMLSpanElement>;
  width: number;
  height: number;
  fs: number;
} {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, fs: 16 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = (): void => {
      const width = el.offsetWidth;
      const height = el.offsetHeight;
      const fs = parseFloat(window.getComputedStyle(el).fontSize) || 16;
      setSize((prev) =>
        prev.width === width && prev.height === height && prev.fs === fs
          ? prev
          : { width, height, fs },
      );
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return { ref, width: size.width, height: size.height, fs: size.fs };
}

/** Inject a one-off CSS safety net for reduced-motion (JS is the primary guard). */
function useBaseStyles(): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById('annotated-text-style')) return;
    const el = document.createElement('style');
    el.id = 'annotated-text-style';
    el.textContent =
      '@media (prefers-reduced-motion: reduce){[data-at-path],[data-at-fade]{transition:none!important;stroke-dashoffset:0!important;opacity:1!important;}}';
    document.head.appendChild(el);
  }, []);
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function AnnotatedText(props: AnnotatedTextProps): JSX.Element {
  const {
    children,
    variant,
    animate = true,
    delay = 0,
    duration = 700,
    color = '#1f66c9',
    className,
    strokeWidth = 2,
  } = props;

  const { ref, width, height, fs } = useElementSize();
  const reducedMotion = usePrefersReducedMotion();
  useBaseStyles();

  const drawing = useMemo(
    () => (width > 0 && height > 0 ? buildDrawing(variant, width, height, fs) : null),
    [variant, width, height, fs],
  );

  const active = animate && !reducedMotion && drawing !== null;
  const [shown, setShown] = useState(true);

  useEffect(() => {
    if (!active) {
      setShown(true);
      return undefined;
    }
    setShown(false);
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setShown(true));
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [active, drawing]);

  const mode: 'draw' | 'fade' = drawing ? drawing.mode : 'draw';
  const behind = BEHIND_VARIANTS.indexOf(variant) !== -1;

  const transition = active
    ? mode === 'draw'
      ? `stroke-dashoffset ${duration}ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`
      : `opacity ${duration}ms ease-out ${delay}ms`
    : undefined;

  const strokeStyle: CSSProperties =
    mode === 'draw'
      ? {
          strokeDasharray: 1,
          strokeDashoffset: shown ? 0 : 1,
          transition,
        }
      : { opacity: shown ? 1 : 0, transition };

  const wrapperStyle: CSSProperties = {
    position: 'relative',
    display: 'inline-block',
    color,
  };

  const wrapperClass = className ? `annotated-text ${className}` : 'annotated-text';
  const ready = drawing !== null && width > 0 && height > 0;

  return (
    <span ref={ref} className={wrapperClass} style={wrapperStyle}>
      <span style={{ position: 'relative', zIndex: 1 }}>{children}</span>
      {ready && drawing ? (
        <svg
          key={`${variant}-${width}x${height}`}
          aria-hidden="true"
          focusable="false"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            zIndex: behind ? 0 : 2,
            pointerEvents: 'none',
            overflow: 'visible',
          }}
        >
          {drawing.fills.map((d, i) => (
            <path
              key={`fill-${i}`}
              data-at-fade=""
              d={d}
              fill={color}
              fillOpacity={variant === 'highlight' ? 0.32 : 0.16}
              stroke="none"
              style={{ opacity: shown ? 1 : 0, transition }}
            />
          ))}
          {drawing.strokes.map((d, i) => (
            <path
              key={`stroke-${i}`}
              data-at-path=""
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              pathLength={mode === 'draw' ? 1 : undefined}
              style={strokeStyle}
            />
          ))}
        </svg>
      ) : null}
    </span>
  );
}
