import { Readable } from 'node:stream';
import { handleJoinRequest } from '../functions/api/join.ts';
import { siteVerify } from '../src/lib/join-services.ts';

const testSecret = '1x0000000000000000000000000000000AA';
const testToken = 'XXXX.DUMMY.TOKEN.XXXX';

async function verifyDevTurnstile(token) {
  // Cloudflare test keys do not return the configured action or hostname.
  return token === testToken && (await siteVerify(testSecret, token))?.success === true
    ? { ok: true }
    : { ok: false, code: 'invalid-token' };
}

export function joinDevPlugin() {
  return {
    name: 'mmb-join-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?', 1)[0] !== '/api/join') return next();
        if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) {
          res.writeHead(404);
          res.end();
          return;
        }

        try {
          const method = req.method || 'GET';
          const request = new Request(`http://${req.headers.host}${req.url}`, {
            method,
            headers: req.headers,
            ...(['GET', 'HEAD'].includes(method) ? {} : { body: Readable.toWeb(req), duplex: 'half' }),
          });
          const response = await handleJoinRequest(request, {
            verify: verifyDevTurnstile,
            save: async () => true,
          });
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(method === 'HEAD' ? undefined : await response.text());
        } catch {
          res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.end(JSON.stringify({ error: 'The local form could not process the test submission.' }));
        }
      });
    },
  };
}
