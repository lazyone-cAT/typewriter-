import { useState } from 'react';
import type { CSSProperties } from 'react';
import { ANNOTATION_VARIANTS, AnnotatedText } from './annotated-text';

const PHRASES: string[] = ['annotate this', 'a neat little doodle', 'inked by hand'];
const LONG_PHRASE =
  'a deliberately long phrase, to prove the annotation scales to any length of text';

const PAGE_STYLE: CSSProperties = {
  padding: '20px 16px 32px',
  background: '#f5f8fd',
  minHeight: '100%',
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  color: '#14243c',
};

const CONTROL_ROW_STYLE: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: '16px',
  marginBottom: '18px',
  padding: '12px 14px',
  background: '#ffffff',
  border: '1px solid #dfe7f2',
  borderRadius: '10px',
};

const CONTROL_LABEL_STYLE: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '8px',
  fontSize: '13px',
  color: '#3d4a5e',
};

const GRID_STYLE: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  gap: '18px',
};

const CARD_STYLE: CSSProperties = {
  background: '#ffffff',
  border: '1px solid #dfe7f2',
  borderRadius: '10px',
  padding: '14px 16px 16px',
  boxShadow: '0 1px 2px rgba(20, 40, 80, 0.05)',
  overflow: 'hidden',
};

const CAPTION_STYLE: CSSProperties = {
  display: 'block',
  marginBottom: '10px',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '11px',
  letterSpacing: '0.02em',
  color: '#7c8aa0',
};

const SAMPLE_STYLE: CSSProperties = {
  fontSize: '17px',
  lineHeight: 1.5,
  color: '#16273f',
};

export function AnnotatedTextDemo(): JSX.Element {
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [color, setColor] = useState('#1f66c9');

  return (
    <div style={PAGE_STYLE}>
      <div style={CONTROL_ROW_STYLE}>
        <span style={{ fontSize: '14px', fontWeight: 600 }}>Annotated text — 20 variants</span>
        <label style={CONTROL_LABEL_STYLE}>
          strokeWidth
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
          />
          <span style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }}>
            {strokeWidth}
          </span>
        </label>
        <label style={CONTROL_LABEL_STYLE}>
          color
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            style={{ width: 34, height: 24, padding: 0, border: '1px solid #d5deeb', background: 'none' }}
          />
          <span style={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }}>{color}</span>
        </label>
      </div>

      <div style={GRID_STYLE}>
        {ANNOTATION_VARIANTS.map(({ variant }, i) => {
          const isLong = variant === 'cloud';
          const phrase = isLong ? LONG_PHRASE : PHRASES[i % PHRASES.length];
          return (
            <div
              key={variant}
              style={isLong ? { ...CARD_STYLE, gridColumn: '1 / -1' } : CARD_STYLE}
            >
              <code style={CAPTION_STYLE}>{variant}</code>
              <div style={SAMPLE_STYLE}>
                <AnnotatedText variant={variant} strokeWidth={strokeWidth} color={color}>
                  {phrase}
                </AnnotatedText>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
