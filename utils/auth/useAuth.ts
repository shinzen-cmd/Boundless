import { useState, useCallback } from 'react';
import * as SecureStore from '../storage';

export function useAuth() {
  const [isReady, setIsReady] = useState(false);
  const [user, setUser] = useState<any>(null);

  const initiate = useCallback(async () => {
    try {
      const stored = await SecureStore.getItemAsync('couple_app_user');
      if (stored) {
        setUser(JSON.parse(stored));
      }
    } catch {
      // ignore
    } finally {
      setIsReady(true);
    }
  }, []);

  return { initiate, isReady, user };
}
