import { useCallback, useEffect, useState } from 'react';
import { ImportModal } from './components/ImportModal';
import { LibraryView } from './components/LibraryView';
import { RecordReaderView } from './components/RecordReaderView';
import { RehearsalView } from './components/RehearsalView';
import { ScriptEditorView } from './components/ScriptEditorView';
import { SelfTapeView } from './components/SelfTapeView';
import { SettingsView } from './components/SettingsView';
import { createDemoScripts } from './data/demoScripts';
import {
  DEFAULT_APP_SETTINGS,
  deleteScript,
  getAllScripts,
  getSettings,
  saveScript,
  saveSettings,
} from './db/storage';
import type { AppSettings, AppView, Script } from './types/script';

export function App() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<AppView>('library');
  const [scripts, setScripts] = useState<Script[]>([]);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [showImport, setShowImport] = useState(false);

  const reloadScripts = useCallback(async () => {
    const all = await getAllScripts();
    setScripts(all);
  }, []);

  useEffect(() => {
    const init = async () => {
      // Request persistent storage so IndexedDB audio blobs aren't evicted on tablet
      if (navigator.storage?.persist) {
        navigator.storage.persist().catch(() => {});
      }

      const [loadedSettings, loadedScripts] = await Promise.all([
        getSettings(),
        getAllScripts(),
      ]);

      if (!loadedSettings.demoSeeded && loadedScripts.length === 0) {
        const demos = createDemoScripts();
        for (const demo of demos) {
          await saveScript(demo);
        }
        const nextSettings = { ...loadedSettings, demoSeeded: true };
        await saveSettings(nextSettings);
        setSettings(nextSettings);
        setScripts(demos);
      } else {
        setSettings(loadedSettings);
        setScripts(loadedScripts);
      }
      setReady(true);
    };

    init();
  }, []);

  const activeScript = scripts.find((s) => s.id === activeScriptId) ?? null;

  const handleSaveSettings = async (next: AppSettings) => {
    setSettings(next);
    await saveSettings(next);
  };

  const handleSaveScript = async (next: Script) => {
    setScripts((prev) => prev.map((s) => (s.id === next.id ? next : s)));
    await saveScript(next);
  };

  const handleImportSave = async (script: Script) => {
    await saveScript(script);
    await reloadScripts();
    setShowImport(false);
    setActiveScriptId(script.id);
    setView('editor');
  };

  const handleDeleteScript = async (script: Script) => {
    await deleteScript(script.id);
    if (activeScriptId === script.id) {
      setActiveScriptId(null);
      setView('library');
    }
    await reloadScripts();
  };

  const handleRestoreDemos = async () => {
    const demos = createDemoScripts();
    for (const d of demos) {
      await saveScript(d);
    }
    await reloadScripts();
  };

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-sm text-zinc-400">
        Loading CuePartner Studio...
      </div>
    );
  }

  return (
    <>
      {view === 'library' && (
        <LibraryView
          scripts={scripts}
          onOpenImport={() => setShowImport(true)}
          onOpenSettings={() => setView('settings')}
          onOpenEditor={(s) => {
            setActiveScriptId(s.id);
            setView('editor');
          }}
          onOpenRecord={(s) => {
            setActiveScriptId(s.id);
            setView('record');
          }}
          onStartRehearsal={(s) => {
            setActiveScriptId(s.id);
            setView('rehearsal');
          }}
          onStartSelfTape={(s) => {
            setActiveScriptId(s.id);
            setView('selftape');
          }}
          onDeleteScript={handleDeleteScript}
        />
      )}

      {view === 'settings' && (
        <SettingsView
          settings={settings}
          onSaveSettings={handleSaveSettings}
          onBack={() => setView('library')}
          onScriptsChanged={reloadScripts}
          onRestoreDemos={handleRestoreDemos}
        />
      )}

      {view === 'editor' && activeScript && (
        <ScriptEditorView
          script={activeScript}
          appSettings={settings}
          onSaveScript={handleSaveScript}
          onBack={() => setView('library')}
          onStartRehearsal={() => setView('rehearsal')}
          onStartSelfTape={() => setView('selftape')}
          onOpenRecord={() => setView('record')}
          onOpenSettings={() => setView('settings')}
        />
      )}

      {view === 'record' && activeScript && (
        <RecordReaderView
          script={activeScript}
          onBack={() => setView('library')}
        />
      )}

      {view === 'rehearsal' && activeScript && (
        <RehearsalView
          script={activeScript}
          appSettings={settings}
          onUpdateSettings={handleSaveSettings}
          onBack={() => setView('library')}
        />
      )}

      {view === 'selftape' && activeScript && (
        <SelfTapeView
          script={activeScript}
          appSettings={settings}
          onUpdateSettings={handleSaveSettings}
          onBack={() => setView('library')}
        />
      )}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onSave={handleImportSave}
        />
      )}
    </>
  );
}

export default App;
