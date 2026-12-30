import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react';

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  description: string;
  itemLabel?: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning';
  onConfirm: () => Promise<void> | void;
}

interface ConfirmDialogProps {
  dialog: ConfirmDialogState | null;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  dialog,
  loading = false,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!dialog?.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialog?.open, loading, onCancel]);

  const isDanger = (dialog?.variant || 'danger') === 'danger';

  return (
    <AnimatePresence>
      {dialog?.open && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          {/* Backdrop blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (!loading) onCancel();
            }}
            className="absolute inset-0 bg-[#061A3A]/55 backdrop-blur-sm"
          />

          {/* Modal Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: 'spring', stiffness: 460, damping: 30 }}
            className="relative z-10 w-full max-w-md rounded-[26px] bg-white border border-white/80 shadow-[0_24px_64px_-12px_rgba(6,26,58,0.4)] overflow-hidden"
          >
            {/* Top accent bar */}
            <div
              className={`h-1.5 w-full ${
                isDanger
                  ? 'bg-gradient-to-r from-[#E11D48] via-[#F43F5E] to-[#FB7185]'
                  : 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#FBBF24]'
              }`}
            />

            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              aria-label="Tutup dialog"
              className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-[#6C7890] hover:text-[#14213D] hover:bg-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="px-6 pt-7 pb-6 text-center space-y-4">
              {/* Glowing icon badge */}
              <motion.div
                initial={{ scale: 0.6, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.05 }}
                className={`mx-auto w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg ${
                  isDanger
                    ? 'bg-gradient-to-br from-[#FFF1F2] to-[#FFE4E6] text-[#E11D48] ring-8 ring-[#FFF1F2]'
                    : 'bg-gradient-to-br from-[#FFFBEB] to-[#FEF3C7] text-[#D97706] ring-8 ring-[#FFFBEB]'
                }`}
              >
                {isDanger ? (
                  <Trash2 className="w-8 h-8" />
                ) : (
                  <AlertTriangle className="w-8 h-8" />
                )}
              </motion.div>

              <div className="space-y-1.5">
                <h2
                  id="confirm-dialog-title"
                  className="font-display font-bold text-xl text-[#14213D]"
                >
                  {dialog.title}
                </h2>
                <p className="text-sm text-[#52627A] leading-relaxed">
                  {dialog.description}
                </p>
              </div>

              {dialog.itemLabel && (
                <div
                  className={`mx-auto rounded-[14px] px-4 py-2.5 text-xs sm:text-sm font-bold break-words border ${
                    isDanger
                      ? 'bg-[#FFF5F6] border-[#FECDD3] text-[#9F1239]'
                      : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                  }`}
                >
                  “{dialog.itemLabel}”
                </div>
              )}

              <p className="text-[11px] font-medium text-[#7C8AA0]">
                Tindakan ini permanen dan data akan langsung diperbarui di database.
              </p>

              {/* Actions */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <motion.button
                  type="button"
                  disabled={loading}
                  whileTap={{ scale: 0.97 }}
                  onClick={onCancel}
                  className="py-3 px-4 rounded-[14px] bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] text-sm font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {dialog.cancelText || 'Batal'}
                </motion.button>
                <motion.button
                  type="button"
                  disabled={loading}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={onConfirm}
                  className={`py-3 px-4 rounded-[14px] text-white text-sm font-bold shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-70 ${
                    isDanger
                      ? 'bg-gradient-to-r from-[#E11D48] to-[#F43F5E] hover:from-[#BE123C] hover:to-[#E11D48]'
                      : 'bg-gradient-to-r from-[#D97706] to-[#F59E0B] hover:from-[#B45309] hover:to-[#D97706]'
                  }`}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Menghapus...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      {dialog.confirmText || 'Ya, Hapus'}
                    </>
                  )}
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
