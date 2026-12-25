import { useMemo, useRef, useState } from 'react';
import { FileText, Loader2, Upload, X } from 'lucide-react';
import type { Script, ScriptLanguage } from '../types/script';
import { extractTextFromPdf } from '../utils/pdfExtractor';
import { parseScriptText } from '../utils/scriptParser';

interface ImportModalProps {
  onClose: () => void;
  onSave: (script: Script) => void;
}

export function ImportModal({ onClose, onSave }: ImportModalProps) {
  const [rawText, setRawText] = useState('');
  const [title, setTitle] = useState('');
  const [languageOverride, setLanguageOverride] = useState<ScriptLanguage | 'auto'>('auto');
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    const parsed = parseScriptText(rawText, title || undefined);
    if (languageOverride !== 'auto') {
      parsed.language = languageOverride;
    }
    return parsed;
  }, [rawText, title, languageOverride]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const baseName = file.name.replace(/\.(txt|fountain|pdf)$/i, '');
    if (!title) setTitle(baseName);

    try {
      if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        setLoadingPdf(true);
        const extracted = await extractTextFromPdf(file);
        setRawText(extracted);
      } else {
        const text = await file.text();
        setRawText(text);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not read the selected file.'
      );
    } finally {
      setLoadingPdf(false);
      e.target.value = '';
    }
  };

  const handleSave = () => {
    if (!preview || preview.lines.length === 0) return;
    onSave({
      ...preview,
      title: title.trim() || preview.title,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#121215] shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <FileText className="h-5 w-5 text-amber-400" />
            <h2 className="text-lg font-semibold text-zinc-50">
              Import Casting Sides
            </h2>
          </div>
          <button
            onClick={onClose}
            className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-400">
                  Scene Title
                </span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Audition Scene 2"
                  className="min-h-[48px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-zinc-400">
                  Language
                </span>
                <select
                  value={languageOverride}
                  onChange={(e) =>
                    setLanguageOverride(e.target.value as ScriptLanguage | 'auto')
                  }
                  className="min-h-[48px] w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
                >
                  <option value="auto">
                    Auto-detect {preview ? `(${preview.language})` : ''}
                  </option>
                  <option value="nl-NL">Nederlands (nl-NL)</option>
                  <option value="en-US">English US (en-US)</option>
                  <option value="en-GB">English UK (en-GB)</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.fountain,.pdf,application/pdf,text/plain"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={loadingPdf}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-sm font-medium text-zinc-100 transition hover:bg-zinc-700 disabled:opacity-60"
              >
                {loadingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {loadingPdf
                  ? 'Extracting PDF...'
                  : 'Upload .txt, .fountain, or .pdf'}
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <label className="flex flex-1 flex-col">
              <span className="mb-1 block text-xs font-medium text-zinc-400">
                Or paste script text (screenplay or <code>CHARACTER: line</code>)
              </span>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`INT. KITCHEN - NIGHT\n\nMARC\n(whispering) Did you hear that?\n\nANNA (O.S.)\nIt is just the wind.`}
                className="min-h-[260px] flex-1 resize-none rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-amber-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/70">
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5 text-xs">
              <span className="font-medium text-zinc-300">Parsed Preview</span>
              {preview && (
                <span className="text-zinc-400">
                  {preview.characters.length} characters · {preview.lines.length}{' '}
                  blocks
                </span>
              )}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4 text-sm">
              {!preview || preview.lines.length === 0 ? (
                <p className="py-12 text-center text-xs text-zinc-500">
                  Paste or upload a script to preview parsed dialogue, cues, and
                  directions.
                </p>
              ) : (
                preview.lines.map((line) => {
                  if (line.type === 'heading') {
                    return (
                      <div
                        key={line.id}
                        className="rounded-lg bg-zinc-800/70 px-2.5 py-1 text-xs font-bold tracking-wider text-zinc-300"
                      >
                        {line.text}
                      </div>
                    );
                  }
                  if (line.type === 'direction') {
                    return (
                      <div
                        key={line.id}
                        className="px-2 text-xs italic text-zinc-400"
                      >
                        {line.text}
                      </div>
                    );
                  }
                  const isFirst =
                    preview.characters[0]?.id === line.characterId;
                  return (
                    <div
                      key={line.id}
                      className={`rounded-lg border px-3 py-2 ${
                        isFirst
                          ? 'border-amber-500/25 bg-amber-500/5'
                          : 'border-indigo-500/20 bg-indigo-500/5'
                      }`}
                    >
                      <div className="text-[11px] font-bold tracking-wide">
                        <span
                          className={
                            isFirst ? 'text-amber-400' : 'text-indigo-300'
                          }
                        >
                          {line.characterId}
                        </span>
                        {line.characterCue && (
                          <span className="ml-1.5 font-normal text-zinc-400">
                            {line.characterCue}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-200">{line.text}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-zinc-800 px-5 py-4">
          <button
            onClick={onClose}
            className="min-h-[48px] rounded-xl border border-zinc-700 px-5 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!preview || preview.lines.length === 0}
            className="min-h-[48px] rounded-xl bg-amber-500 px-6 text-sm font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-40"
          >
            Save Script
          </button>
        </div>
      </div>
    </div>
  );
}
