/**
 * After profiles are warm: touch lib.rs and time incremental `cargo build --release`.
 * Restores Cargo.toml at the end.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cargoTomlPath = path.join(root, 'src-tauri', 'Cargo.toml');
const tauriDir = path.join(root, 'src-tauri');
const libRs = path.join(tauriDir, 'src', 'lib.rs');
const exePath = path.join(tauriDir, 'target', 'release', 'resource-allocation-planner.exe');
const outPath = path.join(root, 'publish', 'release-profile-bench-incremental.json');

const originalToml = fs.readFileSync(cargoTomlPath, 'utf8');

const variants = [
  { id: 'baseline (current)', lto: 'true', codegenUnits: 1 },
  { id: 'thin + cgu16', lto: '"thin"', codegenUnits: 16 },
  { id: 'thin + cgu1', lto: '"thin"', codegenUnits: 1 },
  { id: 'no-lto + cgu16', lto: 'false', codegenUnits: 16 },
];

function withProfile(lto, codegenUnits) {
  const without = originalToml.replace(/\n\[profile\.release\][\s\S]*$/, '\n');
  return `${without.trimEnd()}

[profile.release]
codegen-units = ${codegenUnits}
lto = ${lto}
opt-level = 3
panic = "abort"
strip = true
`;
}

function run(args) {
  const started = Date.now();
  const r = spawnSync('cargo', args, {
    cwd: tauriDir,
    stdio: 'inherit',
    shell: true,
    env: process.env,
  });
  const seconds = (Date.now() - started) / 1000;
  if (r.status !== 0) throw new Error(`cargo ${args.join(' ')} failed: ${r.status}`);
  return seconds;
}

function fmtSec(s) {
  const m = Math.floor(s / 60);
  const r = (s % 60).toFixed(1);
  return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

function fmtBytes(n) {
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
const results = [];

try {
  for (const v of variants) {
    console.log(`\n======== ${v.id} ========`);
    fs.writeFileSync(cargoTomlPath, withProfile(v.lto, v.codegenUnits), 'utf8');

    console.log('warm build…');
    run(['build', '--release']);

    const now = new Date();
    fs.utimesSync(libRs, now, now);

    console.log('incremental after touch lib.rs…');
    const seconds = run(['build', '--release']);
    const bytes = fs.statSync(exePath).size;
    const row = {
      id: v.id,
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
      outPath,
      JSON.stringify({ results, updatedAt: new Date().toISOString() }, null, 2),
    );
  }
} finally {
  fs.writeFileSync(cargoTomlPath, originalToml, 'utf8');
  console.log('\nRestored original Cargo.toml');
}

console.log('\n======== INCREMENTAL SUMMARY ========');
for (const r of results) {
  console.log(`| ${r.id} | ${r.time} | ${r.size} |`);
}
