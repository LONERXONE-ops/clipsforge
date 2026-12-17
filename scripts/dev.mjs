import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function run(cmd, args, opts = {}) {
  return spawn(cmd, args, { stdio: 'inherit', shell: true, ...opts });
}

function waitForVite(url, retries = 60) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const check = () => {
      attempts++;
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (attempts >= retries) reject(new Error('Vite server did not start in time'));
        else setTimeout(check, 500);
      });
    };
    check();
  });
}

// 1. Build electron bundle first
const buildProc = run(npmCmd, ['run', 'build:electron']);
await new Promise((resolve, reject) => {
  buildProc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Electron build failed: ${code}`))));
});

// 2. Start Vite dev server
const viteProc = run(npmCmd, ['run', 'dev:renderer']);
await waitForVite('http://127.0.0.1:5178');

// 3. Launch Electron pointing to dev server
const electronProc = run(npxCmd, ['electron', '.'], {
  env: { ...process.env, CLIFORGE_DEV_URL: 'http://127.0.0.1:5178' },
});

electronProc.on('exit', () => {
  viteProc.kill();
  process.exit(0);
});
