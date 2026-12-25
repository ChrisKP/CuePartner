import { useCallback, useEffect, useRef, useState } from 'react';

export type VadState =
  | 'idle'
  | 'suspended'
  | 'listening'
  | 'speaking'
  | 'silence_countdown';

interface UseVadOptions {
  enabled: boolean;
  isMyTurn: boolean;
  isReaderPlaying: boolean;
  speechThresholdDb: number;
  endOfLinePauseMs: number;
  onCueComplete: () => void;
}

const MIN_SPEECH_TRIGGER_MS = 150;
const POST_PLAYBACK_COOLDOWN_MS = 250;

function computeRmsDb(data: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    sum += v * v;
  }
  const rms = Math.sqrt(sum / Math.max(1, data.length));
  if (rms < 1e-6) return -100;
  return Math.max(-100, 20 * Math.log10(rms));
}

export function useVoiceActivityDetector({
  enabled,
  isMyTurn,
  isReaderPlaying,
  speechThresholdDb,
  endOfLinePauseMs,
  onCueComplete,
}: UseVadOptions) {
  const [vadState, setVadState] = useState<VadState>('idle');
  const [volumeDb, setVolumeDb] = useState(-90);
  const [silenceProgress, setSilenceProgress] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [isCalibrating, setIsCalibrating] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const rafRef = useRef<number | null>(null);

  // Refs for state machine inside rAF loop
  const internalStateRef = useRef<VadState>('idle');
  const speechStartRef = useRef<number | null>(null);
  const silenceStartRef = useRef<number | null>(null);
  const cooldownUntilRef = useRef<number>(0);
  const prevReaderPlayingRef = useRef<boolean>(false);

  const latestRef = useRef({
    isMyTurn,
    isReaderPlaying,
    speechThresholdDb,
    endOfLinePauseMs,
    onCueComplete,
  });
  latestRef.current = {
    isMyTurn,
    isReaderPlaying,
    speechThresholdDb,
    endOfLinePauseMs,
    onCueComplete,
  };

  // Trigger 250ms cooldown when reader finishes speaking
  useEffect(() => {
    if (prevReaderPlayingRef.current && !isReaderPlaying) {
      cooldownUntilRef.current = performance.now() + POST_PLAYBACK_COOLDOWN_MS;
    }
    prevReaderPlayingRef.current = isReaderPlaying;
  }, [isReaderPlaying]);

  // Reset state machine when turn changes
  useEffect(() => {
    speechStartRef.current = null;
    silenceStartRef.current = null;
    setSilenceProgress(0);
  }, [isMyTurn]);

  const stopStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    bufferRef.current = null;
    internalStateRef.current = 'idle';
    setVadState('idle');
    setVolumeDb(-90);
    setSilenceProgress(0);
  }, []);

  useEffect(() => {
    if (!enabled) {
      stopStream();
      setMicError(null);
      return;
    }

    let cancelled = false;

    const startMic = async () => {
      try {
        setMicError(null);
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.25;
        source.connect(analyser);
        analyserRef.current = analyser;
        bufferRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));

        const setStateSafe = (next: VadState) => {
          if (internalStateRef.current !== next) {
            internalStateRef.current = next;
            setVadState(next);
          }
        };

        const tick = () => {
          if (cancelled || !analyserRef.current || !bufferRef.current) return;
          analyserRef.current.getFloatTimeDomainData(bufferRef.current);
          const db = computeRmsDb(bufferRef.current);
          setVolumeDb(db);

          const now = performance.now();
          const {
            isMyTurn: myTurn,
            isReaderPlaying: readerPlaying,
            speechThresholdDb: threshold,
            endOfLinePauseMs: pauseMs,
            onCueComplete: complete,
          } = latestRef.current;

          if (readerPlaying || now < cooldownUntilRef.current || !myTurn) {
            speechStartRef.current = null;
            silenceStartRef.current = null;
            setSilenceProgress(0);
            setStateSafe('suspended');
            rafRef.current = requestAnimationFrame(tick);
            return;
          }

          const above = db >= threshold;
          const state = internalStateRef.current;

          if (state === 'idle' || state === 'suspended') {
            setStateSafe('listening');
          } else if (state === 'listening') {
            if (above) {
              if (speechStartRef.current === null) {
                speechStartRef.current = now;
              } else if (now - speechStartRef.current >= MIN_SPEECH_TRIGGER_MS) {
                silenceStartRef.current = null;
                setSilenceProgress(0);
                setStateSafe('speaking');
              }
            } else {
              speechStartRef.current = null;
            }
          } else if (state === 'speaking') {
            if (!above) {
              silenceStartRef.current = now;
              setStateSafe('silence_countdown');
            }
          } else if (state === 'silence_countdown') {
            if (above) {
              silenceStartRef.current = null;
              setSilenceProgress(0);
              setStateSafe('speaking');
            } else {
              const elapsed = now - (silenceStartRef.current ?? now);
              const progress = Math.min(1, elapsed / Math.max(200, pauseMs));
              setSilenceProgress(progress);
              if (elapsed >= pauseMs) {
                speechStartRef.current = null;
                silenceStartRef.current = null;
                setSilenceProgress(0);
                setStateSafe('suspended');
                complete();
              }
            }
          }

          rafRef.current = requestAnimationFrame(tick);
        };

        rafRef.current = requestAnimationFrame(tick);
      } catch (err) {
        setMicError(
          err instanceof Error
            ? err.message
            : 'Microphone access denied. Use Clicker or Timed mode.'
        );
        stopStream();
      }
    };

    startMic();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [enabled, stopStream]);

  const calibrateRoomNoise = useCallback(async (): Promise<number | null> => {
    setIsCalibrating(true);
    try {
      let analyser = analyserRef.current;
      let buf = bufferRef.current;
      let tempStream: MediaStream | null = null;
      let tempCtx: AudioContext | null = null;

      if (!analyser || !buf) {
        tempStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        tempCtx = new AudioCtx();
        const src = tempCtx.createMediaStreamSource(tempStream);
        analyser = tempCtx.createAnalyser();
        analyser.fftSize = 1024;
        src.connect(analyser);
        buf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      }

      const samples: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 1500) {
        analyser.getFloatTimeDomainData(buf);
        const db = computeRmsDb(buf);
        if (db > -95) samples.push(db);
        await new Promise((r) => setTimeout(r, 50));
      }

      if (tempStream) tempStream.getTracks().forEach((t) => t.stop());
      if (tempCtx) tempCtx.close().catch(() => {});

      if (samples.length === 0) return -38;
      samples.sort((a, b) => a - b);
      // Use 85th percentile of ambient floor + 12 dB margin
      const floor = samples[Math.floor(samples.length * 0.85)];
      const recommended = Math.round(Math.min(-16, Math.max(-55, floor + 12)));
      return recommended;
    } catch (err) {
      setMicError(
        err instanceof Error ? err.message : 'Unable to access microphone.'
      );
      return null;
    } finally {
      setIsCalibrating(false);
    }
  }, []);

  // Normalized 0..100 volume level for UI meter (-70dB .. -5dB)
  const volumeLevel = Math.max(
    0,
    Math.min(100, Math.round(((volumeDb + 70) / 65) * 100))
  );
  const thresholdPercent = Math.max(
    0,
    Math.min(100, Math.round(((speechThresholdDb + 70) / 65) * 100))
  );

  return {
    vadState,
    volumeDb,
    volumeLevel,
    thresholdPercent,
    silenceProgress,
    micError,
    isCalibrating,
    isSpeechDetected: vadState === 'speaking',
    calibrateRoomNoise,
  };
}
