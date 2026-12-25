import {
  Clock,
  Hand,
  Loader2,
  Mic,
  Sun,
  Waves,
} from 'lucide-react';
import type { CueMode } from '../types/script';
import type { VadState } from '../hooks/useVoiceActivityDetector';

interface SessionToolbarProps {
  cueMode: CueMode;
  onChangeCueMode: (mode: CueMode) => void;
  endOfLinePauseMs: number;
  onChangePauseMs: (ms: number) => void;
  targetWPM: number;
  onChangeWPM: (wpm: number) => void;
  volumeLevel: number;
  thresholdPercent: number;
  vadState: VadState;
  isSpeechDetected: boolean;
  isCalibrating: boolean;
  onCalibrateNoise: () => void;
  micError: string | null;
  wakeLockActive: boolean;
}

export function SessionToolbar({
  cueMode,
  onChangeCueMode,
  endOfLinePauseMs,
  onChangePauseMs,
  targetWPM,
  onChangeWPM,
  volumeLevel,
  thresholdPercent,
  vadState,
  isSpeechDetected,
  isCalibrating,
  onCalibrateNoise,
  micError,
  wakeLockActive,
}: SessionToolbarProps) {
  return (
    <div className="border-b border-zinc-800/80 bg-zinc-950/90 px-3 py-2 sm:px-5">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
        {/* Cue Mode Selector */}
        <div className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 p-1">
          <button
            onClick={() => onChangeCueMode('vad')}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              cueMode === 'vad'
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            Mic VAD
          </button>
          <button
            onClick={() => onChangeCueMode('manual')}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              cueMode === 'manual'
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Hand className="h-3.5 w-3.5" />
            Clicker
          </button>
          <button
            onClick={() => onChangeCueMode('timed')}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              cueMode === 'timed'
                ? 'bg-indigo-500/20 text-indigo-300'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Timed
          </button>
        </div>

        {/* Mode-specific controls */}
        {cueMode === 'vad' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full transition ${
                  isSpeechDetected
                    ? 'animate-speech-pulse bg-emerald-400'
                    : vadState === 'silence_countdown'
                      ? 'bg-amber-400'
                      : vadState === 'listening'
                        ? 'bg-emerald-500/50'
                        : 'bg-zinc-600'
                }`}
              />
              <div className="relative h-2.5 w-24 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    isSpeechDetected ? 'bg-emerald-400' : 'bg-zinc-400'
                  }`}
                  style={{ width: `${volumeLevel}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-400"
                  style={{ left: `${thresholdPercent}%` }}
                  title="Speech threshold"
                />
              </div>
            </div>

            <button
              onClick={onCalibrateNoise}
              disabled={isCalibrating}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-60"
            >
              {isCalibrating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Waves className="h-3.5 w-3.5 text-emerald-400" />
              )}
              {isCalibrating ? 'Sampling...' : 'Calibrate Room Noise'}
            </button>

            <label className="flex items-center gap-2 text-xs text-zinc-400">
              <span>Pause {(endOfLinePauseMs / 1000).toFixed(1)}s</span>
              <input
                type="range"
                min={600}
                max={3000}
                step={100}
                value={endOfLinePauseMs}
                onChange={(e) => onChangePauseMs(Number(e.target.value))}
                className="w-20 accent-emerald-400"
              />
            </label>
          </div>
        )}

        {cueMode === 'timed' && (
          <label className="flex items-center gap-2 text-xs text-zinc-300">
            <span>Speed: {targetWPM} WPM</span>
            <input
              type="range"
              min={80}
              max={240}
              step={5}
              value={targetWPM}
              onChange={(e) => onChangeWPM(Number(e.target.value))}
              className="w-28 accent-indigo-400"
            />
          </label>
        )}

        {cueMode === 'manual' && (
          <div className="text-xs text-zinc-400">
            Space / Enter / ArrowRight / Tap cue to advance · ArrowLeft back
          </div>
        )}

        <div
          className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium ${
            wakeLockActive
              ? 'bg-emerald-500/10 text-emerald-300'
              : 'bg-zinc-900 text-zinc-500'
          }`}
          title="Screen Wake Lock status"
        >
          <Sun className="h-3 w-3" />
          <span>{wakeLockActive ? 'Awake' : 'Wake off'}</span>
        </div>
      </div>

      {micError && cueMode === 'vad' && (
        <div className="mx-auto mt-2 max-w-5xl rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
          Mic error: {micError}
        </div>
      )}
    </div>
  );
}
