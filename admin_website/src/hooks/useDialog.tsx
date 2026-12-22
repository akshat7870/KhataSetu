import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type DialogVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  message: string;
  variant: DialogVariant;
}

interface ActiveModalState {
  mode: 'alert' | 'confirm';
  title: string;
  message: string;
  variant: DialogVariant;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  resolve: (result: boolean) => void;
}

interface AlertOptions {
  title: string;
  message: string;
  variant?: DialogVariant;
  confirmText?: string;
}

interface ConfirmOptions {
  title: string;
  message: string;
  variant?: DialogVariant;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

interface DialogContextValue {
  showToast: (message: string, variant?: DialogVariant) => void;
  showAlert: (options: AlertOptions) => Promise<void>;
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
}

const DialogContext = createContext<DialogContextValue | undefined>(undefined);

const TOAST_CLASSES: Record<DialogVariant, string> = {
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-indigo-200 bg-indigo-50 text-indigo-900',
};

const MODAL_ICON_BG: Record<DialogVariant, string> = {
  success: 'bg-emerald-100 text-emerald-600',
  error: 'bg-rose-100 text-rose-600',
  warning: 'bg-amber-100 text-amber-600',
  info: 'bg-indigo-100 text-indigo-600',
};

function renderVariantIcon(variant: DialogVariant, className: string) {
  if (variant === 'success') {
    return <CheckCircle2 className={className} />;
  }
  if (variant === 'error') {
    return <XCircle className={className} />;
  }
  if (variant === 'warning') {
    return <AlertTriangle className={className} />;
  }
  return <Info className={className} />;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [activeModal, setActiveModal] = useState<ActiveModalState | null>(null);

  const dismissToast = useCallback((toastId: number) => {
    setToasts((previous) => previous.filter((item) => item.id !== toastId));
  }, []);

  const showToast = useCallback(
    (message: string, variant: DialogVariant = 'info') => {
      const toastId = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((previous) => [...previous.slice(-3), { id: toastId, message, variant }]);

      window.setTimeout(() => {
        dismissToast(toastId);
      }, 3600);
    },
    [dismissToast]
  );

  const showAlert = useCallback((options: AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      setActiveModal({
        mode: 'alert',
        title: options.title,
        message: options.message,
        variant: options.variant ?? 'info',
        confirmText: options.confirmText ?? 'OK',
        cancelText: '',
        danger: false,
        resolve: () => resolve(),
      });
    });
  }, []);

  const showConfirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setActiveModal({
        mode: 'confirm',
        title: options.title,
        message: options.message,
        variant: options.variant ?? (options.danger ? 'warning' : 'info'),
        confirmText: options.confirmText ?? 'Confirm',
        cancelText: options.cancelText ?? 'Cancel',
        danger: Boolean(options.danger),
        resolve,
      });
    });
  }, []);

  const closeModalWithResult = useCallback(
    (result: boolean) => {
      if (!activeModal) {
        return;
      }

      const resolver = activeModal.resolve;
      setActiveModal(null);
      resolver(result);
    },
    [activeModal]
  );

  useEffect(() => {
    if (!activeModal) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeModalWithResult(false);
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [activeModal, closeModalWithResult]);

  const value = useMemo<DialogContextValue>(
    () => ({ showToast, showAlert, showConfirm }),
    [showToast, showAlert, showConfirm]
  );

  return (
    <DialogContext.Provider value={value}>
      {children}

      {/* Custom Toast Stack */}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[90] flex w-full max-w-sm flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${TOAST_CLASSES[toast.variant]}`}
          >
            {renderVariantIcon(toast.variant, 'mt-0.5 h-4 w-4 shrink-0')}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Custom Alert / Confirm Modal */}
      {activeModal ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className={`rounded-xl p-2.5 ${MODAL_ICON_BG[activeModal.variant]}`}>
                {renderVariantIcon(activeModal.variant, 'h-5 w-5')}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold text-slate-900">{activeModal.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {activeModal.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              {activeModal.mode === 'confirm' ? (
                <button
                  type="button"
                  onClick={() => closeModalWithResult(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {activeModal.cancelText}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => closeModalWithResult(true)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${
                  activeModal.danger
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
              >
                {activeModal.confirmText}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  const context = useContext(DialogContext);

  if (!context) {
    throw new Error('useDialog must be used inside a DialogProvider.');
  }

  return context;
}
