import 'server-only';
import { randomUUID } from 'node:crypto';
import { ApiError, supabase, type AuthUser } from '@/server/supabase';
import {
  changeError,
  validAccount,
  type AdminProfile,
  type CredentialChange
} from '@/lib/adminCredentials';

const internalEmail = 'admin@wuwish.invalid';
type Login = { access_token: string; expires_in: number; user: AuthUser };

export function profile(user: AuthUser): AdminProfile {
  const canRename = user.email?.toLowerCase() === internalEmail;
  return {
    canRename,
    account: canRename ? (user.user_metadata?.wuwish_login ?? 'admin') : user.email
  };
}

async function authenticate(email: string, password: string) {
  const result = await supabase<Login>('/auth/v1/token?grant_type=password', { email, password });
  if (result.user.app_metadata?.wuwish_admin !== true) throw new ApiError(403);
  return result;
}

export async function signInAdmin(login: string, password: string) {
  const alias = !login.includes('@');
  if ((alias && !validAccount(login)) || login.toLowerCase() === internalEmail)
    throw new ApiError(401);
  const result = await authenticate(alias ? internalEmail : login, password);
  // Only the store's dedicated identity uses aliases. Never accept its internal
  // email as a second login after a rename. Other admins retain email login.
  const account = profile(result.user);
  if (alias ? !account.canRename || account.account !== login : account.canRename)
    throw new ApiError(401);
  return result;
}

export async function changeCredentials(user: AuthUser, change: CredentialChange) {
  const current = profile(user);
  if (!user.id || !user.email || changeError(current, change)) throw new ApiError(400);
  const { account, currentPassword, newPassword } = change;
  let fresh: Login;
  try {
    fresh = await authenticate(user.email, currentPassword);
  } catch (err) {
    if (err instanceof ApiError && [400, 401, 422].includes(err.status)) throw new ApiError(403);
    throw err;
  }
  if (
    fresh.user.id !== user.id ||
    !fresh.access_token ||
    fresh.user.user_metadata?.wuwish_version !== user.user_metadata?.wuwish_version
  )
    throw new ApiError(401);

  // One Auth update for both values. Keep the internal email and admin role intact.
  const data = {
    wuwish_version: randomUUID(),
    ...(current.canRename && { wuwish_login: account })
  };
  const update = newPassword
    ? { data, password: newPassword, current_password: currentPassword }
    : { data };
  const saved = await supabase<AuthUser>(
    '/auth/v1/user',
    update,
    fresh.access_token,
    undefined,
    'PUT'
  );
  if (
    saved.id !== user.id ||
    saved.user_metadata?.wuwish_version !== data.wuwish_version ||
    profile(saved).account !== account
  )
    throw new ApiError(502);
}
