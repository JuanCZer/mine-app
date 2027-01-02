import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('únicamente la pipeline provisional está disponible para GitHub Actions', async () => {
  const files = (await readdir(new URL('.github/workflows/', root)))
    .filter((file) => /\.ya?ml$/i.test(file));
  assert.deepEqual(files, ['deploy-provisional.yml']);
  for (const file of ['ci.yml', 'deploy.yml', 'merge-main.yml']) {
    assert.ok((await read(`deploy/futuro/workflows/${file}`)).length > 0);
  }
});

test('despliegue provisional usa main y runner propio sin ejecutar código de PR', async () => {
  const workflow = await read('.github/workflows/deploy-provisional.yml');
  assert.match(workflow, /push:\s*\n\s*branches:\s*\[main\]/);
  assert.doesNotMatch(workflow, /pull_request(?:_target)?:/);
  assert.match(workflow, /self-hosted/);
  assert.match(workflow, /contents:\s*read/);
  assert.match(workflow, /persist-credentials:\s*false/);
  assert.match(workflow, /deploy\/provisional\/compose\.ya?ml/);
  assert.match(workflow, /docker compose[^\n]*build/);
  assert.match(workflow, /docker compose[^\n]*up/);
});

test('el despliegue provisional usa un proyecto y una imagen de desarrollo propios', async () => {
  const compose = await read('deploy/provisional/compose.yaml');
  const workflow = await read('.github/workflows/deploy-provisional.yml');
  const example = await read('deploy/provisional/deploy.env.example');
  assert.match(compose, /^name: mineapp-dev$/m);
  assert.match(compose, /image: mineapp-dev-web:/);
  assert.match(workflow, /COMPOSE_PROJECT_NAME: mineapp-dev/);
  assert.match(example, /^MINE_APP_PORT=8081$/m);
  assert.doesNotMatch(example, /^ConnectionStrings__/m);
});

test('solo se promueve el SHA verificado en un runner aislado y sin credenciales de entrega', async () => {
  const workflow = await read('.github/workflows/deploy-provisional.yml');
  const [check, deploy] = workflow.split(/^  deploy:$/m);
  assert.match(check, /^  verify:$/m);
  assert.match(check, /runs-on: ubuntu-24\.04/);
  assert.doesNotMatch(check, /self-hosted|secrets\.|\/opt\/mine-app/);
  for (const command of [
    'npm ci',
    'npm run test:env',
    'npm test -- --watch=false',
    'npm run build:clean',
    'npm run test:dependencies',
    'npm run test:dependencies:server',
    'npm run test:format',
    'npm run test:bundles',
    'dotnet build server/MineApp.sln',
    'dotnet format analyzers',
    'npm run test:server',
    'pg_config --bindir',
    'npm run test:postgres:native',
    'npm run test:postgres:identity',
  ]) {
    assert.ok(check.includes(command), command);
  }
  for (const job of [check, deploy]) {
    assert.match(job, /ref: \$\{\{ github\.sha \}\}/);
    assert.match(job, /persist-credentials: false/);
    assert.doesNotMatch(job, /continue-on-error: true|always\(\)/);
  }
  assert.match(deploy, /needs: verify/);
  assert.match(deploy, /if: success\(\) && github\.ref == 'refs\/heads\/main'/);
  assert.match(deploy, /runs-on: \[self-hosted, linux, mineapp-provisional\]/);
});

test('la verificación exige los análisis, ambos runners y el ensayo antes de entregar el SHA', async () => {
  const [verify, deploy] = (await read('.github/workflows/deploy-provisional.yml')).split(/^  deploy:$/m);
  for (const command of [
    'scripts/install-scanners.sh', 'scripts/verify-source.sh', 'npm run test:postgres:objective4',
    'npm run test:postgres:user-administration', 'scripts/verify-builds.sh',
  ]) assert.ok(verify.includes(command), command);
  assert.ok(verify.indexOf('scripts/verify-source.sh') < verify.indexOf('npm ci'));
  assert.ok(verify.indexOf('scripts/verify-builds.sh') < verify.indexOf('commit=$GITHUB_SHA'));
  assert.match(verify, /default: verify-only/);
  assert.match(verify, /mode == 'reject-test'/);
  assert.match(deploy, /needs\.verify\.outputs\.commit == github\.sha/);
  assert.match(deploy, /github\.event_name == 'push' \|\| inputs\.mode == 'deploy'/);
  assert.ok(deploy.indexOf('scripts/verify-promotion.sh') > 0);
  assert.ok(deploy.indexOf('scripts/verify-promotion.sh') < deploy.indexOf('docker compose'));
  assert.ok(deploy.indexOf('--expected') > 0 && deploy.indexOf('--expected') < deploy.indexOf(' up -d'));
  const probe = deploy.indexOf('scripts/probe-candidate.sh');
  assert.ok(probe > deploy.indexOf('--expected') && probe < deploy.indexOf(' up -d'));
  assert.ok(deploy.indexOf('--running') > deploy.indexOf(' up -d'));
  const builds = await read('scripts/verify-builds.sh');
  assert.match(builds, /docker build --pull --no-cache/);
  assert.match(builds, /verify-images\.py .*--compare/);
  assert.match(builds, /compose_recovery\.py/);
});

test('la segunda barrera rechaza fallo, cancelación, otra rama, otra revisión y ensayo manual', async () => {
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const script = fileURLToPath(new URL('scripts/verify-promotion.sh', root));
  const sha = 'a'.repeat(40);
  const env = {
    GITHUB_REF: 'refs/heads/main', GITHUB_EVENT_NAME: 'push', GITHUB_SHA: sha,
    VERIFIED_COMMIT: sha, VERIFIED_GRAPH: 'c'.repeat(64), VERIFY_RESULT: 'success',
  };
  const run = (changes, checkout = sha) => spawnSync('bash', [script, checkout], {
    env: { ...env, ...changes }, encoding: 'utf8',
  }).status;
  assert.equal(run({}), 0);
  assert.equal(run({ GITHUB_EVENT_NAME: 'workflow_dispatch', MODE: 'deploy' }), 0);
  for (const changes of [
    { VERIFY_RESULT: 'failure' }, { VERIFY_RESULT: 'cancelled' }, { VERIFY_RESULT: 'skipped' },
    { VERIFIED_COMMIT: 'b'.repeat(40) }, { VERIFIED_GRAPH: '' }, { GITHUB_REF: 'refs/heads/dev' },
    { GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_EVENT_NAME: 'workflow_dispatch', MODE: 'verify-only' },
    { GITHUB_EVENT_NAME: 'workflow_dispatch', MODE: 'reject-test' },
  ]) assert.notEqual(run(changes), 0);
  assert.notEqual(run({}, 'b'.repeat(40)), 0);
});

test('se conservan informes independientes por SHA, separados del material de despliegue', async () => {
  const [verify] = (await read('.github/workflows/deploy-provisional.yml')).split(/^  deploy:$/m);
  assert.match(verify, /record-check\.py npm run test:postgres:objective4/);
  assert.match(verify, /record-check\.py npm run test:postgres:user-administration/);
  assert.match(verify, /record-check\.py bash scripts\/verify-builds\.sh/);
  assert.match(verify, /uses: actions\/upload-artifact@[a-f\d]{40}/);
  assert.match(verify, /path: \$\{\{ runner.temp \}\}\/mine-checks\/\*\.json/);
  assert.match(verify, /if-no-files-found: error/);
  assert.ok(verify.indexOf('upload-artifact@') < verify.indexOf('commit=$GITHUB_SHA'));
});
