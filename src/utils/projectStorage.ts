const hasBrowserStorage = (): boolean => typeof window !== 'undefined';

export function getProjectStorageItem(key: string): string | null {
  if (!hasBrowserStorage()) return null;

  try {
    const saved = window.localStorage.getItem(key);
    if (saved !== null) return saved;
  } catch {
    // Fall back to the current tab's storage when persistent storage is blocked.
  }

  try {
    const legacy = window.sessionStorage.getItem(key);
    if (legacy !== null) {
      try {
        window.localStorage.setItem(key, legacy);
        window.sessionStorage.removeItem(key);
      } catch {
        // Keep the legacy session value if local storage is unavailable/full.
      }
    }
    return legacy;
  } catch {
    return null;
  }
}

export function setProjectStorageItem(key: string, value: string): void {
  if (!hasBrowserStorage()) return;

  try {
    window.localStorage.setItem(key, value);
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Persistent copy has already been saved.
    }
    return;
  } catch {
    // Preserve current-session behavior if persistent storage is unavailable.
  }

  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Storage quota or browser privacy settings may prevent either write.
  }
}

export function removeProjectStorageItem(key: string): void {
  if (!hasBrowserStorage()) return;

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Continue and attempt to clear the legacy session copy.
  }

  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore unavailable browser storage.
  }
}
