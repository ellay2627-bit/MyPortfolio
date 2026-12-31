import {
  arrayBufferToBase64,
  fileToDataUrl,
  optimizeStaticImageToWebp,
  sanitizeUploadFilename,
} from './media';

export interface PendingUploadAsset {
  /** Public URL saved in JSON, e.g. "/images/works/hero-abc.png" */
  publicPath: string;
  /** Repo file path committed to GitHub, e.g. "public/images/works/hero-abc.png" */
  repoPath: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  base64Content: string;
  previewDataUrl: string;
  createdAt: number;
  /** True when the file was also written directly to workspace disk in Vite dev mode */
  savedToWorkspace?: boolean;
  /** True only when explicitly batch-uploaded to the standalone Media Library */
  preserveUnreferenced?: boolean;
}

const DB_NAME = 'ellay_cms_assets_db';
const STORE_NAME = 'pending_uploads';
const DB_VERSION = 1;

const memoryFallback = new Map<string, PendingUploadAsset>();

async function tryWriteWorkspaceAsset(
  repoPath: string,
  base64Content: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !import.meta.env.DEV) return false;
  try {
    const res = await fetch('/__local-cms/save-asset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoPath, base64Content }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export async function tryDeleteWorkspaceAsset(publicPathOrRepoPath: string): Promise<boolean> {
  if (typeof window === 'undefined' || !import.meta.env.DEV) return false;
  const clean = publicPathOrRepoPath.trim();
  const repoPath =
    clean.startsWith('public/')
      ? clean
      : clean.startsWith('/images/') || clean.startsWith('/uploads/')
      ? `public${clean}`
      : '';
  if (!repoPath) return false;
  try {
    const res = await fetch('/__local-cms/delete-asset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoPath }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { ok?: boolean };
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

function openAssetDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'publicPath' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getAllPendingAssets(): Promise<PendingUploadAsset[]> {
  const db = await openAssetDb();
  if (!db) {
    return Array.from(memoryFallback.values());
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as PendingUploadAsset[]) || []);
      req.onerror = () => resolve(Array.from(memoryFallback.values()));
    } catch {
      resolve(Array.from(memoryFallback.values()));
    }
  });
}

export async function stageImageUpload(
  file: File,
  folder: 'works' | 'ai' | 'site' = 'works',
  uploadDir = 'public/images',
  preserveUnreferenced = false
): Promise<PendingUploadAsset> {
  const optimizedFile = await optimizeStaticImageToWebp(file);
  const safeName = sanitizeUploadFilename(optimizedFile.name);
  const cleanDir = uploadDir.replace(/^\/+|\/+$/g, '');
  const repoPath = `${cleanDir}/${folder}/${safeName}`;
  const publicPath = `/${cleanDir.replace(/^public\//, '')}/${folder}/${safeName}`;

  const [buffer, previewDataUrl] = await Promise.all([
    optimizedFile.arrayBuffer(),
    fileToDataUrl(optimizedFile),
  ]);

  const base64Content = arrayBufferToBase64(buffer);
  const savedToWorkspace = await tryWriteWorkspaceAsset(repoPath, base64Content);

  const asset: PendingUploadAsset = {
    publicPath,
    repoPath,
    filename: safeName,
    mimeType: optimizedFile.type || 'image/webp',
    sizeBytes: optimizedFile.size,
    base64Content,
    previewDataUrl,
    createdAt: Date.now(),
    savedToWorkspace,
    ...(preserveUnreferenced ? { preserveUnreferenced: true } : {}),
  };

  memoryFallback.set(asset.publicPath, asset);

  const db = await openAssetDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(asset);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  window.dispatchEvent(new CustomEvent('ellay:assets-updated'));
  return asset;
}

export async function removePendingAsset(
  publicPath: string,
  alsoDeleteWorkspaceFile = false
): Promise<void> {
  if (alsoDeleteWorkspaceFile) {
    await tryDeleteWorkspaceAsset(publicPath);
  }
  memoryFallback.delete(publicPath);
  const db = await openAssetDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(publicPath);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  window.dispatchEvent(new CustomEvent('ellay:assets-updated'));
}

export async function clearAllPendingAssets(): Promise<void> {
  memoryFallback.clear();
  const db = await openAssetDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  window.dispatchEvent(new CustomEvent('ellay:assets-updated'));
}
