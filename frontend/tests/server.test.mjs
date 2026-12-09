import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { createFrontend } from '../server.mjs';

async function listen(t, server) {
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ok);
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}

test('frontend readiness stays up through backend failure and recovery', async (t) => {
  let condition = 'ready';
  const requested = [];
  const backend = await listen(t, createServer((req, res) => {
    requested.push({ path: req.url, method: req.method, key: req.headers['x-api-key'] });
    if (condition === 'timeout' && req.url === '/health') return;
    let code = 200;
    let data = {};
    if (req.url === '/health') {
      code = condition === 'down' ? 503 : 200;
      data = { status: condition === 'ready' ? 'healthy' : 'wrong' };
    } else if (req.url.endsWith('/clue')) {
      data = { movie_id: 42, release_year: 2012, duration: { value: 98, unit: 'minutes' }, title: 'hidden' };
    } else if (req.url.endsWith('/guess')) {
      data = { correct: true, title: 'hidden' };
      req.resume();
    } else {
      code = 404;
    }
    res.writeHead(code, { 'Content-Type': 'application/json', 'X-Game-Mode': 'fixture' });
    res.end(JSON.stringify(data));
  }));
  const front = await listen(t, createFrontend({ baseUrl: backend }));

  const readiness = await fetch(front + '/health');
  assert.deepEqual(await readiness.json(), { status: 'healthy' });
  assert.equal(requested.length, 0);

  let response = await fetch(front + '/status');
  assert.deepEqual(await response.json(), { status: 'healthy', checks: { frontend: 'up', backend: 'up' } });
  assert.equal(response.headers.get('x-game-mode'), 'fixture');
  for (const failure of ['down', 'malformed', 'timeout']) {
    condition = failure;
    assert.equal((await fetch(front + '/health')).status, 200);
    response = await fetch(front + '/status');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'degraded', checks: { frontend: 'up', backend: 'down' } });
  }
  condition = 'ready';
  assert.equal((await (await fetch(front + '/status')).json()).checks.backend, 'up');

  response = await fetch(front + '/game-api/games/42/clue', { headers: { 'X-API-Key': 'ignored-dummy' } });
  assert.deepEqual(await response.json(), {
    movie_id: 42, release_year: 2012, duration: { value: 98, unit: 'minutes' },
  });
  assert.equal(requested.at(-1).key, undefined);
  response = await fetch(front + '/game-api/games/42/guess', {
    method: 'POST', body: '{"movie_title":"dummy"}', headers: { 'Content-Type': 'application/json' },
  });
  assert.deepEqual(await response.json(), { correct: true });
  const count = requested.length;
  assert.equal((await fetch(front + '/game-api/games/42/answer')).status, 404);
  assert.equal((await fetch(front + '/game-api/games/42/guess')).status, 405);
  assert.equal((await fetch(front + '/game-api/games/0/clue')).status, 422);
  assert.equal(requested.length, count);
});

test('missing UI and wrong backend URL give different failure states', async (t) => {
  const empty = await mkdtemp(join(tmpdir(), 'movie-test-'));
  t.after(() => rm(empty, { force: true, recursive: true }));
  const malformed = await listen(t, createFrontend({ baseUrl: 'invalid', dist: empty }));
  assert.equal((await fetch(malformed + '/health')).status, 503);
  let status = await fetch(malformed + '/status');
  assert.equal(status.status, 503);
  assert.equal((await status.json()).checks.backend, 'unknown');

  await writeFile(join(empty, 'index.html'), '<main>Test fixture</main>');
  assert.equal((await fetch(malformed + '/health')).status, 200);
  status = await fetch(malformed + '/status');
  assert.equal(status.status, 200);
  assert.equal((await status.json()).checks.backend, 'down');
  assert.equal((await fetch(malformed + '/game-api/games/42/clue')).status, 502);
});
