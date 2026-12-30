import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, Trash2, X } from 'lucide-react';

export interface ToastMessage {
  type: 'success' | 'error' | 'info';
  text: string;
}

export const ToastBanner: React.FC<{
  toast: ToastMessage | null;
  onDismiss: () => void;
}> = ({ toast, onDismiss }) => {
  const isDeleteMsg =
    toast &&
    toast.type !== 'error' &&
    /dihapus|terhapus|hapus/i.test(toast.text);

  const tone =
    toast?.type === 'error'
      ? {
          card: 'bg-white/95 border-[#FECACA] shadow-[0_20px_50px_-12px_rgba(220,38,38,0.28)]',
          badge: 'bg-gradient-to-br from-[#EF4444] to-[#DC2626] text-white',
          bar: 'bg-gradient-to-r from-[#EF4444] to-[#F87171]',
          title: 'text-[#991B1B]',
          label: 'Gagal!',
          Icon: AlertCircle,
        }
      : isDeleteMsg
        ? {
            card: 'bg-white/95 border-[#FECDD3] shadow-[0_20px_50px_-12px_rgba(225,29,72,0.28)]',
            badge: 'bg-gradient-to-br from-[#F43F5E] to-[#E11D48] text-white',
            bar: 'bg-gradient-to-r from-[#E11D48] to-[#FB7185]',
            title: 'text-[#9F1239]',
            label: 'Berhasil Dihapus',
            Icon: Trash2,
          }
        : toast?.type === 'success'
          ? {
              card: 'bg-white/95 border-[#A7F3D0] shadow-[0_20px_50px_-12px_rgba(16,185,129,0.28)]',
              badge: 'bg-gradient-to-br from-[#10B981] to-[#059669] text-white',
              bar: 'bg-gradient-to-r from-[#059669] to-[#34D399]',
              title: 'text-[#065F46]',
              label: 'Berhasil Tersimpan!',
              Icon: CheckCircle2,
            }
          : {
              card: 'bg-white/95 border-[#BFDBFE] shadow-[0_20px_50px_-12px_rgba(7,87,201,0.24)]',
              badge: 'bg-gradient-to-br from-[#0757C9] to-[#1D7CF2] text-white',
              bar: 'bg-gradient-to-r from-[#0757C9] to-[#38BDF8]',
              title: 'text-[#063B8F]',
              label: 'Informasi',
              Icon: Info,
            };

  const Icon = tone.Icon;

  return (
    <AnimatePresence>
      {toast && (
        <div className="fixed inset-x-0 top-5 z-[140] flex justify-center px-4 pointer-events-none">
          <motion.div
            key={toast.text}
            role="status"
            aria-live="assertive"
            initial={{ opacity: 0, y: -28, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 480, damping: 28 }}
            className={`pointer-events-auto relative max-w-md w-full rounded-[20px] border backdrop-blur-xl overflow-hidden ${tone.card}`}
          >
            <div className="px-4 py-3.5 flex items-center gap-3.5">
              <motion.div
                initial={{ scale: 0.5, rotate: -15 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 18, delay: 0.04 }}
                className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 shadow-md ${tone.badge}`}
              >
                <Icon className="w-5 h-5" />
              </motion.div>

              <div className="flex-1 min-w-0">
                <div className={`font-display font-bold text-sm leading-tight ${tone.title}`}>
                  {tone.label}
                </div>
                <p className="text-xs sm:text-[13px] font-medium text-[#334155] leading-snug mt-0.5">
                  {toast.text}
                </p>
              </div>

              <button
                type="button"
                onClick={onDismiss}
                aria-label="Tutup notifikasi"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#14213D] hover:bg-[#F1F5F9] shrink-0 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Animated auto-dismiss bar */}
            <div className="h-1 w-full bg-[#F1F5F9]">
              <motion.div
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 4.5, ease: 'linear' }}
                style={{ transformOrigin: 'left center' }}
                className={`h-full w-full ${tone.bar}`}
              />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
