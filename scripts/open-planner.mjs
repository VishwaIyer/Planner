/**
 * Opens the planner from the desktop icon: starts it if it isn't running, then opens it in the browser.
 * It runs on this laptop only. After the code changes, the next click builds the new version first;
 * if that build fails, the last working version opens instead.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3027;
const ADDRESS = `http://localhost:${PORT}`;
const BUILDS = path.join(ROOT, '.next-app');
const CURRENT = path.join(BUILDS, 'current.json');
const LOG = path.join(BUILDS, 'server.log');
const NEXT = path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
const SOURCES = ['src', 'public', 'next.config.ts', 'package.json', 'pnpm-lock.yaml', 'postcss.config.mjs', '.env.local'];

/** Changes whenever a file the app is built from does. */
function fingerprint() {
  const hash = createHash('sha256');
  const add = (relative) => {
    const full = path.join(ROOT, relative);
    if (!existsSync(full) || relative.includes('__tests__')) return;
    const info = statSync(full);
    if (info.isDirectory()) for (const name of readdirSync(full).sort()) add(path.join(relative, name));
    else hash.update(relative).update(readFileSync(full));
  };
  SOURCES.forEach(add);
  return hash.digest('hex').slice(0, 16);
}

function lastBuild() {
  try {
    const build = JSON.parse(readFileSync(CURRENT, 'utf8'));
    return existsSync(path.join(BUILDS, build.slot, 'BUILD_ID')) ? build : null;
  } catch {
    return null;
  }
}

/** The running planner, null when nothing answers, or 'other' when something else has the port. */
async function running() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/planner-file?about`, { signal: AbortSignal.timeout(4000) });
    const about = await res.json().catch(() => null);
    return about?.app === 'planner' ? about : 'other';
  } catch (err) {
    return err?.name === 'TimeoutError' ? 'other' : null;
  }
}

const settings = (slot, stamp) => ({
  ...process.env, NODE_ENV: 'production', PLANNER_DIST: `.next-app/${slot}`, PLANNER_BUILD: stamp,
});

/** Builds beside the version in use, and switches only once the new one is complete. */
function build(stamp, previous) {
  const slot = previous?.slot === 'a' ? 'b' : 'a';
  console.log(previous ? 'Updating your planner. This takes about a minute…' : 'Getting your planner ready. This takes about a minute…');
  const result = spawnSync(process.execPath, [NEXT, 'build'], { cwd: ROOT, env: settings(slot, stamp), encoding: 'utf8' });
  if (result.status !== 0) {
    writeFileSync(path.join(BUILDS, 'build-error.log'), `${result.stdout}\n${result.stderr}`);
    return null;
  }
  const next = { slot, stamp };
  writeFileSync(CURRENT, JSON.stringify(next));
  return next;
}

async function waitFor(check, seconds) {
  for (let i = 0; i < seconds * 4; i++) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

async function main() {
  mkdirSync(BUILDS, { recursive: true });
  const stamp = fingerprint();
  let now = await running();
  if (now === 'other') throw new Error(`Another program is using port ${PORT}, which the planner needs. Restart your laptop and try again.`);

  let use = lastBuild();
  if (use?.stamp !== stamp) {
    const fresh = build(stamp, use);
    if (!fresh && !use) throw new Error(`The planner couldn't be built. The details are in ${path.join(BUILDS, 'build-error.log')}`);
    if (!fresh) console.log('The update didn’t work, so your last working version is opening.');
    use = fresh ?? use;
  }

  if (now && now.build !== use.stamp) {
    process.kill(now.pid);
    await waitFor(async () => (await running()) === null, 10);
    now = null;
  }
  if (!now) {
    console.log('Starting your planner…');
    const log = openSync(LOG, 'w');
    spawn(process.execPath, [NEXT, 'start', '-H', '127.0.0.1', '-p', String(PORT)], {
      cwd: ROOT, env: settings(use.slot, use.stamp), detached: true, windowsHide: true, stdio: ['ignore', log, log],
    }).unref();
    const ready = await waitFor(async () => (await running())?.build === use.stamp, 30);
    if (!ready) throw new Error(`The planner didn't start. The details are in ${LOG}`);
  }
  if (!process.argv.includes('--no-browser')) {
    spawn('rundll32', ['url.dll,FileProtocolHandler', ADDRESS], { detached: true, stdio: 'ignore' }).unref();
  }
  console.log(`Your planner is open at ${ADDRESS}`);
}

try {
  await main();
} catch (err) {
  console.error(`\n${err.message}\n`);
  process.exitCode = 1;
  if (process.stdin.isTTY) {
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    await prompt.question('Press Enter to close this window.');
    prompt.close();
  }
}
