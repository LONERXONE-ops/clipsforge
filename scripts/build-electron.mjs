import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('dist-electron');
fs.mkdirSync(outDir, { recursive: true });

// Copy sql.js WASM runtime beside the compiled Electron main bundle
const wasmSrc = path.resolve('node_modules/sql.js/dist/sql-wasm.wasm');
const wasmDst = path.join(outDir, 'sql-wasm.wasm');
if (fs.existsSync(wasmSrc)) {
  fs.copyFileSync(wasmSrc, wasmDst);
}

const common = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  external: ['electron', 'ffmpeg-static', 'ffprobe-static'],
};

await esbuild.build({
  ...common,
  entryPoints: ['electron/main.ts'],
  outfile: 'dist-electron/main.cjs',
});

await esbuild.build({
  ...common,
  entryPoints: ['electron/preload.ts'],
  outfile: 'dist-electron/preload.cjs',
});

console.log('[cliforge] Built electron main & preload bundles.');
