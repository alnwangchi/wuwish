import type { NextRequest } from 'next/server';
import { admin, fail, json, supabase } from '@/server/supabase';
import type { ProductStats } from '@/types/product';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const token = await admin(req);
    return json(await supabase<ProductStats>('/rest/v1/rpc/admin_product_stats', {}, token));
  } catch (err) {
    return fail(err);
  }
}
