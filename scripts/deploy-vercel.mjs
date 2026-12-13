// Put VoiceLinkOS on Vercel: create the project, copy the settings it needs from .env, deploy.
// It goes to the account you are signed in with. Safe to run again: it updates the same project.
// Values go to the Vercel command through its input, never onto the screen or a command line.
//   npx vercel login                       (once)
//   node scripts/deploy-vercel.mjs --dry-run    (shows what would be sent)
//   node scripts/deploy-vercel.mjs
// DODO_API_KEY is left out on purpose: with a live key, the Buy button charges real money.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const PROJECT = 'voicelinkos'; // Vercel allows only small letters
const NAMES = ['SARVAM_API_KEY', 'AUTH_SECRET', 'DATABASE_HOST', 'DATABASE_USER', 'DATABASE_NAME', 'DATABASE_PASSWORD'];

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const env = parseEnv(readFileSync(`${ROOT}/.env`, 'utf8'));
const missing = NAMES.filter((n) => !env[n]?.trim());
if (missing.length) {
  console.error(`Not in .env: ${missing.join(', ')}. Nothing was sent.`);
  process.exit(1);
}
console.log(`To the Vercel project ${PROJECT}, production: ${NAMES.join(', ')}`);
if (process.argv.includes('--dry-run')) process.exit(0);

// the arguments are all fixed text above, so running through the shell is safe
const vercel = (args, options) => spawnSync(`npx -y vercel@latest ${args}`, { shell: true, encoding: 'utf8', cwd: ROOT, ...options });

const who = spawnSync('npx -y vercel@latest whoami --non-interactive', { shell: true, encoding: 'utf8', input: '', timeout: 90_000 });
if (who.status !== 0) {
  console.error('Not signed in to Vercel. Run this first:  npx vercel login');
  process.exit(1);
}
console.log(`Signed in as ${who.stdout.trim()}`);

const made = vercel(`project create ${PROJECT}`, { input: '' });
const said = `${made.stderr}${made.stdout}`;
if (made.status !== 0 && !/already exists|already_exists|conflict/i.test(said)) {
  console.error(`Could not create the project. Nothing was sent.\n${said.trim()}`);
  process.exit(1);
}

for (const name of NAMES) {
  const r = vercel(`env add ${name} --environment production --project ${PROJECT} --sensitive --force --yes`, { input: env[name].trim() });
  if (r.status !== 0) {
    const why = `${r.stderr}${r.stdout}`.replaceAll(env[name].trim(), '***').trim();
    console.error(`${name}: failed, stopping before the deployment.\n${why}`);
    process.exit(1);
  }
  console.log(`${name}: saved`);
}

console.log('Building and deploying. This takes a minute or two.');
const d = vercel(`deploy --prod --yes --project ${PROJECT}`, { stdio: 'inherit' });
console.log(d.status === 0 ? 'Done. The address is shown above.' : 'The settings are saved, but the deployment failed. The reason is above.');
process.exit(d.status ?? 1);
