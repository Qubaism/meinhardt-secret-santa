import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import app from './app.mjs';
import { openDatabase } from './database.mjs';

const port = process.env.PORT || 3000;
const origin = new URL(process.env.PUBLIC_ORIGIN || 'http://localhost:' + port + '/').origin;
const smtp = process.env.SMTP_URL && (await import('nodemailer')).default.createTransport(process.env.SMTP_URL, {
  connectionTimeout: 20000, socketTimeout: 30000,
});
const env = {
  ...process.env,
  PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN || origin + '/',
  MAIL_FROM: smtp ? process.env.MAIL_FROM : '',
  DB: openDatabase(process.env.DB_PATH || 'secret-santa.sqlite'),
  EMAIL: { send: email => smtp.sendMail(email) },
};

const assets = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
};

createServer(async (incoming, outgoing) => {
  try {
    const url = new URL(incoming.url, origin);
    if (url.pathname.startsWith('/api/')) {
      outgoing.setHeader('Vary', 'Origin');
      if (incoming.headers.origin === origin) {
        outgoing.setHeader('Access-Control-Allow-Origin', origin);
        outgoing.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        outgoing.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      }
      if (incoming.method === 'OPTIONS') return outgoing.writeHead(204).end();
      const body = [];
      let size = 0;
      for await (const part of incoming) {
        size += part.length;
        if (size > 4096) return outgoing.writeHead(413).end();
        body.push(part);
      }
      const method = incoming.method;
      const headers = new Headers(incoming.headers);
      if (!headers.has('origin') && origin === url.origin && headers.get('sec-fetch-site') === 'same-origin') {
        headers.set('origin', origin);
      }
      const request = new Request(url, {
        method, headers, body: method === 'POST' ? Buffer.concat(body) : undefined,
      });
      const response = await app.fetch(request, env);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      return outgoing.end(await response.text());
    }
    if (incoming.method !== 'GET' || !Object.hasOwn(assets, url.pathname)) return outgoing.writeHead(404).end();
    const [filename, contentType] = assets[url.pathname];
    const bytes = await readFile(new URL('public/' + filename, import.meta.url));
    outgoing.writeHead(200, { 'Content-Type': contentType + '; charset=utf-8', 'Referrer-Policy': 'no-referrer' });
    outgoing.end(bytes);
  } catch {
    outgoing.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    outgoing.end(JSON.stringify({ message: 'Something went wrong. Please try again.' }));
  }
}).listen(port, () => console.log('Secret Santa listening on port ' + port));

let running = false;
async function checkDraw() {
  if (running) return;
  running = true;
  try { await app.scheduled(null, env); }
  catch { console.error('Secret Santa draw check failed. Retrying in one minute.'); }
  finally { running = false; }
}
setInterval(checkDraw, 60_000);
void checkDraw();


