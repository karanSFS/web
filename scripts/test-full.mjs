import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(app, '../..');
const started = Date.now();

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'inherit', env: process.env });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(' ')} failed with ${code}`));
    });
  });
}

await run('npm', ['run', 'test:quick'], app);
await run('npm', ['run', 'lint'], app);
await run('npm', ['run', 'typecheck'], root);
await run('npm', ['run', 'test'], root);
await run('npm', ['run', 'build'], app);
console.log(`test-full finished in ${((Date.now() - started) / 1000).toFixed(1)}s`);
