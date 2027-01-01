import { Fragment, useEffect, useMemo, useState } from 'react';
import { AnnotatedText } from './ui/annotated-text';
import { findSpots, loadScript } from '../lessons/godfather';
import type { GFLine, GFSpot } from '../lessons/godfather';

/** Spots are cheap to build but the script is huge: cache them against the
 *  (module-cached) parsed lines so switching Learn tabs never re-scans. */
const SPOT_CACHE = new WeakMap<GFLine[], GFSpot[]>();

function spotsFor(lines: GFLine[]): GFSpot[] {
  const hit = SPOT_CACHE.get(lines);
  if (hit !== undefined) return hit;
  const spots = findSpots(lines);
  SPOT_CACHE.set(lines, spots);
  return spots;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** The Learn screen's reader: the full Godfather screenplay with lesson pins. */
export function GodfatherReader(): JSX.Element {
  const [lines, setLines] = useState<GFLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    loadScript().then(
      (parsed) => {
        if (alive) setLines(parsed);
      },
      (err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : String(err));
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  const spots = useMemo(() => (lines === null ? [] : spotsFor(lines)), [lines]);
  const spotByLine = useMemo(() => {
    const map = new Map<number, { spot: GFSpot; n: number }>();
    spots.forEach((spot, i) => map.set(spot.lineIndex, { spot, n: i + 1 }));
    return map;
  }, [spots]);

  const takeTour = (): void => {
    if (spots.length === 0) return;
    // Continue from whatever is open, so the first press after clicking a pin
    // moves to the NEXT moment instead of repeating the current one.
    const currentPos = active === null ? -1 : spots.findIndex(s => s.lineIndex === active);
    const spot = spots[(currentPos + 1) % spots.length];
    setActive(spot.lineIndex);
    document.getElementById(`gfline-${spot.lineIndex}`)?.scrollIntoView({
      block: 'center',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  if (error !== null) return <div id="reader">{error}</div>;
  if (lines === null) return <div id="reader">Loading the screenplay…</div>;

  return (
    <>
      <div id="gfbar">
        <button type="button" onClick={takeTour}>
          ▶ Take the tour
        </button>
        <span>
          {spots.length} marked moments — click a number to hear why it matters
        </span>
      </div>
      <div id="reader">
        {lines.map((line, index) => {
          const entry = spotByLine.get(index);
          return (
            <Fragment key={index}>
              <div
                key={index}
                id={entry !== undefined ? `gfline-${index}` : undefined}
                className={
                  line.type === 'blank'
                    ? 'gf-line gf-blank blank'
                    : `gf-line gf-${line.type}`
                }
              >
                {line.type === 'blank' ? null : entry !== undefined ? (
                  <AnnotatedText variant={entry.spot.variant} strokeWidth={2} animate>
                    {line.text}
                  </AnnotatedText>
                ) : (
                  line.text
                )}
                {entry !== undefined && (
                  <button
                    type="button"
                    className="gf-pin"
                    aria-label={'Lesson: ' + entry.spot.title}
                    onClick={() =>
                      setActive((current) => (current === index ? null : index))
                    }
                  >
                    {entry.n}
                  </button>
                )}
              </div>
              {entry !== undefined && active === index && (
                <aside className="gf-note">
                  <b>{entry.spot.title}</b>
                  <span>{entry.spot.note}</span>
                  <button type="button" className="ghost" onClick={() => setActive(null)}>
                    Got it
                  </button>
                </aside>
              )}
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
