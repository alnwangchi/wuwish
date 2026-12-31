// Only runs inside Edge Functions. Never expose this key to the website.
export async function rpc(name: string, args: Record<string, unknown> = {}) {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('database_configuration_missing');
  const result = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(10000)
  });
  if (!result.ok) throw new Error('database_rpc_failed');
  return result.status === 204 ? null : result.json();
}
