import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AppSettings,
  RecordedAudioRecord,
  Script,
  TtsAudioRecord,
} from '../types/script';

const DB_NAME = 'cuepartner-db';
const DB_VERSION = 1;
const API_KEY_STORAGE = 'cuepartner_elevenlabs_api_key';

interface CuePartnerDB extends DBSchema {
  scripts: {
    key: string;
    value: Script;
  };
  ttsAudio: {
    key: string;
    value: TtsAudioRecord;
    indexes: { 'by-script': string };
  };
  recordedAudio: {
    key: string;
    value: RecordedAudioRecord;
    indexes: { 'by-script': string };
  };
  settings: {
    key: string;
    value: AppSettings;
  };
}

let dbPromise: Promise<IDBPDatabase<CuePartnerDB>> | null = null;

function getDb(): Promise<IDBPDatabase<CuePartnerDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CuePartnerDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('scripts')) {
          db.createObjectStore('scripts', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('ttsAudio')) {
          const ttsStore = db.createObjectStore('ttsAudio', {
            keyPath: 'cacheKey',
          });
          ttsStore.createIndex('by-script', 'scriptId');
        }
        if (!db.objectStoreNames.contains('recordedAudio')) {
          const recStore = db.createObjectStore('recordedAudio', {
            keyPath: 'key',
          });
          recStore.createIndex('by-script', 'scriptId');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  id: 'app',
  defaultModel: 'eleven_v4',
  cachedVoices: [],
  defaultCueMode: 'vad',
  speechThresholdDb: -38,
  endOfLinePauseMs: 1200,
  targetWPM: 145,
  beatBufferSec: 0.8,
  preRollSec: 3,
  eyelineMode: true,
  whisperPromptOnLine: false,
  demoSeeded: false,
};

// localStorage API key helpers (never stored in IndexedDB or JSON exports)
export function getApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

// Scripts CRUD
export async function getAllScripts(): Promise<Script[]> {
  const db = await getDb();
  const scripts = await db.getAll('scripts');
  return scripts.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getScript(id: string): Promise<Script | undefined> {
  const db = await getDb();
  return db.get('scripts', id);
}

export async function saveScript(script: Script): Promise<void> {
  const db = await getDb();
  await db.put('scripts', { ...script, updatedAt: Date.now() });
}

export async function deleteScript(id: string): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['scripts', 'ttsAudio', 'recordedAudio'], 'readwrite');
  await tx.objectStore('scripts').delete(id);

  const ttsKeys = await tx.objectStore('ttsAudio').index('by-script').getAllKeys(id);
  for (const key of ttsKeys) {
    await tx.objectStore('ttsAudio').delete(key);
  }

  const recKeys = await tx.objectStore('recordedAudio').index('by-script').getAllKeys(id);
  for (const key of recKeys) {
    await tx.objectStore('recordedAudio').delete(key);
  }
  await tx.done;
}

// TTS Audio Cache
export async function getTtsAudio(cacheKey: string): Promise<TtsAudioRecord | undefined> {
  const db = await getDb();
  return db.get('ttsAudio', cacheKey);
}

export async function putTtsAudio(record: TtsAudioRecord): Promise<void> {
  const db = await getDb();
  await db.put('ttsAudio', record);
}

export async function getTtsRecordsForScript(scriptId: string): Promise<TtsAudioRecord[]> {
  const db = await getDb();
  return db.getAllFromIndex('ttsAudio', 'by-script', scriptId);
}

export async function getTtsKeysForScript(scriptId: string): Promise<Set<string>> {
  const db = await getDb();
  const keys = await db.getAllKeysFromIndex('ttsAudio', 'by-script', scriptId);
  return new Set(keys);
}

export async function clearAllTtsAudio(): Promise<void> {
  const db = await getDb();
  await db.clear('ttsAudio');
}

// Recorded Reader Audio
export function makeRecordedKey(scriptId: string, lineId: string): string {
  return `${scriptId}:${lineId}`;
}

export async function getRecordedAudio(
  scriptId: string,
  lineId: string
): Promise<RecordedAudioRecord | undefined> {
  const db = await getDb();
  return db.get('recordedAudio', makeRecordedKey(scriptId, lineId));
}

export async function putRecordedAudio(
  scriptId: string,
  lineId: string,
  blob: Blob,
  mimeType: string,
  durationSec?: number
): Promise<void> {
  const db = await getDb();
  await db.put('recordedAudio', {
    key: makeRecordedKey(scriptId, lineId),
    scriptId,
    lineId,
    blob,
    mimeType,
    durationSec,
    createdAt: Date.now(),
  });
}

export async function deleteRecordedAudio(scriptId: string, lineId: string): Promise<void> {
  const db = await getDb();
  await db.delete('recordedAudio', makeRecordedKey(scriptId, lineId));
}

export async function getRecordedRecordsForScript(
  scriptId: string
): Promise<RecordedAudioRecord[]> {
  const db = await getDb();
  return db.getAllFromIndex('recordedAudio', 'by-script', scriptId);
}

export async function getRecordedLineIdsForScript(scriptId: string): Promise<Set<string>> {
  const records = await getRecordedRecordsForScript(scriptId);
  return new Set(records.map((r) => r.lineId));
}

// Settings
export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const stored = await db.get('settings', 'app');
  return stored ? { ...DEFAULT_APP_SETTINGS, ...stored } : { ...DEFAULT_APP_SETTINGS };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put('settings', { ...settings, id: 'app' });
}

// JSON Export / Import for scripts
export async function exportScriptsJson(): Promise<string> {
  const scripts = await getAllScripts();
  const payload = {
    app: 'CuePartner',
    version: 1,
    exportedAt: new Date().toISOString(),
    scripts,
  };
  return JSON.stringify(payload, null, 2);
}

export async function importScriptsJson(jsonStr: string): Promise<number> {
  const parsed = JSON.parse(jsonStr) as { scripts?: Script[] } | Script[];
  const list = Array.isArray(parsed) ? parsed : parsed?.scripts;
  if (!Array.isArray(list)) {
    throw new Error('Invalid JSON format: expected a CuePartner scripts export.');
  }
  const db = await getDb();
  const tx = db.transaction('scripts', 'readwrite');
  let count = 0;
  for (const raw of list) {
    if (!raw || typeof raw.title !== 'string' || !Array.isArray(raw.lines)) {
      continue;
    }
    const existing = raw.id ? await tx.store.get(raw.id) : undefined;
    const id = existing
      ? `${raw.id}-copy-${Math.random().toString(36).slice(2, 7)}`
      : raw.id || `script-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    await tx.store.put({
      ...raw,
      id,
      updatedAt: Date.now(),
      createdAt: raw.createdAt || Date.now(),
    });
    count++;
  }
  await tx.done;
  return count;
}
