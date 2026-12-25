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
    const { account, password } = await req.json();
    if (typeof account !== 'string' || typeof password !== 'string' || !password)
      throw new ApiError(400);
    const data = await supabase<{
      access_token: string;
      expires_in: number;
      user: { app_metadata: { wuwish_admin?: boolean } };
    }>('/auth/v1/token?grant_type=password', { email: account.trim(), password });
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
