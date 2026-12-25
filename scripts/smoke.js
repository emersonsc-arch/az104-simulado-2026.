'use strict';
/*
 * Smoke test: sobe um servidor estático mínimo (só Node, sem dependências),
 * busca a página e os assets e confere status e marcadores de conteúdo.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const relative = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const filePath = path.join(root, relative);
  if (!filePath.startsWith(root) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404).end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(filePath)] || 'text/plain' });
  fs.createReadStream(filePath).pipe(res);
});

function get(port, urlPath) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: urlPath }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const checks = [
    ['/', 'Simulador de estudo AZ-104'],
    ['/assets/engine.js', 'Az104Engine'],
    ['/assets/questions.js', 'identidade-governanca'],
    ['/assets/app.js', 'az104-simulado-historico'],
    ['/assets/style.css', 'color-scheme: light']
  ];
  let failed = false;
  for (const [urlPath, marker] of checks) {
    const { status, body } = await get(port, urlPath);
    const ok = status === 200 && body.includes(marker);
    console.log(`${ok ? 'OK ' : 'FALHOU'} ${urlPath} (HTTP ${status})`);
    if (!ok) failed = true;
  }
  const missing = await get(port, '/nao-existe.html');
  console.log(`${missing.status === 404 ? 'OK ' : 'FALHOU'} /nao-existe.html (HTTP ${missing.status})`);
  if (missing.status !== 404) failed = true;
  server.close();
  if (failed) process.exit(1);
  console.log('Smoke test passou.');
}

main().catch((error) => {
  console.error(error);
  server.close();
  process.exit(1);
});
