import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { askedByOwnPage, listen, onlyThisComputer } from './listen.mjs';

const open: http.Server[] = [];
async function start(host?: string) {
  const server = http.createServer((_req, res) => res.end('ours'));
  const at = await listen(server, 0, host);
  open.push(server);
  return { server, ...at, address: (server.address() as { address: string }).address };
}
afterEach(() => { for (const server of open.splice(0)) server.close(); });

it.each([undefined, ''])('listens on this computer only when the host is %j', async host => {
  const at = await start(host);
  expect(at.address).toBe('127.0.0.1');
  expect(at.url).toBe(`http://127.0.0.1:${at.port}`);
  expect(onlyThisComputer(at.server)).toBe(true);
});

it('listens elsewhere on request, and names that host in its address', async () => {
  const everywhere = await start('0.0.0.0');
  expect(everywhere.url).toBe(`http://0.0.0.0:${everywhere.port}`);
  expect(onlyThisComputer(everywhere.server)).toBe(false);
  const named = await start('localhost');
  expect(named.url).toBe(`http://localhost:${named.port}`);
  expect(onlyThisComputer(named.server)).toBe(true);
});

const hasIPv6 = Object.values(networkInterfaces()).flat().some(at => at?.address === '::1');
it.skipIf(!hasIPv6)('writes an IPv6 host in brackets', async () => {
  const at = await start('::1');
  expect(new URL(at.url).port).toBe(String(at.port));
  expect(onlyThisComputer(at.server)).toBe(true);
});

it('reports a port that is taken', async () => {
  const { port } = await start();
  await expect(listen(http.createServer(), port)).rejects.toMatchObject({ code: 'EADDRINUSE' });
});

describe('askedByOwnPage', () => {
  /** What the rule says of a request with these headers, sent for real. */
  function asked(method: string, headers: Record<string, string>, startedOn?: string) {
    return new Promise<string>((resolve, reject) => {
      const server = http.createServer((req, res) => res.end(String(askedByOwnPage(req, startedOn))));
      open.push(server);
      void listen(server, 0).then(({ port }) => http.request({ host: '127.0.0.1', port, method, headers, setHost: false }, res => {
        let said = '';
        res.on('data', chunk => { said += chunk; }).on('end', () => resolve(said));
      }).once('error', reject).end(), reject);
    });
  }

  it('answers its own page and a program outside a browser, at every fixed address', async () => {
    for (const host of ['127.0.0.1:5181', 'localhost:5181', 'LOCALHOST', '[::1]:5181', '192.168.1.7:5181', '[fe80::1]']) {
      expect(await asked('POST', { host, origin: `http://${host}` }), host).toBe('true');
      expect(await asked('POST', { host }), host).toBe('true');
      expect(await asked('GET', { host }), host).toBe('true');
    }
  });

  it.each(['https://elsewhere.example', 'http://localhost:1', 'http://127.0.0.1', 'https://127.0.0.1:5181', 'null', ''])('refuses what the page %j sends', async origin => {
    expect(await asked('POST', { host: '127.0.0.1:5181', origin })).toBe('false');
    expect(await asked('GET', { host: '127.0.0.1:5181', origin })).toBe('false');
  });

  it('refuses a name that a web page could have pointed here, for reading too', async () => {
    for (const host of ['elsewhere.example:5181', 'localhost.elsewhere.example', '127.0.0.1.elsewhere.example:5181', '']) {
      for (const startedOn of [undefined, '', '0.0.0.0', 'my-computer.example']) {
        expect(await asked('POST', { host, origin: `http://${host}` }, startedOn), host).toBe('false');
        expect(await asked('GET', { host }, startedOn), host).toBe('false');
      }
    }
  });

  it('answers to the name it was started on', async () => {
    const host = 'my-computer.example:5181';
    expect(await asked('POST', { host, origin: `http://${host}` }, 'My-Computer.example')).toBe('true');
    expect(await asked('GET', { host }, 'my-computer.example')).toBe('true');
    expect(await asked('POST', { host, origin: 'http://elsewhere.example:5181' }, 'my-computer.example')).toBe('false');
  });
});
