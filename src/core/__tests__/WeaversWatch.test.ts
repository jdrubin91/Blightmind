import { describe, expect, it, vi, beforeEach } from 'vitest';
import { WeaversWatch } from '../../ui/WeaversWatch';
import { WorldState } from '../WorldState';
import { TrapInventory } from '../../traps/TrapInventory';

describe('WeaversWatch', () => {
    beforeEach(() => {
        TrapInventory.resetAll();
    });

    function buildScene() {
        const scene = new WeaversWatch() as any;
        scene.registry = { get: vi.fn(() => new WorldState()) };
        scene.scale = { width: 800, height: 600 };
        scene.add = {
            rectangle: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis() })),
            text: vi.fn(() => ({ setOrigin: vi.fn().mockReturnThis(), setScrollFactor: vi.fn().mockReturnThis() })),
            graphics: vi.fn(() => ({
                setScrollFactor: vi.fn().mockReturnThis(),
                fillStyle: vi.fn(),
                fillRect: vi.fn()
            }))
        };
        scene.input = {
            keyboard: {
                on: vi.fn()
            }
        };
        scene.scene = { stop: vi.fn() };
        return scene;
    }

    it('renders panel scaffolding with trap and sparky data', () => {
        const scene = buildScene();
        scene.init({
            spiderBot: {
                isDetached: false,
                upgrades: { legServos: 1, capacitorTweak: 2, deepScan: true },
                getCooldownRemainingMs: () => 0
            }
        });

        scene.create();

        expect(scene.add.text).toHaveBeenCalled();
        expect(scene.input.keyboard.on).toHaveBeenCalledWith('keydown-TAB', expect.any(Function));
    });
});
