import { create } from 'zustand';

export type ToastTone = 'success' | 'danger' | 'info' | 'warning';

export interface ToastMessage {
  id: number;
  message: string;
  tone: ToastTone;
  durationMs: number;
}

interface ToastState {
  current: ToastMessage | null;
  show(message: string, tone?: ToastTone, durationMs?: number): void;
  hide(): void;
}

let counter = 0;

export const useToastStore = create<ToastState>()((set) => ({
  current: null,
  show: (message, tone = 'info', durationMs = 2800) => set({ current: { id: ++counter, message, tone, durationMs } }),
  hide: () => set({ current: null }),
}));

/** Imperative helper usable outside React: toast.success('Saved') */
export const toast = {
  success: (m: string) => useToastStore.getState().show(m, 'success'),
  error: (m: string) => useToastStore.getState().show(m, 'danger', 4000),
  info: (m: string) => useToastStore.getState().show(m, 'info'),
  warning: (m: string) => useToastStore.getState().show(m, 'warning'),
};
