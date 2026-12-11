import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = dirname(fileURLToPath(import.meta.url));
const app = join(web, '..');
const started = Date.now();

function run(command, args, cwd = app) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit', env: process.env });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(' ')} failed with ${code}`));
    });
  });
}

const tasks = [
  run(process.execPath, ['--experimental-strip-types', 'scripts/run-parser-check.mjs']),
  run(process.execPath, ['--experimental-strip-types', 'scripts/review-build-check.mjs']),
  run(process.execPath, [existsSync(join(app, '../../node_modules/typescript/bin/tsc')) ? join(app, '../../node_modules/typescript/bin/tsc') : 'tsc', '--noEmit', '--incremental', '--pretty', 'false']),
];

const results = await Promise.allSettled(tasks);
const failed = results.filter((result) => result.status === 'rejected');
for (const result of failed) {
  if (result.status === 'rejected') console.error(result.reason);
}
console.log(`test-quick finished in ${((Date.now() - started) / 1000).toFixed(1)}s`);
if (failed.length) process.exit(1);
