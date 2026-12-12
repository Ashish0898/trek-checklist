const JSON_HEADERS = { 'Content-Type': 'application/json' };

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: JSON_HEADERS,
  });
}

/**
 * Handle GET/POST checklist sync requests against Supabase REST API.
 * Preserves the behavior of the original /api/sync Pages Function.
 */
async function handleSyncRequest(request, env) {
  const passcode = request.headers.get('x-sync-passcode');
  if (!env.SYNC_PASSCODE || passcode !== env.SYNC_PASSCODE) {
    return jsonResponse({ error: 'Invalid sync passcode' }, 401);
  }

  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || 'kuari-22dec').replace(/[^a-zA-Z0-9-_]/g, '');
  const baseUrl = `${env.SUPABASE_URL}/rest/v1/trek_checklists`;
  const sbHeaders = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  };

  if (request.method === 'GET') {
    const res = await fetch(
      `${baseUrl}?slug=eq.${encodeURIComponent(slug)}&select=payload,updated_at`,
      { headers: sbHeaders },
    );
    if (!res.ok) {
      return jsonResponse({ error: 'Supabase fetch failed' }, 502);
    }
    const rows = await res.json();
    return jsonResponse(rows[0] || { payload: null }, 200);
  }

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
      return jsonResponse({ error: 'Supabase save failed' }, 502);
    }
    const saved = await res.json();
    return jsonResponse({ ok: true, updated_at: saved[0]?.updated_at }, 200);
  }

  return jsonResponse({ error: 'Method not allowed' }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/sync') {
      return handleSyncRequest(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
