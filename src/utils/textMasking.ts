import { stripAllDirections } from './audioTagProcessor';

/**
 * Converts spoken words to their first letter while preserving punctuation
 * and leaving inline parentheticals/brackets cleanly stripped.
 * Example: "Ik denk dat we moeten praten." -> "I d d w m p."
 */
export function toFirstLetters(text: string): string {
  const clean = stripAllDirections(text);
  if (!clean) return '';
  return clean.replace(/([A-Za-zÀ-ÖØ-öø-ÿ0-9])([A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]*)/g, '$1');
}

/**
 * Returns the first 3–4 spoken words for the "Line!" prompt.
 */
export function getLinePromptSnippet(text: string, wordCount = 4): string {
  const clean = stripAllDirections(text);
  if (!clean) return '';
  const words = clean.split(/\s+/).filter(Boolean);
  const slice = words.slice(0, wordCount).join(' ');
  return words.length > wordCount ? `${slice}...` : slice;
}

/**
 * Counts spoken words (excluding stage directions / parentheticals) for Auto-Timed pacing.
 */
export function countSpokenWords(text: string): number {
  const clean = stripAllDirections(text);
  if (!clean) return 1;
  const words = clean.split(/\s+/).filter(Boolean);
  return Math.max(1, words.length);
}

/**
 * Splits dialogue text into normal spoken segments and inline stage directions
 * `( ... )` / `[ ... ]` for distinct visual styling.
 */
export function splitInlineDirections(
  text: string
): { text: string; isDirection: boolean }[] {
  const parts: { text: string; isDirection: boolean }[] = [];
  const regex = /(\([^)]*\)|\[[^\]]*\])/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), isDirection: false });
    }
    parts.push({ text: match[0], isDirection: true });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), isDirection: false });
  }

  return parts;
}
