/// <reference types="vite/client" />

// The full screenplay of The Godfather (Puzo & Coppola, third draft),
// parsed out of the saved dailyscript.com page in public/the-godfather.html.
// Used by the Learn screen's reader so people can study a real script.

import type { AnnotationVariant } from '../components/ui/annotated-text';

export type GFType =
  | 'title' | 'scene_heading' | 'action' | 'character'
  | 'dialogue' | 'parenthetical' | 'transition' | 'blank';

export interface GFLine {
  /** The line's text, leading indentation removed (trimmed). */
  text: string;
  /** Original indentation in columns (tab = 4 columns, space = 1). */
  indent: number;
  type: GFType;
}

export interface GFSpot {
  /** Index into the GFLine[] array. */
  lineIndex: number;
  /** Which hand-drawn mark to draw on that line. */
  variant: AnnotationVariant;
  /** Short card heading, e.g. "Scene heading". */
  title: string;
  /** 1-2 sentence lesson shown when the pin is clicked. */
  note: string;
}

/** Slug lines in this draft read `INT DAY: DON'S OFFICE (...)` — no period
 *  after INT — and share the action indent, so match on pattern only. */
const SCENE_HEADING_RE = /^(INT|EXT|EST|INT\.?\/EXT|I\/E)\b/i;
const TRANSITION_RE = /^(FADE OUT\.?|FADE IN:|FADE TO BLACK|THE END\.?)$/;
/** This draft writes FADE OUT inside a run of dashes: "------FADE OUT------". */
const DASHED_FADE_RE = /^-+FADE OUT-*$/;
/** Character cues: ALL CAPS letters/digits plus the punctuation cues use. */
const CUE_RE = /^[A-Z0-9 &'\-.#()]+$/;

function indentOf(raw: string): number {
  let col = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charAt(i);
    if (ch === '\t') col += 4;
    else if (ch === ' ') col += 1;
    else break;
  }
  return col;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    // &amp; last so a literal "&amp;" in the source decodes only once.
    .replace(/&amp;/g, '&');
}

/** Pull the <pre> body out of the saved page, split it, classify every line. */
function parseScript(html: string): GFLine[] {
  const lower = html.toLowerCase();
  const open = lower.indexOf('<pre>');
  const close = lower.lastIndexOf('</pre>');
  const body = decodeEntities(
    open >= 0 && close > open ? html.slice(open + '<pre>'.length, close) : html,
  );

  const lines: GFLine[] = body.split(/\r?\n/).map((raw) => ({
    text: raw.trim(),
    indent: indentOf(raw),
    type: 'action' as GFType,
  }));

  let seenHeading = false;
  let inDialogue = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const text = line.text;

    if (text === '') {
      line.type = 'blank';
      inDialogue = false;
      continue;
    }
    if (SCENE_HEADING_RE.test(text)) {
      line.type = 'scene_heading';
      seenHeading = true;
      inDialogue = false;
      continue;
    }
    // Front matter: title card, credits, draft/paramount block.
    if (!seenHeading) {
      line.type = 'title';
      continue;
    }
    const isUpper = text === text.toUpperCase();
    if (isUpper && (/TO:$/.test(text) || TRANSITION_RE.test(text) || DASHED_FADE_RE.test(text))) {
      line.type = 'transition';
      inDialogue = false;
      continue;
    }
    // Cue: caps name, alone on its line, with dialogue indented beneath it.
    // The indent test keeps centred title-card lines like THE GODFATHER out.
    const prev: GFLine | undefined = i === 0 ? undefined : lines[i - 1];
    const next: GFLine | undefined = lines[i + 1];
    const prevBlank = prev === undefined || prev.text === '';
    const nextUnder =
      next !== undefined && next.text !== '' && next.indent < line.indent;
    if (prevBlank && nextUnder && text.length <= 40 && CUE_RE.test(text)) {
      line.type = 'character';
      inDialogue = true;
      continue;
    }
    if (inDialogue) {
      line.type = text.startsWith('(') ? 'parenthetical' : 'dialogue';
      continue;
    }
    line.type = 'action';
  }

  return lines;
}

let scriptPromise: Promise<GFLine[]> | null = null;

/** Fetch /the-godfather.html once, parse the <pre> body into classified lines. */
export function loadScript(): Promise<GFLine[]> {
  if (scriptPromise === null) {
    scriptPromise = fetch(`${import.meta.env.BASE_URL}the-godfather.html`)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load the screenplay (HTTP ${res.status})`);
        return res.text();
      })
      .then(parseScript)
      .catch((err: unknown) => {
        // Let the next mount retry instead of caching the failure.
        scriptPromise = null;
        throw err;
      });
  }
  return scriptPromise;
}

/**
 * Locate the teachable moments in a parsed script. Any spot whose target text
 * is not found must be skipped (never throw).
 */
export function findSpots(lines: GFLine[]): GFSpot[] {
  const spots: GFSpot[] = [];
  const add = (
    lineIndex: number,
    variant: AnnotationVariant,
    title: string,
    note: string,
  ): void => {
    if (lineIndex >= 0) spots.push({ lineIndex, variant, title, note });
  };

  add(
    lines.findIndex((l) => l.text.startsWith("INT DAY: DON'S OFFICE")),
    'box',
    'Scene heading',
    'Every scene opens with where we are and when it happens: INT. for interiors, EXT. for exteriors, plus time of day.',
  );
  add(
    lines.findIndex((l) => l.text.includes('While this remains, we hear:')),
    'highlight',
    'Action',
    'Action lines describe only what we can see and hear, in present tense — no camera directions like “we zoom in”.',
  );
  add(
    lines.findIndex((l) => l.text === 'BONASERA'),
    'circle',
    'Character cue',
    'The name of whoever speaks next, in CAPITALS, sitting above the dialogue.',
  );
  add(
    lines.findIndex((l) => l.text === 'America has made my fortune.'),
    'underline',
    'Dialogue',
    'Indented under the cue and kept narrow so the page can be read at a glance — about 35 characters per line.',
  );
  add(
    lines.findIndex((l) => l.text.startsWith('(') && l.text.endsWith(')')),
    'bracket',
    'Parenthetical',
    'A short performance note in brackets. Use it sparingly — it is not a sentence.',
  );
  add(
    lines.findIndex((l) => l.type === 'transition'),
    'arrow',
    'Transition',
    'How we move to the next scene. CUT TO: is the default; good scripts use it rarely.',
  );
  add(
    lines.findIndex((l) => l.text.startsWith('EXT') && l.text.includes('MALL')),
    'doubleUnderline',
    'Exterior scene',
    'EXT. tells us we are outside. Location and time of day follow on the same line.',
  );
  // FADE OUT is written amid dashes in this draft, so anchor loosely.
  add(
    lines.findIndex((l) => /^[-\s]*FADE OUT/i.test(l.text)),
    'line',
    'Fade out',
    'The story ends as the picture fades to black.',
  );
  add(
    lines.findIndex((l) => l.type === 'character' && l.text.includes("CONT'D")),
    'dottedUnderline',
    "CONT'D",
    "CONT'D means the same character keeps speaking after a break in the action.",
  );

  return spots;
}
