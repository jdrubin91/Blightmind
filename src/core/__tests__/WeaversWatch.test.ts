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

        const mockText = () => {
            const obj: any = {
                setOrigin: vi.fn().mockReturnValue(null as any),
                setScrollFactor: vi.fn().mockReturnValue(null as any),
                setInteractive: vi.fn().mockReturnValue(null as any),
                setVisible: vi.fn().mockReturnValue(null as any),
                setColor: vi.fn().mockReturnValue(null as any),
                setDepth: vi.fn().mockReturnValue(null as any),
                setText: vi.fn().mockReturnValue(null as any),
                on: vi.fn().mockReturnValue(null as any),
            };
            // All chainable methods return obj
            for (const key of Object.keys(obj)) {
                obj[key].mockReturnValue(obj);
            }
            return obj;
        };

        scene.add = {
            rectangle: vi.fn(() => ({ setScrollFactor: vi.fn().mockReturnThis(), setOrigin: vi.fn().mockReturnThis() })),
            text: vi.fn(() => mockText()),
            graphics: vi.fn(() => ({
                setScrollFactor: vi.fn().mockReturnThis(),
                fillStyle: vi.fn(),
                fillRect: vi.fn(),
                fillCircle: vi.fn(),
                clear: vi.fn()
            }))
        };
        scene.input = {
            keyboard: {
                on: vi.fn()
            }
        };
        scene.cameras = {
            main: { flash: vi.fn() }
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
        expect(scene.input.keyboard.on).toHaveBeenCalledWith('keydown-ESC', expect.any(Function));
    });
});
