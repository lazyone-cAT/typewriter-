import { useEffect, useRef } from 'react';
import type { EditorController } from '../editor/controller';

/**
 * The screenplay page. The lines inside #lines are owned by the controller
 * (contenteditable needs imperative caret handling), React only owns the shell.
 */
export function ScriptPage({ controller }: { controller: EditorController }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    controller.mount(el);
    return () => controller.unmount();
  }, [controller]);

  return (
    <div id="page">
      <div id="lines" ref={ref} />
    </div>
  );
}
