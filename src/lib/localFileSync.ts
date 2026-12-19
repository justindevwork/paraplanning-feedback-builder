/**
 * Local File Sync via the browser File System Access API (Chrome / Edge)
 * with IndexedDB handle persistence.
 *
 * Lets trainers link a single `.json` file inside their local or company-synced
 * OneDrive / SharePoint folder so all trainee profiles, batches, study templates,
 * and rolling memory stay synced locally—zero data ever leaves the user's machine.
 */

export type LocalFileSyncStatus =
  | 'disconnected'
  | 'needs-reconnect'
  | 'connected'
  | 'saving'
  | 'error';

export type HandlePermissionState = 'granted' | 'prompt' | 'denied';

export interface LocalFileWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

export interface LocalFileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<LocalFileWritable>;
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<HandlePermissionState>;
  requestPermission?: (
    descriptor: { mode: 'read' | 'readwrite' }
  ) => Promise<HandlePermissionState>;
}

interface PickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface FilePickerWindow extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    excludeAcceptAllOption?: boolean;
    types?: PickerAcceptType[];
  }) => Promise<LocalFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    excludeAcceptAllOption?: boolean;
    types?: PickerAcceptType[];
  }) => Promise<LocalFileHandle>;
}

const IDB_NAME = 'paraplanning_local_file_sync_v1';
const IDB_STORE = 'file_handles';
const IDB_PRIMARY_KEY = 'primary_sync_file';

const JSON_PICKER_TYPES: PickerAcceptType[] = [
  {
    description: 'Paraplanning Trainee Data (.json)',
    accept: { 'application/json': ['.json'] },
  },
];

export function isFileSystemAccessSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as FilePickerWindow;
  return (
    typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function'
  );
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isPickerAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export function isIframeSecurityError(err: unknown): boolean {
  if (!(err instanceof DOMException)) return false;
  return (
    err.name === 'SecurityError' ||
    err.message.toLowerCase().includes('cross origin sub frames') ||
    err.message.toLowerCase().includes('sub frame')
  );
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB is unavailable.'));
      return;
    }
    const request = window.indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open IndexedDB.'));
  });
}

export async function loadSavedFileHandle(): Promise<LocalFileHandle | null> {
  try {
    const db = await openHandleDb();
    return await new Promise<LocalFileHandle | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_PRIMARY_KEY);
      req.onsuccess = () => {
        const val = req.result as LocalFileHandle | undefined;
        resolve(val && val.kind === 'file' ? val : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveFileHandle(handle: LocalFileHandle): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(handle, IDB_PRIMARY_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore IndexedDB persistence errors in private/restricted modes
  }
}

export async function clearSavedFileHandle(): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(IDB_PRIMARY_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore IndexedDB cleanup errors
  }
}

export async function queryHandlePermission(
  handle: LocalFileHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<HandlePermissionState> {
  if (typeof handle.queryPermission !== 'function') {
    return 'granted';
  }
  try {
    return await handle.queryPermission({ mode });
  } catch {
    return 'prompt';
  }
}

export async function requestHandlePermission(
  handle: LocalFileHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  const current = await queryHandlePermission(handle, mode);
  if (current === 'granted') return true;
  if (typeof handle.requestPermission !== 'function') return false;
  try {
    const result = await handle.requestPermission({ mode });
    return result === 'granted';
  } catch {
    return false;
  }
}

export async function pickExistingSyncFile(): Promise<LocalFileHandle> {
  const w = window as FilePickerWindow;
  if (typeof w.showOpenFilePicker !== 'function') {
    throw new Error('Local file sync requires Chrome or Edge.');
  }
  const handles = await w.showOpenFilePicker({
    multiple: false,
    excludeAcceptAllOption: false,
    types: JSON_PICKER_TYPES,
  });
  const handle = handles[0];
  if (!handle) {
    throw new DOMException('No file selected', 'AbortError');
  }
  return handle;
}

export async function createNewSyncFile(
  suggestedName = 'paraplanning-trainee-data.json'
): Promise<LocalFileHandle> {
  const w = window as FilePickerWindow;
  if (typeof w.showSaveFilePicker !== 'function') {
    throw new Error('Local file sync requires Chrome or Edge.');
  }
  return await w.showSaveFilePicker({
    suggestedName,
    excludeAcceptAllOption: false,
    types: JSON_PICKER_TYPES,
  });
}

export async function readTextFromHandle(handle: LocalFileHandle): Promise<string> {
  const file = await handle.getFile();
  return await file.text();
}

export async function writeTextToHandle(handle: LocalFileHandle, content: string): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(content);
  await writable.close();
}
