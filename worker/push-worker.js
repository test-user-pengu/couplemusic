/**
 * Zero-dependency Cloudflare Worker (Free Plan, no card required) for innocent
 * wakeup Web Push pings between exactly 2 paired devices.
 *
 * Bindings required in Cloudflare Dashboard:
 *   - KV Namespace: PUSH_KV
 *   - Secret: VAPID_PRIVATE_JWK  (JSON string of P-256 private JWK)
 *   - Var:    VAPID_PUBLIC_KEY   (base64url uncompressed 65-byte public key)
 *   - Var:    VAPID_SUBJECT      (e.g. "mailto:you@example.com")
 *   - Var:    ALLOWED_ORIGIN     (e.g. "https://test-user-pengu.github.io")
 *
 * Sends EMPTY push pings only — zero song names, chats, photos, or 18+ content ever touch this Worker.
 */

function b64UrlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createVapidAuthHeader(endpoint, env) {
  const origin = new URL(endpoint).origin;
  const header = b64UrlEncode(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const claims = b64UrlEncode(
    new TextEncoder().encode(JSON.stringify({ aud: origin, exp, sub: env.VAPID_SUBJECT || 'mailto:noreply@example.com' }))
  );
  const signingInput = `${header}.${claims}`;

  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(signingInput))
  );
  const jwt = `${signingInput}.${b64UrlEncode(sig)}`;
  return `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`;
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function corsHeaders(request, env) {
  const allowed = env.ALLOWED_ORIGIN || '*';
  const reqOrigin = request.headers.get('Origin') || '';
  const allow = allowed === '*' ? '*' : reqOrigin === allowed ? reqOrigin : allowed;
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/vapid-public-key') {
      return new Response(JSON.stringify({ publicKey: env.VAPID_PUBLIC_KEY || '' }), {
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    }

    if (request.method === 'POST' && url.pathname === '/register') {
      const body = await request.json();
      const { coupleId, role, coupleToken, subscription } = body || {};
      if (!coupleId || (role !== 'A' && role !== 'B') || !coupleToken || !subscription?.endpoint) {
        return new Response('Invalid register payload', { status: 400, headers: cors });
      }
      const tokenHash = await sha256Hex(coupleToken);
      const kvKey = `couple:${coupleId}`;
      const existing = (await env.PUSH_KV.get(kvKey, 'json')) || { tokenHash, subs: {} };
      // Reject any 3rd device or wrong coupleToken.
      if (existing.tokenHash !== tokenHash) {
        return new Response('Forbidden (couple token mismatch)', { status: 403, headers: cors });
      }
      existing.subs[role] = { endpoint: subscription.endpoint };
      await env.PUSH_KV.put(kvKey, JSON.stringify(existing));
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    }

    if (request.method === 'POST' && url.pathname === '/ping') {
      const body = await request.json();
      const { coupleId, fromRole, coupleToken } = body || {};
      if (!coupleId || (fromRole !== 'A' && fromRole !== 'B') || !coupleToken) {
        return new Response('Invalid ping payload', { status: 400, headers: cors });
      }
      const tokenHash = await sha256Hex(coupleToken);
      const data = await env.PUSH_KV.get(`couple:${coupleId}`, 'json');
      if (!data) return new Response('Partner notifications not enabled yet', { status: 404, headers: cors });
      if (data.tokenHash !== tokenHash) {
        return new Response('Forbidden', { status: 403, headers: cors });
      }
      const targetRole = fromRole === 'A' ? 'B' : 'A';
      const target = data.subs?.[targetRole];
      if (!target?.endpoint) {
        return new Response('Partner has not enabled notifications yet', { status: 404, headers: cors });
      }

      const auth = await createVapidAuthHeader(target.endpoint, env);
      const pushRes = await fetch(target.endpoint, {
        method: 'POST',
        headers: {
          Authorization: auth,
          TTL: '60',
          Urgency: 'high',
          'Content-Length': '0'
        }
      });
      if (!pushRes.ok && pushRes.status !== 201) {
        return new Response(`Push service status ${pushRes.status}`, { status: 502, headers: cors });
      }
      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...cors, 'Content-Type': 'application/json' }
      });
    }

    return new Response('Not found', { status: 404, headers: cors });
  }
};
