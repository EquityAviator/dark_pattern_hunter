import { defineConfig } from '@rslib/core';

export default defineConfig({
  lib: [
    {
      output: { distPath: { root: 'dist/lib' } },
      format: 'cjs',
      syntax: 'es2020',
      bundle: false,
    },
    {
      output: { distPath: { root: 'dist/es' } },
      format: 'esm',
      syntax: 'es2020',
      bundle: false,
      dts: true,
    },
  ],
});
