import { createServer } from 'node:http';
import { access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = /^\/assets\/([a-zA-Z0-9_.-]+\.(?:js|css|svg|png))$/;
const gameRoute = /^\/game-api\/games\/([^/]+)\/(clue|guess)$/;
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const backendTimeoutMs = 1800;
const gameTimeoutMs = 9500;
const safeBackendErrors = {
  404: 'Movie not found.',
  422: 'Use a positive movie ID and a nonblank guess of up to 100 characters.',
  502: 'The movie provider returned an invalid response.',
  503: 'The movie service is temporarily unavailable.',
  504: 'The movie service timed out.',
};

function json(response, status, data, extra = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extra,
  });
  response.end(JSON.stringify(data));
}

function backendOrigin(raw, requireHttps) {
  try {
    const url = new URL(raw);
    if (
      (url.protocol === 'https:' || (!requireHttps && url.protocol === 'http:'))
      && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
    ) return url.origin;
  } catch {
    // A missing or malformed setting is reported as a dependency failure.
  }
  return null;
}

async function upstream(origin, path, options, timeout) {
  if (!origin) throw new Error('Backend address unavailable');
  return fetch(new URL(path, origin), {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  });
}

async function probeBackend(origin) {
  try {
    const response = await upstream(origin, '/health', {}, backendTimeoutMs);
    if (response.status === 200 && (await response.json()).status === 'healthy') {
      return { ready: true, mode: response.headers.get('x-game-mode') };
    }
    await response.body?.cancel();
  } catch {
    // The caller only needs the dependency state.
  }
  return { ready: false };
}

async function tryReadBody(request) {
  let total = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    total += chunk.length;
    if (total > 2048) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function game(request, response, origin, match) {
  const [, movieId, action] = match;
  const method = action === 'guess' ? 'POST' : 'GET';
  if (request.method !== method) {
    return json(response, 405, { detail: 'Method not allowed.' }, { Allow: method });
  }
  if (!/^[1-9]\d{0,14}$/.test(movieId)) {
    return json(response, 422, { detail: 'Use a positive integer movie ID of up to 15 digits.' });
  }
  let options = { method };
  if (method === 'POST') {
    if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json(response, 415, { detail: 'Use application/json.' });
    }
    const body = await tryReadBody(request);
    if (body === null) return json(response, 413, { detail: 'Guess payload too large.' });
    options = { method, body, headers: { 'Content-Type': 'application/json' } };
  }

  try {
    const result = await upstream(origin, '/api/v2/games/' + movieId + '/' + action, options, gameTimeoutMs);
    if (result.status !== 200) {
      await result.body?.cancel();
      const status = Object.hasOwn(safeBackendErrors, result.status) ? result.status : 502;
      return json(response, status, { detail: safeBackendErrors[status] });
    }

    const data = await result.json();
    if (action === 'guess' && typeof data.correct === 'boolean') {
      return json(response, 200, { correct: data.correct });
    }
    if (
      action === 'clue' && data.movie_id === Number(movieId)
      && Number.isInteger(data.release_year) && Number.isInteger(data.duration?.value)
      && data.duration.value > 0 && data.duration.unit === 'minutes'
    ) {
      return json(response, 200, {
        movie_id: data.movie_id,
        release_year: data.release_year,
        duration: { value: data.duration.value, unit: 'minutes' },
      });
    }
    return json(response, 502, { detail: 'The game service returned an invalid response.' });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
    return json(response, timedOut ? 504 : 502, {
      detail: timedOut ? 'The game service is taking too long.' : 'The game service could not be reached.',
    });
  }
}

async function serveFile(response, file, cached) {
  try {
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(file)],
      'Cache-Control': cached ? 'public, max-age=31536000, immutable' : 'no-cache',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'",
    });
    response.end(body);
  } catch (error) {
    const missingAsset = cached && error.code === 'ENOENT';
    return json(response, missingAsset ? 404 : 503, {
      detail: missingAsset ? 'Asset not found.' : 'The interface is not ready.',
    });
  }
}

export function createFrontend({
  baseUrl = process.env.API_BASE_URL,
  dist = fileURLToPath(new URL('./dist/', import.meta.url)),
  requireHttps = process.env.RENDER === 'true',
} = {}) {
  const origin = backendOrigin(baseUrl, requireHttps);
  const index = resolve(dist, 'index.html');

  async function handle(request, response) {
    // Match only the path segment. Do not accept an absolute request target.
    const path = request.url.split('?', 1)[0];
    response.setHeader('X-Content-Type-Options', 'nosniff');
    const match = gameRoute.exec(path);
    if (match) return game(request, response, origin, match);

    if (request.method === 'GET') {
      if (path === '/') return serveFile(response, index, false);
      const asset = assets.exec(path);
      if (asset) return serveFile(response, resolve(dist, 'assets', asset[1]), true);

      if (path === '/health' || path === '/status') {
        try {
          await access(index, constants.R_OK);
        } catch {
          const detail = path === '/health'
            ? { status: 'unhealthy' }
            : { status: 'unhealthy', checks: { frontend: 'down', backend: 'unknown' } };
          return json(response, 503, detail);
        }
        if (path === '/health') return json(response, 200, { status: 'healthy' });

        const backend = await probeBackend(origin);
        const modeHeader = ['fixture', 'live'].includes(backend.mode)
          ? { 'X-Game-Mode': backend.mode } : {};
        return json(response, 200, {
          status: backend.ready ? 'healthy' : 'degraded',
          checks: { frontend: 'up', backend: backend.ready ? 'up' : 'down' },
        }, modeHeader);
      }
    }
    return json(response, 404, { detail: 'Route not found.' });
  }

  return createServer({ requestTimeout: 15_000, headersTimeout: 10_000 }, (request, response) => {
    handle(request, response).catch(() => {
      if (!response.headersSent) json(response, 500, { detail: 'Unexpected frontend error.' });
      else response.destroy();
    });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createFrontend().listen(port, '0.0.0.0', () => console.info('Movie frontend listening on port', port));
}
