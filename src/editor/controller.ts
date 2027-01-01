// The editing engine. All caret / keyboard / layout work stays imperative
// (the way a contenteditable needs it); React reads it as a store through
// subscribe()/getSnapshot().

import {
  caps,
  DEFAULT_DOC,
  fromFountain,
  get,
  NEXT_AFTER,
  paginate,
  PH,
  put,
  TAB_CYCLE,
  toFountain,
  type Doc,
  type LineType,
  type PageLine,
  type ScriptElement
} from './model';

export interface SceneItem {
  index: number;
  text: string;
  note?: string;
}

export interface EditorSnapshot {
  version: number;
  title: string;
  type: LineType;
  page: number;
  pages: number;
  names: string[];
  scenes: SceneItem[];
  saved: string;
}

export type SayButtons = [string, () => void][];
export type Say = (text: string, btns?: SayButtons) => void;

const STEPS = [
  '',
  '1 of 4. Scene heading = where + when. Start with INT. (inside) or EXT. (outside), then location, then DAY or NIGHT. Press Enter.',
  '2 of 4. Action = what we see. Present tense. Keep it visual, no inner thoughts. Press Enter.',
  '3 of 4. Press Tab for a character name in CAPS, Enter, then dialogue. Tab on the dialogue line gives other types, and ( starts a parenthetical like (beat).',
  '4 of 4. End the scene: type CUT TO: or FADE OUT. on a new line.'
];

const TIPS: Record<LineType, string> = {
  scene_heading:
    'Where and when: INT. or EXT., the place, then DAY or NIGHT.',
  action: 'Only what we can see or hear, in present tense.',
  character: "The speaker's name. Enter takes you to their line.",
  parenthetical: 'A tiny direction, like (beat). Use it rarely.',
  dialogue: 'Write it the way people talk. Short is good.',
  transition: "CUT TO: or FADE OUT. Most scenes don't need one."
};

const PRACTICE: { type: LineType; text: string; brief: string }[] = [
  {
    type: 'scene_heading',
    text: '___. COFFEE SHOP - ___',
    brief: 'Fill in both blanks, then press Check.'
  },
  {
    type: 'action',
    text: 'John was sad because his dog died.',
    brief: 'Your turn: rewrite this so we see he is sad, without saying “sad”.'
  }
];

export class EditorController {
  doc: Doc;
  say: Say = () => {};
  /** App supplies the 3-scene outline flow. */
  outline: () => void = () => {};

  private host: HTMLDivElement | null = null;
  private cur = 0;
  private step: number | null;
  private seen: Record<string, number>;
  private snap: EditorSnapshot;
  private listeners = new Set<() => void>();
  private saveT = 0;
  private idleT = 0;
  private practiceN = 0;
  private pendingCaret: { i: number; end: boolean; at?: number } | null = null;

  constructor() {
    const stored = get<Doc | null>('ss-doc', null);
    this.doc =
      stored && Array.isArray(stored.elements) && stored.elements.length
        ? stored
        : structuredClone(DEFAULT_DOC);
    this.step = get<number | null>('ss-step', null);
    this.seen = get<Record<string, number>>('ss-seen', {});
    this.snap = {
      version: 0,
      title: this.doc.title,
      type: this.doc.elements[0]?.type ?? 'action',
      page: 1,
      pages: 1,
      names: [],
      scenes: [],
      saved: 'Saved'
    };
  }

  /* ------------------------------------------------------------ store API */

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): EditorSnapshot => this.snap;

  private notify() {
    this.snap = {
      ...this.snap,
      version: this.snap.version + 1,
      title: this.doc.title,
      scenes: this.collectScenes()
    };
    this.listeners.forEach(fn => fn());
  }

  getDoc = (): Doc => this.doc;

  /* ------------------------------------------------------------- lifecycle */

  mount(host: HTMLDivElement) {
    this.host = host;
    this.render();
    this.bar();
    this.caret(this.doc.elements.length - 1);
  }

  unmount() {
    this.host = null;
    window.clearTimeout(this.idleT);
    if (this.saveT) {
      // Flush any pending autosave so switching screens never loses typing.
      window.clearTimeout(this.saveT);
      this.saveT = 0;
      this.snap = {
        ...this.snap,
        saved: put('ss-doc', this.doc) ? 'Saved' : 'Not saved: export a copy'
      };
      this.notify();
    }
  }

  private node(i: number): HTMLElement | undefined {
    return this.host?.children[i] as HTMLElement | undefined;
  }

  /* ---------------------------------------------------------- DOM helpers */

  private render() {
    const host = this.host;
    if (!host) return;
    host.textContent = '';
    this.doc.elements.forEach((e, i) => {
      const d = document.createElement('div');
      d.className = 'l ' + e.type;
      d.contentEditable = 'plaintext-only';
      d.textContent = e.text;
      d.dataset.ph = e.note ? 'Write the scene here: ' + e.note : PH[e.type];
      d.spellcheck = false;
      d.onfocus = () => {
        this.cur = i;
        this.bar();
      };
      d.oninput = () => this.typed(i);
      d.onkeydown = ev => this.key(ev, i);
      host.append(d);
    });
    this.notify();
    this.applyPendingCaret();
  }

  private applyPendingCaret() {
    if (!this.pendingCaret) return;
    const { i, end, at } = this.pendingCaret;
    this.pendingCaret = null;
    const n = this.node(i);
    if (!n) return;
    n.focus();
    const r = document.createRange();
    r.selectNodeContents(n);
    if (at === undefined) r.collapse(!end);
    else {
      const target = n.firstChild;
      if (target) {
        r.setStart(target, Math.min(at, target.textContent?.length ?? 0));
        r.collapse(true);
      } else r.collapse(true);
    }
    const s = getSelection();
    if (s) {
      s.removeAllRanges();
      s.addRange(r);
    }
    this.cur = i;
    this.bar();
  }

  caret(i: number, end = true) {
    this.pendingCaret = { i, end };
    const n = this.node(i);
    if (n) this.applyPendingCaret();
  }

  private offset(n: HTMLElement): number {
    const s = getSelection();
    if (!s || !s.rangeCount) return 0;
    const r = s.getRangeAt(0).cloneRange();
    r.selectNodeContents(n);
    r.setEnd(s.anchorNode as Node, s.anchorOffset);
    return r.toString().length;
  }

  /* ------------------------------------------------------------ editing */

  private setType(i: number, t: LineType) {
    const e = this.doc.elements[i];
    if (!e) return;
    e.type = t;
    if (caps(t)) e.text = e.text.toUpperCase();
    const n = this.node(i);
    if (n) {
      n.className = 'l ' + t;
      n.dataset.ph = PH[t];
      if (n.textContent !== e.text) n.textContent = e.text;
    }
    this.bar();
    this.changed();
  }

  private typed(i: number) {
    const n = this.node(i);
    const e = this.doc.elements[i];
    if (!n || !e) return;
    const v = (n.textContent ?? '').replace(/\n/g, ' ');

    if (/^(int|ext)\.\s/i.test(v) && e.type !== 'scene_heading') this.setType(i, 'scene_heading');
    else if (/^(cut to:|smash cut to:|fade out\.)$/i.test(v)) this.setType(i, 'transition');
    else if (v.startsWith('(') && e.type === 'dialogue') this.setType(i, 'parenthetical');

    e.text = caps(e.type) ? v.toUpperCase() : v;
    if (n.textContent !== e.text) n.textContent = e.text;

    this.bar();
    this.changed();
  }

  private add(i: number, t: LineType, text = '') {
    this.doc.elements.splice(i, 0, { type: t, text });
    this.render();
    this.caret(i, false);
    this.changed();
  }

  private characterNames(): string[] {
    return [
      ...new Set(
        this.doc.elements
          .filter((e, i) => e.type === 'character' && i !== this.cur)
          .map(e => e.text.replace(/\s*\(.*\)/, '').trim())
          .filter(Boolean)
      )
    ];
  }

  private match(): string[] | null {
    const e = this.doc.elements[this.cur];
    if (!e || e.type !== 'character') return null;
    const out = this.characterNames().filter(
      x => x.startsWith(e.text) && x !== e.text
    );
    return out.length ? out : null;
  }

  pick = (x: string) => {
    const e = this.doc.elements[this.cur];
    if (!e) return;
    e.text = x;
    const n = this.node(this.cur);
    if (n) n.textContent = x;
    this.caret(this.cur);
    this.changed();
  };

  private key(ev: KeyboardEvent, i: number) {
    const e = this.doc.elements[i];
    const n = this.node(i);
    if (!e || !n) return;
    if (ev.isComposing) return;

    if (ev.key === 'Tab') {
      ev.preventDefault();
      const x = TAB_CYCLE.indexOf(e.type);
      this.setType(i, x < 0 ? 'action' : TAB_CYCLE[(x + (ev.shiftKey ? 3 : 1)) % 4]);
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const o = this.offset(n);
      const t = e.text;
      if (!t) {
        this.setType(i, e.type === 'action' ? 'scene_heading' : 'action');
        return;
      }
      if (o < t.length && o > 0) {
        e.text = t.slice(0, o);
        this.add(i + 1, e.type, t.slice(o));
      } else {
        let next = NEXT_AFTER[e.type];
        if (
          e.type === 'action' &&
          this.characterNames().includes(t.trim().toUpperCase())
        ) {
          e.text = t.toUpperCase();
          e.type = 'character';
          next = 'dialogue';
          const node = this.node(i);
          if (node) node.textContent = e.text;
        }
        this.add(i + 1, next);
      }
      this.walk();
    } else if (
      ev.key === 'Backspace' &&
      i > 0 &&
      this.offset(n) === 0 &&
      getSelection()?.isCollapsed
    ) {
      ev.preventDefault();
      const prev = this.doc.elements[i - 1];
      const len = prev.text.length;
      prev.text += e.text;
      this.doc.elements.splice(i, 1);
      this.render();
      this.caret(i - 1);
      if (len < prev.text.length) {
        const target = this.node(i - 1);
        const s = getSelection();
        if (target?.firstChild && s) s.collapse(target.firstChild, len);
      }
      this.changed();
    } else if (ev.key === 'ArrowUp' && i > 0 && this.offset(n) === 0) {
      ev.preventDefault();
      this.caret(i - 1);
    } else if (
      ev.key === 'ArrowDown' &&
      this.offset(n) === n.textContent.length &&
      i < this.doc.elements.length - 1
    ) {
      ev.preventDefault();
      this.caret(i + 1, false);
    } else if (
      ev.key === 'ArrowRight' &&
      e.type === 'character' &&
      this.offset(n) === e.text.length
    ) {
      const m = this.match();
      if (m) {
        ev.preventDefault();
        this.pick(m[0]);
      }
    }
  }

  /* -------------------------------------------------------------- derived */

  private collectScenes(): SceneItem[] {
    const h = this.doc.elements
      .map((e, i) => (e.type === 'scene_heading' ? i : -1))
      .filter(i => i >= 0);
    return h.map(index => ({
      index,
      text: this.doc.elements[index].text || 'Untitled scene',
      note: this.doc.elements[index].note
    }));
  }

  gotoScene(index: number) {
    this.caret(index);
    this.node(index)?.scrollIntoView({ block: 'center' });
  }

  moveScene(from: number, to: number) {
    const h = this.doc.elements
      .map((e, i) => (e.type === 'scene_heading' ? i : -1))
      .filter(i => i >= 0);
    if (from === to || from < 0 || to < 0 || from >= h.length || to >= h.length) return;
    const blocks = h.map((a, j) =>
      this.doc.elements.slice(a, h[j + 1] ?? this.doc.elements.length)
    );
    const [moved] = blocks.splice(from, 1);
    blocks.splice(to, 0, moved);
    this.doc.elements.splice(h[0], this.doc.elements.length, ...blocks.flat());
    this.render();
    this.changed();
  }

  private bar() {
    const e = this.doc.elements[this.cur];
    if (!e) return;
    const { pages, at } = paginate(this.doc.elements);
    const names = e.type === 'character' ? this.match() ?? [] : [];
    this.snap = {
      ...this.snap,
      type: e.type,
      page: at[this.cur] || 1,
      pages: pages.length,
      names
    };
    this.notify();
  }

  private changed() {
    this.snap = { ...this.snap, saved: 'Saving…' };
    this.notify();
    window.clearTimeout(this.saveT);
    this.saveT = window.setTimeout(() => {
      this.snap = {
        ...this.snap,
        saved: put('ss-doc', this.doc) ? 'Saved' : 'Not saved: export a copy'
      };
      this.notify();
    }, 300);

    window.clearTimeout(this.idleT);
    this.idleT = window.setTimeout(() => {
      const hasScene = this.doc.elements.some(
        e => e.type === 'scene_heading' && e.text
      );
      if (this.step === 0 && !hasScene)
        this.hint(
          'stall',
          'Stuck? Start with where we are. Type INT. or EXT. and a space.'
        );
    }, 25000);

    const actionCount = this.doc.elements.filter(
      e => e.type === 'action' && e.text
    ).length;
    if (
      !this.doc.elements.some(e => e.type === 'scene_heading') &&
      actionCount >= 3
    )
      this.hint(
        'noscene',
        'Three action lines and no scene yet. Start an empty line with INT. or EXT. to say where we are.'
      );
  }

  /* ----------------------------------------------------------- the cat */

  private rest = () =>
    this.say("I'm here if you need me.", [['Give me a tip', () => this.say(this.tip())]]);

  private tip = (): string => TIPS[this.doc.elements[this.cur]?.type ?? 'action'];

  private hint(id: string, text: string) {
    if (this.seen[id] || (this.step ?? 0) > 0) return;
    this.seen[id] = 1;
    put('ss-seen', this.seen);
    this.say(text, [['Got it', this.rest]]);
  }

  private guide(n: number) {
    this.step = n;
    put('ss-step', n);
    if (n > 0 && n < 5)
      this.say(STEPS[n], [['Stop the guide', () => this.guide(0)]]);
    else if (n === 5)
      this.say(
        'You just wrote your first page. 1 page ≈ 1 minute of film. Turn it into a 3-scene short film?',
        [
          ['Outline 3 scenes', () => this.outline()],
          ['Not now', () => this.guide(0)]
        ]
      );
  }

  start() {
    const hasText = this.doc.elements.some(e => e.text);
    if (this.step === null && !hasText)
      this.say('New here? Let’s write a 1-page scene in 5 minutes.', [
        [
          'Start',
          () => {
            this.guide(1);
            this.setType(this.cur, 'scene_heading');
            this.caret(this.cur);
          }
        ],
        [
          'Just let me write',
          () => {
            this.guide(0);
            this.rest();
            this.caret(this.cur);
          }
        ]
      ]);
    else if (this.step) this.guide(this.step);
    else this.rest();
  }

  private walk() {
    const has = (t: LineType) =>
      this.doc.elements.some(e => e.type === t && e.text.length > 2);
    let n = this.step ?? 0;
    if (n === 1 && has('scene_heading')) n = 2;
    else if (n === 2 && has('action')) n = 3;
    else if (n === 3 && has('character') && has('dialogue')) n = 4;
    else if (n === 4 && has('transition')) n = 5;
    if (n !== this.step) this.guide(n);
  }

  /* -------------------------------------------------------------- commands */

  setTitle(title: string) {
    this.doc.title = title;
    this.changed();
  }

  setTypeFromSelect(t: LineType) {
    this.setType(this.cur, t);
    const n = this.node(this.cur);
    if (n) {
      n.textContent = this.doc.elements[this.cur].text;
      this.caret(this.cur);
    }
  }

  /** The left-hand cheat sheet: apply a line type to the caret's line. */
  applyType(t: LineType) {
    this.setType(this.cur, t);
    const n = this.node(this.cur);
    if (n) {
      n.textContent = this.doc.elements[this.cur].text;
      this.caret(this.cur);
    }
  }

  practice() {
    const x = PRACTICE[this.practiceN++ % PRACTICE.length];
    this.add(this.doc.elements.length, x.type, x.text);
    const i = this.doc.elements.length - 1;
    this.say(x.brief, [
      [
        'Check',
        () => {
          const t = this.doc.elements[i]?.text ?? '';
          let m: string;
          if (x.type === 'scene_heading')
            m =
              /^(INT|EXT)\. .+ - (DAY|NIGHT)$/.test(t) && !t.includes('___')
                ? 'Format’s right.'
                : 'Use INT. or EXT. at the start and DAY or NIGHT at the end.';
          else if (/\bsad/i.test(t)) m = 'The word “sad” is still there.';
          else if (/\b(was|were|had|\w{3,}ed)\b/i.test(t))
            m =
              'One note: action lines are usually present tense, “John stares” rather than “John stared.”';
          else m = "No format problems found. I don't judge the writing itself.";
          this.say(m, [['Done', this.rest]]);
        }
      ]
    ]);
  }

  real(): ScriptElement[] {
    return this.doc.elements.filter(e => e.text);
  }

  /** Three outline cards become three scenes, each with a note to fill in. */
  insertSceneNotes(notes: string[]) {
    notes.forEach(note => {
      this.doc.elements.push(
        { type: 'scene_heading', text: 'INT. ___ - DAY', note },
        { type: 'action', text: '', note }
      );
    });
    this.render();
    this.changed();
  }

  pages(): PageLine[][] {
    return paginate(this.doc.elements).pages;
  }

  fountainRoundTrip(): { text: string; safe: boolean } {
    const text = toFountain(this.doc, this.real());
    const safe =
      JSON.stringify(fromFountain(text).elements) === JSON.stringify(this.real());
    return { text, safe };
  }
}
