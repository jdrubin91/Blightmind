import { describe, it, expect } from 'vitest';
import { AssetManifest } from '../../config/AssetManifest';
import fs from 'fs';
import path from 'path';

describe('AssetManifest (Phase 1.1 / Phase 2.5)', () => {
    it('contains unique keys across all manifest entries', () => {
        const keys = AssetManifest.map(entry => entry.key);
        const uniqueKeys = new Set(keys);
        expect(uniqueKeys.size).toBe(keys.length);
    });

    it('asserts every manifest file exists on disk', () => {
        const rootDir = path.resolve(__dirname, '../../..');

        for (const entry of AssetManifest) {
            let fullPath = path.resolve(rootDir, entry.path);
            if (!fs.existsSync(fullPath)) {
                // Check if it's served from public directory (e.g. public/map_grid.json)
                const publicPath = path.resolve(rootDir, 'public', entry.path);
                if (fs.existsSync(publicPath)) {
                    fullPath = publicPath;
                }
            }
            expect(fs.existsSync(fullPath), `Missing file for asset key "${entry.key}": ${entry.path}`).toBe(true);
        }
    });
});
