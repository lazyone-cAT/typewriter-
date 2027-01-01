import { useRef, useState } from 'react';
import { AnnotatedText } from './ui/annotated-text';
import { AnnotatedTextDemo } from './ui/annotated-text-demo';
import { LESSONS, type ExcerptLine } from '../lessons/screenplay';

/* ------------------------------------------------------------- excerpt view */

function Excerpt({ lines }: { lines: ExcerptLine[] }) {
  return (
    <div className="excerpt">
      {lines.map((l, i) =>
        l.type === 'blank' ? (
          <div key={i} className="l blank" />
        ) : (
          <div key={i} className={'l ' + l.type}>
            {l.mark ? (
              <AnnotatedText variant={l.mark} strokeWidth={2}>
                {l.text}
              </AnnotatedText>
            ) : (
              l.text
            )}
          </div>
        )
      )}
    </div>
  );
}

/* ------------------------------------------------------------- lessons section */

export function LessonsSection() {
  const [pad, setPad] = useState('');
  return (
    <section id="learn" className="g">
      <h2>Lessons</h2>
      <p className="muted small">
        Format rules, with marked-up excerpts from <i>The Godfather</i> script.
      </p>
      {LESSONS.map(l => (
        <details key={l.id}>
          <summary>{l.title}</summary>
          <p>{l.body}</p>
          {l.excerpt && <Excerpt lines={l.excerpt} />}
          {l.tryIt && (
            <button onClick={() => setPad(l.tryIt as string)}>Try it</button>
          )}
        </details>
      ))}
      <p>Scratch pad: now type your own line.</p>
      <textarea
        rows={6}
        value={pad}
        onChange={e => setPad(e.target.value)}
        placeholder="INT. ROOF - NIGHT"
      />
    </section>
  );
}

/* ------------------------------------------------------- annotation gallery */

export function MarksSection() {
  return (
    <section id="ink" className="g">
      <h2>20 hand-drawn marks</h2>
      <p className="muted small">
        Every mark below is an SVG stroke that stretches to the length of the text it
        wraps, with a slightly uneven, pen-drawn line.
      </p>
      <AnnotatedTextDemo />
    </section>
  );
}

/* -------------------------------------------------------- background panel */

const BG_KEY = 'ss-bg';

const shrink = (src: string): Promise<string | null> =>
  new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const max = 1600;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const ctx = c.getContext('2d');
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      try {
        resolve(c.toDataURL('image/jpeg', 0.82));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });

export function BackgroundPanel({
  open,
  value,
  onApply,
  onReset,
  onClose,
  onError,
  status
}: {
  open: boolean;
  value: string;
  onApply: (v: string) => void;
  onReset: () => void;
  onClose: () => void;
  onError: (msg: string) => void;
  status: string;
}) {
  const [url, setUrl] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const useUrl = () => {
    const u = url.trim();
    if (!u) return;
    const img = new Image();
    img.onload = () => onApply(u);
    img.onerror = () => onError('That address didn’t load as an image.');
    img.src = u;
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const small = await shrink(String(reader.result));
      if (!small) onError('That image couldn’t be read.');
      else onApply(small);
    };
    reader.readAsDataURL(file);
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div id="bgp" className="g" hidden={!open}>
      <button onClick={onClose} className="ghost">
        Close
      </button>
      <strong>Your own background</strong>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        aria-label="Choose a background image"
        onChange={e => onFile(e.target.files?.[0])}
      />
      <input
        value={url}
        onChange={e => setUrl(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            useUrl();
          }
        }}
        placeholder="https://… image address"
        aria-label="Background image URL"
      />
      <span>
        <button onClick={useUrl}>Use URL</button>{' '}
        <button onClick={onReset}>Reset</button>
      </span>
      <small id="bgs">{status || (value ? 'Saved on this device.' : 'Covers the screen, saved on this device.')}</small>
    </div>
  );
}

export { BG_KEY };
