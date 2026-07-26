import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_AUTO_DISMISS_MS, TOAST_MAX_STACKED, useToastStore } from '../src/store/toast-store';

function resetStore(): void {
  useToastStore.setState({ toasts: [] });
}

describe('toast-store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetStore();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('showToast adds a toast with the given message and kind', () => {
    useToastStore.getState().showToast('sample uploaded', 'info');

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].message).toBe('sample uploaded');
    expect(toasts[0].kind).toBe('info');
    expect(toasts[0].id).toEqual(expect.any(String));
  });

  it('defaults kind to "info" when omitted', () => {
    useToastStore.getState().showToast('defaulted');
    expect(useToastStore.getState().toasts[0].kind).toBe('info');
  });

  it('auto-dismisses a toast after 4s', () => {
    useToastStore.getState().showToast('will vanish', 'error');
    expect(useToastStore.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(TOAST_AUTO_DISMISS_MS - 1);
    expect(useToastStore.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });

  it('keeps at most 3 toasts, dropping the oldest first', () => {
    const { showToast } = useToastStore.getState();
    showToast('first');
    showToast('second');
    showToast('third');
    showToast('fourth');

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(TOAST_MAX_STACKED);
    expect(toasts.map((t) => t.message)).toEqual(['second', 'third', 'fourth']);
  });
});
