import { CHEATSHEET } from '../lessons/screenplay';
import type { EditorController, SceneItem } from '../editor/controller';
import type { LineType } from '../editor/model';

export function Sidebar({
  controller,
  scenes,
  activeType
}: {
  controller: EditorController;
  scenes: SceneItem[];
  activeType: LineType;
}) {
  return (
    <aside>
      <div className="g">
        <strong>Scenes</strong>
        <div id="scenes">
          {scenes.length === 0 && <span className="muted">Scene headings appear here.</span>}
          {scenes.map((s, k) => (
            <div
              key={s.index}
              className="scene"
              draggable
              tabIndex={0}
              onClick={() => controller.gotoScene(s.index)}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  controller.gotoScene(s.index);
                }
              }}
              onDragStart={e => e.dataTransfer.setData('text/plain', String(k))}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault();
                const from = Number(e.dataTransfer.getData('text/plain'));
                if (!Number.isNaN(from)) controller.moveScene(from, k);
              }}
            >
              {s.text}
              {s.note && <small>{s.note}</small>}
            </div>
          ))}
        </div>
      </div>

      <div className="g" id="cheat">
        <strong>Line types</strong>
        <p className="muted small">
          Click one to set it on the current line. Tab also cycles types.
        </p>
        {CHEATSHEET.map(c => (
          <button
            key={c.type}
            className={'chip' + (activeType === c.type ? ' on' : '')}
            onClick={() => controller.applyType(c.type)}
            title={`Set this line to ${c.label}`}
          >
            <b>{c.label}</b>
            <span>{c.sample}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}
