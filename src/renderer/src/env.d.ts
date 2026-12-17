/// <reference types="vite/client" />
/// <reference types="svelte" />
import type { RaumfeldApi } from '@shared/api';

declare global {
  const __APP_VERSION__: string;
  interface Window {
    raumfeld: RaumfeldApi;
  }
}
