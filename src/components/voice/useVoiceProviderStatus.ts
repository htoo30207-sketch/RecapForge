import { useCallback, useEffect, useState } from 'react';

type ProviderStatus = {
  edge?: { configured?: boolean };
  gemini?: { configured?: boolean; voices?: string[] };
};

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\\/+$/, '');

export function useVoiceProviderStatus() {
  const [status, setStatus] = useState<ProviderStatus>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/voice/status`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Voice status unavailable');
        return response.json();
      })
      .then((data) => {
        if (active) setStatus(data.providers || {});
      })
      .catch(() => {
        if (active) setStatus({});
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => { active = false; };
  }, []);

  const isVoiceAvailable = useCallback((voiceId: string) => {
    if (!loaded) return false;
    if (voiceId.startsWith('my-MM-')) return status.edge?.configured === true;
    return status.gemini?.configured === true && (status.gemini.voices || []).includes(voiceId);
  }, [loaded, status]);

  return { loaded, isVoiceAvailable, status };
}
