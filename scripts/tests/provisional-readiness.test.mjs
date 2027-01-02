import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const check = fileURLToPath(new URL('../verify-provisional.py', import.meta.url));

test('blocks delivery on unavailable API, a false success or a missing SPA without leaking bodies', async (t) => {
  let health = 503;
  let spa = false;
  let script = false;
  let cold = false;
  const server = createServer((req, res) => {
    if (req.url === '/api/health') {
      res.writeHead(cold ? 503 : health, { 'Content-Type': 'application/json' });
      cold = false;
      res.end(health === 200 ? '{"status":"ok"}' : '{"status":"private-sentinel"}');
    } else if (script && req.url === '/main-SYNTHETIC.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end('console.log(1)');
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(spa ? '<app-root></app-root><script src="main-SYNTHETIC.js"></script>' : 'private-sentinel');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const probe = () =>
    run('python3', [check, '127.0.0.1:' + server.address().port, '--seconds', '1']);
  for (health of [503, 202, 200]) {
    await assert.rejects(
      probe,
      (error) => error.code === 1 && !error.stderr.includes('private-sentinel'),
    );
  }
  spa = true;
  await assert.rejects(probe); // A missing JS file can return index.html with status 200.
  script = true;
  cold = true;
  await run('python3', [check, '127.0.0.1:' + server.address().port, '--seconds', '5']);
  await assert.rejects(run('python3', [check, 'example.org:8080']));
});
