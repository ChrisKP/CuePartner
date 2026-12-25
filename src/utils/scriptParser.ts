import type {
  CharacterConfig,
  Script,
  ScriptLanguage,
  ScriptLine,
} from '../types/script';

const HEADING_REGEX = /^(INT\.?|EXT\.?|INT\.?\/EXT\.?|I\/E\.?|BINNEN\.?|BUITEN\.?)\s+/i;

const CHARACTER_CUE_REGEX = /^([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9\s.'-]{0,30}?)(?:\s*(\([^)]+\)))?$/;

const STAGE_STYLE_REGEX = /^([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ0-9\s.'-]{0,28}?)(?:\s*(\([^)]+\)))?:\s+(.+)$/;

const DUTCH_STOPWORDS = [
  'het', 'een', 'niet', 'zijn', 'voor', 'naar', 'maar', 'dat', 'wat', 'met',
  'ik', 'jij', 'hij', 'wij', 'jullie', 'mijn', 'jouw', 'haar', 'ons', 'fluisterend',
  'zucht', 'pauze', 'sarcastisch', 'aarzelend', 'zachtjes', 'binnen', 'buiten',
];

export function detectLanguage(text: string): ScriptLanguage {
  const lower = text.toLowerCase();
  const words = lower.match(/[a-zà-öø-ÿ]+/g) ?? [];
  let dutchHits = 0;
  for (const w of words) {
    if (DUTCH_STOPWORDS.includes(w)) dutchHits++;
  }
  if (words.length > 0 && dutchHits / words.length >= 0.06) {
    return 'nl-NL';
  }
  return 'en-US';
}

function normalizeCharacterName(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, '')
    .replace(/[:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function isLikelyCharacterLine(trimmed: string): boolean {
  if (!trimmed || trimmed.length > 42) return false;
  if (HEADING_REGEX.test(trimmed)) return false;
  if (/[.!?]$/.test(trimmed) && !/\([A-Z.'\s]+\)$/.test(trimmed)) return false;
  if (/^(FADE|CUT|DISSOLVE|SMASH|TITLE|SUPER|THE END|EINDE)/i.test(trimmed)) return false;
  return CHARACTER_CUE_REGEX.test(trimmed);
}

export function parseScriptText(rawText: string, fallbackTitle?: string): Script {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  const lines: ScriptLine[] = [];
  const characterMap = new Map<string, CharacterConfig>();

  const ensureCharacter = (name: string): string => {
    const id = normalizeCharacterName(name);
    if (!characterMap.has(id)) {
      characterMap.set(id, {
        id,
        name: id,
        isMyRole: characterMap.size === 0,
        stability: 0.5,
        style: 0.25,
        webSpeechRate: 1.0,
        webSpeechPitch: 1.0,
      });
    }
    return id;
  };

  let lineCounter = 1;
  const nextLineId = () => `ln-${Date.now().toString(36)}-${lineCounter++}`;

  let i = 0;
  while (i < rawLines.length) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Scene heading
    if (HEADING_REGEX.test(trimmed)) {
      lines.push({
        id: nextLineId(),
        type: 'heading',
        text: trimmed.toUpperCase(),
      });
      i++;
      continue;
    }

    // Standalone stage direction in parens or brackets
    if (
      (trimmed.startsWith('(') && trimmed.endsWith(')')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      lines.push({
        id: nextLineId(),
        type: 'direction',
        text: trimmed,
      });
      i++;
      continue;
    }

    // Stage / casting style: CHARACTER: Dialogue  or  MARC (CONT'D): Dialogue
    const stageMatch = trimmed.match(STAGE_STYLE_REGEX);
    if (stageMatch && stageMatch[1].trim() === stageMatch[1].trim().toUpperCase()) {
      const charId = ensureCharacter(stageMatch[1]);
      const cue = stageMatch[2]?.trim();
      const text = stageMatch[3].trim();
      lines.push({
        id: nextLineId(),
        type: 'dialogue',
        characterId: charId,
        ...(cue ? { characterCue: cue } : {}),
        text,
      });
      i++;
      continue;
    }

    // Screenplay style: CHARACTER NAME on its own line followed by optional parenthetical / dialogue
    if (isLikelyCharacterLine(trimmed)) {
      const charMatch = trimmed.match(CHARACTER_CUE_REGEX);
      const nextRaw = rawLines[i + 1]?.trim() ?? '';
      if (charMatch && nextRaw && !HEADING_REGEX.test(nextRaw)) {
        const charId = ensureCharacter(charMatch[1]);
        const cue = charMatch[2]?.trim();
        const dialogueParts: string[] = [];
        let j = i + 1;
        while (j < rawLines.length) {
          const cur = rawLines[j].trim();
          if (!cur) break;
          if (HEADING_REGEX.test(cur)) break;
          if (cur.startsWith('[') && cur.endsWith(']') && dialogueParts.length > 0) break;
          dialogueParts.push(cur);
          j++;
        }
        if (dialogueParts.length > 0) {
          lines.push({
            id: nextLineId(),
            type: 'dialogue',
            characterId: charId,
            ...(cue ? { characterCue: cue } : {}),
            text: dialogueParts.join(' '),
          });
          i = j;
          continue;
        }
      }
    }

    // Otherwise treat as narrative action / stage direction
    lines.push({
      id: nextLineId(),
      type: 'direction',
      text: trimmed,
    });
    i++;
  }

  const now = Date.now();
  const title =
    fallbackTitle?.replace(/\.(txt|fountain|pdf)$/i, '').trim() ||
    'Untitled Scene';

  return {
    id: `script-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    language: detectLanguage(normalized),
    createdAt: now,
    updatedAt: now,
    characters: Array.from(characterMap.values()),
    lines,
    settings: {
      readStageDirections: false,
      performAudioTags: true,
      prioritizeRecordedAudio: true,
      readerEngine: 'elevenlabs',
    },
  };
}
