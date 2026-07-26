/**
 * use-keyboard-shortcuts.ts — global transport shortcuts. Space toggles
 * play/stop, but is ignored while an input/textarea/contentEditable
 * element has focus so typing (e.g. into BpmControl) isn't hijacked.
 */

import { useEffect } from 'react';
import { useProjectStore } from '../store/project-store';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

export function useKeyboardShortcuts(): void {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.code !== 'Space') return;
      if (isTypingTarget(event.target)) return;

      event.preventDefault();
      const { playing, setPlaying } = useProjectStore.getState();
      setPlaying(!playing);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
