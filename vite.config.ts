import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// base './' so the build works under any GitHub Pages sub-path.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      input: {
        home: resolve(__dirname, 'index.html'),
        lab: resolve(__dirname, 'lab.html'),
        watch: resolve(__dirname, 'watch.html'),
        paper: resolve(__dirname, 'paper.html'),
        data: resolve(__dirname, 'data.html'),
        physics: resolve(__dirname, 'physics.html'),
        experiments: resolve(__dirname, 'experiments.html'),
        timeline: resolve(__dirname, 'timeline.html'),
        literature: resolve(__dirname, 'literature.html'),
        forum: resolve(__dirname, 'forum.html'),
        contribute: resolve(__dirname, 'contribute.html'),
        about: resolve(__dirname, 'about.html'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
