import type { ElevenLabsModel, ScriptLine } from '../types/script';

export function isTagCapableModel(model: ElevenLabsModel): boolean {
  return model === 'eleven_v4' || model === 'eleven_v4_turbo';
}

const VOCAL_TAG_MAP: Record<string, string> = {
  // Whispers
  whispering: '[whispers]',
  whispers: '[whispers]',
  whisper: '[whispers]',
  fluisterend: '[whispers]',
  fluistert: '[whispers]',
  // Sighs
  sighs: '[sighs]',
  sighing: '[sighs]',
  sigh: '[sighs]',
  zucht: '[sighs]',
  zuchtend: '[sighs]',
  // Laughs
  laughs: '[laughs]',
  laughing: '[laughs]',
  chuckles: '[laughs]',
  chuckling: '[laughs]',
  lacht: '[laughs]',
  grinnikt: '[laughs]',
  // Sarcasm
  sarcastically: '[sarcastically]',
  sarcastic: '[sarcastically]',
  sarcastisch: '[sarcastically]',
  // Anger
  angrily: '[angrily]',
  angry: '[angrily]',
  boos: '[angrily]',
  // Hesitant
  hesitantly: '[hesitantly]',
  hesitant: '[hesitantly]',
  aarzelend: '[hesitantly]',
  // Quietly / softly
  quietly: '[quietly]',
  softly: '[quietly]',
  zachtjes: '[quietly]',
  zacht: '[quietly]',
  // Clears throat
  'clears throat': '[clears throat]',
  'clear throat': '[clears throat]',
  'schraapt keel': '[clears throat]',
  'schraapt zijn keel': '[clears throat]',
  'schraapt haar keel': '[clears throat]',
};

const PAUSE_CUES = new Set(['beat', 'pause', 'pauze', 'stilte', 'short pause', 'korte pauze']);

function normalizeCueContent(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function stripAllDirections(text: string): string {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function transformLineForTts(
  line: Pick<ScriptLine, 'text' | 'customTtsText'>,
  options: { useAudioTags: boolean; modelId?: ElevenLabsModel; forWebSpeech?: boolean }
): string {
  const { useAudioTags, modelId, forWebSpeech } = options;

  // Web Speech API always strips all parentheticals and bracketed tags
  if (forWebSpeech) {
    return stripAllDirections(line.customTtsText ?? line.text);
  }

  const tagEnabled = useAudioTags && (modelId ? isTagCapableModel(modelId) : true);

  // If user customized the TTS payload explicitly
  if (line.customTtsText !== undefined && line.customTtsText.trim() !== '') {
    return tagEnabled
      ? line.customTtsText.replace(/\s+/g, ' ').trim()
      : stripAllDirections(line.customTtsText);
  }

  if (!tagEnabled) {
    return stripAllDirections(line.text);
  }

  // Convert recognized bilingual vocal cues to [tag] or pause, strip unrecognized blocking
  const replaced = line.text.replace(/\(([^)]*)\)|\[([^\]]*)\]/g, (_match, paren, bracket) => {
    const rawContent = (paren ?? bracket ?? '') as string;
    const key = normalizeCueContent(rawContent);
    if (PAUSE_CUES.has(key)) {
      return '... ';
    }
    if (VOCAL_TAG_MAP[key]) {
      return `${VOCAL_TAG_MAP[key]} `;
    }
    // Physical blocking / unrecognized parenthetical is stripped
    return ' ';
  });

  return replaced
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

// Deterministic FNV-1a 32-bit hash for cache keys
function fnv1aHash(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeTtsCacheKey(
  scriptId: string,
  lineId: string,
  finalTransformedTtsText: string,
  voiceId: string,
  modelId: ElevenLabsModel
): string {
  const payloadHash = fnv1aHash(`${finalTransformedTtsText}::${voiceId}::${modelId}`);
  return `${scriptId}:${lineId}:${payloadHash}`;
}

export interface TtsToken {
  text: string;
  isTag: boolean;
}

export function tokenizeTtsPreview(text: string): TtsToken[] {
  const tokens: TtsToken[] = [];
  const regex = /(\[[^\]]+\]|\.\.\.)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: text.slice(lastIndex, match.index), isTag: false });
    }
    tokens.push({ text: match[0], isTag: true });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ text: text.slice(lastIndex), isTag: false });
  }

  return tokens;
}

export const KNOWN_AUDIO_TAGS = [
  '[whispers]',
  '[sighs]',
  '[laughs]',
  '[sarcastically]',
  '[angrily]',
  '[hesitantly]',
  '[quietly]',
  '[clears throat]',
];
