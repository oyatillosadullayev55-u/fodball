/**
 * `dist/` ni `gh-pages` branch'iga yangi commit qilib yuklaydi.
 * Ish papkasi va joriy branch o'zgarmaydi, force-push ishlatilmaydi.
 *
 * Ishlatish: `npm run deploy` (avval test va build o'tadi).
 * Qo'shimcha argumentlar commit xabariga alohida xatboshi bo'lib qo'shiladi.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = resolve(root, 'dist');
const BRANCH = 'gh-pages';

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/ topilmadi. Avval `npm run build` ni bajaring.');
  process.exit(1);
}
// GitHub fayllarni Jekyll orqali qayta ishlamasin.
writeFileSync(join(dist, '.nojekyll'), '');

const temp = mkdtempSync(join(tmpdir(), 'fodball-deploy-'));
// Alohida indeks: asosiy staging holatiga tegilmaydi.
const env = { ...process.env, GIT_INDEX_FILE: join(temp, 'index') };
const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' }).trim();

try {
  // autocrlf o'chiq: fayllar build'dan qanday chiqsa, shunday yuklanadi.
  git('-c', 'core.autocrlf=false', `--work-tree=${dist}`, 'add', '--all', '--force');
  const tree = git('write-tree');

  let parent = null;
  if (git('ls-remote', '--heads', 'origin', BRANCH)) {
    git('fetch', '--quiet', 'origin', BRANCH);
    parent = git('rev-parse', 'FETCH_HEAD');
  }

  if (parent && git('rev-parse', `${parent}^{tree}`) === tree) {
    console.log('O‘zgarish yo‘q — sayt allaqachon yangi.');
  } else {
    const source = git('rev-parse', '--short', 'HEAD');
    const messages = [`deploy: ${source}`, ...process.argv.slice(2)].flatMap((m) => ['-m', m]);
    const commit = git('commit-tree', tree, ...(parent ? ['-p', parent] : []), ...messages);
    git('push', 'origin', `${commit}:refs/heads/${BRANCH}`);
    console.log(`Yuklandi: ${BRANCH} → ${commit.slice(0, 7)}`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
