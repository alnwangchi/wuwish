'use client';
import { useEffect, useState } from 'react';
import { checkSession } from '@/services/session';

export default function useAuthenticate() {
  const [allowed, setAllowed] = useState<Awaited<ReturnType<typeof checkSession>>>();
  useEffect(() => {
    const controller = new AbortController();
    checkSession(controller.signal)
      .then(setAllowed)
      .catch(() => {
        if (!controller.signal.aborted) setAllowed(false);
      });
    return () => controller.abort();
  }, []);
  return allowed;
}
