/**
 * Where the demos and the UI gallery listen: on this computer only. The agent demo holds a person's key and asks for no
 * login, so another address is a choice somebody makes. On every address another program may also already answer on the
 * same port at 127.0.0.1. By hand the choice is `VIZ_DEMO_HOST`, for example `VIZ_DEMO_HOST=0.0.0.0`.
 */
export const LOCAL_HOST = '127.0.0.1';

/**
 * Listen and name the address. An empty host counts as none: Node would read it as every address.
 * @param {import('node:http').Server} server
 * @param {number} port
 * @param {string} [host]
 * @returns {Promise<{ port: number, url: string }>}
 */
export async function listen(server, port, host) {
  const name = host || LOCAL_HOST;
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, name, resolve));
  const actual = /** @type {import('node:net').AddressInfo} */ (server.address()).port;
  return { port: actual, url: `http://${name.includes(':') ? `[${name}]` : name}:${actual}` };
}

/** Can only this computer reach the server? Read from the address it got, so a name such as `localhost` counts too. */
export function onlyThisComputer(server) {
  const { address } = server.address();
  return address === '::1' || address.startsWith('127.');
}

/** `localhost` or an address. Another site can point a name of its own at this computer, but neither of these. */
const FIXED = /^(localhost|[\d.]+|\[[\da-f:.]+\])(:\d+)?$/i;

/**
 * Did this server's own page ask, or a program outside a browser? Any web page a person has open can send a post to
 * 127.0.0.1, and the browser then names that page in `Origin`. So an origin must be the address the request was sent to,
 * and that address must be a fixed one or the name the server was started on. A program outside a browser names no origin.
 * @param {import('node:http').IncomingMessage} req
 * @param {string} [startedOn] the host given to {@link listen}
 */
export function askedByOwnPage(req, startedOn) {
  const { host = '', origin } = req.headers;
  const name = host.replace(/:\d+$/, '');
  if (!FIXED.test(host) && (name === '' || name !== startedOn?.toLowerCase())) return false;
  return origin === undefined || origin === `http://${host}`;
}
