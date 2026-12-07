// Build a static copy of the desk for free hosts (GitHub Pages, Netlify, any CDN).
// Usage: node scripts/export-web.mjs [/base-path]
// The static desk talks to devnet from the browser. Live mainnet pricing needs `pnpm api`
// on a server, so the static copy shows the recorded ANSEM and BONK reports instead.
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, writeFileSync, renameSync, existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
const prefix = process.argv[2] ?? '/fair-exit-desk';
const web = path.resolve('apps/web');
const next = createRequire(path.join(web, 'package.json')).resolve('next/dist/bin/next');
// API routes cannot be exported. Move them aside for the build and always restore them.
const api = path.join(web, 'pages/api'), parked = path.join(web, '.api-parked');
if (existsSync(api)) renameSync(api, parked);
try {
  execFileSync(process.execPath, [next, 'build', '--webpack'], {
    cwd: web,
    stdio: 'inherit',
    env: {...process.env, NEXT_PUBLIC_DESK_BASE_PATH: prefix},
  });
} finally {
  if (existsSync(parked)) renameSync(parked, api);
}
const out = path.join(web, 'out');
mkdirSync(path.join(out, 'evidence'), {recursive: true});
for (const name of ['ansem', 'bonk', 'whitewhale'])
  copyFileSync(path.resolve('cases', name + '.json'), path.join(out, 'evidence', name + '.json'));
writeFileSync(path.join(out, '.nojekyll'), '');
// The live lot manifest is public so other clients (the Seeker app) can find the current lot.
copyFileSync(path.join(web, 'live.json'), path.join(out, 'live.json'));
console.log('Static desk written to', out, 'with base path', prefix || '/');
