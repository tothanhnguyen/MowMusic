/**
 * toast.tsx — fixed bottom-right toast stack. Reads `toast-store`; not
 * mounted anywhere yet (next integration wave owns wiring it into the app
 * shell). No 'tone' import — pure UI.
 */

import { useToastStore } from '../../store/toast-store';
import styles from './toast.module.css';

export function Toast() {
  const toasts = useToastStore((state) => state.toasts);
  const dismissToast = useToastStore((state) => state.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className={styles.stack} role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`${styles.toast} ${toast.kind === 'error' ? styles.error : ''}`}
          onClick={() => dismissToast(toast.id)}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}
