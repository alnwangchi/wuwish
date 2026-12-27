export async function signIn(account: string, password: string) {
  const response = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account, password })
  });
  return response.ok;
}

export async function checkSession(signal: AbortSignal) {
  const response = await fetch('/api/session', { cache: 'no-store', signal });
  return response.ok;
}

export async function signOut() {
  const response = await fetch('/api/session', { method: 'DELETE' });
  if (!response.ok) throw new Error('Sign out failed');
}
