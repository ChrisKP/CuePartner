import {
  BookOpen,
  Edit3,
  Mic,
  Plus,
  Settings,
  Trash2,
  Video,
  Volume2,
} from 'lucide-react';
import type { Script } from '../types/script';

interface LibraryViewProps {
  scripts: Script[];
  onOpenImport: () => void;
  onOpenSettings: () => void;
  onOpenEditor: (script: Script) => void;
  onOpenRecord: (script: Script) => void;
  onStartRehearsal: (script: Script) => void;
  onStartSelfTape: (script: Script) => void;
  onDeleteScript: (script: Script) => void;
}

export function LibraryView({
  scripts,
  onOpenImport,
  onOpenSettings,
  onOpenEditor,
  onOpenRecord,
  onStartRehearsal,
  onStartSelfTape,
  onDeleteScript,
}: LibraryViewProps) {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-zinc-50">
                CuePartner
              </h1>
              <p className="text-xs text-zinc-400">
                Offline-first self-tape &amp; rehearsal studio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenSettings}
              className="flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
              aria-label="Settings"
            >
              <Settings className="h-5 w-5" />
              <span className="hidden sm:inline">Settings</span>
            </button>
            <button
              onClick={onOpenImport}
              className="flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              <Plus className="h-5 w-5" />
              <span>Import Script</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        {scripts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 px-6 py-20 text-center">
            <BookOpen className="mb-4 h-10 w-10 text-zinc-500" />
            <h2 className="text-lg font-semibold text-zinc-200">
              No scripts yet
            </h2>
            <p className="mt-1 max-w-md text-sm text-zinc-400">
              Import casting sides as text, <code>.txt</code>,{' '}
              <code>.fountain</code>, or <code>.pdf</code> to start rehearsing
              or recording self-tapes.
            </p>
            <button
              onClick={onOpenImport}
              className="mt-6 flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
            >
              <Plus className="h-5 w-5" />
              Import First Script
            </button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {scripts.map((script) => {
              const dialogueCount = script.lines.filter(
                (l) => l.type === 'dialogue'
              ).length;
              const myRoles = script.characters
                .filter((c) => c.isMyRole)
                .map((c) => c.name);
              const readerRoles = script.characters
                .filter((c) => !c.isMyRole)
                .map((c) => c.name);

              return (
                <article
                  key={script.id}
                  className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 transition hover:border-zinc-700"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-lg font-semibold text-zinc-50">
                          {script.title}
                        </h2>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 font-medium text-zinc-300">
                            {script.language}
                          </span>
                          <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-zinc-400">
                            {dialogueCount} lines
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-indigo-300">
                            <Volume2 className="h-3 w-3" />
                            {script.settings.readerEngine === 'elevenlabs'
                              ? 'ElevenLabs'
                              : 'Web Speech'}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete "${script.title}" and all its cached audio?`
                            )
                          ) {
                            onDeleteScript(script);
                          }
                        }}
                        className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
                        aria-label={`Delete ${script.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-4 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-16 shrink-0 text-zinc-500">
                          My Role:
                        </span>
                        <span className="truncate font-semibold text-amber-400">
                          {myRoles.length > 0 ? myRoles.join(', ') : 'None set'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-16 shrink-0 text-zinc-500">
                          Reader:
                        </span>
                        <span className="truncate font-medium text-indigo-300">
                          {readerRoles.length > 0
                            ? readerRoles.join(', ')
                            : 'None'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <button
                      onClick={() => onStartRehearsal(script)}
                      className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 text-sm font-semibold text-amber-300 transition hover:bg-amber-500/25"
                    >
                      <BookOpen className="h-4 w-4" />
                      Rehearse
                    </button>
                    <button
                      onClick={() => onStartSelfTape(script)}
                      className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
                    >
                      <Video className="h-4 w-4" />
                      Self-Tape
                    </button>
                    <button
                      onClick={() => onOpenEditor(script)}
                      className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 text-sm font-medium text-zinc-200 transition hover:bg-zinc-700"
                    >
                      <Edit3 className="h-4 w-4" />
                      Edit &amp; Audio
                    </button>
                    <button
                      onClick={() => onOpenRecord(script)}
                      className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-3 text-sm font-medium text-zinc-200 transition hover:bg-zinc-700"
                    >
                      <Mic className="h-4 w-4" />
                      Record Reader
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
