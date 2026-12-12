import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fileURLToPath } from 'node:url';
import { educationPage } from '../build.mjs';
import { model, provider } from './agent.mjs';
import { chatHost } from './host.mjs';

export function localProvider(file) {
  const env = file ? parseEnv(readFileSync(file, 'utf8')) : process.env;
  if (!env.ANTHROPIC_API_KEY || (env.LLM_MODEL && env.LLM_MODEL !== model) ||
      [process.env, env].some(e => e.ANTHROPIC_BASE_URL || e.ANTHROPIC_AUTH_TOKEN)) {
    throw Error('Configure a direct Anthropic key for Claude Haiku 4.5 on the server.');
  }
  return provider(env.ANTHROPIC_API_KEY);
}

async function read(req) {
  const blocks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8192) throw Error('Payload too large');
    blocks.push(chunk);
  }
  return JSON.parse(Buffer.concat(blocks).toString('utf8'));
}

export async function serve({ port, chat, page }) {
  const html = page ?? await educationPage({ live: true });
  const server = createServer(async (req, res) => {
    const reply = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data ?? { error: status }));
    };
    const origin = 'http://127.0.0.1:' + server.address().port;
    if ('http://' + req.headers.host !== origin) return reply(403);
    if (req.method === 'GET' && ['/', '/education', '/education/'].includes(req.url)) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'none'; base-uri 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'",
      });
      return res.end(html);
    }
    if (req.url === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (req.method !== 'POST' || req.url !== '/education/chat') return reply(404);
    if (req.headers.origin !== origin || req.headers['content-type']?.split(';')[0] !== 'application/json') return reply(403);
    let input;
    try { input = await read(req); } catch { return reply(400); }
    const closed = new AbortController();
    res.on('close', () => { if (!res.writableEnded) closed.abort(); });
    const signal = AbortSignal.any([closed.signal, AbortSignal.timeout(50000)]);
    try {
      const [status, result] = await chat(input, signal);
      if (!closed.signal.aborted) reply(status, result);
    } catch (error) {
      if (!closed.signal.aborted) {
        console.warn('Chat failed', error.name, Number(error.status) || '');
        reply(signal.aborted ? 504 : error.status === 429 ? 429 : 502);
      }
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return server;
}

if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const live = localProvider(process.env.EDUCATION_ENV_FILE);
  const { openDirectory } = await import('../query/directory.mjs');
  const db = await openDirectory();
  const findings = process.env.EDUCATION_STORY ?
    JSON.parse(readFileSync(process.env.EDUCATION_STORY, 'utf8')) : [];
  const server = await serve({ port: Number(process.env.PORT ?? 5254), chat: chatHost(live, { db }),
    page: await educationPage({ live: true, findings }) });
  const stop = () => server.close(() => { void db.close(); });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  console.log('UAE Education · AgentFootprint · ' + model + ' · http://127.0.0.1:' + server.address().port + '/education');
}
