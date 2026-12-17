import type { CliforgeBridge } from '../electron/preload';

declare global {
  interface Window {
    cliforge: CliforgeBridge;
  }
}

export {};
