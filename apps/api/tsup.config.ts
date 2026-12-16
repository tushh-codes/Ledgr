import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  noExternal: ['@ledgr/shared'],
  clean: true,
  sourcemap: true,
  target: 'node22',
});
