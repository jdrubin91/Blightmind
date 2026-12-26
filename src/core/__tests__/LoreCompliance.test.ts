import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { WeaversWatch } from '../../ui/WeaversWatch';
import { HudScene } from '../../scenes/HudScene';
import { WorldState } from '../WorldState';
import { formatDamageTypeLabel } from '../TelemetryBuffer';
import { DamageType } from '../../types';

describe('Lore Compliance Regression Tests (Polish-1 & P2-16)', () => {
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

    it('P2-16: formats internal DamageType.HOLY as WHITE-ROOT and never renders "HOLY" in HudScene or WeaversWatch', () => {
        expect(formatDamageTypeLabel(DamageType.HOLY)).toBe('WHITE-ROOT');
        expect(formatDamageTypeLabel('holy')).toBe('WHITE-ROOT');
        expect(formatDamageTypeLabel(DamageType.PIERCE)).toBe('PIERCE');
        expect(formatDamageTypeLabel(DamageType.FIRE)).toBe('EMBER');
        expect(formatDamageTypeLabel('shock')).toBe('ARC');

        const worldState = new WorldState(7);
        worldState.recordDamage(DamageType.HOLY, 100);

        // 1. Verify HudScene Echo-Mind readout displays WHITE-ROOT (never HOLY)
        const hudTexts: Array<{ text: string }> = [];
        const hud = new HudScene() as any;
        hud.cameras = { main: { width: 1280, height: 720, setZoom: vi.fn() } };
        hud.registry = { get: (k: string) => (k === 'worldState' ? worldState : null) };
        hud.game = { loop: { actualFps: 60 }, events: { on: vi.fn(), off: vi.fn(), emit: vi.fn() } };
        hud.events = { on: vi.fn(), emit: vi.fn() };
        hud.scene = { get: () => null };
        hud.add = {
            existing: vi.fn(),
            text: vi.fn((_x: number, _y: number, txt: string) => {
                const obj: any = {
                    text: txt,
                    visible: true,
                    setOrigin: vi.fn().mockReturnThis(),
                    setDepth: vi.fn().mockReturnThis(),
                    setVisible: vi.fn(function (this: any, v: boolean) { this.visible = v; return this; }),
                    setAlpha: vi.fn().mockReturnThis(),
                    setPosition: vi.fn().mockReturnThis(),
                    setText: vi.fn(function (this: any, t: string) { this.text = t; return this; }),
                    setColor: vi.fn().mockReturnThis(),
                    setScrollFactor: vi.fn().mockReturnThis(),
                    setInteractive: vi.fn().mockReturnThis(),
                    on: vi.fn().mockReturnThis()
                };
                hudTexts.push(obj);
                return obj;
            }),
            rectangle: vi.fn(() => ({ setOrigin: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis(), setStrokeStyle: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis() })),
            graphics: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), setScrollFactor: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis(), clear: vi.fn(), fillStyle: vi.fn(), fillRect: vi.fn(), lineStyle: vi.fn(), strokeRect: vi.fn(), fillCircle: vi.fn(), strokeCircle: vi.fn() }))
        };
        hud.create();
        hud.update();

        expect(hud.echoMindText.text).toBe('ECHO-MIND: ADAPTING TO WHITE-ROOT (35%)');
        expect(hudTexts.some(t => /\bHOLY\b/i.test(t.text))).toBe(false);

        // 2. Verify WeaversWatch never renders "HOLY" across any tab (initial create + update)
        const watchTexts: Array<{ text: string }> = [];
        const watch = new WeaversWatch() as any;
        watch.registry = { get: () => worldState };
        watch.scale = { width: 1280, height: 720 };
        watch.game = { events: { emit: vi.fn() } };
        watch.input = { keyboard: { on: vi.fn() } };
        watch.cameras = { main: { flash: vi.fn() } };
        watch.scene = { stop: vi.fn(), bringToTop: vi.fn() };
        watch.add = {
            rectangle: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis(), setFillStyle: vi.fn().mockReturnThis(), setStrokeStyle: vi.fn().mockReturnThis() })),
            graphics: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis(), lineStyle: vi.fn(), strokeRect: vi.fn(), fillStyle: vi.fn(), fillRect: vi.fn(), fillCircle: vi.fn(), clear: vi.fn() })),
            text: vi.fn((_x: number, _y: number, txt: string | string[]) => {
                const flat = Array.isArray(txt) ? txt.join('\n') : txt;
                const obj: any = {
                    text: flat,
                    setOrigin: vi.fn().mockReturnThis(),
                    setScrollFactor: vi.fn().mockReturnThis(),
                    setInteractive: vi.fn().mockReturnThis(),
                    setVisible: vi.fn().mockReturnThis(),
                    setColor: vi.fn().mockReturnThis(),
                    setBackgroundColor: vi.fn().mockReturnThis(),
                    setText: vi.fn(function (this: any, t: string) { this.text = t; return this; }),
                    on: vi.fn().mockReturnThis()
                };
                watchTexts.push(obj);
                return obj;
            })
        };
        watch.init({
            spiderBot: {
                isDetached: false,
                upgrades: { legServos: 0, capacitorTweak: 0, deepScan: false },
                getCooldownRemainingMs: () => 0
            }
        });
        watch.create();
        watch.update(1000);

        expect(watchTexts.some(t => t.text.includes('30 WHITE-ROOT dmg'))).toBe(true);
        expect(watchTexts.some(t => t.text === 'ECHO-MIND: ADAPTING TO WHITE-ROOT (35%)')).toBe(true);
        expect(watchTexts.some(t => /\bHOLY\b/i.test(t.text))).toBe(false);
    });
});
