import { readJson, readUpload } from '@/server/requestBody';
import type { BannerRecord } from '@/types/banner';
import { NextRequest } from 'next/server';
import { admin, ApiError, fail, json, signed, supabase, upload, write } from '@/server/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const rows = await supabase<BannerRecord[]>('/rest/v1/rpc/catalog_banners', {});
    return json(
      (await signed(rows)).map(({ image_path, ...row }) => ({ ...row, image: image_path }))
    );
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = await admin(req);
    const data = await readUpload(req);
    return json({ path: await upload(token, data.get('image')) });
  } catch (err) {
    return fail(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const token = await admin(req);
    const rows = await readJson(req);
    if (!Array.isArray(rows) || rows.length !== 7) throw new ApiError(400);
    if (
      rows.some(
        (row) =>
          !row ||
          typeof row.key !== 'string' ||
          !row.key ||
          (row.path !== undefined &&
            (typeof row.path !== 'string' ||
              !/^edits\/[a-f0-9-]{36}\/[a-f0-9]{64}\.(png|jpg|gif|webp)$/.test(row.path)))
      ) ||
      new Set(rows.map((row) => row.key)).size !== rows.length
    )
      throw new ApiError(400);
    await write(token, 'banners', rows);
    return json({ success: true });
  } catch (err) {
    return fail(err);
  }
}
