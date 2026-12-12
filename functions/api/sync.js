export async function onRequest(context) {
  const { request, env } = context;
  const headers = { 'Content-Type': 'application/json' };

  // 1. Verify secret passcode from header
  const passcode = request.headers.get('x-sync-passcode');
  if (!env.SYNC_PASSCODE || passcode !== env.SYNC_PASSCODE) {
    return new Response(JSON.stringify({ error: 'Invalid sync passcode' }), {
      status: 401,
      headers,
    });
  }

  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || 'kuari-22dec').replace(/[^a-zA-Z0-9-_]/g, '');
  const baseUrl = `${env.SUPABASE_URL}/rest/v1/trek_checklists`;
  const sbHeaders = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  };

  // 2. GET: Load saved checklist state
  if (request.method === 'GET') {
    const res = await fetch(`${baseUrl}?slug=eq.${encodeURIComponent(slug)}&select=payload,updated_at`, {
      headers: sbHeaders,
    });
    if (!res.ok) {
      return new Response(JSON.stringify({ error: 'Supabase fetch failed' }), { status: 502, headers });
    }
    const rows = await res.json();
    return new Response(JSON.stringify(rows[0] || { payload: null }), { status: 200, headers });
  }

  // 3. POST: Upsert checklist state
  if (request.method === 'POST') {
    const body = await request.json();
    const res = await fetch(`${baseUrl}?on_conflict=slug`, {
      method: 'POST',
      headers: {
        ...sbHeaders,
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify({
        slug,
        payload: body.payload,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      return new Response(JSON.stringify({ error: 'Supabase save failed' }), { status: 502, headers });
    }
    const saved = await res.json();
    return new Response(JSON.stringify({ ok: true, updated_at: saved[0]?.updated_at }), {
      status: 200,
      headers,
    });
  }

  return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405, headers });
}
