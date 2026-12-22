import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export type DialogVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastState {
  message: string;
  variant: DialogVariant;
}

interface ModalDialogState {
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

let globalAlertFallback: ((options: AlertOptions) => Promise<void>) | null = null;

export function notifyWithCustomAlert(options: AlertOptions): void {
  if (globalAlertFallback) {
    void globalAlertFallback(options);
  }
}

const VARIANT_COLORS: Record<DialogVariant, { bg: string; accent: string; text: string }> = {
  success: { bg: '#ECFDF5', accent: '#059669', text: '#065F46' },
  error: { bg: '#FEF2F2', accent: '#DC2626', text: '#991B1B' },
  warning: { bg: '#FFFBEB', accent: '#D97706', text: '#92400E' },
  info: { bg: '#EEF2FF', accent: '#4F46E5', text: '#3730A3' },
};

export function DialogProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [modalState, setModalState] = useState<ModalDialogState | null>(null);

  const showToast = useCallback((message: string, variant: DialogVariant = 'info') => {
    setToast({ message, variant });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3200);
  }, []);

  const showAlert = useCallback((options: AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      setModalState({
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

  globalAlertFallback = showAlert;

  const showConfirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setModalState({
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

  const handleResolve = useCallback(
    (result: boolean) => {
      if (!modalState) {
        return;
      }

      const resolver = modalState.resolve;
      setModalState(null);
      resolver(result);
    },
    [modalState]
  );

  const value = useMemo<DialogContextValue>(
    () => ({ showToast, showAlert, showConfirm }),
    [showToast, showAlert, showConfirm]
  );

  const toastColors = toast ? VARIANT_COLORS[toast.variant] : null;
  const modalColors = modalState ? VARIANT_COLORS[modalState.variant] : null;

  return (
    <DialogContext.Provider value={value}>
      {children}

      {/* Custom Toast Banner */}
      {toast && toastColors ? (
        <View pointerEvents="none" style={styles.toastWrapper}>
          <View
            style={[
              styles.toastBox,
              { backgroundColor: toastColors.bg, borderColor: toastColors.accent },
            ]}
          >
            <Text style={[styles.toastText, { color: toastColors.text }]}>{toast.message}</Text>
          </View>
        </View>
      ) : null}

      {/* Custom Branded Alert / Confirm Modal */}
      <Modal
        visible={modalState !== null}
        transparent
        animationType="fade"
        onRequestClose={() => handleResolve(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialogCard}>
            {modalState && modalColors ? (
              <>
                <View style={[styles.accentBar, { backgroundColor: modalColors.accent }]} />
                <Text style={styles.dialogTitle}>{modalState.title}</Text>
                <Text style={styles.dialogMessage}>{modalState.message}</Text>

                <View style={styles.buttonRow}>
                  {modalState.mode === 'confirm' ? (
                    <TouchableOpacity
                      onPress={() => handleResolve(false)}
                      style={styles.cancelButton}
                    >
                      <Text style={styles.cancelButtonText}>{modalState.cancelText}</Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    onPress={() => handleResolve(true)}
                    style={[
                      styles.confirmButton,
                      {
                        backgroundColor: modalState.danger ? '#DC2626' : '#4F46E5',
                      },
                    ]}
                  >
                    <Text style={styles.confirmButtonText}>{modalState.confirmText}</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  const context = useContext(DialogContext);

  if (!context) {
    throw new Error('useDialog must be used inside DialogProvider.');
  }

  return context;
}

const styles = StyleSheet.create({
  toastWrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    alignItems: 'center',
    zIndex: 99,
  },
  toastBox: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    elevation: 6,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
    overflow: 'hidden',
  },
  accentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
  },
  dialogTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 4,
  },
  dialogMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: '#475569',
    marginTop: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 20,
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  cancelButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  confirmButton: {
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  confirmButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
