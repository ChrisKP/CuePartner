import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Loader2,
  Merge,
  Play,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  getApiKey,
  getRecordedLineIdsForScript,
  getTtsKeysForScript,
  putTtsAudio,
} from '../db/storage';
import { audioPlayer } from '../services/audioPlayer';
import {
  ELEVENLABS_MODELS,
  generateElevenLabsLine,
} from '../services/elevenLabs';
import type {
  AppSettings,
  CharacterConfig,
  ElevenLabsModel,
  LineType,
  Script,
  ScriptLanguage,
  ScriptLine,
} from '../types/script';
import {
  computeTtsCacheKey,
  isTagCapableModel,
  KNOWN_AUDIO_TAGS,
  tokenizeTtsPreview,
  transformLineForTts,
} from '../utils/audioTagProcessor';

interface ScriptEditorViewProps {
  script: Script;
  appSettings: AppSettings;
  onSaveScript: (next: Script) => void;
  onBack: () => void;
  onStartRehearsal: () => void;
  onStartSelfTape: () => void;
  onOpenRecord: () => void;
  onOpenSettings: () => void;
}

export function ScriptEditorView({
  script,
  appSettings,
  onSaveScript,
  onBack,
  onStartRehearsal,
  onStartSelfTape,
  onOpenRecord,
  onOpenSettings,
}: ScriptEditorViewProps) {
  const [cachedTtsKeys, setCachedTtsKeys] = useState<Set<string>>(new Set());
  const [recordedLineIds, setRecordedLineIds] = useState<Set<string>>(new Set());
  const [webVoices, setWebVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [showMerge, setShowMerge] = useState(false);
  const [mergeFrom, setMergeFrom] = useState('');
  const [mergeTo, setMergeTo] = useState('');
  const [preGenConfirmOpen, setPreGenConfirmOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState({ done: 0, total: 0 });
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [ttsPopoverLineId, setTtsPopoverLineId] = useState<string | null>(null);
  const [regeneratingLineId, setRegeneratingLineId] = useState<string | null>(null);

  const activeModel: ElevenLabsModel =
    script.settings.elevenLabsModelOverride ?? appSettings.defaultModel;
  const tagModelSupported = isTagCapableModel(activeModel);

  const myRoleIds = useMemo(
    () => new Set(script.characters.filter((c) => c.isMyRole).map((c) => c.id)),
    [script.characters]
  );

  const refreshAudioBadges = async () => {
    const [ttsKeys, recIds] = await Promise.all([
      getTtsKeysForScript(script.id),
      getRecordedLineIdsForScript(script.id),
    ]);
    setCachedTtsKeys(ttsKeys);
    setRecordedLineIds(recIds);
  };

  useEffect(() => {
    refreshAudioBadges();
    const loadVoices = () => {
      if ('speechSynthesis' in window) {
        setWebVoices(window.speechSynthesis.getVoices());
      }
    };
    loadVoices();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      return () =>
        window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    }
  }, [script.id]);

  const filteredWebVoices = useMemo(() => {
    const prefix = script.language.slice(0, 2).toLowerCase();
    const matching = webVoices.filter((v) =>
      v.lang.toLowerCase().startsWith(prefix)
    );
    return matching.length > 0 ? matching : webVoices;
  }, [webVoices, script.language]);

  const getLineCacheKey = (line: ScriptLine): { key: string; transformed: string; voiceId: string } | null => {
    if (line.type !== 'dialogue' || !line.characterId) return null;
    if (myRoleIds.has(line.characterId)) return null;
    const ch = script.characters.find((c) => c.id === line.characterId);
    if (!ch?.elevenLabsVoiceId) return null;
    const transformed = transformLineForTts(line, {
      useAudioTags: script.settings.performAudioTags,
      modelId: activeModel,
    });
    if (!transformed) return null;
    const key = computeTtsCacheKey(
      script.id,
      line.id,
      transformed,
      ch.elevenLabsVoiceId,
      activeModel
    );
    return { key, transformed, voiceId: ch.elevenLabsVoiceId };
  };

  const uncachedReaderLines = useMemo(() => {
    const items: {
      line: ScriptLine;
      character: CharacterConfig;
      transformed: string;
      cacheKey: string;
    }[] = [];
    for (const line of script.lines) {
      if (line.type !== 'dialogue' || !line.characterId) continue;
      if (myRoleIds.has(line.characterId)) continue;
      const ch = script.characters.find((c) => c.id === line.characterId);
      if (!ch?.elevenLabsVoiceId) continue;
      const transformed = transformLineForTts(line, {
        useAudioTags: script.settings.performAudioTags,
        modelId: activeModel,
      });
      if (!transformed) continue;
      const cacheKey = computeTtsCacheKey(
        script.id,
        line.id,
        transformed,
        ch.elevenLabsVoiceId,
        activeModel
      );
      if (!cachedTtsKeys.has(cacheKey)) {
        items.push({ line, character: ch, transformed, cacheKey });
      }
    }
    return items;
  }, [script.lines, script.characters, script.settings.performAudioTags, script.id, myRoleIds, activeModel, cachedTtsKeys]);

  const estimatedChars = useMemo(
    () => uncachedReaderLines.reduce((sum, item) => sum + item.transformed.length, 0),
    [uncachedReaderLines]
  );

  const missingVoiceCharacters = useMemo(
    () =>
      script.characters.filter(
        (c) => !c.isMyRole && !c.elevenLabsVoiceId
      ),
    [script.characters]
  );

  const updateScript = (patch: Partial<Script>) => {
    onSaveScript({ ...script, ...patch, updatedAt: Date.now() });
  };

  const updateSettings = (patch: Partial<Script['settings']>) => {
    updateScript({ settings: { ...script.settings, ...patch } });
  };

  const updateCharacter = (charId: string, patch: Partial<CharacterConfig>) => {
    updateScript({
      characters: script.characters.map((c) =>
        c.id === charId ? { ...c, ...patch } : c
      ),
    });
  };

  const handleMergeCharacters = () => {
    if (!mergeFrom || !mergeTo || mergeFrom === mergeTo) return;
    const nextLines = script.lines.map((l) =>
      l.characterId === mergeFrom ? { ...l, characterId: mergeTo } : l
    );
    const nextChars = script.characters.filter((c) => c.id !== mergeFrom);
    updateScript({ characters: nextChars, lines: nextLines });
    setShowMerge(false);
    setMergeFrom('');
    setMergeTo('');
    setStatusMsg({ type: 'ok', text: `Merged ${mergeFrom} into ${mergeTo}.` });
  };

  const updateLine = (lineId: string, patch: Partial<ScriptLine>) => {
    updateScript({
      lines: script.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l)),
    });
  };

  const moveLine = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= script.lines.length) return;
    const next = [...script.lines];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    updateScript({ lines: next });
  };

  const splitLine = (index: number) => {
    const line = script.lines[index];
    const mid = Math.floor(line.text.length / 2);
    const splitAt = line.text.indexOf(' ', mid);
    const cut = splitAt > 0 ? splitAt : mid;
    const firstText = line.text.slice(0, cut).trim();
    const secondText = line.text.slice(cut).trim();
    if (!firstText || !secondText) return;
    const next = [...script.lines];
    next[index] = { ...line, text: firstText };
    next.splice(index + 1, 0, {
      ...line,
      id: `ln-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      text: secondText,
      customTtsText: undefined,
    });
    updateScript({ lines: next });
  };

  const addLineAfter = (index: number) => {
    const defaultChar = script.characters[0]?.id;
    const newLine: ScriptLine = {
      id: `ln-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      type: 'dialogue',
      characterId: defaultChar,
      text: '',
    };
    const next = [...script.lines];
    next.splice(index + 1, 0, newLine);
    updateScript({ lines: next });
  };

  const deleteLine = (lineId: string) => {
    updateScript({ lines: script.lines.filter((l) => l.id !== lineId) });
  };

  const handlePreGenerateAll = async () => {
    const apiKey = getApiKey();
    if (!apiKey) {
      setStatusMsg({
        type: 'err',
        text: 'Add your ElevenLabs API key in Settings first.',
      });
      setPreGenConfirmOpen(false);
      return;
    }
    setPreGenConfirmOpen(false);
    setGenerating(true);
    setStatusMsg(null);
    setGenProgress({ done: 0, total: uncachedReaderLines.length });

    let completed = 0;
    let failed = 0;
    for (const item of uncachedReaderLines) {
      try {
        const blob = await generateElevenLabsLine({
          apiKey,
          voiceId: item.character.elevenLabsVoiceId!,
          modelId: activeModel,
          text: item.transformed,
          stability: item.character.stability,
          style: item.character.style,
        });
        await putTtsAudio({
          cacheKey: item.cacheKey,
          scriptId: script.id,
          lineId: item.line.id,
          blob,
          modelId: activeModel,
          voiceId: item.character.elevenLabsVoiceId!,
          transformedText: item.transformed,
          createdAt: Date.now(),
        });
      } catch (err) {
        failed++;
        setStatusMsg({
          type: 'err',
          text: err instanceof Error ? err.message : 'TTS generation failed.',
        });
      }
      completed++;
      setGenProgress({ done: completed, total: uncachedReaderLines.length });
    }

    audioPlayer.invalidateCacheForScript(script.id);
    await refreshAudioBadges();
    setGenerating(false);
    if (failed === 0) {
      setStatusMsg({
        type: 'ok',
        text: `Generated ${completed} line(s) and cached locally for offline playback.`,
      });
    }
  };

  const handleRegenerateSingle = async (line: ScriptLine) => {
    const apiKey = getApiKey();
    if (!apiKey) {
      setStatusMsg({ type: 'err', text: 'Add your ElevenLabs API key in Settings first.' });
      return;
    }
    const ch = script.characters.find((c) => c.id === line.characterId);
    if (!ch?.elevenLabsVoiceId) {
      setStatusMsg({ type: 'err', text: 'Assign an ElevenLabs voice to this character first.' });
      return;
    }
    const transformed = transformLineForTts(line, {
      useAudioTags: script.settings.performAudioTags,
      modelId: activeModel,
    });
    if (!transformed) {
      setStatusMsg({ type: 'err', text: 'No spoken text to generate.' });
      return;
    }
    const cacheKey = computeTtsCacheKey(
      script.id,
      line.id,
      transformed,
      ch.elevenLabsVoiceId,
      activeModel
    );

    setRegeneratingLineId(line.id);
    setStatusMsg(null);
    try {
      const blob = await generateElevenLabsLine({
        apiKey,
        voiceId: ch.elevenLabsVoiceId,
        modelId: activeModel,
        text: transformed,
        stability: ch.stability,
        style: ch.style,
      });
      await putTtsAudio({
        cacheKey,
        scriptId: script.id,
        lineId: line.id,
        blob,
        modelId: activeModel,
        voiceId: ch.elevenLabsVoiceId,
        transformedText: transformed,
        createdAt: Date.now(),
      });
      audioPlayer.invalidateCacheForScript(script.id);
      await refreshAudioBadges();
      setStatusMsg({ type: 'ok', text: `Regenerated line for ${ch.name}.` });
      await audioPlayer.playBlob(blob, `tts:${cacheKey}`);
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Regeneration failed.',
      });
    } finally {
      setRegeneratingLineId(null);
    }
  };

  const popoverLine = ttsPopoverLineId
    ? script.lines.find((l) => l.id === ttsPopoverLineId) ?? null
    : null;

  return (
    <div className="min-h-screen bg-[#09090b] pb-16 text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={onBack}
              className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
              aria-label="Back"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <input
                value={script.title}
                onChange={(e) => updateScript({ title: e.target.value })}
                className="w-full truncate rounded-lg bg-transparent px-1 text-lg font-semibold text-zinc-50 focus:bg-zinc-900 focus:outline-none"
              />
              <div className="flex items-center gap-2 px-1 text-xs text-zinc-400">
                <select
                  value={script.language}
                  onChange={(e) =>
                    updateScript({ language: e.target.value as ScriptLanguage })
                  }
                  className="bg-transparent text-xs text-zinc-300 focus:outline-none"
                >
                  <option value="nl-NL" className="bg-zinc-900">nl-NL</option>
                  <option value="en-US" className="bg-zinc-900">en-US</option>
                  <option value="en-GB" className="bg-zinc-900">en-GB</option>
                </select>
                <span>·</span>
                <span>{script.lines.length} blocks</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenRecord}
              className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            >
              Record Reader
            </button>
            <button
              onClick={onStartRehearsal}
              className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
            >
              Rehearse
            </button>
            <button
              onClick={onStartSelfTape}
              className="flex min-h-[48px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Self-Tape
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
        {statusMsg && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              statusMsg.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/30 bg-red-500/10 text-red-300'
            }`}
          >
            <span>{statusMsg.text}</span>
            <button
              onClick={() => setStatusMsg(null)}
              className="ml-3 text-current opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Audio & Scene Settings */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-zinc-50">
              Reader Audio Settings
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setPreGenConfirmOpen(true)}
                disabled={generating || uncachedReaderLines.length === 0 || missingVoiceCharacters.length > 0}
                className="flex min-h-[48px] items-center gap-2 rounded-xl bg-indigo-500 px-4 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-40"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {generating
                  ? `Generating ${genProgress.done}/${genProgress.total}...`
                  : uncachedReaderLines.length > 0
                    ? `Pre-Generate Scene Audio (${uncachedReaderLines.length} lines)`
                    : 'All Reader Lines Cached'}
              </button>
            </div>
          </div>

          {missingVoiceCharacters.length > 0 && script.settings.readerEngine === 'elevenlabs' && (
            <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Assign an ElevenLabs voice to{' '}
              <strong>{missingVoiceCharacters.map((c) => c.name).join(', ')}</strong>{' '}
              below (load voices in{' '}
              <button onClick={onOpenSettings} className="underline">
                Settings
              </button>
              ), or switch Reader Engine to Web Speech API.
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-xs text-zinc-400">
                Reader Engine
              </span>
              <select
                value={script.settings.readerEngine}
                onChange={(e) =>
                  updateSettings({
                    readerEngine: e.target.value as 'elevenlabs' | 'webspeech',
                  })
                }
                className="min-h-[48px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
              >
                <option value="elevenlabs">ElevenLabs API</option>
                <option value="webspeech">Web Speech (Offline)</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs text-zinc-400">
                ElevenLabs Model
              </span>
              <select
                value={activeModel}
                onChange={(e) =>
                  updateSettings({
                    elevenLabsModelOverride: e.target.value as ElevenLabsModel,
                  })
                }
                className="min-h-[48px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100"
              >
                {ELEVENLABS_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  Perform Audio Tags
                </div>
                <div className="text-[10px] text-zinc-500">
                  {tagModelSupported
                    ? 'EN + NL vocal cues → [tags]'
                    : 'Auto-stripped on this model'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={script.settings.performAudioTags}
                onChange={(e) =>
                  updateSettings({ performAudioTags: e.target.checked })
                }
                className="h-5 w-5 accent-indigo-500"
              />
            </label>

            <label className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3">
              <div>
                <div className="text-xs font-medium text-zinc-200">
                  Read Directions
                </div>
                <div className="text-[10px] text-zinc-500">
                  Speak standalone action lines
                </div>
              </div>
              <input
                type="checkbox"
                checked={script.settings.readStageDirections}
                onChange={(e) =>
                  updateSettings({ readStageDirections: e.target.checked })
                }
                className="h-5 w-5 accent-indigo-500"
              />
            </label>
          </div>

          <label className="mt-3 flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 px-4">
            <span className="text-xs font-medium text-zinc-300">
              Prioritize self-recorded reader audio over TTS when a recording exists
            </span>
            <input
              type="checkbox"
              checked={script.settings.prioritizeRecordedAudio}
              onChange={(e) =>
                updateSettings({ prioritizeRecordedAudio: e.target.checked })
              }
              className="h-5 w-5 accent-emerald-500"
            />
          </label>
        </section>

        {/* Characters & Voice Assignments */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-50">
              Characters &amp; Voices
            </h2>
            {script.characters.length >= 2 && (
              <button
                onClick={() => setShowMerge((v) => !v)}
                className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                <Merge className="h-3.5 w-3.5" />
                Merge Duplicate
              </button>
            )}
          </div>

          {showMerge && (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 p-3">
              <select
                value={mergeFrom}
                onChange={(e) => setMergeFrom(e.target.value)}
                className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs"
              >
                <option value="">Merge from...</option>
                {script.characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <span className="text-xs text-zinc-500">into</span>
              <select
                value={mergeTo}
                onChange={(e) => setMergeTo(e.target.value)}
                className="min-h-[44px] rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs"
              >
                <option value="">Target...</option>
                {script.characters.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <button
                onClick={handleMergeCharacters}
                disabled={!mergeFrom || !mergeTo || mergeFrom === mergeTo}
                className="min-h-[44px] rounded-lg bg-amber-500 px-4 text-xs font-semibold text-zinc-950 disabled:opacity-40"
              >
                Merge
              </button>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {script.characters.map((ch) => (
              <div
                key={ch.id}
                className={`rounded-xl border p-4 ${
                  ch.isMyRole
                    ? 'border-amber-500/40 bg-amber-500/5'
                    : 'border-indigo-500/30 bg-indigo-500/5'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold tracking-wide text-zinc-50">
                    {ch.name}
                  </div>
                  <button
                    onClick={() =>
                      updateCharacter(ch.id, { isMyRole: !ch.isMyRole })
                    }
                    className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition ${
                      ch.isMyRole
                        ? 'bg-amber-500 text-zinc-950'
                        : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    {ch.isMyRole ? '★ My Role' : 'Set My Role'}
                  </button>
                </div>

                {!ch.isMyRole && (
                  <div className="mt-3 space-y-3 text-xs">
                    <label className="block">
                      <span className="mb-1 block text-zinc-400">
                        ElevenLabs Voice
                      </span>
                      <select
                        value={ch.elevenLabsVoiceId ?? ''}
                        onChange={(e) => {
                          const found = appSettings.cachedVoices.find(
                            (v) => v.voice_id === e.target.value
                          );
                          updateCharacter(ch.id, {
                            elevenLabsVoiceId: e.target.value || undefined,
                            elevenLabsVoiceName: found?.name,
                          });
                        }}
                        className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                      >
                        <option value="">
                          {appSettings.cachedVoices.length === 0
                            ? 'Load voices in Settings first...'
                            : 'Select a voice...'}
                        </option>
                        {appSettings.cachedVoices.map((v) => (
                          <option key={v.voice_id} value={v.voice_id}>
                            {v.name} {v.category ? `(${v.category})` : ''}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <div className="mb-1 flex justify-between text-zinc-400">
                          <span>Stability</span>
                          <span>{ch.stability.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={ch.stability}
                          onChange={(e) =>
                            updateCharacter(ch.id, {
                              stability: Number(e.target.value),
                            })
                          }
                          className="w-full accent-indigo-400"
                        />
                      </label>
                      <label className="block">
                        <div className="mb-1 flex justify-between text-zinc-400">
                          <span>Style</span>
                          <span>{ch.style.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={ch.style}
                          onChange={(e) =>
                            updateCharacter(ch.id, {
                              style: Number(e.target.value),
                            })
                          }
                          className="w-full accent-indigo-400"
                        />
                      </label>
                    </div>

                    <div className="border-t border-zinc-800/80 pt-3">
                      <label className="block">
                        <span className="mb-1 block text-zinc-400">
                          Web Speech Fallback Voice
                        </span>
                        <select
                          value={ch.webSpeechVoiceURI ?? ''}
                          onChange={(e) =>
                            updateCharacter(ch.id, {
                              webSpeechVoiceURI: e.target.value || undefined,
                            })
                          }
                          className="min-h-[44px] w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-zinc-100"
                        >
                          <option value="">Auto ({script.language})</option>
                          {filteredWebVoices.map((v) => (
                            <option key={v.voiceURI} value={v.voiceURI}>
                              {v.name} ({v.lang})
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        <label className="block">
                          <div className="mb-1 flex justify-between text-zinc-400">
                            <span>Rate</span>
                            <span>{ch.webSpeechRate.toFixed(2)}x</span>
                          </div>
                          <input
                            type="range"
                            min={0.75}
                            max={1.4}
                            step={0.05}
                            value={ch.webSpeechRate}
                            onChange={(e) =>
                              updateCharacter(ch.id, {
                                webSpeechRate: Number(e.target.value),
                              })
                            }
                            className="w-full accent-zinc-400"
                          />
                        </label>
                        <label className="block">
                          <div className="mb-1 flex justify-between text-zinc-400">
                            <span>Pitch</span>
                            <span>{ch.webSpeechPitch.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={1.5}
                            step={0.05}
                            value={ch.webSpeechPitch}
                            onChange={(e) =>
                              updateCharacter(ch.id, {
                                webSpeechPitch: Number(e.target.value),
                              })
                            }
                            className="w-full accent-zinc-400"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Script Lines Editor */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-50">
              Script Lines
            </h2>
            <button
              onClick={() => addLineAfter(script.lines.length - 1)}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <Plus className="h-4 w-4" />
              Add Line
            </button>
          </div>

          {script.lines.map((line, index) => {
            const isMyRole =
              line.type === 'dialogue' &&
              line.characterId &&
              myRoleIds.has(line.characterId);
            const isReader =
              line.type === 'dialogue' && line.characterId && !isMyRole;
            const cacheInfo = isReader ? getLineCacheKey(line) : null;
            const hasTts = cacheInfo ? cachedTtsKeys.has(cacheInfo.key) : false;
            const hasRec = recordedLineIds.has(line.id);

            return (
              <div
                key={line.id}
                className={`rounded-xl border p-3 ${
                  isMyRole
                    ? 'border-amber-500/30 bg-amber-500/5'
                    : isReader
                      ? 'border-indigo-500/25 bg-zinc-900/80'
                      : 'border-zinc-800 bg-zinc-950/80'
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-zinc-500">
                      #{index + 1}
                    </span>
                    <select
                      value={line.type}
                      onChange={(e) =>
                        updateLine(line.id, { type: e.target.value as LineType })
                      }
                      className="min-h-[36px] rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-xs text-zinc-200"
                    >
                      <option value="dialogue">Dialogue</option>
                      <option value="direction">Direction</option>
                      <option value="heading">Heading</option>
                    </select>
                    {line.type === 'dialogue' && (
                      <select
                        value={line.characterId ?? ''}
                        onChange={(e) =>
                          updateLine(line.id, { characterId: e.target.value })
                        }
                        className={`min-h-[36px] rounded-lg border px-2 text-xs font-semibold ${
                          isMyRole
                            ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300'
                        }`}
                      >
                        {script.characters.map((c) => (
                          <option key={c.id} value={c.id} className="bg-zinc-900 text-zinc-100">
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {isReader && (
                      <div className="flex items-center gap-1">
                        {hasRec && (
                          <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            REC
                          </span>
                        )}
                        {hasTts ? (
                          <span className="rounded-md bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                            11L
                          </span>
                        ) : (
                          <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                            TTS
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {isReader && (
                      <>
                        <button
                          onClick={() =>
                            audioPlayer.playLine(script, line, appSettings.defaultModel)
                          }
                          className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-emerald-300"
                          title="Play preview"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setTtsPopoverLineId(line.id)}
                          className="flex min-h-[36px] items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20"
                          title="Preview TTS tags & regenerate"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Tags / Regen
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => moveLine(index, -1)}
                      disabled={index === 0}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => moveLine(index, 1)}
                      disabled={index === script.lines.length - 1}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => splitLine(index)}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800"
                      title="Split line"
                    >
                      <Scissors className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => deleteLine(line.id)}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                      title="Delete line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <textarea
                  value={line.text}
                  onChange={(e) => updateLine(line.id, { text: e.target.value })}
                  rows={Math.max(1, Math.ceil(line.text.length / 80))}
                  className={`w-full resize-none rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5 text-sm leading-relaxed focus:border-amber-500/60 focus:outline-none ${
                    line.type === 'direction'
                      ? 'italic text-zinc-400'
                      : line.type === 'heading'
                        ? 'font-bold tracking-wide text-zinc-300'
                        : 'text-zinc-100'
                  }`}
                />
              </div>
            );
          })}
        </section>
      </main>

      {/* Pre-Generate Confirmation Modal */}
      {preGenConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#121215] p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-indigo-300">
              <Volume2 className="h-5 w-5" />
              <h3 className="text-lg font-semibold text-zinc-50">
                Pre-Generate Scene Audio
              </h3>
            </div>
            <p className="mt-3 text-sm text-zinc-300">
              Generate and cache{' '}
              <strong>{uncachedReaderLines.length}</strong> uncached reader
              line(s) using <code>{activeModel}</code>?
            </p>
            <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-400">
              <div className="flex justify-between">
                <span>Estimated characters:</span>
                <span className="font-mono font-semibold text-amber-300">
                  {estimatedChars.toLocaleString()} chars
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Audio Tags mode:</span>
                <span className="font-medium text-zinc-200">
                  {script.settings.performAudioTags && tagModelSupported
                    ? 'Enabled (EN + NL)'
                    : 'Stripped'}
                </span>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setPreGenConfirmOpen(false)}
                className="min-h-[48px] rounded-xl border border-zinc-700 px-4 text-sm text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                onClick={handlePreGenerateAll}
                className="min-h-[48px] rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white hover:bg-indigo-400"
              >
                Generate &amp; Cache
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Editable TTS Preview & Single-Line Regenerate Modal */}
      {popoverLine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-[#121215] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-50">
                TTS Payload Preview &amp; Regenerate
              </h3>
              <button
                onClick={() => setTtsPopoverLineId(null)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 text-xs text-zinc-400">Original script line:</div>
            <div className="mt-1 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-sm text-zinc-200">
              {popoverLine.text}
            </div>

            <div className="mt-4 text-xs text-zinc-400">
              Transformed payload sent to ElevenLabs (<code>{activeModel}</code>):
            </div>
            <div className="mt-1 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3 text-sm leading-relaxed text-zinc-100">
              {tokenizeTtsPreview(
                transformLineForTts(popoverLine, {
                  useAudioTags: script.settings.performAudioTags,
                  modelId: activeModel,
                })
              ).map((tok, i) =>
                tok.isTag ? (
                  <span
                    key={i}
                    className="mx-0.5 inline-block rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-300"
                  >
                    {tok.text}
                  </span>
                ) : (
                  <span key={i}>{tok.text}</span>
                )
              )}
            </div>

            <label className="mt-4 block">
              <span className="mb-1 block text-xs text-zinc-400">
                Custom TTS override (optional — tweak or add tags):
              </span>
              <textarea
                value={
                  popoverLine.customTtsText ??
                  transformLineForTts(popoverLine, {
                    useAudioTags: script.settings.performAudioTags,
                    modelId: activeModel,
                  })
                }
                onChange={(e) =>
                  updateLine(popoverLine.id, { customTtsText: e.target.value })
                }
                rows={3}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs text-zinc-100 focus:border-indigo-400 focus:outline-none"
              />
            </label>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {KNOWN_AUDIO_TAGS.map((tag) => (
                <button
                  key={tag}
                  onClick={() => {
                    const current =
                      popoverLine.customTtsText ??
                      transformLineForTts(popoverLine, {
                        useAudioTags: script.settings.performAudioTags,
                        modelId: activeModel,
                      });
                    updateLine(popoverLine.id, {
                      customTtsText: `${tag} ${current}`.trim(),
                    });
                  }}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-amber-300 hover:bg-zinc-800"
                >
                  + {tag}
                </button>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() =>
                  updateLine(popoverLine.id, { customTtsText: undefined })
                }
                className="min-h-[44px] rounded-xl border border-zinc-700 px-3 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Reset to Auto
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => setTtsPopoverLineId(null)}
                  className="min-h-[48px] rounded-xl border border-zinc-700 px-4 text-sm text-zinc-300 hover:bg-zinc-800"
                >
                  Close
                </button>
                <button
                  onClick={() => handleRegenerateSingle(popoverLine)}
                  disabled={regeneratingLineId === popoverLine.id}
                  className="flex min-h-[48px] items-center gap-2 rounded-xl bg-indigo-500 px-5 text-sm font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                >
                  {regeneratingLineId === popoverLine.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Regenerate Line
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
