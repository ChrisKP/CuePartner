export type ScriptLanguage = 'nl-NL' | 'en-US' | 'en-GB';

export type ElevenLabsModel =
  | 'eleven_v4'
  | 'eleven_v4_turbo'
  | 'eleven_flash_v2_5'
  | 'eleven_multilingual_v2';

export type LineType = 'dialogue' | 'direction' | 'heading';

export type CueMode = 'vad' | 'manual' | 'timed';

export type MyLineVisibility = 'full' | 'first-letters' | 'blurred' | 'hidden';

export type ReaderEngine = 'elevenlabs' | 'webspeech';

export interface ElevenLabsVoice {
  voice_id: string;
  name: string;
  category?: string;
  labels?: Record<string, string>;
  preview_url?: string;
}

export interface CharacterConfig {
  id: string;
  name: string;
  isMyRole: boolean;
  elevenLabsVoiceId?: string;
  elevenLabsVoiceName?: string;
  stability: number;
  style: number;
  webSpeechVoiceURI?: string;
  webSpeechRate: number;
  webSpeechPitch: number;
}

export interface ScriptLine {
  id: string;
  type: LineType;
  characterId?: string;
  characterCue?: string;
  text: string;
  customTtsText?: string;
}

export interface ScriptSettings {
  readStageDirections: boolean;
  performAudioTags: boolean;
  prioritizeRecordedAudio: boolean;
  readerEngine: ReaderEngine;
  elevenLabsModelOverride?: ElevenLabsModel;
}

export interface Script {
  id: string;
  title: string;
  language: ScriptLanguage;
  createdAt: number;
  updatedAt: number;
  characters: CharacterConfig[];
  lines: ScriptLine[];
  settings: ScriptSettings;
}

export interface AppSettings {
  id: 'app';
  defaultModel: ElevenLabsModel;
  cachedVoices: ElevenLabsVoice[];
  defaultCueMode: CueMode;
  speechThresholdDb: number;
  endOfLinePauseMs: number;
  targetWPM: number;
  beatBufferSec: number;
  preRollSec: 0 | 3 | 5;
  eyelineMode: boolean;
  whisperPromptOnLine: boolean;
  demoSeeded?: boolean;
}

export interface TtsAudioRecord {
  cacheKey: string;
  scriptId: string;
  lineId: string;
  blob: Blob;
  modelId: ElevenLabsModel;
  voiceId: string;
  transformedText: string;
  createdAt: number;
}

export interface RecordedAudioRecord {
  key: string; // `${scriptId}:${lineId}`
  scriptId: string;
  lineId: string;
  blob: Blob;
  mimeType: string;
  durationSec?: number;
  createdAt: number;
}

export type AppView =
  | 'library'
  | 'editor'
  | 'record'
  | 'rehearsal'
  | 'selftape'
  | 'settings';
