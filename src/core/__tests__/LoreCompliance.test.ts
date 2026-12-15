import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { WeaversWatch } from '../../ui/WeaversWatch';
import { WorldState } from '../WorldState';

describe('Lore Compliance Regression Tests (Polish-1)', () => {
    it('uses BLIGHT_LORE.md terminology in Player death log and DungeonScene sanctuary node log', () => {
        const playerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/entities/Player.ts'), 'utf8');
        expect(playerSrc).not.toContain('Hero has fallen');
        expect(playerSrc).toContain('The Weaver has fallen');

        const dungeonSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/scenes/DungeonScene.ts'), 'utf8');
        expect(dungeonSrc).not.toContain('White-Root rest shrine');
        expect(dungeonSrc).toContain('White-Root sanctuary node');
    });

    it('labels standard currency in WeaversWatch as "Threads" rather than "Pure Scarf-Thread"', () => {
        const worldState = new WorldState(1);
        worldState.getInventory().threads = 75;

        const createdTexts: string[] = [];
        const watch = new WeaversWatch() as any;
        watch.worldState = worldState;
        watch.upgradeStatusTexts = [];
        watch.registry = { get: () => worldState };
        watch.scale = { width: 800, height: 600 };
        watch.add = {
            rectangle: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis() })),
            text: vi.fn((_x: number, _y: number, txt: string) => {
                createdTexts.push(txt);
                const obj: any = {
                    setOrigin: vi.fn(),
                    setScrollFactor: vi.fn(),
                    setInteractive: vi.fn(),
                    setVisible: vi.fn(),
                    setColor: vi.fn(),
                    setText: vi.fn(),
                    on: vi.fn()
                };
                for (const k of Object.keys(obj)) obj[k].mockReturnValue(obj);
                return obj;
            })
        };

        watch['buildUpgradePanel'](100, 100);

        expect(createdTexts).toContain('Threads: 75');
        expect(createdTexts.some(t => t.includes('Pure Scarf-Thread'))).toBe(false);
    });
});
