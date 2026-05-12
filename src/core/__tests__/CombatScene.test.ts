import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CombatScene } from '../../scenes/CombatScene';
import { TrapInventory } from '../../traps/TrapInventory';

describe('CombatScene trap integration', () => {
    beforeEach(() => {
        TrapInventory.resetAll();
    });

    function buildSceneHarness() {
        const scene = new CombatScene() as any;
        scene.selectedTrapType = 'vineSnare';
        scene.player = {
            x: 120,
            y: 240,
            getFacingX: () => 0,
            getFacingY: () => -1
        };
        scene.trapInventory = TrapInventory.forPlayer('test-player');
        scene.vineSnares = [];
        scene.glassSpikes = [];
        scene.noisemakers = [];
        scene.enemies = {
            getChildren: () => [{ x: 125, y: 245, lureTo: vi.fn(), active: true }]
        };
        scene.physics = {
            add: {
                existing: vi.fn(),
                overlap: vi.fn()
            }
        };
        scene.time = {
            delayedCall: vi.fn()
        };
        scene.add = { existing: vi.fn() };
        return scene;
    }

    it('maps facing direction to trap selection', () => {
        const scene = buildSceneHarness();

        expect(scene.resolveTrapTypeFromFacing(0, -1)).toBe('vineSnare');
        expect(scene.resolveTrapTypeFromFacing(-1, 0)).toBe('glassSpikes');
        expect(scene.resolveTrapTypeFromFacing(1, 0)).toBe('noisemaker');
    });

    it('places a trap at the player position and depletes inventory', () => {
        const scene = buildSceneHarness();

        const placed = scene.tryPlaceTrapFromSelection(1000);

        expect(placed).toBe(true);
        expect(scene.vineSnares).toHaveLength(1);
        expect(scene.trapInventory.getCounts().vineSnare).toBe(0);
        expect(scene.physics.add.overlap).toHaveBeenCalledTimes(1);
    });

    it('noisemaker placement lures nearby enemies and schedules expiry', () => {
        const scene = buildSceneHarness();
        scene.player.getFacingX = () => 1;
        scene.player.getFacingY = () => 0;
        const enemy = { x: 125, y: 245, lureTo: vi.fn(), active: true };
        scene.enemies = { getChildren: () => [enemy] };

        const placed = scene.tryPlaceTrapFromSelection(5000);

        expect(placed).toBe(true);
        expect(scene.noisemakers).toHaveLength(1);
        expect(enemy.lureTo).toHaveBeenCalledWith(120, 240, 8000, 5000);
        expect(scene.time.delayedCall).toHaveBeenCalledTimes(1);
    });

    it('cannot place the same trap twice after depletion', () => {
        const scene = buildSceneHarness();

        expect(scene.tryPlaceTrapFromSelection(1000)).toBe(true);
        expect(scene.tryPlaceTrapFromSelection(1001)).toBe(false);
    });
});
