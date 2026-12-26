import { describe, it, expect, vi, afterEach } from 'vitest';
import { GameConfig } from '../../config/GameConfig';
import { CombatSystem } from '../../systems/CombatSystem';
import { ProjectileSystem } from '../../systems/ProjectileSystem';
import { TelemetryBuffer } from '../TelemetryBuffer';
import { Player } from '../../entities/Player';
import { Stalker } from '../../entities/Stalker';
import { Alpha } from '../../entities/Alpha';
import { BlightNightHorde } from '../../entities/BlightNightHorde';
import { SignalAlpha } from '../../entities/SignalAlpha';
import { StrainHeartBoss } from '../../entities/StrainHeartBoss';
import { StrainHeart } from '../../dungeons/StrainHeart';
import { BlightArtery } from '../../dungeons/BlightArtery';
import { WorldState } from '../WorldState';
import { DamageType } from '../../types';
import {
    triggerHitStop,
    isHitStopActive,
    resetHitStop,
    triggerCameraShake,
    applyDirectionalKnockback,
    stepEntityKnockback,
    spawnBurstParticles,
    triggerWhiteHitFlash
} from '../../utils/GameFeel';

function buildJuiceMockScene(opts: { withParticles?: boolean } = {}) {
    const delayedCallbacks: Array<{ delay: number; cb: Function }> = [];
    const tweenCalls: any[] = [];
    const particleCalls: any[] = [];
    const graphicsCalls = {
        lineStyle: [] as Array<[number, number, number]>,
        depths: [] as number[],
        moveTo: [] as Array<[number, number]>,
        lineTo: [] as Array<[number, number]>
    };

    const scene: any = {
        add: {
            existing: vi.fn(),
            graphics: vi.fn(() => ({
                setDepth: vi.fn((d: number) => { graphicsCalls.depths.push(d); }),
                clear: vi.fn(),
                lineStyle: vi.fn((w: number, c: number, a: number) => { graphicsCalls.lineStyle.push([w, c, a]); }),
                beginPath: vi.fn(),
                moveTo: vi.fn((x: number, y: number) => { graphicsCalls.moveTo.push([x, y]); }),
                lineTo: vi.fn((x: number, y: number) => { graphicsCalls.lineTo.push([x, y]); }),
                strokePath: vi.fn(),
                fillStyle: vi.fn().mockReturnThis(),
                fillRect: vi.fn().mockReturnThis()
            })),
            sprite: vi.fn((x: number, y: number, key: string, frame?: number) => ({
                x, y, key, frame,
                active: true,
                setDepth: vi.fn().mockReturnThis(),
                setScale: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                setFrame: vi.fn().mockReturnThis(),
                setTintFill: vi.fn().mockReturnThis(),
                setTint: vi.fn().mockReturnThis(),
                clearTint: vi.fn().mockReturnThis(),
                play: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            ...(opts.withParticles ? {
                particles: vi.fn((x: number, y: number, key: string, cfg: any) => {
                    const emitter = {
                        setDepth: vi.fn().mockReturnThis(),
                        explode: vi.fn((n: number) => particleCalls.push({ x, y, key, cfg, count: n })),
                        destroy: vi.fn()
                    };
                    return emitter;
                })
            } : {})
        },
        physics: {
            world: { isPaused: false },
            pause: vi.fn(function (this: any) { scene.physics.world.isPaused = true; }),
            resume: vi.fn(function (this: any) { scene.physics.world.isPaused = false; }),
            add: {
                existing: (obj: any) => {
                    if (!obj.body) {
                        obj.body = {
                            setAllowGravity: vi.fn(),
                            setEnable: vi.fn(),
                            velocity: { x: 0, y: 0, set: vi.fn() }
                        };
                    }
                },
                overlap: vi.fn(),
                group: () => ({
                    get: vi.fn(),
                    getChildren: () => []
                })
            }
        },
        anims: {
            exists: () => false,
            create: vi.fn(),
            generateFrameNumbers: vi.fn(() => []),
            pauseAll: vi.fn(),
            resumeAll: vi.fn()
        },
        textures: {
            exists: vi.fn((key: string) => Boolean(opts.withParticles && key.startsWith('particle_')))
        },
        events: { emit: vi.fn(), on: vi.fn(), off: vi.fn() },
        cameras: { main: { shake: vi.fn() } },
        tweens: {
            killTweensOf: vi.fn(),
            add: vi.fn((cfg: any) => tweenCalls.push(cfg))
        },
        time: {
            now: 1000,
            delayedCall: vi.fn((delay: number, cb: Function) => {
                delayedCallbacks.push({ delay, cb });
                return { remove: vi.fn() };
            })
        }
    };

    return { scene, delayedCallbacks, tweenCalls, particleCalls, graphicsCalls };
}

describe('M1 Game-Feel Juice & Polish (UX_ART_LOG.md §4)', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('exposes all frozen juice tunables in GameConfig.juice', () => {
        expect(GameConfig.juice.hitStopWhiteRootMs).toBe(35);
        expect(GameConfig.juice.hitStopHeavyMs).toBe(45);
        expect(GameConfig.juice.hitStopPlayerHurtMs).toBe(45);
        expect(GameConfig.juice.hitStopVesselBreakMs).toBe(50);
        expect(GameConfig.juice.hitStopMaxMs).toBe(50);
        expect(GameConfig.juice.hitFlashMs).toBe(60);
        expect(GameConfig.juice.arrowKnockbackSpeed).toBe(150);
        expect(GameConfig.juice.whiteRootKnockbackSpeed).toBe(220);
        expect(GameConfig.juice.arrowKnockbackMs).toBe(120);
        expect(GameConfig.juice.playerHurtKnockbackSpeed).toBe(200);
        expect(GameConfig.juice.playerHurtKnockbackMs).toBe(110);
        expect(GameConfig.juice.scarfNodes).toBe(8);
        expect(GameConfig.juice.scarfMaxLength).toBe(44);
        expect(GameConfig.juice.maxBurstParticles).toBe(8);
    });

    it('triggerHitStop clamps duration <= 50ms and never stacks while active', () => {
        const { scene, delayedCallbacks } = buildJuiceMockScene();

        const first = triggerHitStop(scene, 120); // exceeds max 50ms -> clamped to 50ms
        expect(first).toBe(true);
        expect(isHitStopActive(scene)).toBe(true);
        expect(scene.physics.pause).toHaveBeenCalledTimes(1);
        expect(scene.anims.pauseAll).toHaveBeenCalledTimes(1);
        expect(delayedCallbacks[0].delay).toBe(GameConfig.juice.hitStopMaxMs);

        // Second call while active MUST NOT stack
        const second = triggerHitStop(scene, 45);
        expect(second).toBe(false);
        expect(scene.physics.pause).toHaveBeenCalledTimes(1);

        // Finish hit-stop -> resumes cleanly and allows future hit-stops
        delayedCallbacks[0].cb();
        expect(isHitStopActive(scene)).toBe(false);
        expect(scene.physics.resume).toHaveBeenCalledTimes(1);
        expect(scene.anims.resumeAll).toHaveBeenCalledTimes(1);

        const third = triggerHitStop(scene, 35);
        expect(third).toBe(true);
        expect(delayedCallbacks[1].delay).toBe(35);
        resetHitStop(scene);
    });

    it('CombatSystem triggers 35ms hit-stop + 70ms shake + 220 px/s knockback on full-draw White-Root hit, and 45ms on Alpha hit', () => {
        const { scene, delayedCallbacks, particleCalls } = buildJuiceMockScene({ withParticles: true });
        const player: any = { x: 100, y: 100, active: true, getHealth: () => 100, takeDamage: vi.fn() };
        const spiderBot: any = { active: true, x: 90, y: 100, checkPreLethalIntercept: vi.fn(() => false), performAttack: vi.fn() };
        const combat = new CombatSystem(scene, player, spiderBot, new ProjectileSystem(scene), new TelemetryBuffer({}));

        // 1. Regular Stalker hit by full-draw White-Root arrow (survives to receive knockback)
        const stalker = new Stalker(scene, 200, 100, player, {});
        const whiteRootArrow: any = {
            active: true,
            arrowType: 'damage',
            damage: 20,
            damageType: DamageType.HOLY,
            isFullDraw: true,
            pierceCount: 1,
            body: { velocity: { x: 720, y: 0 }, stop: vi.fn(), enable: true },
            setActive: vi.fn(),
            setVisible: vi.fn()
        };

        combat.handleArrowHitEnemy(whiteRootArrow, stalker);

        expect(delayedCallbacks.some(c => c.delay === GameConfig.juice.hitStopWhiteRootMs)).toBe(true);
        expect(scene.cameras.main.shake).toHaveBeenCalledWith(
            GameConfig.juice.fullDrawShakeMs,
            GameConfig.juice.fullDrawShakeIntensity
        );
        expect((stalker.body as any).velocity.x).toBeCloseTo(GameConfig.juice.whiteRootKnockbackSpeed);
        expect((stalker.body as any).velocity.y).toBeCloseTo(0);
        expect(particleCalls.length).toBe(1);
        expect(particleCalls[0].count).toBeLessThanOrEqual(GameConfig.juice.maxBurstParticles);

        // Flush hit-stop before Alpha test
        const hs = delayedCallbacks.find(c => c.delay === GameConfig.juice.hitStopWhiteRootMs)!;
        hs.cb();

        // 2. Alpha hit triggers 45ms heavy hit-stop
        const alpha = new Alpha(scene, 250, 100, player, {});
        const normalArrow: any = {
            active: true,
            arrowType: 'damage',
            damage: 15,
            damageType: DamageType.PIERCE,
            isFullDraw: false,
            pierceCount: 0,
            body: { velocity: { x: 400, y: 0 }, stop: vi.fn(), enable: true },
            setActive: vi.fn(),
            setVisible: vi.fn()
        };

        combat.handleArrowHitEnemy(normalArrow, alpha);
        expect(delayedCallbacks.some(c => c.delay === GameConfig.juice.hitStopHeavyMs)).toBe(true);
        expect((alpha.body as any).velocity.x).toBeCloseTo(GameConfig.juice.arrowKnockbackSpeed);
    });

    it('directional knockback skips rooted and stunned targets, and decays linearly over duration', () => {
        const { scene } = buildJuiceMockScene();
        const horde = new BlightNightHorde(scene, 200, 100, { x: 100, y: 100 });

        // Rooted horde skips knockback
        horde.root(5000, 1000);
        const appliedRooted = applyDirectionalKnockback(horde, 1, 0, 220, 120, scene);
        expect(appliedRooted).toBe(false);
        expect((horde.body as any).velocity.x).toBe(0);

        // Stunned stalker skips knockback
        const stalker = new Stalker(scene, 200, 100, { x: 100, y: 100 } as any, {});
        stalker.stun(3000);
        expect(applyDirectionalKnockback(stalker, 1, 0, 150, 120, scene)).toBe(false);

        // Unstunned stalker accepts knockback and decays cleanly
        const fresh = new Stalker(scene, 200, 100, { x: 100, y: 100 } as any, {});
        vi.spyOn(Date, 'now').mockReturnValue(5000);
        expect(applyDirectionalKnockback(fresh, 1, 0, 200, 120, scene)).toBe(true);
        expect((fresh.body as any).velocity.x).toBeCloseTo(200);

        // Halfway through 120ms -> ~100 px/s
        vi.spyOn(Date, 'now').mockReturnValue(5060);
        expect(stepEntityKnockback(fresh, 5060)).toBe(true);
        expect((fresh.body as any).velocity.x).toBeCloseTo(100);

        // Past 120ms -> ends
        vi.spyOn(Date, 'now').mockReturnValue(5130);
        expect(stepEntityKnockback(fresh, 5130)).toBe(false);
    });

    it('standardizes 60ms white hit-flash across Player (restoring #9ef0e6 while drawing), BlightNightHorde, SignalAlpha, and StrainHeartBoss', () => {
        const { scene, delayedCallbacks } = buildJuiceMockScene();
        const inputStub: any = {
            poll: () => ({
                moveX: 0, moveY: 0, aimX: 0, aimY: 1,
                drawHeld: true, drawRelease: false,
                dodge: false, interact: false, watch: false, map: false,
                switchArrow: false, selectTrap: null, placeTrap: false
            })
        };
        const player = new Player(scene, 100, 100, { applyVelocity: vi.fn() } as any, inputStub);
        (player as any).setTintFill = vi.fn();
        const setTintSpy = vi.spyOn(player, 'setTint');
        const clearTintSpy = vi.spyOn(player, 'clearTint');

        // Start drawing
        player.update();
        expect(setTintSpy).toHaveBeenCalledWith(0x9ef0e6);

        // Take damage while drawing -> 60ms setTintFill(0xffffff), 45ms hitstop, then restore #9ef0e6
        setTintSpy.mockClear();
        player.takeDamage(10, { x: 80, y: 100 });
        expect((player as any).setTintFill).toHaveBeenCalledWith(0xffffff);
        expect(delayedCallbacks.some(c => c.delay === GameConfig.juice.hitStopPlayerHurtMs)).toBe(true);
        expect((player.body as any).velocity.x).toBeCloseTo(GameConfig.juice.playerHurtKnockbackSpeed);

        const flashCb = delayedCallbacks.find(c => c.delay === GameConfig.juice.hitFlashMs)!;
        flashCb.cb();
        expect(clearTintSpy).toHaveBeenCalled();
        expect(setTintSpy).toHaveBeenCalledWith(0x9ef0e6);

        // Horde & SignalAlpha flash for 60ms (not 80ms)
        delayedCallbacks.length = 0;
        const horde = new BlightNightHorde(scene, 50, 50, { x: 0, y: 0 });
        (horde as any).setTintFill = vi.fn();
        horde.takeDamage(5);
        expect((horde as any).setTintFill).toHaveBeenCalledWith(0xffffff);
        expect(delayedCallbacks.some(c => c.delay === 60)).toBe(true);

        delayedCallbacks.length = 0;
        const sigAlpha = new SignalAlpha(scene, 50, 50, { x: 0, y: 0 });
        (sigAlpha as any).setTintFill = vi.fn();
        sigAlpha.takeDamage(10);
        expect((sigAlpha as any).setTintFill).toHaveBeenCalledWith(0xffffff);
        expect(delayedCallbacks.some(c => c.delay === 60)).toBe(true);

        // StrainHeartBoss vessel hit flashes 60ms & vessel break triggers 50ms hit-stop
        resetHitStop(scene);
        delayedCallbacks.length = 0;
        const ws = new WorldState();
        const artery = new BlightArtery(ws, 10, 10);
        const boss = new StrainHeartBoss(
            scene, 400, 200,
            [
                { id: 'vessel-1', x: 400, y: 120 },
                { id: 'vessel-2', x: 320, y: 260 },
                { id: 'vessel-3', x: 480, y: 260 }
            ],
            new StrainHeart(artery),
            player
        );
        boss.takeDamage(100);
        expect(boss.getVesselEntities()[0].sprite.setTintFill).toHaveBeenCalledWith(0xffffff);
        expect(delayedCallbacks.some(c => c.delay === GameConfig.juice.hitFlashMs)).toBe(true);
        expect(delayedCallbacks.some(c => c.delay === GameConfig.juice.hitStopVesselBreakMs)).toBe(true);
    });

    it('Player upgrades healthScarf to 8-node Verlet ribbon with taper 4->3->2->1, north depth swap, and low-health palette', () => {
        const { scene, graphicsCalls } = buildJuiceMockScene();
        const neutral: any = {
            poll: () => ({
                moveX: 0, moveY: 0, aimX: 0, aimY: 1,
                drawHeld: false, drawRelease: false,
                dodge: false, interact: false, watch: false, map: false,
                switchArrow: false, selectTrap: null, placeTrap: false
            })
        };
        const player = new Player(scene, 100, 200, { applyVelocity: vi.fn() } as any, neutral);

        player.update();
        expect(player.getScarfNodes().length).toBe(8);
        expect(player.getScarfNodes()[0]).toMatchObject({ x: 100, y: 186 }); // anchored at (x, y - 14)

        // 7 segments with tapering widths 4 -> 3 -> 2 -> 1 and normal crimson palette
        expect(graphicsCalls.lineStyle.length).toBe(7);
        expect(graphicsCalls.lineStyle.map(c => c[0])).toEqual([4, 4, 3, 3, 2, 2, 1]);
        expect(graphicsCalls.lineStyle[0][1]).toBe(0x7a1f24);
        expect(graphicsCalls.lineStyle[3][1]).toBe(0xc4343a);
        expect(graphicsCalls.lineStyle[6][1]).toBe(0xff5a4f);
        // Facing south -> depth = player.depth - 1
        expect(graphicsCalls.depths[graphicsCalls.depths.length - 1]).toBe(player.depth - 1);

        // Aim north -> depth = player.depth + 1
        graphicsCalls.lineStyle.length = 0;
        player.update({
            moveX: 0, moveY: 0, aimX: 0, aimY: -1,
            drawHeld: false, drawRelease: false,
            dodge: false, interact: false, watch: false, map: false,
            switchArrow: false, selectTrap: null, placeTrap: false
        });
        expect(graphicsCalls.depths[graphicsCalls.depths.length - 1]).toBe(player.depth + 1);

        // Low health (< 0.35) -> desaturated ash-grey palette
        graphicsCalls.lineStyle.length = 0;
        player.setHealth(25);
        player.update();
        expect(graphicsCalls.lineStyle[0][1]).toBe(0x444048);
        expect(graphicsCalls.lineStyle[3][1]).toBe(0x66626a);
        expect(graphicsCalls.lineStyle[6][1]).toBe(0x969196);
    });

    it('Player applies dodge (1.10, 0.90) and full-draw release (0.95, 1.06) squash & stretch + safe particle bursts <= 8', () => {
        const { scene, tweenCalls, particleCalls } = buildJuiceMockScene({ withParticles: true });
        const neutral: any = {
            poll: () => ({
                moveX: 1, moveY: 0, aimX: 1, aimY: 0,
                drawHeld: false, drawRelease: false,
                dodge: true, interact: false, watch: false, map: false,
                switchArrow: false, selectTrap: null, placeTrap: false
            })
        };
        const mockProjectiles: any = { fire: vi.fn() };
        const player = new Player(scene, 100, 100, { applyVelocity: vi.fn() } as any, neutral, mockProjectiles);
        const setScaleSpy = vi.spyOn(player, 'setScale');

        // Dodge launch squash
        player.update();
        expect(setScaleSpy).toHaveBeenCalledWith(1.1, 0.9);
        expect(tweenCalls[0]).toMatchObject({ scaleX: 1, scaleY: 1, duration: 110 });
        expect(particleCalls.some(p => p.key === 'particle_dust' && p.count <= 8)).toBe(true);

        // Full-draw release stretch
        setScaleSpy.mockClear();
        tweenCalls.length = 0;
        particleCalls.length = 0;
        player.fireArrow(1.0);
        expect(setScaleSpy).toHaveBeenCalledWith(0.95, 1.06);
        expect(tweenCalls[0]).toMatchObject({ scaleX: 1, scaleY: 1, duration: 80 });
        expect(particleCalls.some(p => p.key === 'particle_thread' && p.count <= 8)).toBe(true);

        // Missing texture in headless mock -> safe 0 return, no throw
        const noTexScene = buildJuiceMockScene({ withParticles: false }).scene;
        expect(spawnBurstParticles(noTexScene, 0, 0, 'particle_dust', 20)).toBe(0);
    });

    it('M2: triggerCameraShake respects blightmind_settings screenShake toggle', () => {
        const shake = vi.fn();
        const settingsMap = new Map<string, any>([['settings', { screenShake: false }]]);
        const scene: any = {
            cameras: { main: { shake } },
            registry: { get: (k: string) => settingsMap.get(k), set: (k: string, v: any) => settingsMap.set(k, v) }
        };

        expect(triggerCameraShake(scene, 100, 0.01)).toBe(false);
        expect(shake).not.toHaveBeenCalled();

        settingsMap.set('settings', { screenShake: true });
        expect(triggerCameraShake(scene, 100, 0.01)).toBe(true);
        expect(shake).toHaveBeenCalledWith(100, 0.01);
    });

    it('P2-13: triggerWhiteHitFlash clears tint on deactivated non-destroyed sprites and safely skips destroyed sprites', () => {
        const { scene, delayedCallbacks } = buildJuiceMockScene();
        const onRestoreInactive = vi.fn();
        const deactivatedSprite: any = {
            active: true,
            scene,
            setTintFill: vi.fn(),
            clearTint: vi.fn()
        };

        triggerWhiteHitFlash(deactivatedSprite, scene, onRestoreInactive, 60);
        // Deactivated before 60ms timer fires (e.g., broken boss vessel staying visible at frame 3)
        deactivatedSprite.active = false;
        delayedCallbacks[0].cb();

        expect(deactivatedSprite.clearTint).toHaveBeenCalledTimes(1);
        expect(onRestoreInactive).not.toHaveBeenCalled();

        // Destroyed sprite (scene === undefined) must NOT call clearTint
        delayedCallbacks.length = 0;
        const destroyedSprite: any = {
            active: true,
            scene,
            setTintFill: vi.fn(),
            clearTint: vi.fn()
        };
        triggerWhiteHitFlash(destroyedSprite, scene, vi.fn(), 60);
        destroyedSprite.active = false;
        destroyedSprite.scene = undefined;
        delayedCallbacks[0].cb();

        expect(destroyedSprite.clearTint).not.toHaveBeenCalled();
    });
});
