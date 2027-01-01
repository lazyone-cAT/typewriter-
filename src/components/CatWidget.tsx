import { useRef, useState } from 'react';
import type { SayButtons } from '../editor/controller';
import catPng from '../../cat.png';
import catGif from '../../cat.gif';

export interface CatMessage {
  text: string;
  btns: SayButtons;
  /** render an answer box (the 3-scene outline flow) */
  input?: boolean;
}

interface Props {
  msg: CatMessage | null;
  closed: boolean;
  talking: boolean;
  onToggle: () => void;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** The cat: a draggable widget pinned to the corner that speaks in a bubble. */
export function CatWidget({ msg, closed, talking, onToggle }: Props) {
  const petRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ x: number; y: number; r: number; b: number } | null>(null);
  const moved = useRef(false);
  const [pos, setPos] = useState<{ r?: string; b?: string }>(() => {
    try {
      const raw = localStorage.getItem('ss-pet');
      const p = raw ? (JSON.parse(raw) as { r?: string; b?: string }) : {};
      return {
        r: /^\d+px$/.test(p.r ?? '') ? p.r : undefined,
        b: /^\d+px$/.test(p.b ?? '') ? p.b : undefined
      };
    } catch {
      return {};
    }
  });

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    moved.current = false;
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      r: window.innerWidth - r.right,
      b: window.innerHeight - r.bottom
    };
    try {
      btnRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture is best effort */
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    if (Math.max(Math.abs(e.clientX - d.x), Math.abs(e.clientY - d.y)) < 6) return;
    moved.current = true;
    const pet = petRef.current;
    const btn = btnRef.current;
    if (!pet || !btn) return;
    const h = btn.getBoundingClientRect().height;
    const next = {
      r: `${clamp(d.r - (e.clientX - d.x), 0, window.innerWidth - pet.offsetWidth - 4)}px`,
      b: `${clamp(d.b - (e.clientY - d.y), 0, window.innerHeight - h - 4)}px`
    };
    setPos(next);
  };

  const onPointerUp = () => {
    if (!drag.current) return;
    const didMove = moved.current;
    drag.current = null;
    if (didMove) {
      try {
        localStorage.setItem('ss-pet', JSON.stringify(pos));
      } catch {
        /* ignore */
      }
    }
  };

  const onClick = () => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    onToggle();
  };

  return (
    <div
      id="pet"
      ref={petRef}
      className={closed ? 'closed' : undefined}
      style={{ '--pr': pos.r, '--pb': pos.b } as React.CSSProperties}
    >
      {msg && (
        <div className="g" id="say" aria-live="polite">
          <p>{msg.text}</p>
          {msg.input && <textarea id="ans" rows={3} placeholder="Your answer…" />}
          {msg.btns.map(([label, fn], i) => (
            <button key={i} onClick={fn}>
              {label}
            </button>
          ))}
        </div>
      )}
      <button
        id="petbtn"
        ref={btnRef}
        aria-label="Show or hide the cat teacher"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClick={onClick}
      >
        <img
          src={talking ? catGif : catPng}
          alt="Black cat, your writing teacher"
        />
      </button>
    </div>
  );
}
