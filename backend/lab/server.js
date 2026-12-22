/**
 * ReconX practice target: a small, deliberately misconfigured shop.
 *
 *   npm run lab      → http://localhost:4100  (insecure version)
 *                      http://localhost:4101  (the same site after the fixes)
 *
 * It listens on this computer only and every "secret" below is fake. It exists
 * so scans can be shown offline, without touching a real site.
 */
import http from 'node:http';

const page = (scripts, note) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Practice Shop</title>${scripts}</head>
<body style="font-family:system-ui;max-width:640px;margin:60px auto"><h1>Practice Shop</h1><p>${note}</p></body></html>`;

const FAKE_ENV = 'APP_NAME=practice-shop\nDB_PASSWORD=not-a-real-password\nAPI_KEY=fake-key-for-the-lab\n';

// The key is the example from Amazon's own documentation.
const FAKE_SCRIPT = "const uploads = { key: 'AKIAIOSFODNN7EXAMPLE' };\n//# sourceMappingURL=app.js.map\n";

function insecure(req, res) {
  const headers = { Server: 'Apache/2.4.49 (Unix)', 'X-Powered-By': 'PHP/7.4.3', 'Content-Type': 'text/html' };
  if (req.headers.origin) Object.assign(headers, { 'Access-Control-Allow-Origin': req.headers.origin, 'Access-Control-Allow-Credentials': 'true' });
  if (req.url === '/.env') return res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end(FAKE_ENV);
  if (req.url === '/.git/HEAD') return res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end('ref: refs/heads/main\n');
  if (req.url === '/app.js') return res.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }).end(FAKE_SCRIPT);
  if (req.url === '/app.js.map') return res.writeHead(200, { ...headers, 'Content-Type': 'application/json' }).end('{"version":3,"sources":["app.ts"],"sourcesContent":["// the original code"]}');
  if (req.url !== '/') return res.writeHead(404, headers).end('Not found');
  res.writeHead(200, { ...headers, 'Set-Cookie': 'PHPSESSID=demo; Path=/' });
  res.end(page('<script src="https://code.jquery.com/jquery-1.12.4.min.js"></script><script src="/app.js"></script>', 'Insecure version. Every problem here is intentional.'));
}

const recent = [];
function secure(req, res) {
  const now = Date.now();
  while (recent.length && now - recent[0] > 5000) recent.shift();
  recent.push(now);
  const headers = {
    'Content-Type': 'text/html',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  };
  if (recent.length > 20) return res.writeHead(429, { ...headers, 'Retry-After': '5' }).end('Too many requests');
  if (req.url === '/app.js') return res.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }).end('const uploads = {};');
  if (req.url !== '/') return res.writeHead(404, headers).end('Not found');
  res.writeHead(200, { ...headers, 'Set-Cookie': 'session=demo; Path=/; HttpOnly; Secure; SameSite=Lax' });
  res.end(page('<script src="/app.js"></script>', 'Fixed version. The same site after following the ReconX report.'));
}

export function startLab(ports = [4100, 4101]) {
  return [insecure, secure].map((handler, i) => http.createServer(handler).listen(ports[i], '127.0.0.1'));
}

if (import.meta.main) {
  startLab();
  console.log('Practice targets: http://localhost:4100 (insecure) and http://localhost:4101 (fixed)');
}
