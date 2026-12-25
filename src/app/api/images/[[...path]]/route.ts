import { readJson, readUpload } from '@/server/requestBody';
import { enToNameMap } from '@/constants/categories';
import { NextRequest, NextResponse } from 'next/server';
import type { ProductSearchResponse } from '@/types/product';
import { admin, ApiError, fail, json, signed, supabase, upload, write } from '@/server/supabase';

export const dynamic = 'force-dynamic';

const validId = /^[a-f0-9]{32}$/;
const segment = (req: NextRequest) =>
  req.nextUrl.pathname.slice('/api/images'.length).replace(/^\//, '');

function query(params: URLSearchParams) {
  const page_size = Number(params.get('page_size') ?? 25);
  const page_number = Number(params.get('page_number') ?? 1);
  if (
    !Number.isInteger(page_size) ||
    page_size < 1 ||
    page_size > 100 ||
    !Number.isInteger(page_number) ||
    page_number < 1 ||
    page_number > 100000
  )
    throw new ApiError(400);
  const q: Record<string, number | string | boolean> = { page_size, page_number };
  for (const key of ['category', 'name', 'number', 'depot', 'title', 'business_type']) {
    const value = params.get(key);
    if (value && value.length > 120) throw new ApiError(400);
    if (value) q[key] = value;
  }
  for (const key of ['is_random', 'is_search_bar', 'newest']) q[key] = params.get(key) === 'true';
  return q;
}

export async function GET(req: NextRequest) {
  try {
    const path = segment(req);
    const search = path === 'search';
    const id = path.replace(/\.(png|jpg|jpeg|webp|gif)$/i, '');
    if (!search && !validId.test(id)) throw new ApiError(404);
    const params = req.nextUrl.searchParams;
    const q = search ? query(params) : { image_id: id, page_size: 1 };
    const result = await supabase<ProductSearchResponse>('/rest/v1/rpc/catalog_search', { q });
    const results = await signed(result.results);
    if (search) return json({ ...result, results });
    if (!results.length) throw new ApiError(404);
    if (params.get('details') === 'true') return json(results[0]);
    return NextResponse.redirect(results[0].image_path, {
      headers: { 'Cache-Control': 'private, no-store' }
    });
  } catch (err) {
    return fail(err);
  }
}

async function save(req: NextRequest) {
  try {
    const token = await admin(req);
    const create = req.method === 'POST';
    const id = segment(req);
    if (create ? id !== 'upload' : !validId.test(id)) throw new ApiError(404);
    const data = await readUpload(req);
    const info: Record<string, string> = {};
    for (const key of [
      'category',
      'name',
      'number',
      'depot',
      'title',
      'content',
      'price',
      'status'
    ]) {
      const value = data.get(key);
      if (value === null || value === 'undefined') continue;
      if (typeof value !== 'string' || value.length > (key === 'content' ? 10000 : 500))
        throw new ApiError(400);
      info[key] = value;
    }
    if (data.has('business_type') && data.get('business_type') !== 'rent') throw new ApiError(400);
    if (create && (!info.name?.trim() || !info.category || !info.title?.trim()))
      throw new ApiError(400);
    if (info.category !== undefined) {
      const categories = info.category.split(',').map((slug) => slug.trim());
      if (
        categories.length > 4 ||
        new Set(categories).size !== categories.length ||
        categories.some((slug) => !Object.hasOwn(enToNameMap, slug))
      )
        throw new ApiError(400);
      info.category = categories.join(',');
    }
    if (info.name !== undefined && !info.name.trim()) throw new ApiError(400);
    const path = create || data.has('image') ? await upload(token, data.get('image')) : undefined;
    return json(
      await write(token, create ? 'create' : 'update', {
        image_id: create ? undefined : id,
        info,
        path
      })
    );
  } catch (err) {
    return fail(err);
  }
}
export { save as POST, save as PUT };

export async function DELETE(req: NextRequest) {
  try {
    const token = await admin(req);
    const id = segment(req);
    const body = id ? { image_ids: [id] } : await readJson(req, 256 * 1024);
    if (!body || typeof body !== 'object' || !('image_ids' in body)) throw new ApiError(400);
    const ids = body.image_ids;
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 4485 ||
      new Set(ids).size !== ids.length ||
      ids.some((v) => typeof v !== 'string' || !validId.test(v))
    )
      throw new ApiError(400);
    return json(await write(token, 'delete', { image_ids: ids }));
  } catch (err) {
    return fail(err);
  }
}
