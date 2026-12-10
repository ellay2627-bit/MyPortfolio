import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const AdminConfirmContext = createContext<ConfirmFn | null>(null);

export function useAdminConfirm(): ConfirmFn {
  const ctx = useContext(AdminConfirmContext);
  return useCallback(
    async (options: ConfirmOptions) => {
      if (ctx) return ctx(options);
      return true;
    },
    [ctx]
  );
}

interface PendingConfirmState {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
}

export function AdminConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirmState | null>(null);

  const requestConfirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      setPending((prev) => {
        if (prev) prev.resolve(false);
        return { options, resolve };
      });
    });
  }, []);

  const closeWith = useCallback((result: boolean) => {
    setPending((curr) => {
      if (curr) curr.resolve(result);
      return null;
    });
  }, []);

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWith(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pending, closeWith]);

  const isDanger = (pending?.options.tone ?? 'danger') === 'danger';

  return (
    <AdminConfirmContext.Provider value={requestConfirm}>
      {children}
      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          onClick={() => closeWith(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-[#E5E5E5] shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isDanger
                      ? 'bg-red-50 text-red-600 border border-red-200'
                      : 'bg-[#F4F4F4] text-[#111111] border border-[#E5E5E5]'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="space-y-1.5 pt-0.5">
                  <h3
                    id="admin-confirm-title"
                    className="text-sm sm:text-base font-semibold text-[#111111]"
                  >
                    {pending.options.title}
                  </h3>
                  {pending.options.description && (
                    <p className="text-xs leading-relaxed text-[#595959]">
                      {pending.options.description}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeWith(false)}
                aria-label="关闭确认弹窗"
                className="p-1 rounded-lg text-[#858585] hover:text-[#111111] hover:bg-[#F4F4F4]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#F0F0F0]">
              <button
                type="button"
                onClick={() => closeWith(false)}
                className="px-4 py-2 rounded-xl border border-[#E5E5E5] hover:border-[#111111] bg-white text-xs font-medium text-[#111111] transition-colors"
              >
                {pending.options.cancelLabel || '取消'}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => closeWith(true)}
                className={`px-4 py-2 rounded-xl text-xs font-medium text-white transition-colors ${
                  isDanger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#111111] hover:bg-[#2E2E2E]'
                }`}
              >
                {pending.options.confirmLabel || '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminConfirmContext.Provider>
  );
}
