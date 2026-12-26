import { describe, it, expect, vi } from 'vitest';
import { SpiderBot } from '../../entities/SpiderBot';

/**
 * SpiderBot Tests (V1.2)
 *
 * Validates the Passive Guardian mechanic, UTC cooldown math,
 * boss-lock, detached-proximity rule, upgrade effects, and serialization.
 *
 * Phaser is mocked to keep this headless.
 */

vi.mock('phaser', () => ({
    default: {
        Physics: {
            Arcade: {
                Sprite: class {
                    x = 100; y = 100;
                    depth = 0;
                    active = true;
                    visible = true;
                    scene: any;
                    constructor(_s: any, x: number, y: number) { this.x = x; this.y = y; }
                    setCollideWorldBounds = vi.fn().mockReturnThis();
                    setBodySize           = vi.fn().mockReturnThis();
                    setOffset             = vi.fn().mockReturnThis();
                    setDisplaySize        = vi.fn().mockReturnThis();
                    setVelocity           = vi.fn().mockReturnThis();
                    setPosition           = vi.fn(function(this: any, x: number, y: number) { this.x = x; this.y = y; return this; });
                    setTexture            = vi.fn().mockReturnThis();
                    setDepth              = vi.fn(function(this: any, d: number) { this.depth = d; return this; });
                    setTint               = vi.fn().mockReturnThis();
                    clearTint             = vi.fn().mockReturnThis();
                    destroy               = vi.fn();
                }
            }
        },
        Math: {
            Distance: {
                Between: (x1: number, y1: number, x2: number, y2: number) =>
                    Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)
            }
        }
    }
}));

function buildSpiderBot(overrides: { botX?: number; botY?: number; targetX?: number; targetY?: number } = {}) {
    const { botX = 100, botY = 100, targetX = 100, targetY = 100 } = overrides;

    const emitSpy = vi.fn();
    const shadowMock = {
        x: botX,
        y: botY + 6,
        depth: 0,
        visible: true,
        setOrigin: vi.fn().mockReturnThis(),
        setDepth: vi.fn(function (this: any, d: number) { this.depth = d; return this; }),
        setVisible: vi.fn(function (this: any, v: boolean) { this.visible = v; return this; }),
        setPosition: vi.fn(function (this: any, x: number, y: number) { this.x = x; this.y = y; return this; }),
        destroy: vi.fn()
    };

    const mockScene: any = {
        add: {
            existing: vi.fn(),
            image: vi.fn(() => shadowMock),
            circle: vi.fn(() => ({
                setDepth: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            }))
        },
        textures: { exists: vi.fn((key: string) => key === 'shadow' || key === 'sparky' || key === 'sparky_perched') },
        physics: { add: { existing: vi.fn() } },
        events:  { emit: emitSpy },
        game:    { events: { emit: emitSpy } },
        tweens:  { add: vi.fn() },
        time:    { delayedCall: vi.fn() }
    };

    const mockTarget: any = { x: targetX, y: targetY, active: true };
    const bot = new SpiderBot(mockScene, botX, botY, mockTarget);
    // Manually attach scene (Phaser normally does this)
    (bot as any).scene = mockScene;

    return { bot, emitSpy, mockTarget, shadowMock };
}

// ── Passive Guardian ──────────────────────────────────────────────────────────

describe('SpiderBot — Passive Guardian (checkPreLethalIntercept)', () => {

    it('fires stun when hit would be lethal and cooldown is ready', () => {
        const { bot, emitSpy } = buildSpiderBot();

        const intercepted = bot.checkPreLethalIntercept(30, 30); // exactly lethal

        expect(intercepted).toBe(true);
        expect(emitSpy).toHaveBeenCalledWith('panic_stun', expect.objectContaining({ radius: 200 }));
        expect(emitSpy).toHaveBeenCalledWith('panic_stun_speed_buff', { multiplier: 1.5 });
    });

    it('does NOT fire when the hit is non-lethal', () => {
        const { bot, emitSpy } = buildSpiderBot();

        const intercepted = bot.checkPreLethalIntercept(30, 10); // survives with 20hp

        expect(intercepted).toBe(false);
        expect(emitSpy).not.toHaveBeenCalledWith('panic_stun', expect.anything());
    });

    it('does NOT fire during a boss encounter', () => {
        const { bot } = buildSpiderBot();
        bot.isBossEncounterActive = true;

        const intercepted = bot.checkPreLethalIntercept(10, 10);
        expect(intercepted).toBe(false);
    });

    it('does NOT fire again while on cooldown', () => {
        const { bot } = buildSpiderBot();

        bot.checkPreLethalIntercept(10, 10); // fires once
        const secondTry = bot.checkPreLethalIntercept(10, 10); // still on cooldown

        expect(secondTry).toBe(false);
    });
});

// ── Cooldown — UTC timestamp math ─────────────────────────────────────────────

describe('SpiderBot — Cooldown (UTC timestamp)', () => {

    it('is ready at game start (lastStunTriggeredAt = 0)', () => {
        const { bot } = buildSpiderBot();
        expect(bot.isStunReady()).toBe(true);
    });

    it('D12: base cooldown duration is 12 min active play (720,000 ms)', () => {
        const { bot } = buildSpiderBot();
        expect(bot.getCooldownDurationMs()).toBe(12 * 60 * 1000);
    });

    it('getCooldownRemainingMs() returns ~0 when ready', () => {
        const { bot } = buildSpiderBot();
        expect(bot.getCooldownRemainingMs()).toBe(0);
    });

    it('getCooldownRemainingMs() is > 0 immediately after firing', () => {
        const { bot } = buildSpiderBot();
        bot.checkPreLethalIntercept(10, 10);
        expect(bot.getCooldownRemainingMs()).toBeGreaterThan(0);
    });

    it('is NOT ready immediately after firing', () => {
        const { bot } = buildSpiderBot();
        bot.checkPreLethalIntercept(10, 10);
        expect(bot.isStunReady()).toBe(false);
    });
});

// ── Capacitor Tweak upgrade ───────────────────────────────────────────────────

describe('SpiderBot — Capacitor Tweak upgrade (D12)', () => {

    it('reduces cooldown from 12 min by 140s per level', () => {
        const { bot } = buildSpiderBot();
        bot.upgrades.capacitorTweak = 2;

        const expected = (12 * 60 * 1000) - (2 * 140 * 1000); // 440,000ms
        expect(bot.getCooldownDurationMs()).toBe(expected);
    });

    it('caps reduction at 3 levels down to 5 min (300,000 ms)', () => {
        const { bot } = buildSpiderBot();
        bot.upgrades.capacitorTweak = 99; // beyond max

        expect(bot.getCooldownDurationMs()).toBe(5 * 60 * 1000);
    });
});

// ── D11 Tagged Proximity Pulse ────────────────────────────────────────────────

describe('SpiderBot — D11 Tagged Proximity Pulse (300px)', () => {

    it('pulses teal/crimson with visible indicator ring and emits TAGGED_ENEMY_PULSE within 300px', () => {
        const { bot, emitSpy } = buildSpiderBot({ botX: 100, botY: 100 });
        const setTintSpy = vi.spyOn(bot, 'setTint');

        bot.checkTaggedProximity([{ x: 350, y: 100 }], 600); // 250px <= 300px
        expect(bot.getIsTagPulsing()).toBe(true);
        expect(setTintSpy).toHaveBeenCalledWith(0x3fb6b0); // teal first pulse
        expect(emitSpy).toHaveBeenCalledWith('tagged_enemy_pulse', {
            active: true,
            count: 1,
            nearestDist: 250
        });

        // Second pulse alternates to crimson
        bot.checkTaggedProximity([{ x: 350, y: 100 }], 1200);
        expect(setTintSpy).toHaveBeenCalledWith(0xff3355);

        // Enemy moves outside 300px -> stops pulsing
        bot.checkTaggedProximity([{ x: 500, y: 100 }], 1800);
        expect(bot.getIsTagPulsing()).toBe(false);
        expect(emitSpy).toHaveBeenCalledWith('tagged_enemy_pulse', {
            active: false,
            count: 0,
            nearestDist: null
        });
    });
});

// ── Proximity rule when detached ──────────────────────────────────────────────

describe('SpiderBot — Detached proximity rule', () => {

    it('fires stun when detached but within proximity (< 150px)', () => {
        // Bot at (100,100), target at (100,100) — distance = 0
        const { bot } = buildSpiderBot({ botX: 100, botY: 100, targetX: 100, targetY: 100 });
        bot.isDetached = true;

        const intercepted = bot.checkPreLethalIntercept(10, 10);
        expect(intercepted).toBe(true);
    });

    it('does NOT fire stun when detached and too far (> 150px)', () => {
        // Bot at (0,0), target at (300,0) — distance = 300 > 150
        const { bot } = buildSpiderBot({ botX: 0, botY: 0, targetX: 300, targetY: 0 });
        bot.isDetached = true;

        const intercepted = bot.checkPreLethalIntercept(10, 10);
        expect(intercepted).toBe(false);
    });
});

// ── Serialize / Deserialize ───────────────────────────────────────────────────

describe('SpiderBot — Serialize / Deserialize', () => {

    it('round-trips lastStunTriggeredAt and upgrades correctly', () => {
        const { bot } = buildSpiderBot();
        bot.upgrades.legServos      = 2;
        bot.upgrades.capacitorTweak = 1;
        bot.upgrades.deepScan       = true;
        bot.checkPreLethalIntercept(10, 10); // sets a real timestamp

        const data = bot.serialize();

        const { bot: bot2 } = buildSpiderBot();
        bot2.deserialize(data);

        expect(bot2.upgrades.legServos).toBe(2);
        expect(bot2.upgrades.capacitorTweak).toBe(1);
        expect(bot2.upgrades.deepScan).toBe(true);
        expect(bot2.isStunReady()).toBe(false); // cooldown carried over
    });
});

// ── Perched State ─────────────────────────────────────────────────────────────

describe('SpiderBot — Perched State (V2.0 / Phase 3.3)', () => {
    it('perches when following and within 24px of Weaver', () => {
        const { bot } = buildSpiderBot({ botX: 100, botY: 100, targetX: 110, targetY: 100 });
        bot.update(1000, 16);
        expect(bot.getIsPerched()).toBe(true);
    });

    it('unperches when distance exceeds 28px', () => {
        const { bot, mockTarget } = buildSpiderBot({ botX: 100, botY: 100, targetX: 110, targetY: 100 });
        bot.update(1000, 16);
        expect(bot.getIsPerched()).toBe(true);

        mockTarget.x = 200;
        bot.update(1016, 16);
        expect(bot.getIsPerched()).toBe(false);
    });

    it('P2-3: keeps Sparky shadow visible and anchored at ground offset during looting and returning', () => {
        const { bot, shadowMock } = buildSpiderBot({ botX: 100, botY: 100, targetX: 105, targetY: 100 });

        // First perch (hides shadow)
        bot.update(1000, 16);
        expect(bot.getIsPerched()).toBe(true);
        expect(shadowMock.visible).toBe(false);

        // Detach to loot a distant node; shadow must unhide and track Sparky's ground position
        bot.startLooting(220, 140);
        bot.setPosition(160, 120);
        bot.update(1016, 16);

        expect(bot.getIsPerched()).toBe(false);
        expect(shadowMock.visible).toBe(true);
        expect(shadowMock.x).toBe(160);
        expect(shadowMock.y).toBe(126);
        expect(shadowMock.depth).toBe((bot as any).depth - 1);

        // Arrive at node and complete looting -> transition to returning state
        bot.setPosition(220, 140);
        bot.update(1032, 3100);
        expect(shadowMock.visible).toBe(true);
        expect(shadowMock.x).toBe(220);
        expect(shadowMock.y).toBe(146);

        // Returning toward player -> shadow stays anchored
        bot.setPosition(180, 130);
        bot.update(4132, 16);
        expect(shadowMock.visible).toBe(true);
        expect(shadowMock.x).toBe(180);
        expect(shadowMock.y).toBe(136);
    });

    it('P1-14: stays anchored at guard coordinates across update() ticks even as the Weaver walks away', () => {
        const { bot, mockTarget } = buildSpiderBot({ botX: 100, botY: 100, targetX: 100, targetY: 100 });

        // First perch on Weaver
        bot.update(1000, 16);
        expect(bot.getIsPerched()).toBe(true);

        // Assign Sparky to guard a pressure plate at (320, 480)
        bot.setPosition(320, 480);
        bot.setBehaviorMode('guard', 320, 480);
        expect(bot.getBehaviorMode()).toBe('guard');
        expect(bot.getIsPerched()).toBe(false);
        expect(bot.getGuardAnchor()).toEqual({ x: 320, y: 480 });

        // Weaver walks far away to the second plate
        mockTarget.x = 640;
        mockTarget.y = 480;
        const velSpy = vi.spyOn(bot, 'setVelocity');

        for (let i = 0; i < 5; i++) {
            bot.update(1016 + i * 16, 16);
        }

        expect(bot.x).toBe(320);
        expect(bot.y).toBe(480);
        expect(bot.getIsPerched()).toBe(false);
        expect(velSpy).toHaveBeenLastCalledWith(0, 0);

        // Returning to player switches guard back to follow
        bot.returnToPlayer();
        expect(bot.getBehaviorMode()).toBe('follow');
        expect(bot.getGuardAnchor()).toBeNull();
    });
});
