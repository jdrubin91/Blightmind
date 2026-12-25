import { describe, it, expect, vi } from 'vitest';
import {
    ChargeReticle,
    computeChargeReticleState,
    resolveReticleWorldPosition,
    shouldHideCanvasCursor
} from '../../ui/ChargeReticle';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';

function makeMockGraphics() {
    const g: any = {
        x: 0,
        y: 0,
        visible: false,
        depth: 0,
        setDepth: vi.fn(function (this: any, d: number) { this.depth = d; return this; }),
        setVisible: vi.fn(function (this: any, v: boolean) { this.visible = v; return this; }),
        setPosition: vi.fn(function (this: any, x: number, y: number) { this.x = x; this.y = y; return this; }),
        clear: vi.fn().mockReturnThis(),
        lineStyle: vi.fn().mockReturnThis(),
        fillStyle: vi.fn().mockReturnThis(),
        strokeCircle: vi.fn().mockReturnThis(),
        fillCircle: vi.fn().mockReturnThis(),
        beginPath: vi.fn().mockReturnThis(),
        arc: vi.fn().mockReturnThis(),
        strokePath: vi.fn().mockReturnThis(),
        lineBetween: vi.fn().mockReturnThis(),
        destroy: vi.fn()
    };
    return g;
}

function makeMockScene(overrides: Partial<any> = {}) {
    const gameListeners = new Map<string, Set<Function>>();
    const sceneListeners = new Map<string, Set<Function>>();
    const reg = new Map<string, any>();
    const graphics = makeMockGraphics();
    const canvas = { style: { cursor: '' } };

    const scene: any = {
        registry: {
            get: (k: string) => reg.get(k),
            set: (k: string, v: any) => reg.set(k, v)
        },
        scene: {
            key: 'MainScene',
            isActive: vi.fn(() => false),
            isPaused: vi.fn(() => false)
        },
        cameras: {
            main: {
                getWorldPoint: vi.fn((px: number, py: number) => ({ x: px + 100, y: py + 200 }))
            }
        },
        input: {
            activePointer: { x: 400, y: 300, pointerType: 'mouse', wasTouch: false }
        },
        add: {
            graphics: vi.fn(() => graphics)
        },
        events: {
            on: vi.fn((e: string, fn: Function) => {
                if (!sceneListeners.has(e)) sceneListeners.set(e, new Set());
                sceneListeners.get(e)!.add(fn);
            }),
            off: vi.fn((e: string, fn: Function) => sceneListeners.get(e)?.delete(fn)),
            emit: vi.fn((e: string, ...args: any[]) => sceneListeners.get(e)?.forEach(fn => fn(...args)))
        },
        game: {
            canvas,
            events: {
                on: vi.fn((e: string, fn: Function) => {
                    if (!gameListeners.has(e)) gameListeners.set(e, new Set());
                    gameListeners.get(e)!.add(fn);
                }),
                off: vi.fn((e: string, fn: Function) => gameListeners.get(e)?.delete(fn)),
                emit: vi.fn((e: string, ...args: any[]) => gameListeners.get(e)?.forEach(fn => fn(...args)))
            }
        },
        ...overrides
    };

    return { scene, graphics, canvas };
}

describe('ChargeReticle (§7.2 / §7.5)', () => {
    it('grows radius, fills radial arc, and shifts brass -> glowing White-Root at 100% draw', () => {
        const idle = computeChargeReticleState(0, 1000);
        expect(idle.ringRadius).toBe(GameConfig.ui.reticleBaseRadiusPx);
        expect(idle.isFullDraw).toBe(false);
        expect(idle.color).toBe(GameConfig.ui.brassLight);
        expect(idle.pulseAlpha).toBe(0);

        const half = computeChargeReticleState(0.5, 1000);
        expect(half.ringRadius).toBeCloseTo(GameConfig.ui.reticleBaseRadiusPx + GameConfig.ui.reticleMaxExpandPx * 0.5, 3);
        expect(half.arcEndAngle - half.arcStartAngle).toBeCloseTo(Math.PI, 3);
        expect(half.color).toBe(GameConfig.ui.brassLight);

        const full = computeChargeReticleState(1.0, 1000);
        expect(full.isFullDraw).toBe(true);
        expect(full.ringRadius).toBe(GameConfig.ui.reticleBaseRadiusPx + GameConfig.ui.reticleMaxExpandPx);
        expect(full.arcEndAngle - full.arcStartAngle).toBeCloseTo(Math.PI * 2, 3);
        expect(full.color).toBe(GameConfig.ui.reticleWhiteRootColor);
        expect(full.pulseAlpha).toBeGreaterThan(0);
    });

    it('tracks desktop pointer world position or projected right-stick vector when touch aiming', () => {
        const { scene } = makeMockScene();
        const desktopPos = resolveReticleWorldPosition(scene, {
            playerX: 500,
            playerY: 500,
            aimX: 1,
            aimY: 0,
            charge01: 0.4
        });
        expect(desktopPos.x).toBe(500);
        expect(desktopPos.y).toBe(500);
        expect(desktopPos.touchAimActive).toBe(false);

        const mockTouch: any = {
            hasActivePointers: () => true,
            getOverlaySnapshot: () => ({
                enabled: true,
                rightStick: { active: true, outsideDeadzone: true }
            })
        };
        const touchPos = resolveReticleWorldPosition(scene, {
            playerX: 500,
            playerY: 500,
            aimX: 0,
            aimY: -1,
            charge01: 0.8,
            touchInput: mockTouch
        });
        expect(touchPos.touchAimActive).toBe(true);
        expect(touchPos.visible).toBe(true);
        expect(touchPos.x).toBe(500);
        expect(touchPos.y).toBe(500 - GameConfig.ui.reticleTouchProjectPx);
    });

    it('hides canvas cursor only during active unpaused desktop play and restores on overlays/death/shutdown', () => {
        const { scene, graphics, canvas } = makeMockScene();
        const reticle = new ChargeReticle(scene, 50);

        // Active desktop play -> cursor hidden & reticle visible
        reticle.update({ playerX: 100, playerY: 100, aimX: 1, aimY: 0, charge01: 0.5, nowMs: 100 });
        expect(canvas.style.cursor).toBe('none');
        expect(graphics.visible).toBe(true);

        // Settings modal opens -> cursor restored & reticle hidden
        scene.registry.set('settingsOpen', true);
        reticle.update({ playerX: 100, playerY: 100, aimX: 1, aimY: 0, charge01: 0.5, nowMs: 120 });
        expect(canvas.style.cursor).toBe('');
        expect(graphics.visible).toBe(false);

        // Settings closes -> cursor hidden again
        scene.registry.set('settingsOpen', false);
        reticle.update({ playerX: 100, playerY: 100, aimX: 1, aimY: 0, charge01: 1.0, nowMs: 140 });
        expect(canvas.style.cursor).toBe('none');
        expect(graphics.visible).toBe(true);

        // WeaversWatch active -> cursor restored
        scene.scene.isActive = vi.fn((k: string) => k === 'WeaversWatch');
        expect(shouldHideCanvasCursor(scene, false, false)).toBe(false);
        reticle.update({ playerX: 100, playerY: 100, aimX: 1, aimY: 0, charge01: 0.2, nowMs: 160 });
        expect(canvas.style.cursor).toBe('');

        // SETTINGS_MODAL_TOGGLED event restores cursor immediately even if scene paused before next update
        scene.scene.isActive = vi.fn(() => false);
        reticle.update({ playerX: 100, playerY: 100, aimX: 1, aimY: 0, charge01: 0.2, nowMs: 180 });
        expect(canvas.style.cursor).toBe('none');
        scene.game.events.emit(Events.SETTINGS_MODAL_TOGGLED, true);
        expect(canvas.style.cursor).toBe('');
        expect(graphics.visible).toBe(false);

        reticle.destroy();
        expect(canvas.style.cursor).toBe('');
    });
});
