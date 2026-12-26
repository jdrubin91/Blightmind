#!/usr/bin/env node
/**
 * package_itch.mjs — Builds the Blightmind Web Vertical Slice and packages
 * `dist/` into an itch.io HTML5 upload archive with `index.html` at the zip root.
 *
 * Output: release/blightmind-vertical-slice-web.zip (gitignored)
 */
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../..');
const distDir = path.join(rootDir, 'dist');
const releaseDir = path.join(rootDir, 'release');
const zipName = 'blightmind-vertical-slice-web.zip';
const zipPath = path.join(releaseDir, zipName);

function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) {
        return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${(bytes / 1024).toFixed(1)} KB`;
}

console.log('[package:itch] Building production web bundle...');
execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

const indexHtml = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtml)) {
    console.error('[package:itch] ERROR: dist/index.html not found after build.');
    process.exit(1);
}

fs.mkdirSync(releaseDir, { recursive: true });
if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
}

console.log(`[package:itch] Creating ${path.relative(rootDir, zipPath)}...`);
execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });

const listing = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' })
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

const hasRootIndex = listing.includes('index.html');
if (!hasRootIndex) {
    console.error('[package:itch] ERROR: index.html is missing at zip root!');
    process.exit(1);
}

const stat = fs.statSync(zipPath);
console.log(`[package:itch] Verified root index.html (${listing.length} entries).`);
console.log(`[package:itch] Ready for itch.io HTML5 upload: ${path.relative(rootDir, zipPath)} (${formatBytes(stat.size)})`);
