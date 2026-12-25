import { useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Eye,
  List,
  Pause,
  Play,
  SkipForward,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useSessionEngine } from '../hooks/useSessionEngine';
import { useWakeLock } from '../hooks/useWakeLock';
import type { AppSettings, CueMode, Script } from '../types/script';
import { splitInlineDirections } from '../utils/textMasking';
import { SessionToolbar } from './SessionToolbar';

interface SelfTapeViewProps {
  script: Script;
  appSettings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onBack: () => void;
}

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, '0');
  const s = (totalSec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function SelfTapeView({
  script,
  appSettings,
  onUpdateSettings,
  onBack,
}: SelfTapeViewProps) {
  const [cueMode, setCueMode] = useState<CueMode>(appSettings.defaultCueMode);
  const [endOfLinePauseMs, setEndOfLinePauseMs] = useState(
    appSettings.endOfLinePauseMs
  );
  const [speechThresholdDb, setSpeechThresholdDb] = useState(
    appSettings.speechThresholdDb
  );
  const [targetWPM, setTargetWPM] = useState(appSettings.targetWPM);
  const [eyelineMode, setEyelineMode] = useState(appSettings.eyelineMode);
  const [preRollSec, setPreRollSec] = useState<0 | 3 | 5>(appSettings.preRollSec);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showControlsBar, setShowControlsBar] = useState(false);

  const session = useSessionEngine({
    script,
    appSettings,
    cueMode,
    endOfLinePauseMs,
    speechThresholdDb,
    targetWPM,
    beatBufferSec: appSettings.beatBufferSec,
    enablePreRoll: true,
    preRollSec,
  });

  const wakeLockActive = useWakeLock(true);

  const handleCalibrate = async () => {
    const nextDb = await session.vad.calibrateRoomNoise();
    if (nextDb !== null) {
      setSpeechThresholdDb(nextDb);
      onUpdateSettings({ ...appSettings, speechThresholdDb: nextDb });
    }
  };

  const activeLine = session.currentLine;
  const nextLine = script.lines[session.currentIndex + 1] ?? null;

  const progressVal =
    cueMode === 'vad' ? session.vad.silenceProgress : session.timedProgress;

  return (
    <div className="relative flex min-h-screen flex-col bg-[#09090b] text-zinc-100 select-none">
      {/* Compact Studio Top HUD */}
      <header className="z-20 flex items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:bg-zinc-900"
            aria-label="Exit Self-Tape"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {/* Take Tracker Corner HUD */}
          <div className="flex min-h-[48px] items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/90 px-3.5">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  session.isRunning && session.preRollRemaining === 0
                    ? 'animate-speech-pulse bg-red-500'
                    : 'bg-zinc-600'
                }`}
              />
              <span className="text-xs font-bold tracking-wider text-zinc-200 uppercase">
                Take {session.takeNumber}
              </span>
            </div>
            <span className="font-mono text-sm font-medium text-zinc-400">
              {formatDuration(session.takeElapsedSec)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              const next = !eyelineMode;
              setEyelineMode(next);
              onUpdateSettings({ ...appSettings, eyelineMode: next });
            }}
            className={`flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
              eyelineMode
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400'
            }`}
            title="Keep active cue in top 35% near camera lens"
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">Eyeline</span>
          </button>

          <button
            onClick={() => setShowControlsBar((v) => !v)}
            className={`flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border transition ${
              showControlsBar
                ? 'border-zinc-600 bg-zinc-800 text-zinc-100'
                : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
            }`}
            aria-label="Toggle cue controls"
          >
            <SlidersHorizontal className="h-5 w-5" />
          </button>

          <button
            onClick={() => setDrawerOpen(true)}
            className="flex min-h-[48px] items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-950 px-3 text-xs font-semibold text-zinc-300 hover:bg-zinc-900"
          >
            <List className="h-4 w-4" />
            <span className="hidden sm:inline">Jump</span>
          </button>
        </div>
      </header>

      {/* Collapsible Controls Toolbar */}
      {showControlsBar && (
        <div className="z-20 border-t border-zinc-800/80">
          <SessionToolbar
            cueMode={cueMode}
            onChangeCueMode={(m) => {
              setCueMode(m);
              onUpdateSettings({ ...appSettings, defaultCueMode: m });
            }}
            endOfLinePauseMs={endOfLinePauseMs}
            onChangePauseMs={setEndOfLinePauseMs}
            targetWPM={targetWPM}
            onChangeWPM={setTargetWPM}
            volumeLevel={session.vad.volumeLevel}
            thresholdPercent={session.vad.thresholdPercent}
            vadState={session.vad.vadState}
            isSpeechDetected={session.vad.isSpeechDetected}
            isCalibrating={session.vad.isCalibrating}
            onCalibrateNoise={handleCalibrate}
            micError={session.vad.micError}
            wakeLockActive={wakeLockActive}
          />
          <div className="flex items-center justify-center gap-2 border-b border-zinc-800/80 bg-zinc-950 px-4 py-2 text-xs text-zinc-400">
            <span>Pre-Roll Countdown:</span>
            {([0, 3, 5] as const).map((sec) => (
              <button
                key={sec}
                onClick={() => {
                  setPreRollSec(sec);
                  onUpdateSettings({ ...appSettings, preRollSec: sec });
                }}
                className={`min-h-[36px] rounded-lg px-3 font-semibold ${
                  preRollSec === sec
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Cue Area — Top 35% when Eyeline Mode is ON */}
      <main
        onClick={() => {
          if (session.isRunning && session.preRollRemaining === 0 && cueMode === 'manual') {
            session.advance();
          }
        }}
        className={`flex flex-1 flex-col items-center px-4 sm:px-8 ${
          eyelineMode ? 'justify-start pt-4 sm:pt-8' : 'justify-center'
        }`}
      >
        {activeLine ? (
          <div
            className={`relative w-full max-w-3xl overflow-hidden rounded-3xl border p-6 transition-all sm:p-8 ${
              session.isMyTurn
                ? session.vad.isSpeechDetected
                  ? 'animate-speech-pulse border-emerald-400/70 bg-zinc-950'
                  : 'border-amber-500/60 bg-zinc-950'
                : 'border-indigo-500/50 bg-zinc-950'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold tracking-widest uppercase">
              <span
                className={
                  session.isMyTurn ? 'text-amber-400' : 'text-indigo-300'
                }
              >
                {activeLine.characterId ?? activeLine.type}
                {activeLine.characterCue ? ` ${activeLine.characterCue}` : ''}
                {session.isMyTurn ? ' · YOUR LINE' : ' · READER'}
              </span>
              <span className="font-mono text-zinc-500">
                {session.currentIndex + 1}/{script.lines.length}
              </span>
            </div>

            <p className="mt-4 text-2xl leading-snug font-medium text-zinc-50 sm:text-4xl">
              {splitInlineDirections(activeLine.text).map((part, i) =>
                part.isDirection ? (
                  <span key={i} className="text-[0.72em] italic text-zinc-500">
                    {part.text}
                  </span>
                ) : (
                  <span key={i}>{part.text}</span>
                )
              )}
            </p>

            {session.isMyTurn && progressVal > 0 && (
              <div className="absolute right-0 bottom-0 left-0 h-1.5 bg-zinc-900">
                <div
                  className={`h-full transition-all duration-75 ${
                    cueMode === 'vad' ? 'bg-emerald-400' : 'bg-indigo-400'
                  }`}
                  style={{ width: `${progressVal * 100}%` }}
                />
              </div>
            )}
          </div>
        ) : null}

        {nextLine && !eyelineMode && (
          <div className="mt-4 w-full max-w-3xl px-4 text-center text-sm text-zinc-600">
            Next: {nextLine.characterId ? `${nextLine.characterId}: ` : ''}
            {nextLine.text.slice(0, 72)}
            {nextLine.text.length > 72 ? '...' : ''}
          </div>
        )}
      </main>

      {/* Pre-Roll Countdown Overlay */}
      {session.preRollRemaining > 0 && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#09090b]/92 backdrop-blur-sm">
          <div className="text-xs font-bold tracking-widest text-amber-400 uppercase">
            Take {session.takeNumber} · Rolling in
          </div>
          <div className="mt-2 text-8xl font-bold text-zinc-50 tabular-nums sm:text-9xl">
            {session.preRollRemaining}
          </div>
        </div>
      )}

      {/* Bottom Minimal Controls */}
      <footer className="z-20 flex items-center justify-center gap-3 px-4 py-5">
        <button
          onClick={
            session.isRunning ? session.pauseSession : session.startSession
          }
          className="flex min-h-[56px] items-center gap-2 rounded-2xl bg-amber-500 px-8 text-base font-semibold text-zinc-950 transition hover:bg-amber-400"
        >
          {session.isRunning ? (
            <>
              <Pause className="h-5 w-5 fill-current" />
              Pause
            </>
          ) : (
            <>
              <Play className="h-5 w-5 fill-current" />
              {session.sceneComplete ? 'Start Again' : 'Start Take'}
            </>
          )}
        </button>

        {session.isRunning && session.preRollRemaining === 0 && (
          <button
            onClick={session.advance}
            className="flex min-h-[56px] items-center gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-900 px-5 text-sm font-semibold text-zinc-100 hover:bg-zinc-800"
          >
            Next Cue
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        <button
          onClick={() => session.nextTake(false)}
          className="flex min-h-[56px] items-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-950 px-5 text-sm font-semibold text-zinc-200 hover:bg-zinc-900"
        >
          <SkipForward className="h-4 w-4 text-amber-400" />
          Next Take
        </button>
      </footer>

      {/* Collapsible Jump-to-Line Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
          <div className="flex h-full w-full max-w-md flex-col border-l border-zinc-800 bg-[#121215]">
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
              <h2 className="text-base font-semibold text-zinc-50">
                Jump to Line (Pickup Take)
              </h2>
              <button
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {script.lines.map((line, idx) => {
                const isMy =
                  line.type === 'dialogue' &&
                  line.characterId &&
                  session.myRoleIds.has(line.characterId);
                return (
                  <button
                    key={line.id}
                    onClick={() => {
                      session.jumpToLine(idx, false);
                      setDrawerOpen(false);
                    }}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      idx === session.currentIndex
                        ? 'border-amber-500 bg-amber-500/15'
                        : 'border-zinc-800 bg-zinc-900/60 hover:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase">
                      <span
                        className={
                          isMy
                            ? 'text-amber-400'
                            : line.type === 'dialogue'
                              ? 'text-indigo-300'
                              : 'text-zinc-500'
                        }
                      >
                        {line.characterId ?? line.type}
                      </span>
                      <span className="font-mono text-zinc-500">#{idx + 1}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-300">
                      {line.text}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
