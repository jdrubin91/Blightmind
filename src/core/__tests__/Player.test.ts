import { describe, it, expect, vi } from 'vitest';
import { Player } from '../../entities/Player';

/**
 * Player Tests (V1.2)
 *
 * Covers:
 *  - Death fires exactly once (regression)
 *  - recoverFragment restores state
 *  - Neural Skills cleared on death
 *  - Dodge Roll overuse triggers stumble
 *  - Stumble clears on recoverFragment
 */

// ─── Shared mock factory ──────────────────────────────────────────────────────

function buildMockScene() {
    const emitSpy = vi.fn();
    return {
        add: {
            existing: vi.fn(),
            graphics: () => ({
                setDepth: vi.fn(),
                clear: vi.fn(),
                lineStyle: vi.fn(),
                beginPath: vi.fn(),
                moveTo: vi.fn(),
                lineTo: vi.fn(),
                strokePath: vi.fn()
            }),
            // rectangle is no longer used (melee hitbox removed)
        },
        physics: {
            add: {
                existing: (obj: any) => {
                    if (!obj.body) obj.body = { setAllowGravity: vi.fn(), setEnable: vi.fn(), velocity: { x: 0, y: 0, set: vi.fn() } };
                },
                group: () => ({
                    get: vi.fn(() => ({
                        setActive: vi.fn(),
                        setVisible: vi.fn(),
                        setPosition: vi.fn(),
                        setRotation: vi.fn(),
                        setDepth: vi.fn(),
                        setTint: vi.fn(),
                        clearTint: vi.fn(),
                        body: { reset: vi.fn(), setVelocity: vi.fn(), stop: vi.fn() }
                    }))
                })
            }
        },
        events:  { emit: emitSpy },
        cameras: { main: { shake: vi.fn() } },
        time:    { delayedCall: vi.fn() },
        anims:   {
            exists: () => false,
            create: vi.fn(),
            generateFrameNumbers: vi.fn(() => [])
        }
    } as any;
}

/** InputManager stub returning a neutral state (no inputs pressed). */
function neutralInput() {
    return {
        poll: () => ({
            moveX: 0, moveY: 0,
            drawHeld: false, drawRelease: false,
            dodge: false, interact: false, watch: false, map: false
        })
    };
}

const mockCombatEngine: any = { applyVelocity: vi.fn() };

// ─── Regression: Death / Recovery ────────────────────────────────────────────

describe('Player Regression Tests', () => {

    it('BUG FIX: should only emit player_death once even if takeDamage is called multiple times', () => {
        const scene = buildMockScene();
        const player = new Player(scene, 100, 100, mockCombatEngine, neutralInput() as any);

        player.takeDamage(200);
        player.takeDamage(200); // second call must be a no-op

        const deaths = scene.events.emit.mock.calls.filter((c: any[]) => c[0] === 'player_death');
        expect(deaths.length).toBe(1);
    });

    it('should restore state on recoverFragment', () => {
        const scene = buildMockScene();
        const player = new Player(scene, 100, 100, mockCombatEngine, neutralInput() as any);

        player.takeDamage(200);
        expect(player.getHealth()).toBe(0);

        player.recoverFragment();
        expect(player.getHealth()).toBe(player.getMaxHealth());
        expect(player.active).toBe(true);
        expect(player.visible).toBe(true);
    });
});

// ─── Neural Skills ────────────────────────────────────────────────────────────

describe('Player — Neural Skills', () => {

    it('can learn a skill and report it', () => {
        const scene = buildMockScene();
        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any);

        player.learnSkill('momentum');
        expect(player.hasSkill('momentum')).toBe(true);
    });

    it('D14: preserves permanent Neural Skills across death, respawn, and fragment recovery', () => {
        const scene = buildMockScene();
        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any);

        player.learnSkill('momentum');
        player.learnSkill('silentThread');
        expect(player.neuralSkills.size).toBe(2);

        player.takeDamage(9999); // fatal
        expect(player.neuralSkills.size).toBe(2);
        expect(player.hasSkill('momentum')).toBe(true);
        expect(player.hasSkill('silentThread')).toBe(true);

        player.respawn(100, 100);
        expect(player.hasSkill('momentum')).toBe(true);
        expect(player.hasSkill('silentThread')).toBe(true);

        player.recoverFragment();
        expect(player.hasSkill('momentum')).toBe(true);
        expect(player.hasSkill('silentThread')).toBe(true);
    });

    it('D14: mendMaxScarf restores lost currentMaxScarf up to permanent maxHealth', () => {
        const scene = buildMockScene();
        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any);

        player.takeDamage(9999);
        expect(player.getMaxHealth()).toBe(80);
        player.respawn(100, 100);

        const mended = player.mendMaxScarf(20);
        expect(mended).toBe(20);
        expect(player.getMaxHealth()).toBe(100);
        expect(player.getHealth()).toBe(100);

        // Cannot exceed permanent baseMaxHealth
        expect(player.mendMaxScarf(20)).toBe(0);
        expect(player.getMaxHealth()).toBe(100);
    });
});

// ─── Dodge Roll & Stumble ─────────────────────────────────────────────────────

describe('Player — Dodge Roll', () => {

    it('is NOT stumbling at start', () => {
        const scene = buildMockScene();
        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any);
        expect(player.getIsStumbling()).toBe(false);
    });

    it('enters stumble state after 4 rapid dodge calls', () => {
        const scene = buildMockScene();
        // Mock time.delayedCall to do nothing (we check state immediately)
        scene.time.delayedCall = vi.fn();

        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any);

        // Simulate exceeding the overuse threshold (3 within 2s → 4th triggers stumble)
        // We call the private method indirectly by manipulating recentDodgeTimes.
        // Access via `any` cast since we're testing internal state transitions.
        const p = player as any;
        const now = Date.now();
        p.recentDodgeTimes = [now, now, now]; // already at threshold
        p.performDodge(); // 4th call should trigger stumble

        expect(player.getIsStumbling()).toBe(true);
    });

    it('clears stumble state on recoverFragment', () => {
        const scene = buildMockScene();
        scene.time.delayedCall = vi.fn();

        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any);
        const p = player as any;

        // Force stumble
        p.isStumbling = true;
        p.recentDodgeTimes = [Date.now(), Date.now(), Date.now()];

        // Kill and recover
        player.takeDamage(9999);
        player.recoverFragment();

        expect(player.getIsStumbling()).toBe(false);
        expect((player as any).recentDodgeTimes.length).toBe(0);
    });
});

// ─── Bow & Arrows ─────────────────────────────────────────────────────────────

describe('Player — Bow & Arrows (V2.0)', () => {
    it('fizzles and does not fire when released below minDrawMs (150ms)', () => {
        const scene = buildMockScene();
        const mockProjectiles: any = { fire: vi.fn() };
        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any, mockProjectiles);

        const now = 1000;
        vi.spyOn(Date, 'now').mockReturnValue(now);

        // Frame 1: Hold draw
        player.update({
            moveX: 0, moveY: 0, aimX: 1, aimY: 0,
            drawHeld: true, drawRelease: false,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });

        // Frame 2: Release after 100ms (< 150ms)
        vi.spyOn(Date, 'now').mockReturnValue(now + 100);
        player.update({
            moveX: 0, moveY: 0, aimX: 1, aimY: 0,
            drawHeld: false, drawRelease: true,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });

        expect(mockProjectiles.fire).not.toHaveBeenCalled();
        vi.restoreAllMocks();
    });

    it('fires arrow with charge when held past minDrawMs', () => {
        const scene = buildMockScene();
        const mockProjectiles: any = { fire: vi.fn() };
        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any, mockProjectiles);

        const now = 1000;
        vi.spyOn(Date, 'now').mockReturnValue(now);

        // Frame 1: Hold draw
        player.update({
            moveX: 0, moveY: 0, aimX: 1, aimY: 0,
            drawHeld: true, drawRelease: false,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });

        // Frame 2: Release after 700ms (full draw)
        vi.spyOn(Date, 'now').mockReturnValue(now + 700);
        player.update({
            moveX: 0, moveY: 0, aimX: 1, aimY: 0,
            drawHeld: false, drawRelease: true,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });

        expect(mockProjectiles.fire).toHaveBeenCalledWith('damage', 0, 0, 1, 0, 1.0);
        vi.restoreAllMocks();
    });

    it('reduces movement speed by 0.55 while drawing', () => {
        const scene = buildMockScene();
        const combatMock: any = { applyVelocity: vi.fn() };
        const player = new Player(scene, 0, 0, combatMock, neutralInput() as any);

        // Drawing while moving
        player.update({
            moveX: 1, moveY: 0, aimX: 1, aimY: 0,
            drawHeld: true, drawRelease: false,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });

        const expectedSpeed = 160 * 0.55; // 88
        expect(combatMock.applyVelocity).toHaveBeenCalledWith(expect.anything(), 1, 0, expectedSpeed);
    });

    it('depletes tracking charges on fire and restores via restockTrackingArrows', () => {
        const scene = buildMockScene();
        const mockProjectiles: any = { fire: vi.fn() };
        const player = new Player(scene, 0, 0, mockCombatEngine, neutralInput() as any, mockProjectiles);

        expect(player.getTrackingArrows()).toBe(3);

        player.switchArrowType();
        expect(player.getArrowType()).toBe('tracking');

        player.fireArrow(0.5);
        expect(player.getTrackingArrows()).toBe(2);

        player.fireArrow(0.5);
        expect(player.getTrackingArrows()).toBe(1);

        player.restockTrackingArrows(3);
        expect(player.getTrackingArrows()).toBe(3);
    });

    it('P1-Touch: cancelling draw without release (drawHeld=false, drawRelease=false) clears isDrawing, charge tint, restores full speed, and fires 0 arrows', () => {
        const scene = buildMockScene();
        const combatMock: any = { applyVelocity: vi.fn() };
        const mockProjectiles: any = { fire: vi.fn() };
        const player = new Player(scene, 0, 0, combatMock, neutralInput() as any, mockProjectiles);
        const setTintSpy = vi.spyOn(player, 'setTint');
        const clearTintSpy = vi.spyOn(player, 'clearTint');

        // Frame 1: start drawing while moving -> slowed to 0.55x and charge tinted
        player.update({
            moveX: 1, moveY: 0, aimX: 1, aimY: 0,
            drawHeld: true, drawRelease: false,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });
        expect((player as any).isDrawing).toBe(true);
        expect(setTintSpy).toHaveBeenCalledWith(0x9ef0e6);
        expect(combatMock.applyVelocity).toHaveBeenLastCalledWith(expect.anything(), 1, 0, 160 * 0.55);

        // Frame 2: deadzone cancel (drawHeld=false, drawRelease=false) -> resets draw state, clears tint, restores full speed (160), fires 0 arrows
        clearTintSpy.mockClear();
        player.update({
            moveX: 1, moveY: 0, aimX: 1, aimY: 0,
            drawHeld: false, drawRelease: false,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });
        expect((player as any).isDrawing).toBe(false);
        expect(clearTintSpy).toHaveBeenCalled();
        expect(combatMock.applyVelocity).toHaveBeenLastCalledWith(expect.anything(), 1, 0, 160);
        expect(mockProjectiles.fire).not.toHaveBeenCalled();
    });
});

