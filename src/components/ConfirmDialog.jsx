import { useRef } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap.js';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '확인',
  cancelLabel = '취소',
  tone = 'primary',
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  useFocusTrap(dialogRef, { active:open, onEscape:onCancel });

  if (!open) return null;

  const confirmStyle = tone === 'danger'
    ? 'bg-rose-600 hover:bg-rose-500 text-white'
    : 'bg-emerald-600 hover:bg-emerald-500 text-white';

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={event => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className="w-full max-w-sm rounded-2xl border border-slate-600 bg-slate-800 p-5 shadow-2xl text-slate-100"
      >
        <h2 id="confirm-dialog-title" className="text-lg font-bold text-white">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 px-4 rounded-xl bg-slate-700 hover:bg-slate-600 text-sm font-bold text-slate-200 whitespace-nowrap transition-colors"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-autofocus
            onClick={onConfirm}
            className={`min-h-11 px-4 rounded-xl text-sm font-bold whitespace-nowrap transition-colors ${confirmStyle}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
