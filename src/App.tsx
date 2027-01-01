import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { EditorController, type SayButtons } from './editor/controller';
import { get, put, xml, TY, type LineType } from './editor/model';
import { ScriptPage } from './components/ScriptPage';
import { Sidebar } from './components/Sidebar';
import { CatWidget, type CatMessage } from './components/CatWidget';
import {
  BackgroundPanel,
  BG_KEY,
  LessonsSection,
  MarksSection
} from './components/Panels';
import { GodfatherReader } from './components/GodfatherReader';

const OUTLINE_Q = [
  'Who’s your main character, and what do they want?',
  'What gets in the way?',
  'What changes, or what’s the last image?'
];

const loadJsPDF = (): Promise<boolean> =>
  new Promise(resolve => {
    const w = window as unknown as { jspdf?: unknown };
    if (w.jspdf) return resolve(true);
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.head.append(s);
  });

export default function App() {
  const ref = useRef<EditorController | null>(null);
  if (!ref.current) ref.current = new EditorController();
  const controller = ref.current;
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  /* ------------------------------------------------------------- the cat */
  const [msg, setMsg] = useState<CatMessage | null>(null);
  const [petClosed, setPetClosed] = useState(true);
  const [talking, setTalking] = useState(false);
  const catT = useRef(0);

  const say = useCallback((text: string, btns: SayButtons = [], input = false) => {
    setMsg({ text, btns, input });
    setPetClosed(false);
    setTalking(true);
    window.clearTimeout(catT.current);
    catT.current = window.setTimeout(() => setTalking(false), 5000);
  }, []);

  const film = useCallback(
    (cards: string[]) => {
      say(
        OUTLINE_Q[cards.length],
        [
          [
            'Next card',
            () => {
              const box = document.getElementById('ans') as HTMLTextAreaElement | null;
              const v = box?.value.trim() ?? '';
              if (!v) return;
              const next = [...cards, v];
              if (next.length < OUTLINE_Q.length) return film(next);
              controller.insertSceneNotes(next);
              say(
                'Three cards, three scenes. Fill in each place, then write what happens. Beginning, middle, end.',
                [['Got it', () => say("I'm here if you need me.", [['Give me a tip', () => say('Try Tab to change a line’s type.')]])]]
              );
            }
          ]
        ],
        true
      );
    },
    [controller, say]
  );

  controller.say = say;
  controller.outline = () => film([]);

  useEffect(() => {
    controller.start();
    return () => controller.unmount();
  }, [controller]);

  /* ------------------------------------------------------- the background */
  const [bg, setBg] = useState('');
  const [bgStatus, setBgStatus] = useState('');

  useEffect(() => {
    setBg(get<string>(BG_KEY, ''));
  }, []);

  const applyBg = (v: string) => {
    if (!put(BG_KEY, v)) {
      setBg('');
      setBgStatus('That image is too big to store here. Try a smaller one.');
      say('That image is too big to store here. Try a smaller one.');
      return;
    }
    setBg(v);
    setBgStatus('Saved on this device.');
  };

  const resetBg = () => {
    try {
      localStorage.removeItem(BG_KEY);
    } catch {
      /* ignore */
    }
    setBg('');
    setBgStatus('Back to the default background.');
  };

  const bgError = (m: string) => {
    setBgStatus(m);
    say(m);
  };

  /* -------------------------------------------------------------- screens */
  const [view, setView] = useState<'write' | 'learn'>('write');
  const [learnTab, setLearnTab] = useState<'read' | 'lessons' | 'marks'>('read');
  const [bgOpen, setBgOpen] = useState(false);

  /* -------------------------------------------------------------- export */
  const fileName = (ext: string) =>
    (controller.getDoc().title.replace(/[^\w-]+/g, '_') || 'script') + '.' + ext;

  const download = (name: string, data: string | Blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data as BlobPart]));
    a.download = name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const onExport = async (kind: string) => {
    if (!kind) return;
    const doc = controller.getDoc();
    const real = controller.real();
    if (kind === 'json') {
      download(fileName('json'), JSON.stringify({ ...doc, elements: real }, null, 2));
    } else if (kind === 'fountain') {
      const { text, safe } = controller.fountainRoundTrip();
      download(fileName('fountain'), text);
      if (!safe)
        say('Some formatting may not survive in Fountain. Keep a JSON copy too.');
    } else if (kind === 'fdx') {
      const body = real
        .map(
          e =>
            `<Paragraph Type="${e.type
              .split('_')
              .map(w => w[0].toUpperCase() + w.slice(1))
              .join(' ')}"><Text>${xml(e.text)}</Text></Paragraph>`
        )
        .join('');
      download(
        fileName('fdx'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<FinalDraft DocumentType="Script" Template="No" Version="1"><Content>${body}</Content></FinalDraft>`
      );
    } else if (kind === 'pdf') {
      if (!(await loadJsPDF())) {
        say('The PDF tool didn’t load. Check your connection and try again.');
        return;
      }
      const w = window as unknown as {
        jspdf: { jsPDF: new (o: unknown) => Record<string, (...a: unknown[]) => unknown> };
      };
      const p = new w.jspdf.jsPDF({ unit: 'in', format: 'letter' });
      p.setFont('courier');
      p.setFontSize(12);
      controller.pages().forEach((pg, n) => {
        if (n) {
          p.addPage();
          p.text(n + 1 + '.', 7.5, 0.6, { align: 'right' });
        }
        pg.forEach(([x, y, s, right]) =>
          p.text(s, x, 1.15 + y / 6, right ? { align: 'right' } : {})
        );
      });
      const out = p.output('blob') as Blob;
      download(fileName('pdf'), out);
    }
  };

  /* ---------------------------------------------------------------- view */
  return (
    <>
      <div
        id="bg"
        className={bg ? 'on' : undefined}
        style={bg ? { backgroundImage: `url("${bg}")` } : undefined}
        aria-hidden
      />

      <header className="g">
        <b>ScriptStart</b>
        <nav id="tabs" aria-label="Screens">
          <button
            className={view === 'write' ? 'on' : ''}
            aria-current={view === 'write' ? 'page' : undefined}
            onClick={() => setView('write')}
          >
            Write
          </button>
          <button
            className={view === 'learn' ? 'on' : ''}
            aria-current={view === 'learn' ? 'page' : undefined}
            onClick={() => setView('learn')}
          >
            Learn
          </button>
        </nav>

        {view === 'write' ? (
          <>
            <input
              id="title"
              aria-label="Script title"
              value={snap.title}
              onChange={e => controller.setTitle(e.target.value)}
            />
            <select
              id="type"
              aria-label="Line type"
              value={snap.type}
              onChange={e => controller.setTypeFromSelect(e.target.value as LineType)}
            >
              {TY.map(t => (
                <option key={t} value={t}>
                  {t.replace('_', ' ')}
                </option>
              ))}
            </select>
            <span id="names">
              {snap.names.slice(0, 3).map(n => (
                <button
                  key={n}
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => controller.pick(n)}
                >
                  {n}
                </button>
              ))}
            </span>
            <span id="count">{`Page ${snap.page} of ~${snap.pages}`}</span>
            <span id="saved">{snap.saved}</span>
            <select id="exp" aria-label="Export" value="" onChange={e => onExport(e.target.value)}>
              <option value="">Export</option>
              <option value="pdf">PDF</option>
              <option value="fdx">Final Draft</option>
              <option value="fountain">Fountain</option>
              <option value="json">JSON</option>
            </select>
            <button onClick={() => controller.practice()}>Practice</button>
            <button onClick={() => setBgOpen(v => !v)} aria-label="Change the background">
              BG
            </button>
          </>
        ) : (
          <nav id="subtabs" aria-label="Learn sections">
            <button
              className={learnTab === 'read' ? 'on' : ''}
              aria-current={learnTab === 'read' ? 'page' : undefined}
              onClick={() => setLearnTab('read')}
            >
              Read the script
            </button>
            <button
              className={learnTab === 'lessons' ? 'on' : ''}
              aria-current={learnTab === 'lessons' ? 'page' : undefined}
              onClick={() => setLearnTab('lessons')}
            >
              Lessons
            </button>
            <button
              className={learnTab === 'marks' ? 'on' : ''}
              aria-current={learnTab === 'marks' ? 'page' : undefined}
              onClick={() => setLearnTab('marks')}
            >
              Marks
            </button>
          </nav>
        )}
      </header>

      {view === 'write' ? (
        <main>
          <Sidebar controller={controller} scenes={snap.scenes} activeType={snap.type} />
          <ScriptPage controller={controller} />
        </main>
      ) : (
        <main id="learnScreen">
          {learnTab === 'read' && <GodfatherReader />}
          {learnTab === 'lessons' && <LessonsSection />}
          {learnTab === 'marks' && <MarksSection />}
        </main>
      )}

      <CatWidget
        msg={msg}
        closed={petClosed}
        talking={talking}
        onToggle={() => setPetClosed(v => !v)}
      />

      <BackgroundPanel
        open={bgOpen}
        value={bg}
        status={bgStatus}
        onApply={applyBg}
        onReset={resetBg}
        onClose={() => setBgOpen(false)}
        onError={bgError}
      />
    </>
  );
}
