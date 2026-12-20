// CORS relay for NSE MCP only. Runs as a Cloudflare Worker, or locally via nse-mcp-local.mjs
const UPSTREAM = 'https://mcp.nseindia.in';

export default {
  async fetch(req) {
    const cors = {
      'Access-Control-Allow-Origin': req.headers.get('Origin') || '*',
      'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version',
      'Access-Control-Expose-Headers': 'Mcp-Session-Id, WWW-Authenticate',
      'Access-Control-Allow-Private-Network': 'true',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const { pathname, search } = new URL(req.url);
    const headers = new Headers();
    for (const h of ['content-type', 'accept', 'authorization', 'mcp-session-id', 'mcp-protocol-version']) {
      const v = req.headers.get(h);
      if (v) headers.set(h, v);
    }
    try {
      const body = req.method === 'POST' ? await req.arrayBuffer() : undefined;
      // string concat keeps the host fixed, whatever the path is
      const r = await fetch(UPSTREAM + pathname + search, { method: req.method, headers, body });
      const out = new Headers(cors);
      for (const h of ['content-type', 'mcp-session-id', 'www-authenticate']) {
        const v = r.headers.get(h);
        if (v) out.set(h, v);
      }
      return new Response(r.body, { status: r.status, headers: out });
    } catch (e) {
      return new Response('Relay could not reach NSE: ' + e.message, { status: 502, headers: cors });
    }
  },
};
