/**
 * Benchmark [profile.release] LTO / codegen-units variants.
 * Measures full `cargo build --release` after `cargo clean` (fair wall-clock).
 * Restores the Cargo.toml that was present at start.
 *
 * Usage: node scripts/bench-release-profiles.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargoTomlPath = path.join(root, 'src-tauri', 'Cargo.toml');
const tauriDir = path.join(root, 'src-tauri');
const exePath = path.join(tauriDir, 'target', 'release', 'resource-allocation-planner.exe');
const resultsPath = path.join(root, 'publish', 'release-profile-bench.json');

const originalToml = fs.readFileSync(cargoTomlPath, 'utf8');

const variants = [
  {
    id: 'baseline (current)',
    lto: 'true',
    codegenUnits: 1,
    note: 'fat LTO + CGU=1',
  },
  {
    id: 'thin + cgu16',
    lto: '"thin"',
    codegenUnits: 16,
    note: 'recommended speed/size tradeoff',
  },
  {
    id: 'thin + cgu1',
    lto: '"thin"',
    codegenUnits: 1,
    note: 'thin LTO, serial codegen',
  },
  {
    id: 'no-lto + cgu16',
    lto: 'false',
    codegenUnits: 16,
    note: 'thin-local LTO only (Cargo default-ish)',
  },
];

function withProfile(lto, codegenUnits) {
  const without = originalToml.replace(/\n\[profile\.release\][\s\S]*$/, '\n');
  return (
    without.trimEnd() +
    `

[profile.release]
codegen-units = ${codegenUnits}
lto = ${lto}
opt-level = 3
panic = "abort"
strip = true
`
  );
}

function run(cmd, args, cwd) {
  const started = Date.now();
  const r = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: true,
    env: process.env,
  });
  const seconds = (Date.now() - started) / 1000;
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed with status ${r.status}`);
  }
  return seconds;
}

function fmtBytes(n) {
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

function fmtSec(s) {
  const m = Math.floor(s / 60);
  const r = (s % 60).toFixed(1);
  return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

fs.mkdirSync(path.join(root, 'publish'), { recursive: true });

const results = [];

try {
  for (const v of variants) {
    console.log(`\n======== ${v.id} (${v.note}) ========`);
    fs.writeFileSync(cargoTomlPath, withProfile(v.lto, v.codegenUnits), 'utf8');

    console.log('cargo clean…');
    run('cargo', ['clean'], tauriDir);

    console.log('cargo build --release…');
    const seconds = run('cargo', ['build', '--release'], tauriDir);

    if (!fs.existsSync(exePath)) {
      throw new Error(`missing exe after build: ${exePath}`);
    }
    const bytes = fs.statSync(exePath).size;
    const row = {
      id: v.id,
      note: v.note,
      lto: v.lto,
      codegenUnits: v.codegenUnits,
      seconds,
      time: fmtSec(seconds),
      bytes,
      size: fmtBytes(bytes),
    };
    results.push(row);
    console.log(`→ ${row.time}, ${row.size}`);
    fs.writeFileSync(
      resultsPath,
      JSON.stringify({ results, updatedAt: new Date().toISOString() }, null, 2),
    );
  }
} finally {
  fs.writeFileSync(cargoTomlPath, originalToml, 'utf8');
  console.log('\nRestored original Cargo.toml');
}

console.log('\n======== SUMMARY ========');
console.log('| Variant | Time | Exe size | Notes |');
console.log('|---|---:|---:|---|');
for (const r of results) {
  console.log(`| ${r.id} | ${r.time} | ${r.size} | ${r.note} |`);
}
console.log(`\nWrote ${resultsPath}`);
