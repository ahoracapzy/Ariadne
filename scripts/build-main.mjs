// Bundles the Electron main process and the preload script with esbuild.
import { build } from 'esbuild';

const common = {
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  // electron-updater stays a real package: it is loaded only when someone clicks "Install", never at start-up.
  external: ['electron', 'electron-updater'],
  sourcemap: false,
  minify: true, // smaller file, faster to load
  logLevel: 'info',
};

await build({ ...common, entryPoints: ['src/main/index.ts'], outfile: 'dist/main/index.js' });
await build({ ...common, entryPoints: ['src/preload/index.ts'], outfile: 'dist/preload/index.js' });
