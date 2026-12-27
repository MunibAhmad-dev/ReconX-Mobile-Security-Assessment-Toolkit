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

// A shop with more than 100 pages, to show that every page is read.
const link = (path) => `<li><a href="${path}">${path}</a></li>`;
const CATALOGUE = Array.from({ length: 120 }, (_, i) => `/products/${i + 1}`);
const LINKS = `<ul>${['/products', '/help', '/contact', '/account/login'].map(link).join('')}</ul>`;
const sitemap = (origin) => `<?xml version="1.0"?><urlset>${CATALOGUE.map((p) => `<url><loc>${origin}${p}</loc></url>`).join('')}</urlset>`;
const ROBOTS = 'User-agent: *\nDisallow: /private\n';

const operation = (summary, signIn, parameters) => ({ summary, ...(signIn && { security: [{ login: [] }] }), ...(parameters && { parameters }), responses: { 200: { description: 'OK' } } });
const API = JSON.stringify({
  openapi: '3.1.0', info: { title: 'Practice Shop API', version: '1.0.0' }, servers: [{ url: '/api' }],
  components: { securitySchemes: { login: { type: 'http', scheme: 'bearer' } } },
  paths: {
    '/products': { get: operation('All products'), post: operation('Add a product', true) },
    '/products/{id}': { get: operation('One product', false, [{ name: 'id', in: 'path', required: true, example: 1, schema: { type: 'integer' } }]), delete: operation('Remove a product', true) },
    '/orders': { get: operation('All orders', true), post: operation('Place an order', true) },
    '/customers': { get: operation('All customers', true) },
    '/customers/{id}': { get: operation('One customer', true, [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }]) },
    '/reports/sales': { get: operation('Sales report', true) },
  },
});
const PHP_ERROR = '<br />\n<b>Fatal error</b>:  Uncaught Error: Call to undefined function report() in <b>/var/www/shop/report.php</b> on line <b>12</b><br />';

function insecurePage(path) {
  if (path === '/products' || CATALOGUE.includes(path)) return page('', `Product page ${path}. ${LINKS}`);
  if (path === '/help') return page("<script>const db = 'mysql://shop:not-a-real-password@db.internal/shop';</script>", 'Help. <a href="/uploads/">Uploads</a> <a href="/private/notes">Notes</a>');
  if (path === '/contact') return page('', `Contact. ${PHP_ERROR}`);
  if (path === '/account/login') return page('', 'Sign in');
  if (path === '/uploads/') return '<!doctype html><html><head><title>Index of /uploads/</title></head><body><h1>Index of /uploads/</h1></body></html>';
  return null;
}

function insecure(req, res) {
  const headers = { Server: 'Apache/2.4.49 (Unix)', 'X-Powered-By': 'PHP/7.4.3', 'Content-Type': 'text/html' };
  if (req.headers.origin) Object.assign(headers, { 'Access-Control-Allow-Origin': req.headers.origin, 'Access-Control-Allow-Credentials': 'true' });
  if (req.url === '/.env') return res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end(FAKE_ENV);
  if (req.url === '/.git/HEAD') return res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end('ref: refs/heads/main\n');
  if (req.url === '/app.js') return res.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }).end(FAKE_SCRIPT);
  if (req.url === '/app.js.map') return res.writeHead(200, { ...headers, 'Content-Type': 'application/json' }).end('{"version":3,"sources":["app.ts"],"sourcesContent":["// the original code"]}');
  if (req.url === '/robots.txt') return res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end(ROBOTS);
  if (req.url === '/sitemap.xml') return res.writeHead(200, { ...headers, 'Content-Type': 'application/xml' }).end(sitemap(`http://${req.headers.host}`));
  const json = { ...headers, 'Content-Type': 'application/json' };
  if (req.url === '/openapi.json') return res.writeHead(200, json).end(API);
  if (/^\/api\/(products(\/1)?|orders|customers)$/.test(req.url)) return res.writeHead(200, json).end('[{"id":1,"name":"Example"}]');
  if (req.url === '/api/reports/sales') return res.writeHead(500, headers).end(PHP_ERROR);
  const html = insecurePage(req.url);
  if (html) return res.writeHead(200, headers).end(html);
  if (req.url !== '/') return res.writeHead(404, headers).end('Not found');
  res.writeHead(200, { ...headers, 'Set-Cookie': 'PHPSESSID=demo; Path=/' });
  res.end(page('<script src="https://code.jquery.com/jquery-1.12.4.min.js"></script><script src="/app.js"></script>', `Insecure version. Every problem here is intentional. ${LINKS}`));
}

const visits = new Map();
function secure(req, res) {
  // At most eight visits to the same address in five seconds.
  const now = Date.now();
  const recent = (visits.get(req.url) ?? []).filter((t) => now - t < 5000);
  if (visits.size > 1000) visits.clear();
  visits.set(req.url, [...recent, now]);
  const headers = {
    'Content-Type': 'text/html',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Cross-Origin-Opener-Policy': 'same-origin',
  };
  if (recent.length >= 8) return res.writeHead(429, { ...headers, 'Retry-After': '5' }).end('Too many requests');
  if (req.url === '/app.js') return res.writeHead(200, { ...headers, 'Content-Type': 'text/javascript' }).end('const uploads = {};');
  if (req.url === '/robots.txt') return res.writeHead(200, { ...headers, 'Content-Type': 'text/plain' }).end(ROBOTS);
  if (req.url === '/sitemap.xml') return res.writeHead(200, { ...headers, 'Content-Type': 'application/xml' }).end(sitemap(`http://${req.headers.host}`));
  const json = { ...headers, 'Content-Type': 'application/json' };
  if (req.url === '/openapi.json') return res.writeHead(200, json).end(API);
  if (/^\/api\/products(\/1)?$/.test(req.url)) return res.writeHead(200, json).end('[{"id":1,"name":"Example"}]');
  if (/^\/api\/(orders|customers|reports\/sales)/.test(req.url)) return res.writeHead(401, json).end('{"error":"Sign in first"}');
  if (['/products', '/help', '/contact', '/account/login', ...CATALOGUE].includes(req.url)) return res.writeHead(200, headers).end(page('', `Page ${req.url}. ${LINKS}`));
  if (req.url !== '/') return res.writeHead(404, headers).end('Not found');
  res.writeHead(200, { ...headers, 'Set-Cookie': 'session=demo; Path=/; HttpOnly; Secure; SameSite=Lax' });
  res.end(page('<script src="/app.js"></script>', `Fixed version. The same site after following the ReconX report. ${LINKS}`));
}

export function startLab(ports = [4100, 4101]) {
  return [insecure, secure].map((handler, i) => http.createServer(handler).listen(ports[i], '127.0.0.1'));
}

if (import.meta.main) {
  startLab();
  console.log('Practice targets: http://localhost:4100 (insecure) and http://localhost:4101 (fixed)');
}
