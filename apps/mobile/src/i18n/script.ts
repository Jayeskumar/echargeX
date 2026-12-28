import i18next from 'i18next';
import { useSyncExternalStore } from 'react';
import type { TextStyle } from 'react-native';

function subscribe(onChange: () => void): () => void {
  i18next.on('languageChanged', onChange);
  return () => i18next.off('languageChanged', onChange);
}

function isDevanagariLanguage(): boolean {
  return (i18next.language ?? '').startsWith('hi');
}

/** True while the UI language is written in Devanagari (Hindi). Re-renders on language change. */
export function useDevanagariUI(): boolean {
  return useSyncExternalStore(subscribe, isDevanagariLanguage, isDevanagariLanguage);
}

/** Smallest line height / font size ratio that leaves room for Devanagari vowel marks. */
export const DEVANAGARI_MIN_LINE_RATIO = 1.3;

/**
 * Style overrides for Devanagari text: letter spacing breaks the headline (shirorekha) that joins
 * the letters of a word, and tight line heights clip vowel marks above and below the line.
 * Returns null when the style needs no change.
 */
export function devanagariTextAdjustments(style: Pick<TextStyle, 'fontSize' | 'lineHeight' | 'letterSpacing'>): TextStyle | null {
  const resetSpacing = style.letterSpacing !== undefined && style.letterSpacing !== 0;
  const minLine = style.fontSize !== undefined ? Math.ceil(style.fontSize * DEVANAGARI_MIN_LINE_RATIO) : undefined;
  const raiseLine = minLine !== undefined && style.lineHeight !== undefined && style.lineHeight < minLine;
  if (!resetSpacing && !raiseLine) return null;
  return {
    ...(resetSpacing ? { letterSpacing: 0 } : {}),
    ...(raiseLine ? { lineHeight: minLine } : {}),
  };
}
