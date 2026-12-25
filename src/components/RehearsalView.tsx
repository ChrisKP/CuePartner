import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Pause,
  Play,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { useSessionEngine } from '../hooks/useSessionEngine';
import { useWakeLock } from '../hooks/useWakeLock';
import { audioPlayer } from '../services/audioPlayer';
import type {
  AppSettings,
  CueMode,
  MyLineVisibility,
  Script,
} from '../types/script';
import {
  getLinePromptSnippet,
  splitInlineDirections,
  toFirstLetters,
} from '../utils/textMasking';
import { SessionToolbar } from './SessionToolbar';

interface RehearsalViewProps {
  script: Script;
  appSettings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onBack: () => void;
}

export function RehearsalView({
  script,
  appSettings,
  onUpdateSettings,
  onBack,
}: RehearsalViewProps) {
  const [cueMode, setCueMode] = useState<CueMode>(appSettings.defaultCueMode);
  const [endOfLinePauseMs, setEndOfLinePauseMs] = useState(
    appSettings.endOfLinePauseMs
  );
  const [speechThresholdDb, setSpeechThresholdDb] = useState(
    appSettings.speechThresholdDb
  );
  const [targetWPM, setTargetWPM] = useState(appSettings.targetWPM);
  const [visibility, setVisibility] = useState<MyLineVisibility>('full');
  const [peekedLineId, setPeekedLineId] = useState<string | null>(null);
  const [promptFlash, setPromptFlash] = useState<string | null>(null);
  const [loopSettingMode, setLoopSettingMode] = useState(false);
  const [loopRange, setLoopRange] = useState<{ start: number; end: number } | null>(
    null
  );

  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const promptTimerRef = useRef<number | null>(null);

  const triggerLinePromptRef = useRef<() => void>(() => {});

  const session = useSessionEngine({
    script,
    appSettings,
    cueMode,
    endOfLinePauseMs,
    speechThresholdDb,
    targetWPM,
    beatBufferSec: appSettings.beatBufferSec,
    loopRange,
    onLinePromptKey: () => triggerLinePromptRef.current(),
  });

  const wakeLockActive = useWakeLock(true);

  const triggerLinePrompt = useCallback(() => {
    const line = session.currentLine;
    if (!line || line.type !== 'dialogue') return;
    const snippet = getLinePromptSnippet(line.text, 4);
    if (!snippet) return;
    setPromptFlash(snippet);
    if (promptTimerRef.current !== null) clearTimeout(promptTimerRef.current);
    promptTimerRef.current = window.setTimeout(() => {
      setPromptFlash(null);
    }, 2800);
    if (appSettings.whisperPromptOnLine) {
      audioPlayer.playPromptWhisper(snippet, script.language);
    }
  }, [session.currentLine, appSettings.whisperPromptOnLine, script.language]);

  triggerLinePromptRef.current = triggerLinePrompt;

  // Keep active line centered
  useEffect(() => {
    const el = lineRefs.current.get(session.currentIndex);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [session.currentIndex]);

  const handleCalibrate = async () => {
    const nextDb = await session.vad.calibrateRoomNoise();
    if (nextDb !== null) {
      setSpeechThresholdDb(nextDb);
      onUpdateSettings({ ...appSettings, speechThresholdDb: nextDb });
    }
  };

  const handleLineTap = (idx: number) => {
    if (loopSettingMode) {
      if (!loopRange || loopRange.start !== loopRange.end) {
        setLoopRange({ start: idx, end: idx });
      } else {
        const start = Math.min(loopRange.start, idx);
        const end = Math.max(loopRange.start, idx);
        setLoopRange({ start, end });
        setLoopSettingMode(false);
        session.jumpToLine(start);
      }
      return;
    }
    session.jumpToLine(idx);
  };

  const renderStyledText = (text: string) => {
    return splitInlineDirections(text).map((part, i) =>
      part.isDirection ? (
        <span key={i} className="text-[0.88em] italic text-zinc-400">
          {part.text}
        </span>
      ) : (
        <span key={i}>{part.text}</span>
      )
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#09090b]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
              aria-label="Back to library"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-semibold text-zinc-50">
                {script.title}
              </h1>
              <p className="text-xs text-zinc-400">Rehearsal Mode</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* My Lines Visibility Toggle */}
            <div className="flex items-center rounded-xl border border-zinc-800 bg-zinc-900 p-1">
              {(
                [
                  { id: 'full', label: 'Full' },
                  { id: 'first-letters', label: '1st Ltr' },
                  { id: 'blurred', label: 'Blur' },
                  { id: 'hidden', label: 'Hidden' },
                ] as { id: MyLineVisibility; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setVisibility(opt.id)}
                  className={`min-h-[38px] rounded-lg px-2.5 text-xs font-semibold transition ${
                    visibility === opt.id
                      ? 'bg-amber-500 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => {
                if (loopRange && !loopSettingMode) {
                  setLoopRange(null);
                } else {
                  setLoopSettingMode((v) => !v);
                }
              }}
              className={`flex min-h-[48px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                loopRange || loopSettingMode
                  ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Repeat className="h-4 w-4" />
              {loopSettingMode
                ? 'Tap start/end'
                : loopRange
                  ? `Loop #${loopRange.start + 1}–${loopRange.end + 1}`
                  : 'Loop'}
            </button>
          </div>
        </div>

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
      </header>

      {/* Scrolling Script */}
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-3 px-4 pt-6 pb-36">
        {script.lines.map((line, idx) => {
          const isActive = idx === session.currentIndex;
          const isMyRole =
            line.type === 'dialogue' &&
            line.characterId &&
            session.myRoleIds.has(line.characterId);
          const inLoop =
            loopRange !== null && idx >= loopRange.start && idx <= loopRange.end;
          const isPeeked = peekedLineId === line.id;

          if (line.type === 'heading') {
            return (
              <div
                key={line.id}
                ref={(el) => {
                  if (el) lineRefs.current.set(idx, el);
                }}
                className="pt-4 pb-1 text-xs font-bold tracking-widest text-zinc-500 uppercase"
              >
                {line.text}
              </div>
            );
          }

          if (line.type === 'direction') {
            return (
              <div
                key={line.id}
                ref={(el) => {
                  if (el) lineRefs.current.set(idx, el);
                }}
                onClick={() => handleLineTap(idx)}
                className={`cursor-pointer rounded-xl px-4 py-2 text-sm italic transition ${
                  isActive
                    ? 'border border-zinc-700 bg-zinc-900 text-zinc-200'
                    : 'text-zinc-500 hover:bg-zinc-900/50'
                }`}
              >
                {line.text}
              </div>
            );
          }

          let displayedContent: React.ReactNode = renderStyledText(line.text);
          if (isMyRole && !isPeeked) {
            if (visibility === 'first-letters') {
              displayedContent = (
                <span className="font-mono tracking-wide text-amber-200/90">
                  {toFirstLetters(line.text)}
                </span>
              );
            } else if (visibility === 'blurred') {
              displayedContent = (
                <span className="select-none blur-sm transition hover:blur-none">
                  {line.text}
                </span>
              );
            } else if (visibility === 'hidden') {
              displayedContent = (
                <span className="text-sm italic text-amber-500/60">
                  [Tap or hold to peek — press L for Line!]
                </span>
              );
            }
          }

          const showProgress =
            isActive &&
            isMyRole &&
            ((cueMode === 'vad' && session.vad.silenceProgress > 0) ||
              (cueMode === 'timed' && session.timedProgress > 0));
          const progressVal =
            cueMode === 'vad'
              ? session.vad.silenceProgress
              : session.timedProgress;

          return (
            <div
              key={line.id}
              ref={(el) => {
                if (el) lineRefs.current.set(idx, el);
              }}
              onClick={() => handleLineTap(idx)}
              onPointerDown={() => {
                if (isMyRole && (visibility === 'blurred' || visibility === 'hidden')) {
                  setPeekedLineId(line.id);
                }
              }}
              onPointerUp={() => setPeekedLineId(null)}
              onPointerLeave={() => setPeekedLineId(null)}
              className={`relative cursor-pointer overflow-hidden rounded-2xl border p-4 transition-all ${
                isActive
                  ? isMyRole
                    ? session.vad.isSpeechDetected
                      ? 'animate-speech-pulse scale-[1.01] border-emerald-400/70 bg-amber-500/15 shadow-lg'
                      : 'scale-[1.01] border-amber-500/70 bg-amber-500/12 shadow-lg'
                    : 'scale-[1.01] border-indigo-400/70 bg-indigo-500/15 shadow-lg'
                  : inLoop
                    ? 'border-indigo-500/30 bg-zinc-900/70'
                    : 'border-zinc-800/70 bg-zinc-900/40 opacity-70 hover:opacity-100'
              }`}
            >
              <div className="mb-1 flex items-center justify-between text-xs font-bold tracking-wider uppercase">
                <div>
                  <span
                    className={isMyRole ? 'text-amber-400' : 'text-indigo-300'}
                  >
                    {line.characterId}
                  </span>
                  {line.characterCue && (
                    <span className="ml-1.5 font-normal text-zinc-400">
                      {line.characterCue}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] font-normal text-zinc-500">
                  #{idx + 1}
                </span>
              </div>
              <p className="text-lg leading-relaxed text-zinc-100">
                {displayedContent}
              </p>

              {showProgress && (
                <div className="absolute right-0 bottom-0 left-0 h-1 bg-zinc-800">
                  <div
                    className={`h-full transition-all duration-75 ${
                      cueMode === 'vad' ? 'bg-emerald-400' : 'bg-indigo-400'
                    }`}
                    style={{ width: `${progressVal * 100}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </main>

      {/* "Line!" Prompt Toast */}
      {promptFlash && (
        <div className="animate-prompt-flash pointer-events-none fixed bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-2xl border border-amber-500/50 bg-zinc-950/95 px-6 py-3 text-center shadow-2xl">
          <div className="text-[10px] font-bold tracking-widest text-amber-400 uppercase">
            Line!
          </div>
          <div className="mt-0.5 text-lg font-semibold text-zinc-50">
            {promptFlash}
          </div>
        </div>
      )}

      {/* Bottom Transport Controls */}
      <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-zinc-800/80 bg-[#09090b]/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
          <button
            onClick={session.goBack}
            className="flex min-h-[52px] min-w-[52px] items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-zinc-200 hover:bg-zinc-800"
            aria-label="Previous cue"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          <button
            onClick={() => session.jumpToLine(0, false)}
            className="flex min-h-[52px] min-w-[52px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            aria-label="Restart scene"
          >
            <RotateCcw className="h-5 w-5" />
          </button>

          <button
            onClick={
              session.isRunning ? session.pauseSession : session.startSession
            }
            className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 text-base font-semibold text-zinc-950 transition hover:bg-amber-400"
          >
            {session.isRunning ? (
              <>
                <Pause className="h-5 w-5 fill-current" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-current" />
                {session.sceneComplete ? 'Run Again' : 'Start Rehearsal'}
              </>
            )}
          </button>

          <button
            onClick={triggerLinePrompt}
            className="flex min-h-[52px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 text-sm font-semibold text-amber-300 hover:bg-amber-500/25"
            title="Prompt first 3-4 words (L)"
          >
            <HelpCircle className="h-5 w-5" />
            <span className="hidden sm:inline">Line!</span>
          </button>

          <button
            onClick={session.advance}
            className="flex min-h-[52px] min-w-[52px] items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-zinc-200 hover:bg-zinc-800"
            aria-label="Next cue"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      </div>
    </div>
  );
}
