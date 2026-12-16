const DATABASE_NAME = 'recapforge-project-video-assets';
const STORE_NAME = 'videos';

type StoredVideo = {
  projectId: string;
  file: File;
  updatedAt: number;
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Browser storage is not available.'));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'projectId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open project video storage.'));
  });
}

export async function saveProjectVideo(projectId: string, file: File): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const record: StoredVideo = { projectId, file, updatedAt: Date.now() };
      transaction.objectStore(STORE_NAME).put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not save the project video.'));
      transaction.onabort = () => reject(transaction.error || new Error('Project video save was interrupted.'));
    });
  } finally {
    database.close();
  }
}

export async function loadProjectVideo(projectId: string): Promise<File | null> {
  const database = await openDatabase();
  try {
    return await new Promise<File | null>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(projectId);
      request.onsuccess = () => {
        const record = request.result as StoredVideo | undefined;
        resolve(record?.file instanceof File ? record.file : null);
      };
      request.onerror = () => reject(request.error || new Error('Could not restore the project video.'));
    });
  } finally {
    database.close();
  }
}

export async function deleteProjectVideo(projectId: string): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(projectId);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Could not remove the saved project video.'));
      transaction.onabort = () => reject(transaction.error || new Error('Project video removal was interrupted.'));
    });
  } finally {
    database.close();
  }
}
