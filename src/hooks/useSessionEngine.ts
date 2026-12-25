import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioPlayer, type PlaybackSource } from '../services/audioPlayer';
import type {
  AppSettings,
  CueMode,
  Script,
  ScriptLine,
} from '../types/script';
import { countSpokenWords } from '../utils/textMasking';
import { useVoiceActivityDetector } from './useVoiceActivityDetector';

interface UseSessionEngineOptions {
  script: Script;
  appSettings: AppSettings;
  cueMode: CueMode;
  endOfLinePauseMs: number;
  speechThresholdDb: number;
  targetWPM: number;
  beatBufferSec: number;
  loopRange?: { start: number; end: number } | null;
  enablePreRoll?: boolean;
  preRollSec?: 0 | 3 | 5;
  onLinePromptKey?: () => void;
}

export function useSessionEngine({
  script,
  appSettings,
  cueMode,
  endOfLinePauseMs,
  speechThresholdDb,
  targetWPM,
  beatBufferSec,
  loopRange = null,
  enablePreRoll = false,
  preRollSec = 3,
  onLinePromptKey,
}: UseSessionEngineOptions) {
  const myRoleIds = useMemo(
    () => new Set(script.characters.filter((c) => c.isMyRole).map((c) => c.id)),
    [script.characters]
  );

  const isPlayableLine = useCallback(
    (line: ScriptLine) => {
      if (line.type === 'heading') return false;
      if (line.type === 'direction') return script.settings.readStageDirections;
      return true;
    },
    [script.settings.readStageDirections]
  );

  const firstPlayableIndex = useMemo(() => {
    const idx = script.lines.findIndex(isPlayableLine);
    return idx >= 0 ? idx : 0;
  }, [script.lines, isPlayableLine]);

  const [currentIndex, setCurrentIndex] = useState(firstPlayableIndex);
  const [isRunning, setIsRunning] = useState(false);
  const [isReaderPlaying, setIsReaderPlaying] = useState(false);
  const [lastPlaybackSource, setLastPlaybackSource] = useState<PlaybackSource>('none');
  const [preRollRemaining, setPreRollRemaining] = useState<number>(0);
  const [sceneComplete, setSceneComplete] = useState(false);

  // Take tracker
  const [takeNumber, setTakeNumber] = useState(1);
  const [takeElapsedSec, setTakeElapsedSec] = useState(0);

  // Timed mode progress (0..1)
  const [timedProgress, setTimedProgress] = useState(0);

  const runTokenRef = useRef(0);
  const timedRafRef = useRef<number | null>(null);
  const takeTimerRef = useRef<number | null>(null);

  const currentLine = script.lines[currentIndex] ?? null;
  const isMyTurn = useMemo(() => {
    if (!currentLine || currentLine.type !== 'dialogue') return false;
    return currentLine.characterId ? myRoleIds.has(currentLine.characterId) : false;
  }, [currentLine, myRoleIds]);

  // Pre-decode cached audio buffers on mount / script change
  useEffect(() => {
    audioPlayer.predecodeScriptAudio(script);
    return () => {
      audioPlayer.stop();
    };
  }, [script]);

  // Take duration timer
  useEffect(() => {
    if (isRunning && preRollRemaining === 0 && !sceneComplete) {
      takeTimerRef.current = window.setInterval(() => {
        setTakeElapsedSec((s) => s + 1);
      }, 1000);
    }
    return () => {
      if (takeTimerRef.current !== null) {
        clearInterval(takeTimerRef.current);
        takeTimerRef.current = null;
      }
    };
  }, [isRunning, preRollRemaining, sceneComplete]);

  const findNextPlayable = useCallback(
    (fromIndex: number): number | null => {
      const maxEnd = loopRange
        ? Math.min(loopRange.end, script.lines.length - 1)
        : script.lines.length - 1;
      for (let i = fromIndex + 1; i <= maxEnd; i++) {
        if (isPlayableLine(script.lines[i])) return i;
      }
      if (loopRange) {
        const minStart = Math.max(0, loopRange.start);
        for (let i = minStart; i <= maxEnd; i++) {
          if (isPlayableLine(script.lines[i])) return i;
        }
      }
      return null;
    },
    [script.lines, isPlayableLine, loopRange]
  );

  const findPrevPlayable = useCallback(
    (fromIndex: number): number | null => {
      const minStart = loopRange ? Math.max(0, loopRange.start) : 0;
      for (let i = fromIndex - 1; i >= minStart; i--) {
        if (isPlayableLine(script.lines[i])) return i;
      }
      return null;
    },
    [script.lines, isPlayableLine, loopRange]
  );

  const advance = useCallback(() => {
    audioPlayer.stop();
    setIsReaderPlaying(false);
    setTimedProgress(0);
    const next = findNextPlayable(currentIndex);
    if (next === null) {
      setSceneComplete(true);
      setIsRunning(false);
    } else {
      setSceneComplete(false);
      setCurrentIndex(next);
    }
  }, [currentIndex, findNextPlayable]);

  const goBack = useCallback(() => {
    audioPlayer.stop();
    setIsReaderPlaying(false);
    setTimedProgress(0);
    setSceneComplete(false);
    const prev = findPrevPlayable(currentIndex);
    if (prev !== null) {
      setCurrentIndex(prev);
    }
  }, [currentIndex, findPrevPlayable]);

  const jumpToLine = useCallback(
    (index: number, autoStart = false) => {
      audioPlayer.stop();
      setIsReaderPlaying(false);
      setTimedProgress(0);
      setSceneComplete(false);
      const clamped = Math.max(0, Math.min(script.lines.length - 1, index));
      let target = clamped;
      if (!isPlayableLine(script.lines[target])) {
        const next = findNextPlayable(target);
        if (next !== null) target = next;
      }
      setCurrentIndex(target);
      if (autoStart) {
        audioPlayer.unlock();
        setIsRunning(true);
      }
    },
    [script.lines, isPlayableLine, findNextPlayable]
  );

  const startSession = useCallback(() => {
    audioPlayer.unlock();
    setSceneComplete(false);
    if (enablePreRoll && preRollSec > 0) {
      setPreRollRemaining(preRollSec);
      setIsRunning(true);
    } else {
      setPreRollRemaining(0);
      setIsRunning(true);
    }
  }, [enablePreRoll, preRollSec]);

  const pauseSession = useCallback(() => {
    runTokenRef.current++;
    audioPlayer.stop();
    setIsReaderPlaying(false);
    setPreRollRemaining(0);
    setTimedProgress(0);
    setIsRunning(false);
  }, []);

  const nextTake = useCallback(
    (autoStart = false) => {
      runTokenRef.current++;
      audioPlayer.stop();
      setIsReaderPlaying(false);
      setTimedProgress(0);
      setSceneComplete(false);
      setTakeNumber((n) => n + 1);
      setTakeElapsedSec(0);
      setCurrentIndex(firstPlayableIndex);
      if (autoStart) {
        audioPlayer.unlock();
        if (enablePreRoll && preRollSec > 0) {
          setPreRollRemaining(preRollSec);
        } else {
          setPreRollRemaining(0);
        }
        setIsRunning(true);
      } else {
        setPreRollRemaining(0);
        setIsRunning(false);
      }
    },
    [firstPlayableIndex, enablePreRoll, preRollSec]
  );

  // Pre-roll countdown effect
  useEffect(() => {
    if (!isRunning || preRollRemaining <= 0) return;
    const id = window.setTimeout(() => {
      setPreRollRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(id);
  }, [isRunning, preRollRemaining]);

  // Reader line playback & auto-advance
  useEffect(() => {
    if (!isRunning || preRollRemaining > 0 || sceneComplete || !currentLine) {
      return;
    }
    if (isMyTurn) return;

    const token = ++runTokenRef.current;
    setIsReaderPlaying(true);
    setTimedProgress(0);

    audioPlayer
      .playLine(script, currentLine, appSettings.defaultModel)
      .then((source) => {
        if (token !== runTokenRef.current) return;
        setLastPlaybackSource(source);
        setIsReaderPlaying(false);
        // Brief natural breath before moving to actor's cue
        window.setTimeout(() => {
          if (token !== runTokenRef.current) return;
          const next = findNextPlayable(currentIndex);
          if (next === null) {
            setSceneComplete(true);
            setIsRunning(false);
          } else {
            setCurrentIndex(next);
          }
        }, 180);
      })
      .catch(() => {
        if (token !== runTokenRef.current) return;
        setIsReaderPlaying(false);
      });

    return () => {
      runTokenRef.current++;
    };
  }, [
    isRunning,
    preRollRemaining,
    sceneComplete,
    currentIndex,
    currentLine,
    isMyTurn,
    script,
    appSettings.defaultModel,
    findNextPlayable,
  ]);

  // Auto-Timed pacing effect for My Role turns
  useEffect(() => {
    if (timedRafRef.current !== null) {
      cancelAnimationFrame(timedRafRef.current);
      timedRafRef.current = null;
    }
    if (!isRunning || preRollRemaining > 0 || sceneComplete || !isMyTurn || cueMode !== 'timed' || !currentLine) {
      setTimedProgress(0);
      return;
    }

    const words = countSpokenWords(currentLine.text);
    const totalMs = Math.max(
      1200,
      ((words / Math.max(60, targetWPM)) * 60 + beatBufferSec) * 1000
    );
    const start = performance.now();

    const step = () => {
      const elapsed = performance.now() - start;
      const pct = Math.min(1, elapsed / totalMs);
      setTimedProgress(pct);
      if (pct >= 1) {
        advance();
      } else {
        timedRafRef.current = requestAnimationFrame(step);
      }
    };

    timedRafRef.current = requestAnimationFrame(step);
    return () => {
      if (timedRafRef.current !== null) {
        cancelAnimationFrame(timedRafRef.current);
        timedRafRef.current = null;
      }
    };
  }, [
    isRunning,
    preRollRemaining,
    sceneComplete,
    isMyTurn,
    cueMode,
    currentLine,
    targetWPM,
    beatBufferSec,
    advance,
  ]);

  // Voice / Silence Detection (VAD)
  const vad = useVoiceActivityDetector({
    enabled: isRunning && cueMode === 'vad' && preRollRemaining === 0 && !sceneComplete,
    isMyTurn: isMyTurn && isRunning && preRollRemaining === 0 && !sceneComplete,
    isReaderPlaying,
    speechThresholdDb,
    endOfLinePauseMs,
    onCueComplete: advance,
  });

  // Keyboard / Bluetooth Clicker bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight' || e.code === 'PageDown') {
        e.preventDefault();
        if (!isRunning) {
          startSession();
        } else if (preRollRemaining === 0) {
          advance();
        }
      } else if (e.code === 'ArrowLeft' || e.code === 'Backspace') {
        e.preventDefault();
        goBack();
      } else if (e.code === 'KeyL' && onLinePromptKey) {
        e.preventDefault();
        onLinePromptKey();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isRunning, preRollRemaining, startSession, advance, goBack, onLinePromptKey]);

  return {
    currentIndex,
    currentLine,
    isMyTurn,
    isRunning,
    isReaderPlaying,
    lastPlaybackSource,
    preRollRemaining,
    sceneComplete,
    takeNumber,
    takeElapsedSec,
    timedProgress,
    myRoleIds,
    isPlayableLine,
    startSession,
    pauseSession,
    advance,
    goBack,
    jumpToLine,
    nextTake,
    vad,
  };
}
