import { readJson } from '@/server/requestBody';
import { NextRequest } from 'next/server';
import { changeCredentials, profile, signInAdmin } from '@/server/adminAccount';
import { adminSession, ApiError, fail, json, sameOrigin, session } from '@/server/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { user } = await adminSession(req);
    return json({ authenticated: true, ...profile(user) });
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
    const data = await signInAdmin(account.trim(), password);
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

export async function PUT(req: NextRequest) {
  try {
    const { user } = await adminSession(req);
    const body = await readJson(req);
    if (
      !body ||
      typeof body !== 'object' ||
      !('account' in body) ||
      typeof body.account !== 'string' ||
      !('currentPassword' in body) ||
      typeof body.currentPassword !== 'string' ||
      !('newPassword' in body) ||
      typeof body.newPassword !== 'string'
    )
      throw new ApiError(400);
    await changeCredentials(user, {
      account: body.account.trim(),
      currentPassword: body.currentPassword,
      newPassword: body.newPassword
    });
    const response = json({ authenticated: false });
    response.cookies.delete(session);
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
