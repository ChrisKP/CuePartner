import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  clearAllTtsAudio,
  exportScriptsJson,
  getApiKey,
  importScriptsJson,
  setApiKey,
} from '../db/storage';
import {
  ELEVENLABS_MODELS,
  fetchElevenLabsVoices,
} from '../services/elevenLabs';
import type { AppSettings, ElevenLabsModel } from '../types/script';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onBack: () => void;
  onScriptsChanged: () => void;
  onRestoreDemos: () => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onBack,
  onScriptsChanged,
  onRestoreDemos,
}: SettingsViewProps) {
  const [apiKeyInput, setApiKeyInput] = useState(getApiKey());
  const [savedKeyFlash, setSavedKeyFlash] = useState(false);
  const [loadingVoices, setLoadingVoices] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSaveApiKey = () => {
    setApiKey(apiKeyInput);
    setSavedKeyFlash(true);
    setStatusMsg({ type: 'ok', text: 'API key saved locally in browser storage.' });
    window.setTimeout(() => setSavedKeyFlash(false), 1800);
  };

  const handleLoadVoices = async () => {
    const key = apiKeyInput.trim() || getApiKey();
    if (!key) {
      setStatusMsg({ type: 'err', text: 'Enter your ElevenLabs API key first.' });
      return;
    }
    setApiKey(key);
    setLoadingVoices(true);
    setStatusMsg(null);
    try {
      const voices = await fetchElevenLabsVoices(key);
      onSaveSettings({ ...settings, cachedVoices: voices });
      setStatusMsg({
        type: 'ok',
        text: `Loaded ${voices.length} voices from your ElevenLabs library.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load voices.',
      });
    } finally {
      setLoadingVoices(false);
    }
  };

  const handleExport = async () => {
    const json = await exportScriptsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cuepartner-scripts-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({ type: 'ok', text: 'Exported scripts to JSON.' });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = await importScriptsJson(text);
      onScriptsChanged();
      setStatusMsg({ type: 'ok', text: `Imported ${count} script(s).` });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Import failed.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleClearCache = async () => {
    if (!window.confirm('Clear all cached ElevenLabs MP3 audio blobs? Scripts and self-recordings stay intact.')) {
      return;
    }
    await clearAllTtsAudio();
    setStatusMsg({ type: 'ok', text: 'Cleared cached TTS audio.' });
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <button
            onClick={onBack}
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
            aria-label="Back to library"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-zinc-50">Settings</h1>
            <p className="text-xs text-zinc-400">
              ElevenLabs API, cue defaults, and offline backups
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-6">
        {statusMsg && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              statusMsg.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-red-500/30 bg-red-500/10 text-red-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {/* ElevenLabs API Section */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-semibold text-zinc-50">
              ElevenLabs API
            </h2>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Stored strictly in this browser&apos;s <code>localStorage</code> and
            never included in JSON exports.
          </p>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="sk_..."
              autoComplete="off"
              className="min-h-[48px] flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
            />
            <button
              onClick={handleSaveApiKey}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
            >
              {savedKeyFlash ? (
                <>
                  <Check className="h-4 w-4" />
                  Saved
                </>
              ) : (
                'Save Key'
              )}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={handleLoadVoices}
              disabled={loadingVoices}
              className="flex min-h-[48px] items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 text-sm font-semibold text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-60"
            >
              {loadingVoices ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Load My Voices
            </button>
            <span className="text-xs text-zinc-400">
              {settings.cachedVoices.length} voice(s) cached locally
            </span>
          </div>

          <label className="mt-5 block">
            <span className="mb-1.5 block text-xs font-medium text-zinc-400">
              Default ElevenLabs Model
            </span>
            <select
              value={settings.defaultModel}
              onChange={(e) =>
                onSaveSettings({
                  ...settings,
                  defaultModel: e.target.value as ElevenLabsModel,
                })
              }
              className="min-h-[48px] w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            >
              {ELEVENLABS_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.id}) — {m.description}
                </option>
              ))}
            </select>
          </label>
        </section>

        {/* Cue & Self-Tape Defaults */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <h2 className="text-base font-semibold text-zinc-50">
            Session Defaults
          </h2>

          <div className="mt-4 space-y-4">
            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-zinc-400">
                <span>Mic Speech Threshold</span>
                <span className="font-mono text-zinc-200">
                  {settings.speechThresholdDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-60}
                max={-15}
                step={1}
                value={settings.speechThresholdDb}
                onChange={(e) =>
                  onSaveSettings({
                    ...settings,
                    speechThresholdDb: Number(e.target.value),
                  })
                }
                className="w-full accent-emerald-400"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-zinc-400">
                <span>End-of-Line Silence Pause</span>
                <span className="font-mono text-zinc-200">
                  {(settings.endOfLinePauseMs / 1000).toFixed(1)}s
                </span>
              </div>
              <input
                type="range"
                min={600}
                max={3000}
                step={100}
                value={settings.endOfLinePauseMs}
                onChange={(e) =>
                  onSaveSettings({
                    ...settings,
                    endOfLinePauseMs: Number(e.target.value),
                  })
                }
                className="w-full accent-emerald-400"
              />
            </label>

            <label className="block">
              <div className="mb-1 flex justify-between text-xs text-zinc-400">
                <span>Auto-Timed Reading Speed</span>
                <span className="font-mono text-zinc-200">
                  {settings.targetWPM} WPM
                </span>
              </div>
              <input
                type="range"
                min={80}
                max={240}
                step={5}
                value={settings.targetWPM}
                onChange={(e) =>
                  onSaveSettings({
                    ...settings,
                    targetWPM: Number(e.target.value),
                  })
                }
                className="w-full accent-indigo-400"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-950/60 px-4 py-3">
              <div>
                <div className="text-sm font-medium text-zinc-200">
                  Whisper &ldquo;Line!&rdquo; prompt aloud
                </div>
                <div className="text-xs text-zinc-400">
                  Quietly speaks the first 3–4 words via Web Speech on prompt
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.whisperPromptOnLine}
                onChange={(e) =>
                  onSaveSettings({
                    ...settings,
                    whisperPromptOnLine: e.target.checked,
                  })
                }
                className="h-5 w-5 accent-amber-500"
              />
            </label>
          </div>
        </section>

        {/* Data & Backup */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
          <h2 className="text-base font-semibold text-zinc-50">
            Backup &amp; Storage
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button
              onClick={handleExport}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
            >
              <Download className="h-4 w-4" />
              Export Scripts (JSON)
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImport}
              className="hidden"
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
            >
              <Upload className="h-4 w-4" />
              Import Scripts (JSON)
            </button>
            <button
              onClick={onRestoreDemos}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
            >
              <RotateCcw className="h-4 w-4" />
              Restore Demo Scenes
            </button>
            <button
              onClick={handleClearCache}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-sm font-medium text-red-300 hover:bg-red-500/20"
            >
              <Trash2 className="h-4 w-4" />
              Clear TTS Audio Cache
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
