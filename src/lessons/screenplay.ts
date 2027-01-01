// Screenplay lessons built on real excerpts from The Godfather
// (Puzo & Coppola, third draft) — used here only as short format examples.

import type { AnnotationVariant } from '../components/ui/annotated-text';
import type { LineType } from '../editor/model';

export interface ExcerptLine {
  type: LineType | 'blank';
  text: string;
  /** Which hand-drawn mark points at this line. */
  mark?: AnnotationVariant;
}

export interface Lesson {
  id: string;
  title: string;
  body: string;
  /** Scratch-pad sample the “Try it” button drops in. */
  tryIt?: string;
  /** Real script excerpt with annotations. */
  excerpt?: ExcerptLine[];
}

export const LESSONS: Lesson[] = [
  {
    id: 'anatomy',
    title: 'Anatomy of a scene (from The Godfather)',
    body:
      'Four ingredients, always in this order: a scene heading that says where and when, action we can see, a character name in caps, and the dialogue under it.',
    excerpt: [
      { type: 'scene_heading', text: "INT DAY: DON'S OFFICE (SUMMER 1945)", mark: 'underline' },
      { type: 'blank', text: '' },
      {
        type: 'action',
        text:
          'While this remains, we hear: "I believe in America." Suddenly we are watching in CLOSE VIEW, AMERIGO BONASERA, a man of sixty, dressed in a black suit, on the verge of great emotion.',
        mark: 'highlight'
      },
      { type: 'blank', text: '' },
      { type: 'character', text: 'BONASERA', mark: 'circle' },
      { type: 'dialogue', text: 'America has made my fortune.', mark: 'box' }
    ]
  },
  {
    id: 'speakers',
    title: 'Who is speaking',
    body:
      'The name sits above the speech in CAPS, indented past the middle of the page. Everything a character says stays under their name until somebody else speaks.',
    excerpt: [
      { type: 'character', text: 'BONASERA', mark: 'doubleCircle' },
      {
        type: 'dialogue',
        text: 'What do you want of me? I’ll give you anything you want, but do what I ask!',
        mark: 'wavy'
      },
      { type: 'blank', text: '' },
      { type: 'character', text: 'DON CORLEONE', mark: 'star' },
      { type: 'dialogue', text: 'And what is that Bonasera?' },
      { type: 'blank', text: '' },
      {
        type: 'action',
        text: "BONASERA whispers into the DON's ear.",
        mark: 'curlyBrace'
      }
    ]
  },
  {
    id: 'action-lines',
    title: 'Action lines do the heavy lifting',
    body:
      'Action is what the camera can capture: movement, light, sound. No feelings, no backstory — the shading here is all visible behaviour.',
    tryIt: 'Maya feeds coins into a silent dryer.',
    excerpt: [
      { type: 'scene_heading', text: 'EXT DAY: MALL (SUMMER 1945)', mark: 'zigzag' },
      { type: 'blank', text: '' },
      {
        type: 'action',
        text:
          'A HIGH ANGLE of the CORLEONE MALL in bright daylight. There are at least five hundred guests filling the main courtyard and gardens.',
        mark: 'scribble'
      },
      { type: 'blank', text: '' },
      {
        type: 'action',
        text:
          'DON CORLEONE stands at the Gate, flanked on either side by a son: FREDO and SONNY, all dressed in the formal attire of the wedding party.',
        mark: 'cloud'
      }
    ]
  },
  {
    id: 'transitions',
    title: 'Where a scene ends',
    body:
      'Cuts are usually implied, so most scenes simply stop and the next heading starts. Save FADE OUT. for a real ending — here it closes the whole sequence.',
    tryIt: 'FADE OUT.',
    excerpt: [
      { type: 'scene_heading', text: 'INT DAY: OLIVE OIL OFFICES (SUMMER 1945)', mark: 'box' },
      { type: 'blank', text: '' },
      { type: 'action', text: 'CLOSE VIEW on the GODFATHER. Nodding.', mark: 'burst' },
      { type: 'blank', text: '' },
      { type: 'character', text: 'DON CORLEONE', mark: 'checkmark' },
      { type: 'dialogue', text: 'Send Johnny my congratulations.' },
      { type: 'blank', text: '' },
      { type: 'transition', text: '----------------------------------------FADE OUT--------', mark: 'arrow' }
    ]
  },
  {
    id: 'one-page',
    title: 'A page is a minute',
    body:
      'Industry rule of thumb: one formatted page ≈ one minute of screen time. The Godfather runs 177 minutes, so expect something like 177 pages of script.',
    tryIt: 'Title: My First Scene'
  },
  {
    id: 'scene-heading',
    title: 'Scene headings',
    body: 'Say where and when.',
    tryIt: 'INT. LAUNDROMAT - NIGHT',
    excerpt: [
      { type: 'scene_heading', text: 'INT. LAUNDROMAT - NIGHT', mark: 'doubleUnderline' },
      { type: 'blank', text: '' },
      { type: 'action', text: 'Maya feeds coins into a silent dryer.', mark: 'dottedUnderline' }
    ]
  },
  { id: 'action', title: 'Action lines', body: 'What we see, present tense.', tryIt: 'Maya feeds coins into a silent dryer.' },
  {
    id: 'characters',
    title: 'Characters and dialogue',
    body: 'Name in caps, speech below.',
    tryIt: 'MAYA\nCome on. Please.'
  },
  { id: 'parentheticals', title: 'Parentheticals', body: 'Use sparingly, only when the line could be misread.', tryIt: '(whispering)' },
  { id: 'transitions-simple', title: 'Transitions', body: 'Cuts are assumed, so save these for effect.', tryIt: 'CUT TO:' },
  { id: 'three-acts', title: 'Three acts in 60 seconds', body: 'Setup: who wants what. Middle: it gets harder. End: something changes.', tryIt: 'Maya needs her uniform dry by 6 a.m.' },
  { id: 'scene-needs', title: 'What a scene needs', body: 'A goal, a conflict and a turn.', tryIt: 'The attendant starts locking the doors.' },
  { id: 'show-dont-tell', title: 'Show, don’t tell', body: 'Weak: John is sad his dog died. Better: give us something to see.', tryIt: 'John fills the dog bowl, then stops.' },
  { id: 'spoken', title: 'Spoken dialogue', body: 'People interrupt, dodge and use fragments.', tryIt: 'You’re not… you kept it?' },
  { id: 'first-10', title: 'The first 10 pages', body: 'Show normal life, then break it with the inciting incident.', tryIt: 'A letter slides under the door.' },
  { id: 'index-cards', title: 'Index cards', body: 'One card per scene: who wants what, what changes.', tryIt: 'EXT. BUS STOP - DAWN' },
  { id: 'revision', title: 'Revision colors', body: 'Productions mark each new draft’s changed pages with a new color.', tryIt: 'INT. OFFICE - DAY' },
  { id: 'exporting', title: 'Exporting', body: 'PDF to share, Final Draft or Fountain to keep editing elsewhere.', tryIt: 'FADE OUT.' }
];

/** The line-type cheat sheet in the left column. */
export const CHEATSHEET: { type: LineType; label: string; sample: string }[] = [
  { type: 'scene_heading', label: 'Scene heading', sample: 'INT. KITCHEN - NIGHT' },
  { type: 'action', label: 'Action', sample: 'A kettle whistles. Nobody moves.' },
  { type: 'character', label: 'Character', sample: 'MAYA' },
  { type: 'parenthetical', label: 'Parenthetical', sample: '(under her breath)' },
  { type: 'dialogue', label: 'Dialogue', sample: 'Five more minutes.' },
  { type: 'transition', label: 'Transition', sample: 'CUT TO:' }
];
