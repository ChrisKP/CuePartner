import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Mic,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import {
  deleteRecordedAudio,
  getRecordedAudio,
  getRecordedLineIdsForScript,
  putRecordedAudio,
} from '../db/storage';
import { audioPlayer } from '../services/audioPlayer';
import type { Script } from '../types/script';

interface RecordReaderViewProps {
  script: Script;
  onBack: () => void;
}

export function RecordReaderView({ script, onBack }: RecordReaderViewProps) {
  const myRoleIds = useMemo(
    () => new Set(script.characters.filter((c) => c.isMyRole).map((c) => c.id)),
    [script.characters]
  );

  const readerEntries = useMemo(() => {
    const entries: {
      lineIndex: number;
      line: Script['lines'][number];
      prevLine: Script['lines'][number] | null;
    }[] = [];
    for (let i = 0; i < script.lines.length; i++) {
      const line = script.lines[i];
      if (line.type === 'dialogue' && line.characterId && !myRoleIds.has(line.characterId)) {
        entries.push({
          lineIndex: i,
          line,
          prevLine: i > 0 ? script.lines[i - 1] : null,
        });
      }
    }
    return entries;
  }, [script.lines, myRoleIds]);

  const [stepIndex, setStepIndex] = useState(0);
  const [recordedIds, setRecordedIds] = useState<Set<string>>(new Set());
  const [isRecording, setIsRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const startTimeRef = useRef<number>(0);

  const current = readerEntries[stepIndex] ?? null;

  useEffect(() => {
    getRecordedLineIdsForScript(script.id).then(setRecordedIds);
    return () => {
      audioPlayer.stop();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [script.id]);

  const startRecording = async () => {
    if (!current || isRecording) return;
    setError(null);
    audioPlayer.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      startTimeRef.current = performance.now();

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const finalType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        const durationSec = (performance.now() - startTimeRef.current) / 1000;
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (blob.size > 0) {
          await putRecordedAudio(
            script.id,
            current.line.id,
            blob,
            finalType,
            durationSec
          );
          audioPlayer.invalidateCacheForScript(script.id);
          setRecordedIds((prev) => new Set(prev).add(current.line.id));
        }
        setIsRecording(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Microphone access failed.'
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handlePreview = async () => {
    if (!current) return;
    const rec = await getRecordedAudio(script.id, current.line.id);
    if (rec) {
      await audioPlayer.playBlob(rec.blob, `rec:${rec.key}:${rec.createdAt}`);
    }
  };

  const handleDelete = async () => {
    if (!current) return;
    await deleteRecordedAudio(script.id, current.line.id);
    audioPlayer.invalidateCacheForScript(script.id);
    setRecordedIds((prev) => {
      const next = new Set(prev);
      next.delete(current.line.id);
      return next;
    });
  };

  const hasRecording = current ? recordedIds.has(current.line.id) : false;

  return (
    <div className="flex min-h-screen flex-col bg-[#09090b] text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-[#09090b]/95 px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
              aria-label="Back"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-semibold text-zinc-50">
                Record Reader Lines
              </h1>
              <p className="text-xs text-zinc-400">
                {script.title} · {recordedIds.size}/{readerEntries.length} recorded
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-between px-4 py-6">
        {!current ? (
          <div className="py-20 text-center text-sm text-zinc-400">
            No reader lines found. Assign your role in Edit &amp; Audio first.
          </div>
        ) : (
          <>
            <div className="space-y-4">
              {/* Progress */}
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>
                  Reader line {stepIndex + 1} of {readerEntries.length}
                </span>
                {hasRecording && (
                  <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                    Recorded
                  </span>
                )}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className="h-full bg-indigo-500 transition-all"
                  style={{
                    width: `${((stepIndex + 1) / readerEntries.length) * 100}%`,
                  }}
                />
              </div>

              {/* Context line */}
              {current.prevLine && (
                <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4 text-sm text-zinc-400">
                  <div className="mb-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                    Previous ({current.prevLine.characterId ?? current.prevLine.type})
                  </div>
                  <p>{current.prevLine.text}</p>
                </div>
              )}

              {/* Active reader line to record */}
              <div className="rounded-2xl border border-indigo-500/40 bg-indigo-500/10 p-6">
                <div className="text-xs font-bold tracking-wider text-indigo-300 uppercase">
                  {current.line.characterId}
                  {current.line.characterCue && (
                    <span className="ml-2 font-normal text-indigo-200/70">
                      {current.line.characterCue}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-xl leading-relaxed font-medium text-zinc-50 sm:text-2xl">
                  {current.line.text}
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
                  {error}
                </div>
              )}
            </div>

            {/* Big Record Controls */}
            <div className="mt-8 flex flex-col items-center gap-5">
              <button
                onClick={isRecording ? stopRecording : startRecording}
                className={`flex h-28 w-28 flex-col items-center justify-center rounded-full text-sm font-semibold shadow-xl transition active:scale-95 ${
                  isRecording
                    ? 'animate-speech-pulse bg-red-500 text-white'
                    : 'bg-indigo-500 text-white hover:bg-indigo-400'
                }`}
              >
                {isRecording ? (
                  <>
                    <Square className="mb-1 h-8 w-8 fill-current" />
                    Stop
                  </>
                ) : (
                  <>
                    <Mic className="mb-1 h-8 w-8" />
                    {hasRecording ? 'Re-record' : 'Record'}
                  </>
                )}
              </button>

              {hasRecording && !isRecording && (
                <div className="flex items-center gap-3">
                  <button
                    onClick={handlePreview}
                    className="flex min-h-[48px] items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-5 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <Play className="h-4 w-4" />
                    Play Preview
                  </button>
                  <button
                    onClick={handleDelete}
                    className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-400 hover:bg-red-500/10 hover:text-red-400"
                    aria-label="Delete recording"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}

              <div className="flex w-full items-center justify-between gap-3 pt-2">
                <button
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  disabled={stepIndex === 0 || isRecording}
                  className="flex min-h-[48px] items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-4 text-sm font-medium text-zinc-200 disabled:opacity-35"
                >
                  <ChevronLeft className="h-5 w-5" />
                  Previous
                </button>
                <button
                  onClick={() =>
                    setStepIndex((i) =>
                      Math.min(readerEntries.length - 1, i + 1)
                    )
                  }
                  disabled={stepIndex >= readerEntries.length - 1 || isRecording}
                  className="flex min-h-[48px] items-center gap-1 rounded-xl bg-zinc-800 px-5 text-sm font-semibold text-zinc-100 hover:bg-zinc-700 disabled:opacity-35"
                >
                  Next Line
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
