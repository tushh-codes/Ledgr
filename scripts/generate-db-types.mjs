import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const OUTPUT_PATH = resolve(process.cwd(), 'packages/shared/src/database.types.ts');

const rawOutput =
  process.platform === 'win32'
    ? execFileSync(
        'cmd.exe',
        ['/c', 'pnpm', 'supabase', 'gen', 'types', 'typescript', '--remote'],
        {
          encoding: 'utf8',
        },
      )
    : execFileSync('pnpm', ['supabase', 'gen', 'types', 'typescript', '--remote'], {
        encoding: 'utf8',
      });

const normalized = `${rawOutput.replace(/\r\n/g, '\n').trimEnd()}\n`;
writeFileSync(OUTPUT_PATH, normalized, { encoding: 'utf8' });
console.log(`Generated UTF-8 database types at ${OUTPUT_PATH}`);
