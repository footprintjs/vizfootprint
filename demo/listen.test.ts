import http from 'node:http';
import { networkInterfaces } from 'node:os';
import { afterEach, expect, it } from 'vitest';
import { listen, onlyThisComputer } from './listen.mjs';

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
