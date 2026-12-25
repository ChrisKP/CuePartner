import {
  getRecordedAudio,
  getRecordedRecordsForScript,
  getTtsAudio,
  getTtsRecordsForScript,
} from '../db/storage';
import type {
  CharacterConfig,
  ElevenLabsModel,
  Script,
  ScriptLanguage,
  ScriptLine,
} from '../types/script';
import {
  computeTtsCacheKey,
  stripAllDirections,
  transformLineForTts,
} from '../utils/audioTagProcessor';

export type PlaybackSource = 'recorded' | 'elevenlabs' | 'webspeech' | 'none';

class CueAudioPlayer {
  private ctx: AudioContext | null = null;
  private decodedCache = new Map<string, AudioBuffer>();
  private activeSource: AudioBufferSourceNode | null = null;
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private cancelToken = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async unlock(): Promise<void> {
    try {
      this.ensureContext();
    } catch {
      // ignore
    }
  }

  async predecodeScriptAudio(script: Script): Promise<void> {
    let ctx: AudioContext;
    try {
      ctx = this.ensureContext();
    } catch {
      return;
    }

    const [ttsRecords, recRecords] = await Promise.all([
      getTtsRecordsForScript(script.id),
      getRecordedRecordsForScript(script.id),
    ]);

    for (const rec of ttsRecords) {
      const key = `tts:${rec.cacheKey}`;
      if (!this.decodedCache.has(key)) {
        try {
          const buf = await rec.blob.arrayBuffer();
          const decoded = await ctx.decodeAudioData(buf.slice(0));
          this.decodedCache.set(key, decoded);
        } catch {
          // ignore decode error for individual clip
        }
      }
    }

    for (const rec of recRecords) {
      const key = `rec:${rec.key}:${rec.createdAt}`;
      if (!this.decodedCache.has(key)) {
        try {
          const buf = await rec.blob.arrayBuffer();
          const decoded = await ctx.decodeAudioData(buf.slice(0));
          this.decodedCache.set(key, decoded);
        } catch {
          // will fall back to HTMLAudioElement playback
        }
      }
    }
  }

  invalidateCacheForScript(scriptId: string): void {
    for (const key of this.decodedCache.keys()) {
      if (key.includes(scriptId)) {
        this.decodedCache.delete(key);
      }
    }
  }

  stop(): void {
    this.cancelToken++;
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.onended = null;
        this.activeHtmlAudio.onerror = null;
        this.activeHtmlAudio.src = '';
      } catch {
        // ignore
      }
      this.activeHtmlAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  async playBlob(blob: Blob, cacheHintKey?: string): Promise<void> {
    this.stop();
    const token = this.cancelToken;

    // Try Web Audio decoded buffer for near-zero latency
    try {
      const ctx = this.ensureContext();
      let buffer: AudioBuffer | undefined;
      if (cacheHintKey && this.decodedCache.has(cacheHintKey)) {
        buffer = this.decodedCache.get(cacheHintKey);
      } else {
        const arr = await blob.arrayBuffer();
        buffer = await ctx.decodeAudioData(arr.slice(0));
        if (cacheHintKey) this.decodedCache.set(cacheHintKey, buffer);
      }
      if (token !== this.cancelToken || !buffer) return;

      await new Promise<void>((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = buffer!;
        src.connect(ctx.destination);
        this.activeSource = src;
        src.onended = () => {
          if (this.activeSource === src) this.activeSource = null;
          resolve();
        };
        src.start(0);
      });
      return;
    } catch {
      // Fallback to HTMLAudioElement (e.g. WebM Opus blobs on some browsers)
      if (token !== this.cancelToken) return;
      await new Promise<void>((resolve) => {
        const url = URL.createObjectURL(blob);
        this.activeObjectUrl = url;
        const audio = new Audio(url);
        this.activeHtmlAudio = audio;
        const cleanup = () => {
          if (this.activeHtmlAudio === audio) this.activeHtmlAudio = null;
          if (this.activeObjectUrl === url) {
            URL.revokeObjectURL(url);
            this.activeObjectUrl = null;
          }
          resolve();
        };
        audio.onended = cleanup;
        audio.onerror = cleanup;
        audio.play().catch(cleanup);
      });
    }
  }

  playWebSpeech(
    text: string,
    language: ScriptLanguage,
    character?: CharacterConfig,
    options?: { volume?: number; rateOverride?: number }
  ): Promise<void> {
    this.stop();
    const token = this.cancelToken;
    const clean = stripAllDirections(text);
    if (!clean || !('speechSynthesis' in window)) {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      if (token !== this.cancelToken) {
        resolve();
        return;
      }
      const utter = new SpeechSynthesisUtterance(clean);
      utter.lang = language;
      utter.rate = options?.rateOverride ?? character?.webSpeechRate ?? 1.0;
      utter.pitch = character?.webSpeechPitch ?? 1.0;
      utter.volume = options?.volume ?? 1.0;

      const voices = window.speechSynthesis.getVoices();
      if (character?.webSpeechVoiceURI) {
        const matched = voices.find((v) => v.voiceURI === character.webSpeechVoiceURI);
        if (matched) utter.voice = matched;
      } else {
        const langPrefix = language.slice(0, 2).toLowerCase();
        const langMatch =
          voices.find((v) => v.lang.toLowerCase() === language.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
        if (langMatch) utter.voice = langMatch;
      }

      utter.onend = () => resolve();
      utter.onerror = () => resolve();

      try {
        window.speechSynthesis.speak(utter);
      } catch {
        resolve();
      }
    });
  }

  async playPromptWhisper(text: string, language: ScriptLanguage): Promise<void> {
    if (!text.trim() || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = language;
      utter.rate = 0.92;
      utter.pitch = 0.95;
      utter.volume = 0.45;
      const voices = window.speechSynthesis.getVoices();
      const langPrefix = language.slice(0, 2).toLowerCase();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === language.toLowerCase()) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      if (matched) utter.voice = matched;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  async playLine(
    script: Script,
    line: ScriptLine,
    defaultModel: ElevenLabsModel
  ): Promise<PlaybackSource> {
    const character = script.characters.find((c) => c.id === line.characterId);
    const modelId = script.settings.elevenLabsModelOverride ?? defaultModel;

    // 1. Prioritize self-recorded audio if enabled
    if (script.settings.prioritizeRecordedAudio && line.type === 'dialogue') {
      const rec = await getRecordedAudio(script.id, line.id);
      if (rec) {
        await this.playBlob(rec.blob, `rec:${rec.key}:${rec.createdAt}`);
        return 'recorded';
      }
    }

    // 2. Cached ElevenLabs audio if engine is elevenlabs
    if (
      script.settings.readerEngine === 'elevenlabs' &&
      line.type === 'dialogue' &&
      character?.elevenLabsVoiceId
    ) {
      const transformed = transformLineForTts(line, {
        useAudioTags: script.settings.performAudioTags,
        modelId,
      });
      const cacheKey = computeTtsCacheKey(
        script.id,
        line.id,
        transformed,
        character.elevenLabsVoiceId,
        modelId
      );
      const cached = await getTtsAudio(cacheKey);
      if (cached) {
        await this.playBlob(cached.blob, `tts:${cacheKey}`);
        return 'elevenlabs';
      }
    }

    // 3. Recorded clip fallback even if prioritize toggle was off
    if (line.type === 'dialogue') {
      const rec = await getRecordedAudio(script.id, line.id);
      if (rec) {
        await this.playBlob(rec.blob, `rec:${rec.key}:${rec.createdAt}`);
        return 'recorded';
      }
    }

    // 4. Web Speech API offline fallback (always strip parentheticals/tags)
    const cleanText = transformLineForTts(line, {
      useAudioTags: false,
      forWebSpeech: true,
    });
    if (cleanText) {
      await this.playWebSpeech(cleanText, script.language, character);
      return 'webspeech';
    }

    return 'none';
  }
}

export const audioPlayer = new CueAudioPlayer();
