/**
 * After `tauri build`, copy platform installers into publish/.
 *
 * Windows: portable .exe + NSIS *-setup.exe
 * Linux: .deb + .AppImage
 *
 * CI must call `pnpm exec tauri build --bundles …` then this script —
 * do not use `pnpm tauri:build` on Linux (that Windows-only chain looks for .exe).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = path.join(root, 'src-tauri', 'target', 'release');
const publishDir = path.join(root, 'publish');
const platform = process.platform;

fs.mkdirSync(publishDir, { recursive: true });

/** @type {{ kind: string, path: string, bytes: number }[]} */
const copied = [];

/**
 * @param {string} src
 * @param {string} destName
 * @param {string} kind
 */
function copyOne(src, destName, kind) {
  if (!fs.existsSync(src)) {
    console.error(`publish-tauri-artifacts: missing ${kind}:\n  ${src}`);
    process.exit(1);
  }
  const dest = path.join(publishDir, destName);
  fs.copyFileSync(src, dest);
  copied.push({ kind, path: dest, bytes: fs.statSync(dest).size });
}

/**
 * @param {string} dir
 * @param {(name: string) => boolean} predicate
 * @returns {string[]}
 */
function listMatching(dir, predicate) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter(predicate)
    .map((name) => path.join(dir, name));
}

if (platform === 'win32') {
  const portableSrc = path.join(releaseDir, 'resource-allocation-planner.exe');
  copyOne(portableSrc, 'resource-allocation-planner-portable.exe', 'portable');

  const nsisDir = path.join(releaseDir, 'bundle', 'nsis');
  const setups = listMatching(nsisDir, (name) => name.toLowerCase().endsWith('-setup.exe'));
  if (setups.length === 0) {
    console.error(`publish-tauri-artifacts: no *-setup.exe in:\n  ${nsisDir}`);
    process.exit(1);
  }
  for (const setup of setups) {
    copyOne(setup, path.basename(setup), 'nsis');
  }
} else if (platform === 'linux') {
  const debDir = path.join(releaseDir, 'bundle', 'deb');
  const appImageDir = path.join(releaseDir, 'bundle', 'appimage');

  const debs = listMatching(debDir, (name) => name.toLowerCase().endsWith('.deb'));
  const appImages = listMatching(appImageDir, (name) => name.toLowerCase().endsWith('.appimage'));

  if (debs.length === 0) {
    console.error(`publish-tauri-artifacts: no .deb in:\n  ${debDir}`);
    process.exit(1);
  }
  if (appImages.length === 0) {
    console.error(`publish-tauri-artifacts: no .AppImage in:\n  ${appImageDir}`);
    process.exit(1);
  }

  for (const deb of debs) {
    copyOne(deb, path.basename(deb), 'deb');
  }
  for (const appImage of appImages) {
    copyOne(appImage, path.basename(appImage), 'appimage');
  }
} else {
  console.error(
    `publish-tauri-artifacts: unsupported platform "${platform}" (expected win32 or linux)`,
  );
  process.exit(1);
}

const fmt = (n) => `${(n / (1024 * 1024)).toFixed(2)} MiB`;
console.log('publish-tauri-artifacts: wrote');
for (const item of copied) {
  console.log(`  [${item.kind}] ${path.relative(root, item.path)} (${fmt(item.bytes)})`);
}
