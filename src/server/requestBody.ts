import 'server-only';
import type { NextRequest } from 'next/server';
import { ApiError } from './supabase';

// Bound the actual stream as well as Content-Length, which can be absent on chunked requests.
async function readBody(req: NextRequest, type: string, limit: number) {
  const contentType = req.headers.get('content-type') ?? '';
  if (contentType.split(';')[0].trim().toLowerCase() !== type) throw new ApiError(415);
  if (Number(req.headers.get('content-length')) > limit) throw new ApiError(413);
  if (!req.body) throw new ApiError(400);

  let size = 0;
  const stream = req.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > limit) throw new ApiError(413);
        controller.enqueue(chunk);
      }
    })
  );
  return new Response(stream, { headers: { 'content-type': contentType } });
}

export async function readJson(req: NextRequest, limit = 16 * 1024): Promise<unknown> {
  const body = await readBody(req, 'application/json', limit);
  try {
    return await body.json();
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(400);
  }
}

export async function readUpload(req: NextRequest) {
  const body = await readBody(req, 'multipart/form-data', 4 * 1024 * 1024 + 128 * 1024);
  try {
    const data = await body.formData();
    const fields = Array.from(data.keys());
    if (new Set(fields).size !== fields.length || fields.length > 16) throw new ApiError(400);
    return data;
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(400);
  }
}
