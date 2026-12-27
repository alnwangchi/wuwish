import { readJson } from '@/server/requestBody';
import { NextRequest } from 'next/server';
import { admin, ApiError, fail, json, sameOrigin, session, supabase } from '@/server/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await admin(req);
    return json({ authenticated: true });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    const body = await readJson(req);
    if (!body || typeof body !== 'object' || !('account' in body) || !('password' in body))
      throw new ApiError(400);
    const { account, password } = body;
    if (
      typeof account !== 'string' ||
      !account.trim() ||
      account.length > 320 ||
      typeof password !== 'string' ||
      !password ||
      password.length > 4096
    )
      throw new ApiError(400);
    // The legacy username is only an alias. Supabase verifies the password and role.
    const login = account.trim();
    const email = login === 'admin' ? 'admin@wuwish.invalid' : login;
    if (!email.includes('@')) throw new ApiError(401);
    const data = await supabase<{
      access_token: string;
      expires_in: number;
      user: { app_metadata: { wuwish_admin?: boolean } };
    }>('/auth/v1/token?grant_type=password', { email, password });
    if (data.user.app_metadata?.wuwish_admin !== true) throw new ApiError(403);
    const response = json({ authenticated: true });
    response.cookies.set(session, data.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: data.expires_in,
      path: '/'
    });
    return response;
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    sameOrigin(req);
    const response = json({ authenticated: false });
    response.cookies.delete(session);
    return response;
  } catch (err) {
    return fail(err);
  }
}
