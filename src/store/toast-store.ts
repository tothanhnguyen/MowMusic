/**
 * toast-store.ts — self-contained Zustand store for transient toast
 * notifications (spec §7: mic-denied, bad upload, decode failure, etc.).
 * No 'tone' import — pure UI-layer state.
 */

import { create } from 'zustand';

export type ToastKind = 'info' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
}

interface ToastState {
  toasts: ToastItem[];
  showToast: (message: string, kind?: ToastKind) => void;
  dismissToast: (id: string) => void;
}

/** Toasts auto-dismiss after this many ms. */
export const TOAST_AUTO_DISMISS_MS = 4000;
/** At most this many toasts are shown at once; oldest is dropped first. */
export const TOAST_MAX_STACKED = 3;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  showToast: (message, kind = 'info') => {
    const id = crypto.randomUUID();

    set((state) => {
      const next = [...state.toasts, { id, message, kind }];
      const overflow = next.length - TOAST_MAX_STACKED;
      return { toasts: overflow > 0 ? next.slice(overflow) : next };
    });

    setTimeout(() => get().dismissToast(id), TOAST_AUTO_DISMISS_MS);
  },

  dismissToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },
}));
