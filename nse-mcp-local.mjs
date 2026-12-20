// Run:  node nse-mcp-local.mjs   (Node 18+, keep nse-mcp-worker.js in the same folder)
// App URL:  http://localhost:8787/cmmkt/mcp
import http from 'node:http';
import { Readable } from 'node:stream';
import relay from './nse-mcp-worker.js';

http.createServer(async (q, s) => {
  const chunks = [];
  for await (const c of q) chunks.push(c);
  const r = await relay.fetch(new Request('http://localhost:8787' + q.url, {
    method: q.method, headers: q.headers,
    body: q.method === 'POST' ? Buffer.concat(chunks) : undefined,
  }));
  s.writeHead(r.status, Object.fromEntries(r.headers));
  if (r.body) Readable.fromWeb(r.body).on('error', () => s.end()).pipe(s);
  else s.end();
}).listen(8787, '127.0.0.1', () => console.log('NSE relay on http://localhost:8787/cmmkt/mcp'));
