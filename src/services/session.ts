import type { AdminProfile, CredentialChange } from '@/lib/adminCredentials';

export async function signIn(account: string, password: string) {
  const response = await fetch('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ account, password })
  });
  return response.ok;
}

export async function checkSession(signal: AbortSignal): Promise<AdminProfile | false> {
  const response = await fetch('/api/session', { cache: 'no-store', signal });
  if (!response.ok) return false;
  const data = await response.json();
  return data.authenticated === true ? { account: data.account, canRename: data.canRename } : false;
}

export async function updateCredentials(change: CredentialChange) {
  const response = await fetch('/api/session', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
    redirect: 'error'
  });
  return response.status;
}

export async function signOut() {
  const response = await fetch('/api/session', { method: 'DELETE' });
  if (!response.ok) throw new Error('Sign out failed');
}
