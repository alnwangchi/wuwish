import { NextRequest } from 'next/server';
import { admin, ApiError, fail, json, signed, supabase, upload, write } from '@/server/supabase';

export const dynamic = 'force-dynamic';

type Banner = { key: string; order: number; image_path: string; imageAlt: string | null };
export async function GET() {
  try {
    const rows = await supabase<Banner[]>('/rest/v1/rpc/catalog_banners', {});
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
    const data = await req.formData();
    return json({ path: await upload(token, data.get('image')) });
  } catch (err) {
    return fail(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const token = await admin(req);
    const rows = await req.json();
    if (!Array.isArray(rows) || rows.length !== 7) throw new ApiError(400);
    await write(token, 'banners', rows);
    return json({ success: true });
  } catch (err) {
    return fail(err);
  }
}
