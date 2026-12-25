'use client';
import { useEffect, useState } from 'react';

export async function authenticationService(account: string, password: string) {
  const response = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account, password })
  });
  return response.ok;
}

export default function useAuthenticate() {
  const [allowed, setAllowed] = useState<boolean>();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/session', { cache: 'no-store', signal: controller.signal })
      .then((response) => setAllowed(response.ok))
      .catch(() => {
        if (!controller.signal.aborted) setAllowed(false);
      });
    return () => controller.abort();
  }, []);
  return allowed;
}
