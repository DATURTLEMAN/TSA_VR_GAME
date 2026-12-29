#!/usr/bin/env node
/**
 * Portable static server for the built simulation.
 *
 * Why this exists: the build is an ES-module app, which browsers refuse to load
 * from `file://`, and WebXR only runs in a secure context. So "double-click
 * index.html" cannot work for VR. This script serves a folder over HTTPS on the
 * LAN, which is exactly what a headset needs, with no npm dependencies — Node
 * itself is the only requirement, so the same file can sit on a USB stick next
 * to the build.
 *
 *   node scripts/serve.mjs dist            # serve the local build
 *   node tools/serve.mjs simulation        # serve the USB copy
 *   node scripts/serve.mjs dist --port=9443
 *   node scripts/serve.mjs dist --http     # no certificate, no VR
 *
 * A self-signed certificate covering localhost and this machine's LAN addresses
 * is generated once with openssl and cached in `.cert/` beside this script. If
 * openssl is missing the server falls back to plain HTTP: the simulation still
 * runs (including every desktop interaction) but the headset cannot start an XR
 * session over a non-secure origin.
 */

import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));

const MIME_TYPES = new Map(
  Object.entries({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.mp4': 'video/mp4',
  }),
);

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const positional = args.filter((arg) => !arg.startsWith('--'));
const portFlag = args.find((arg) => arg.startsWith('--port='));

const PORT = Number(portFlag?.slice('--port='.length)) || 8443;
const ROOT = resolve(process.cwd(), positional[0] ?? 'dist');
const USE_HTTP = flags.has('--http');

function fail(message) {
  console.error(`\n  ${message}\n`);
  process.exit(1);
}

if (!existsSync(join(ROOT, 'index.html'))) {
  fail(
    `No index.html in ${ROOT}.\n  Build first (npm run build), or point at the folder that holds index.html.`,
  );
}

function lanAddresses() {
  const found = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) found.push(entry.address);
    }
  }
  return found;
}

/**
 * Generate a certificate that covers localhost and every LAN address.
 *
 * Regenerated when this machine's addresses change: a headset opens the page by
 * IP, and a certificate that does not list the current address produces a
 * hostname mismatch, which browsers refuse to let you skip (unlike the
 * "self-signed" warning, which has a Proceed button).
 */
function loadCertificate() {
  const certDir = join(SCRIPT_DIR, '.cert');
  const keyPath = join(certDir, 'key.pem');
  const certPath = join(certDir, 'cert.pem');
  const stampPath = join(certDir, 'addresses.json');

  try {
    const addresses = lanAddresses();

    if (existsSync(keyPath) && existsSync(certPath)) {
      let covered = null;
      try {
        covered = JSON.parse(readFileSync(stampPath, 'utf8'));
      } catch {
        covered = null;
      }
      const stillCovers = Array.isArray(covered) && addresses.every((a) => covered.includes(a));
      if (stillCovers) {
        return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
      }
    }

    mkdirSync(certDir, { recursive: true });
    const altNames = ['DNS:localhost', 'IP:127.0.0.1', 'IP:::1']
      .concat(addresses.map((address) => `IP:${address}`))
      .join(',');

    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-keyout',
        keyPath,
        '-out',
        certPath,
        '-days',
        '3650',
        '-subj',
        '/CN=VR Medical Simulation',
        '-addext',
        `subjectAltName=${altNames}`,
      ],
      { stdio: 'ignore' },
    );

    try {
      writeFileSync(stampPath, JSON.stringify(addresses));
    } catch {
      // Harmless: without the stamp the certificate is simply regenerated next time.
    }

    return { key: readFileSync(keyPath), cert: readFileSync(certPath) };
  } catch {
    return null;
  }
}

function resolveRequestPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  } catch {
    return null;
  }

  const target = normalize(join(ROOT, decoded));
  // Refuse anything that escapes the served folder.
  if (target !== ROOT && !target.startsWith(ROOT + sep)) return null;
  return target;
}

function send(response, status, body, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers,
  });
  response.end(body);
}

function handle(request, response) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    send(response, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    return;
  }

  const urlPath = request.url?.split('?')[0] ?? '/';
  const target = resolveRequestPath(urlPath);
  if (!target) {
    send(response, 403, 'Forbidden');
    return;
  }

  let filePath = target;
  try {
    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, 'index.html');
    }
  } catch {
    send(response, 404, 'Not found');
    return;
  }

  // Unknown paths without an extension fall back to the shell, so a deep link
  // or a scope-relative start URL still boots the app.
  if (!existsSync(filePath)) {
    if (extname(urlPath)) {
      send(response, 404, 'Not found');
      return;
    }
    filePath = join(ROOT, 'index.html');
    if (!existsSync(filePath)) {
      send(response, 404, 'Not found');
      return;
    }
  }

  let stat;
  try {
    stat = statSync(filePath);
  } catch {
    send(response, 404, 'Not found');
    return;
  }

  const name = filePath.slice(ROOT.length + 1).split(sep).join('/');
  const immutable = name.startsWith('assets/');
  const headers = {
    'Content-Type': MIME_TYPES.get(extname(filePath).toLowerCase()) ?? 'application/octet-stream',
    'Content-Length': stat.size,
    // Hashed assets never change; the shell and worker must always be rechecked
    // so a rebuilt folder is picked up on the next load.
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Accept-Ranges': 'none',
    // Required for the service worker scope, harmless elsewhere.
    'Service-Worker-Allowed': '/',
  };

  response.writeHead(200, headers);
  if (request.method === 'HEAD') {
    response.end();
    return;
  }

  const stream = createReadStream(filePath);
  stream.on('error', () => response.destroy());
  stream.pipe(response);
}

const certificate = USE_HTTP ? null : loadCertificate();
const server = certificate
  ? createHttpsServer({ key: certificate.key, cert: certificate.cert }, handle)
  : createHttpServer(handle);

const scheme = certificate ? 'https' : 'http';
const addresses = lanAddresses();

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    fail(`Port ${PORT} is already in use. Try --port=${PORT + 1}.`);
  }
  fail(error.message);
});

server.listen(PORT, '0.0.0.0', () => {
  const lines = [];
  lines.push('');
  lines.push('  VR Medical Simulation — local server');
  lines.push(`  serving  ${ROOT}`);
  lines.push('');
  lines.push(`  this machine     ${scheme}://localhost:${PORT}/`);
  for (const address of addresses) {
    lines.push(`  headset on LAN   ${scheme}://${address}:${PORT}/`);
  }
  lines.push('');
  if (certificate) {
    lines.push('  The certificate is self-signed: the headset browser will warn once.');
    lines.push('  Choose "Advanced" / "Proceed" and it is remembered for this address.');
  } else {
    lines.push('  Running without a certificate, so no VR session can start.');
    lines.push('  Install openssl and rerun to serve HTTPS.');
  }
  lines.push('');
  lines.push('  Ctrl+C to stop.');
  lines.push('');
  console.log(lines.join('\n'));
});
