/**
 * After `tauri build`, copy portable exe + NSIS installer into publish/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = path.join(root, 'src-tauri', 'target', 'release');
const nsisDir = path.join(releaseDir, 'bundle', 'nsis');
const publishDir = path.join(root, 'publish');

const portableSrc = path.join(releaseDir, 'resource-allocation-planner.exe');
if (!fs.existsSync(portableSrc)) {
  console.error(`publish-tauri-artifacts: missing portable exe:\n  ${portableSrc}`);
  process.exit(1);
}

if (!fs.existsSync(nsisDir)) {
  console.error(`publish-tauri-artifacts: missing NSIS bundle dir:\n  ${nsisDir}`);
  process.exit(1);
}

const setups = fs
  .readdirSync(nsisDir)
  .filter((name) => name.toLowerCase().endsWith('-setup.exe'))
  .map((name) => path.join(nsisDir, name));

if (setups.length === 0) {
  console.error(`publish-tauri-artifacts: no *-setup.exe in:\n  ${nsisDir}`);
  process.exit(1);
}

fs.mkdirSync(publishDir, { recursive: true });

const portableDest = path.join(publishDir, 'resource-allocation-planner-portable.exe');
fs.copyFileSync(portableSrc, portableDest);

const copied = [{ kind: 'portable', path: portableDest, bytes: fs.statSync(portableDest).size }];

for (const setup of setups) {
  const dest = path.join(publishDir, path.basename(setup));
  fs.copyFileSync(setup, dest);
  copied.push({ kind: 'nsis', path: dest, bytes: fs.statSync(dest).size });
}

const fmt = (n) => `${(n / (1024 * 1024)).toFixed(2)} MiB`;
console.log('publish-tauri-artifacts: wrote');
for (const item of copied) {
  console.log(`  [${item.kind}] ${path.relative(root, item.path)} (${fmt(item.bytes)})`);
}
