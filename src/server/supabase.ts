import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

// Only the public project key. Permissions are enforced by Postgres, Storage RLS and Auth.
const origin = 'https://fxxayzfxciqugemtwepo.supabase.co';
const publishable = 'sb_publishable_DoCiBzWZfpZKBvNsJvqf7g_fPzEby-d';
const bucket = 'wuwish-rent-import';
export const session = 'wuwish_session';

export class ApiError extends Error {
  constructor(public status: number) {
    super('Request failed');
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export function fail(err: unknown) {
  return json({ error: '無法完成請求' }, err instanceof ApiError ? err.status : 502);
}

export async function supabase<T>(
  path: string,
  body?: unknown,
  token?: string,
  mime?: string,
  method?: 'PUT'
): Promise<T> {
  const headers = new Headers({ apikey: publishable });
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (body !== undefined) headers.set('Content-Type', mime || 'application/json');
  const response = await fetch(origin + path, {
    headers,
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    body: mime ? (body as Uint8Array<ArrayBuffer>) : JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) {
    console.warn('Supabase', path.split('?')[0], response.status);
    throw new ApiError(response.status);
  }
  return response.json();
}

export function sameOrigin(req: NextRequest) {
  const source = req.headers.get('origin');
  const site = req.headers.get('sec-fetch-site');
  const host = req.headers.get('host');
  const protocol = process.env.VERCEL === '1' ? 'https:' : req.nextUrl.protocol;
  if (site === 'cross-site') throw new ApiError(403);
  if (req.method === 'GET' && !source) return;
  if (!host || source !== protocol + '//' + host) throw new ApiError(403);
}

export type AuthUser = {
  id: string;
  email: string;
  app_metadata?: { wuwish_admin?: boolean };
  user_metadata?: { wuwish_login?: string; wuwish_version?: string };
};

export async function adminSession(req: NextRequest) {
  sameOrigin(req);
  const token = req.cookies.get(session)?.value;
  if (!token) throw new ApiError(401);
  const user = await supabase<AuthUser>('/auth/v1/user', undefined, token);
  if (user.app_metadata?.wuwish_admin !== true) throw new ApiError(403);
  // Auth has verified the JWT. Compare its login-time version with the live user
  // to reject pre-change cookies on every CMS route, never to grant permissions.
  const version = user.user_metadata?.wuwish_version;
  if (version) {
    let issued;
    try {
      issued = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).user_metadata
        ?.wuwish_version;
    } catch {
      throw new ApiError(401);
    }
    if (issued !== version) throw new ApiError(401);
  }
  return { user, token };
}

export async function admin(req: NextRequest) {
  return (await adminSession(req)).token;
}

export const write = (token: string, action: string, payload: unknown) =>
  supabase('/rest/v1/rpc/catalog_write', { action, payload }, token);

type Media = { image_path: string };
type Signed = { path: string; signedURL: string | null };
export async function signed<T extends Media>(rows: T[]) {
  if (!rows.length) return [];
  const results = await supabase<Signed[]>('/storage/v1/object/sign/' + bucket, {
    expiresIn: 21600,
    paths: rows.map((row) => row.image_path)
  });
  const urls = new Map(results.map((r) => [r.path, r.signedURL]));
  return rows.map((row) => {
    const url = urls.get(row.image_path);
    if (!url?.startsWith('/object/sign/' + bucket + '/')) throw new ApiError(502);
    return { ...row, image_path: origin + '/storage/v1' + url };
  });
}

export async function upload(token: string, file: FormDataEntryValue | null) {
  if (!file || typeof file === 'string') throw new ApiError(400);
  if (file.size > 4194304) throw new ApiError(413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const hex = Buffer.from(bytes.subarray(0, 12)).toString('hex');
  const ext = hex.startsWith('ffd8ff')
    ? 'jpg'
    : hex.startsWith('89504e470d0a1a0a')
      ? 'png'
      : /^47494638(37|39)61/.test(hex)
        ? 'gif'
        : /^52494646.{8}57454250/.test(hex)
          ? 'webp'
          : null;
  if (!ext) throw new ApiError(415);
  // Decode a bounded raster before creating any Storage object. Preserve the original bytes.
  const { default: sharp } = await import('sharp');
  try {
    const image = sharp(bytes, { limitInputPixels: 40_000_000 });
    const meta = await image.metadata();
    if (meta.format !== (ext === 'jpg' ? 'jpeg' : ext)) throw new ApiError(415);
    if (meta.width * meta.height * (meta.pages ?? 1) > 80_000_000) throw new ApiError(413);
    await image.resize(1, 1).raw().toBuffer();
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(415);
  }
  const sha = createHash('sha256').update(bytes).digest('hex');
  const path = 'edits/' + randomUUID() + '/' + sha + '.' + ext;
  await supabase(
    '/storage/v1/object/' + bucket + '/' + path,
    bytes,
    token,
    ext === 'jpg' ? 'image/jpeg' : 'image/' + ext
  );
  return path;
}
