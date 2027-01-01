// Screenplay document model: line types, page layout, export helpers.

export type LineType =
  | 'scene_heading'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition';

export const TY: LineType[] = [
  'scene_heading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition'
];

export const PH: Record<LineType, string> = {
  scene_heading: 'INT. LOCATION - DAY',
  action: 'What we see…',
  character: 'NAME',
  parenthetical: '(beat)',
  dialogue: 'What they say…',
  transition: 'CUT TO:'
};

export interface ScriptElement {
  type: LineType;
  text: string;
  note?: string;
}

export interface Doc {
  version: number;
  title: string;
  elements: ScriptElement[];
}

export type PageLine = [x: number, y: number, text: string, right: boolean];

export const DEFAULT_DOC: Doc = {
  version: 1,
  title: 'Untitled',
  elements: [{ type: 'action', text: '' }]
};

export const caps = (t: LineType): boolean =>
  t === 'scene_heading' || t === 'character' || t === 'transition';

export const TAB_CYCLE: LineType[] = [
  'action',
  'character',
  'parenthetical',
  'dialogue'
];

/** What pressing Enter produces after each line type. */
export const NEXT_AFTER: Record<LineType, LineType> = {
  scene_heading: 'action',
  character: 'dialogue',
  parenthetical: 'dialogue',
  dialogue: 'action',
  transition: 'scene_heading',
  action: 'action'
};

/* ---------------------------------------------------------------- storage */

export function get<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function put(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------- pagination */

/**
 * Lays the script out the way a real page would: 54 lines to a page,
 * dialogue capped at 53 with (MORE)/(CONT'D) bridges, character names
 * kept with their first two lines.
 */
export function paginate(E: ScriptElement[]): { pages: PageLine[][]; at: number[] } {
  const pages: PageLine[][] = [[]];
  const at: number[] = [];
  let y = 0;
  let who = '';
  let last = '';

  const wrap = (s: string, w: number): string[] => {
    const out = [''];
    s.split(' ').forEach(word => {
      let k = out.length - 1;
      if (out[k] && (out[k] + ' ' + word).length > w) {
        out.push('');
        k++;
      }
      out[k] += (out[k] ? ' ' : '') + word;
      while (out[k].length > w) {
        out.push(out[k].slice(w));
        out[k] = out[k].slice(0, w);
        k++;
      }
    });
    return out;
  };

  const brk = () => {
    pages.push([]);
    y = 0;
  };
  const line = (x: number, s: string, right = false) => {
    pages[pages.length - 1].push([x, y, s, right]);
    y++;
  };

  E.forEach((e, i) => {
    if (!e.text) {
      at[i] = pages.length;
      return;
    }
    const t = e.type;
    const widths: Record<string, [number, number]> = {
      character: [3.7, 33],
      parenthetical: [3.1, 25],
      dialogue: [2.5, 35]
    };
    const [x, w] = widths[t] || [1.5, 60];
    let s = caps(t) ? e.text.toUpperCase() : e.text;
    if (t === 'scene_heading') last = '';
    if (t === 'character') {
      who = s;
      if (s === last) s += " (CONT'D)";
      last = who;
    }
    const ls = wrap(s, w);
    const speech = t === 'dialogue' || t === 'parenthetical';
    const gap = y && !speech ? 1 : 0;
    const keep = t === 'scene_heading' || t === 'character' ? 2 : 0;
    if (!speech && y + gap + Math.min(ls.length + keep, 54) > 54) brk();
    else y += gap;
    at[i] = pages.length;
    ls.forEach(l => {
      if (y >= (speech ? 53 : 54)) {
        if (speech) {
          line(3.7, '(MORE)');
          brk();
          line(3.7, who + " (CONT'D)");
        } else brk();
      }
      if (t === 'transition') line(7.5, l, true);
      else line(x, l);
    });
  });

  return { pages, at };
}

/* ---------------------------------------------------------------- fountain */

export function toFountain(doc: Doc, real: ScriptElement[]): string {
  let out = 'Title: ' + doc.title + '\n';
  let talk = false;
  real.forEach(e => {
    const t = e.type;
    const s = e.text;
    if (t === 'dialogue' || t === 'parenthetical') {
      const odd = !talk || (t === 'parenthetical') !== /^\(.*\)$/.test(s);
      out += '\n' + (odd ? `[[${t}]]` : '') + s;
    } else {
      talk = t === 'character';
      out +=
        '\n\n' +
        ({ scene_heading: '.', action: '!', character: '@', transition: '>' }[t] as string) +
        s;
    }
    if (e.note) out += '\n[[note:' + e.note + ']]';
  });
  return out + '\n';
}

export function fromFountain(src: string): { title: string; elements: ScriptElement[] } {
  const els: ScriptElement[] = [];
  let title = 'Untitled';
  src.split('\n').forEach((s, i) => {
    let m: RegExpMatchArray | null;
    if (!s) return;
    if (!i && s.startsWith('Title: ')) title = s.slice(7);
    else if ((m = s.match(/^\[\[note:(.*)\]\]$/))) els[els.length - 1].note = m[1];
    else if ((m = s.match(/^\[\[(dialogue|parenthetical)\]\](.*)/)))
      els.push({ type: m[1] as LineType, text: m[2] });
    else {
      const t = ({ '.': 'scene_heading', '!': 'action', '@': 'character', '>': 'transition' } as Record<
        string,
        LineType
      >)[s[0]];
      if (t) els.push({ type: t, text: s.slice(1) });
      else
        els.push({
          type: /^\(.*\)$/.test(s) ? 'parenthetical' : 'dialogue',
          text: s
        });
    }
  });
  return { title, elements: els };
}

export const xml = (s: string): string =>
  s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
