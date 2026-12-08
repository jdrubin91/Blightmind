import { describe, expect, it, vi } from 'vitest';
import { DungeonScene } from '../../scenes/DungeonScene';
import { WorldState } from '../WorldState';

describe('DungeonScene', () => {
    function buildScene() {
        const scene = new DungeonScene() as any;
        scene.registry = { get: vi.fn(() => new WorldState()) };
        scene.input = {
            keyboard: {
                createCursorKeys: vi.fn(() => ({})),
                addKeys: vi.fn(() => ({}))
            },
            activePointer: { isDown: false },
            gamepad: { gamepads: [] }
        };
        scene.add = {
            graphics: () => ({
                setDepth: vi.fn().mockReturnThis(),
                fillStyle: vi.fn(),
                fillRect: vi.fn()
            }),
            existing: vi.fn()
        };
        scene.physics = {
            add: {
                existing: vi.fn(),
                group: () => ({
                    get: vi.fn(() => ({
                        setActive: vi.fn(),
                        setVisible: vi.fn(),
                        setPosition: vi.fn(),
                        setRotation: vi.fn(),
                        setDepth: vi.fn(),
                        setTint: vi.fn(),
                        clearTint: vi.fn(),
                        body: { reset: vi.fn(), enable: true, setVelocity: vi.fn(), stop: vi.fn() }
                    })),
                    getChildren: () => []
                }),
                overlap: vi.fn()
            },
            world: {}
        };
        scene.cameras = { main: { startFollow: vi.fn() } };
        scene.time = { delayedCall: vi.fn((_delay: number, cb: () => void) => cb()) };
        scene.events = { on: vi.fn() };
        scene.scene = {
            stop: vi.fn(),
            resume: vi.fn(),
            pause: vi.fn(),
            launch: vi.fn(),
            get: vi.fn(() => ({ syncPlayer: vi.fn() }))
        };
        return scene;
    }

    it('initializes a DungeonSession from player count', () => {
        const scene = buildScene();
        scene.init({ playerCount: 2, artery: { r: 55, c: 55 } });

        expect(scene.getDungeonSession().isSynchroCoordinationActive()).toBe(true);
    });

    it('creates as an additive corridor scene with raid spawns', () => {
        const scene = buildScene();
        scene.init({ playerCount: 1, spawnX: 500, spawnY: 600 });

        scene.create();

        expect(scene.cameras.main.startFollow).toHaveBeenCalled();
        expect(scene.getActiveStrainHeart()).not.toBeNull();
    });

    it('starts vessel regen timing and returns to MainScene on player wipe', () => {
        const scene = buildScene();
        scene.init({ playerCount: 1 });

        const syncPlayer = vi.fn();
        scene.scene.get = vi.fn(() => ({ syncPlayer }));

        scene['handlePlayerWipe']({ x: 10, y: 20 });

        expect(scene.getVesselRegenStartedAt()).not.toBeNull();
        expect(scene.scene.stop).toHaveBeenCalledWith('DungeonScene');
        expect(syncPlayer).toHaveBeenCalledWith(10, 20, true);
    });
});
