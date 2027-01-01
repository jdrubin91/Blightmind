import { describe, it, expect, vi, afterEach } from 'vitest';
import { PLATFORM_ZERO_VAULT_ZONE, buildPlatformZeroVaultZone } from '../../world/zones/platform_zero_vault';
import { SUBWAY_SUMP_ZONE } from '../../world/zones/subway_sump';
import { HOLLOW_HAVEN_ZONE, buildHollowHavenZone } from '../../world/zones/hollow_haven';
import { getZoneById } from '../../world/ZoneRegistry';
import { buildCollisionGrid, isSolidAtTile } from '../../world/CollisionUtil';
import { V3_SUBWAY_TILE, V3_TILE } from '../../world/ZoneTypes';
import { GameConfig } from '../../config/GameConfig';
import { Events } from '../../config/Events';
import {
    computeActiveObjective,
    computeDerivedPlayerStats,
    evaluateQuestChapters,
    V3_BESTIARY_ENTRIES,
    V3_CODEX_ENTRIES,
    V3_RELICS
} from '../../config/V3Data';
import { PlayerStateMachine } from '../../combat/PlayerStateMachine';
import { EnemyV3 } from '../../ai/EnemyV3';
import { EncounterDirector } from '../../ai/EncounterDirector';
import { AudioSystem } from '../../systems/AudioSystem';
import { V3HudScene, V3BossHudSyncPayload } from '../../scenes/V3HudScene';
import { PlayScene } from '../../scenes/PlayScene';
import { formatZoneDisplayName } from '../../scenes/TitleScene';

function createMockEnemyScene(): any {
    const makeDisplayObj = (x = 0, y = 0) => {
        const obj: any = {
            x,
            y,
            alpha: 1,
            visible: true,
            flipX: false,
            body: {
                setSize: vi.fn(),
                setOffset: vi.fn(),
                setVelocity: vi.fn(),
                enable: true,
                velocity: { x: 0, y: 0 }
            },
            setOrigin: vi.fn().mockReturnThis(),
            setScale: vi.fn().mockReturnThis(),
            setCollideWorldBounds: vi.fn().mockReturnThis(),
            setAlpha: vi.fn().mockReturnThis(),
            setDepth: vi.fn().mockReturnThis(),
            setVisible: vi.fn(function (this: any, v: boolean) {
                this.visible = v;
                return this;
            }),
            setActive: vi.fn().mockReturnThis(),
            setFlipX: vi.fn(function (this: any, fx: boolean) {
                this.flipX = fx;
                return this;
            }),
            setTint: vi.fn().mockReturnThis(),
            clearTint: vi.fn().mockReturnThis(),
            setFrame: vi.fn().mockReturnThis(),
            setPosition: vi.fn(function (this: any, nx: number, ny: number) {
                this.x = nx;
                this.y = ny;
                return this;
            }),
            setText: vi.fn().mockReturnThis(),
            setColor: vi.fn().mockReturnThis(),
            setVelocity: vi.fn(function (this: any, vx: number, vy: number) {
                this.body.velocity.x = vx;
                this.body.velocity.y = vy;
                return this;
            }),
            play: vi.fn().mockReturnThis(),
            once: vi.fn().mockReturnThis(),
            destroy: vi.fn(),
            clear: vi.fn().mockReturnThis(),
            fillStyle: vi.fn().mockReturnThis(),
            lineStyle: vi.fn().mockReturnThis(),
            fillRect: vi.fn().mockReturnThis(),
            fillCircle: vi.fn().mockReturnThis(),
            strokeCircle: vi.fn().mockReturnThis(),
            lineBetween: vi.fn().mockReturnThis(),
            beginPath: vi.fn().mockReturnThis(),
            moveTo: vi.fn().mockReturnThis(),
            lineTo: vi.fn().mockReturnThis(),
            closePath: vi.fn().mockReturnThis(),
            fillPath: vi.fn().mockReturnThis()
        };
        return obj;
    };

    const animsSet = new Set([
        'conductor_idle',
        'conductor_telegraph',
        'conductor_cleave',
        'conductor_shockwave',
        'conductor_stagger',
        'conductor_dissolve'
    ]);

    return {
        textures: {
            exists: vi.fn(() => true),
            get: vi.fn((key: string) => ({ key }))
        },
        anims: {
            exists: vi.fn((key: string) => animsSet.has(key)),
            stop: vi.fn()
        },
        physics: {
            add: {
                existing: vi.fn((obj: any) => {
                    obj.body = {
                        ...(obj.body ?? {}),
                        setSize: vi.fn(),
                        setOffset: vi.fn(),
                        setVelocity: vi.fn(),
                        enable: true,
                        velocity: obj.body?.velocity ?? { x: 0, y: 0 }
                    };
                    obj.setFlipX = obj.setFlipX ?? function (this: any, fx: boolean) {
                        this.flipX = fx;
                        return this;
                    };
                    obj.play = obj.play ?? vi.fn().mockReturnThis();
                    obj.setFrame = obj.setFrame ?? vi.fn().mockReturnThis();
                })
            }
        },
        add: {
            existing: vi.fn(),
            image: vi.fn((x: number, y: number) => makeDisplayObj(x, y)),
            sprite: vi.fn((x: number, y: number) => makeDisplayObj(x, y)),
            graphics: vi.fn(() => makeDisplayObj(0, 0)),
            text: vi.fn((x: number, y: number) => makeDisplayObj(x, y))
        },
        tweens: { add: vi.fn() },
        time: { delayedCall: vi.fn() },
        cameras: { main: { shake: vi.fn() } },
        registry: { get: vi.fn() },
        game: { events: { emit: vi.fn(), on: vi.fn(), off: vi.fn() } }
    };
}

describe('V3-M3.3 Platform Zero Boss Vault, The Sunken Conductor & Blooming Hollow Haven', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('validates Platform Zero Vault geometry (32x24), flooded rim, 4 cover pillars, corner pickups & bidirectional portals', () => {
        const vault = PLATFORM_ZERO_VAULT_ZONE;
        expect(getZoneById('platform_zero_vault').id).toBe('platform_zero_vault');
        expect(formatZoneDisplayName('platform_zero_vault')).toBe('Platform Zero Vault');
        expect(vault.widthTiles).toBe(32);
        expect(vault.heightTiles).toBe(24);
        expect(vault.tileset).toBe('subway');
        expect(vault.musicSlot).toBe('dungeon');
        expect(vault.spawnTile).toEqual({ col: 5, row: 12 });

        const grid = buildCollisionGrid(vault);
        expect(isSolidAtTile(grid, vault.spawnTile.col, vault.spawnTile.row)).toBe(false);

        // Flooded rail track & sump water rim on row 3 & row 20, safety strips on row 4 & row 19
        for (let c = 8; c <= 27; c++) {
            expect([
                V3_SUBWAY_TILE.SUMP_WATER,
                V3_SUBWAY_TILE.SUMP_WATER_RIPPLE,
                V3_SUBWAY_TILE.RAIL_TRACK_H
            ]).toContain(vault.ground[3][c]);
            expect([
                V3_SUBWAY_TILE.SUMP_WATER,
                V3_SUBWAY_TILE.SUMP_WATER_RIPPLE,
                V3_SUBWAY_TILE.RAIL_TRACK_H
            ]).toContain(vault.ground[20][c]);
            expect(vault.ground[4][c]).toBe(V3_SUBWAY_TILE.PLATFORM_SAFETY_N);
            expect(vault.ground[19][c]).toBe(V3_SUBWAY_TILE.PLATFORM_SAFETY_S);
        }

        // East rim border col WIDTH - 3 (col 29) is consistently WALL_TOP (no alternating brick faces)
        for (let r = 2; r < vault.heightTiles - 2; r++) {
            expect(vault.walls[r][vault.widthTiles - 3]).toBe(V3_SUBWAY_TILE.WALL_TOP);
        }

        // 4 tactical cover pillars at [12,7], [23,7], [12,16], [23,16]
        for (const [pc, pr] of [[12, 7], [23, 7], [12, 16], [23, 16]] as const) {
            expect(vault.walls[pr][pc]).toBe(V3_SUBWAY_TILE.PILLAR_TOP);
            expect(vault.walls[pr + 1][pc]).toBe(V3_SUBWAY_TILE.PILLAR_BASE);
            expect(isSolidAtTile(grid, pc, pr)).toBe(true);
            expect(isSolidAtTile(grid, pc, pr + 1)).toBe(true);
        }

        // Corner alcoves have blight_cyst + canister pickups with health motes & walkable tiles
        expect(vault.destructibles.some((d) => d.kind === 'blight_cyst')).toBe(true);
        expect(vault.destructibles.some((d) => d.kind === 'canister' && d.dropsHealthMote)).toBe(true);
        for (const d of vault.destructibles) {
            expect(isSolidAtTile(grid, d.col, d.row)).toBe(false);
        }

        // Boss #1 centered East at (21, 12)
        const bossDef = vault.enemies.find((e) => e.id === 'boss_sunken_conductor');
        expect(bossDef).toBeDefined();
        expect(bossDef?.archetype).toBe('sunken_conductor');
        expect(bossDef?.encounterId).toBe('boss_platform_zero');
        expect(bossDef?.col).toBe(21);
        expect(bossDef?.row).toBe(12);
        expect(isSolidAtTile(grid, 21, 12)).toBe(false);

        // Return portal & unlockable Artery Exit Portal to Hollow Haven
        const returnPortal = vault.interactables.find((i) => i.id === 'vault_return_portal')!;
        expect(returnPortal.col).toBe(3);
        expect(returnPortal.row).toBe(12);
        expect(returnPortal.targetZoneId).toBe('subway_sump');
        expect(returnPortal.targetCol).toBe(44);
        expect(returnPortal.targetRow).toBe(28);
        expect(isSolidAtTile(grid, returnPortal.col, returnPortal.row)).toBe(false);

        const havenReturn = vault.interactables.find((i) => i.id === 'vault_haven_return')!;
        expect(havenReturn.targetZoneId).toBe('hollow_haven');
        expect(havenReturn.requiresFlag).toBe('artery_1_severed');
        expect(isSolidAtTile(grid, havenReturn.col, havenReturn.row)).toBe(false);

        // Subway Sump link: closed before beacon, opens sump_boss_vault_gate after beacon
        const sumpClosed = buildCollisionGrid(SUBWAY_SUMP_ZONE, new Set());
        expect(isSolidAtTile(sumpClosed, 46, 27)).toBe(true);
        expect(isSolidAtTile(sumpClosed, 46, 28)).toBe(true);
        const sumpOpen = buildCollisionGrid(SUBWAY_SUMP_ZONE, new Set(['sump_boss_vault_gate']));
        expect(isSolidAtTile(sumpOpen, 46, 27)).toBe(false);
        expect(isSolidAtTile(sumpOpen, 46, 28)).toBe(false);

        const sumpToVault = SUBWAY_SUMP_ZONE.interactables.find((i) => i.id === 'sump_to_boss_vault')!;
        expect(sumpToVault.col).toBe(45);
        expect(sumpToVault.row).toBe(27);
        expect(sumpToVault.targetZoneId).toBe('platform_zero_vault');
        expect(sumpToVault.targetCol).toBe(5);
        expect(sumpToVault.targetRow).toBe(12);
        expect(sumpToVault.requiresFlag).toBe('subway_beacon_lit');
        expect(isSolidAtTile(sumpClosed, 45, 27)).toBe(false);

        // Parameterized post-boss vault clears blight veins
        const purgedVault = buildPlatformZeroVaultZone({ artery_1_severed: true });
        expect(purgedVault.subtitle).toContain('Severed');
    });

    it('opens sump_boss_vault_gate automatically when Sump Heart-Beacon is attuned in PlayScene', () => {
        const scene = new PlayScene() as any;
        const openGateMock = vi.fn(() => true);
        const emitMock = vi.fn();

        const beaconInter: any = {
            id: 'sump_heart_beacon',
            def: {
                id: 'sump_heart_beacon',
                kind: 'heart_beacon',
                col: 39,
                row: 28,
                flagKey: 'subway_beacon_lit',
                promptLabel: 'Attune Sump Heart-Beacon'
            },
            sprite: { play: vi.fn() },
            glow: { setFillStyle: vi.fn(), setRadius: vi.fn() },
            x: 1264,
            y: 912,
            used: false
        };

        scene.currentZone = SUBWAY_SUMP_ZONE;
        scene.loadedZone = { openGate: openGateMock };
        scene.saveData = { flags: {}, threads: 0, spawnX: 0, spawnY: 0 };
        scene.player = {
            x: 1264,
            y: 944,
            fsm: { restAtShrine: vi.fn() },
            isSparkyAwakened: () => false
        };
        scene.textures = { exists: () => false };
        scene.anims = { exists: () => false };
        scene.cameras = { main: { shake: vi.fn() } };
        scene.game = { events: { emit: emitMock } };
        scene.add = { circle: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis() })) };
        scene.tweens = { add: vi.fn() };
        scene.persistSave = vi.fn();
        scene.syncHudImmediate = vi.fn();

        scene.activateHeartBeacon(beaconInter);
        expect(scene.saveData.flags.subway_beacon_lit).toBe(true);
        expect(openGateMock).toHaveBeenCalledWith('sump_boss_vault_gate');
        expect(emitMock).toHaveBeenCalledWith(Events.V3_GATE_OPENED, { gateId: 'sump_boss_vault_gate' });
    });

    it('runs multi-phase Sunken Conductor AI (Rail-Cleave -> Shockwave -> Phase 2 Mortars + 1.5x Stagger) without token stall', () => {
        const mockScene = createMockEnemyScene();
        const director = new EncounterDirector();
        // Saturate melee tokens with normal enemies to prove Boss #1 ignores token limits!
        director.requestMeleeToken('other_1', 100);
        director.requestMeleeToken('other_2', 100);

        const boss = new EnemyV3(mockScene, 'boss_sunken_conductor', 'boss_platform_zero', 'sunken_conductor', 688, 400);
        expect(boss.maxHp).toBe(340);
        expect(boss.maxPosture).toBe(120);
        expect(boss.threadsDrop).toBe(120);

        const grid = buildCollisionGrid(PLATFORM_ZERO_VAULT_ZONE);
        const meleeHits: number[] = [];
        const shockwaves: Array<{ radius: number; dmg: number; p2: boolean }> = [];
        const mortars: Array<{ tx: number; ty: number; dmg: number }> = [];

        const stepBoss = (playerX: number, playerY: number, deltaMs: number, nowMs: number) => {
            boss.updateAI({
                playerX,
                playerY,
                playerDead: false,
                collisionGrid: grid,
                neighbors: [],
                flankingIds: [],
                director,
                nowMs,
                deltaMs,
                onMeleeHitPlayer: (_e, dmg) => meleeHits.push(dmg),
                onLobSporeMortar: (_e, tx, ty, dmg) => mortars.push({ tx, ty, dmg }),
                onBruteSlam: vi.fn(),
                onConductorShockwave: (_e, _cx, _cy, radius, dmg, p2) => shockwaves.push({ radius, dmg, p2 })
            });
        };

        // 1. Aggro patrol -> alert -> approach -> Rail-Cleave Charge (even with melee tokens saturated!)
        stepBoss(560, 400, 16, 1000);
        expect(boss.aiState).toBe('alert');
        stepBoss(560, 400, GameConfig.v3.bosses.sunkenConductor.alertDurationMs + 10, 1500);
        expect(boss.aiState).toBe('approach');

        // Next step triggers windup_telegraph for Cleave
        stepBoss(560, 400, 16, 1516);
        expect(boss.aiState).toBe('windup_telegraph');
        expect(boss.flipX).toBe(false); // Player is to the left (560 < 688)

        // Complete cleave windup -> attack_active -> recovery
        stepBoss(560, 400, GameConfig.v3.bosses.sunkenConductor.windupMs + 10, 2250);
        expect(boss.aiState).toBe('attack_active');
        // Move player inside cleave hit radius during dash
        stepBoss(boss.x + 10, boss.y, 50, 2300);
        expect(meleeHits).toEqual([24]);

        stepBoss(boss.x + 80, boss.y, GameConfig.v3.bosses.sunkenConductor.cleaveDurationMs, 2700);
        expect(boss.aiState).toBe('recovery');
        stepBoss(boss.x + 80, boss.y, GameConfig.v3.bosses.sunkenConductor.recoveryMs + 10, 3400);
        expect(boss.aiState).toBe('approach');

        // 2. Drop boss HP below 55% to trigger Phase 2, then test Shockwave + 3 Blight Mortars!
        boss.takeHit({ damage: 170, postureDamage: 10, knockbackSpeed: 0, fromX: 0, fromY: 0, director });
        expect(boss.isPhase2()).toBe(true);

        // Approach close -> alternates to Shockwave Slam!
        stepBoss(boss.x + 70, boss.y, 16, 3500);
        expect(boss.aiState).toBe('windup_telegraph');
        expect(boss.flipX).toBe(true); // Player is to the right

        stepBoss(boss.x + 70, boss.y, GameConfig.v3.bosses.sunkenConductor.shockwaveWindupMs, 4300);
        expect(shockwaves.length).toBe(1);
        expect(shockwaves[0]).toEqual({ radius: 118, dmg: 20, p2: true });
        expect(mortars.length).toBe(3);

        // 3. Break Posture -> Staggered ('CORE EXPOSED!') takes 1.5x incoming damage!
        const hpBeforeBreak = boss.hp;
        const breakRes = boss.takeHit({ damage: 20, postureDamage: 120, knockbackSpeed: 0, fromX: 0, fromY: 0, director });
        expect(breakRes.staggered).toBe(true);
        expect(boss.aiState).toBe('staggered');
        const hitDuringStagger = boss.takeHit({ damage: 40, postureDamage: 10, knockbackSpeed: 0, fromX: 0, fromY: 0, director });
        expect(hitDuringStagger.appliedDamage).toBe(60); // 40 * 1.5 = 60
        expect(boss.hp).toBe(hpBeforeBreak - 20 - 60);
    });

    it('awards +120T, Conductor Brass Resonator Relic #6, artery_1_severed flag & Codex, and skips boss respawn on re-entry', () => {
        const scene = new PlayScene() as any;
        const emitMock = vi.fn();
        const restMock = vi.fn();
        const portalGlow = { setFillStyle: vi.fn(), setRadius: vi.fn() };

        scene.currentZone = PLATFORM_ZERO_VAULT_ZONE;
        scene.loadedZone = {
            solidGroup: {},
            interactables: [{ def: { id: 'vault_haven_return' }, glow: portalGlow }]
        };
        scene.saveData = {
            threads: 10,
            relics: [],
            equippedRelics: [],
            upgrades: { bowLevel: 0, spoolLevel: 0, cloakLevel: 0 },
            flags: {},
            discoveredEnemies: [],
            unlockedCodex: ['unravelling'],
            defeatedEncounters: [],
            hp: 50,
            maxHp: 100,
            threadEnergy: 40,
            spoolCharges: 1
        };
        scene.player = {
            x: 600,
            y: 400,
            fsm: {
                hp: 50,
                maxHp: 100,
                threadEnergy: 40,
                spoolCharges: 1,
                restAtShrine: restMock,
                applyMetaStats: vi.fn()
            },
            isSparkyAwakened: () => true,
            celebrateSparky: vi.fn()
        };
        scene.enemies = [];
        scene.director = new EncounterDirector();
        scene.cameras = { main: { shake: vi.fn() } };
        scene.game = { events: { emit: emitMock } };
        scene.add = {
            circle: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis() })),
            text: vi.fn(() => ({ setOrigin: vi.fn().mockReturnThis(), setDepth: vi.fn().mockReturnThis() }))
        };
        scene.tweens = { add: vi.fn() };
        scene.spawnImpactVfx = vi.fn();
        scene.spawnFloatingNumber = vi.fn();
        scene.persistSave = vi.fn();
        scene.syncHudImmediate = vi.fn();

        const bossMock: any = {
            enemyId: 'boss_sunken_conductor',
            encounterId: 'boss_platform_zero',
            archetype: 'sunken_conductor',
            threadsDrop: 120,
            x: 688,
            y: 400,
            hp: 0,
            maxHp: 340,
            posture: 120,
            maxPosture: 120,
            isAlive: () => false
        };

        scene.onEnemyDamagedVisuals(bossMock, 60, false, true, true);

        expect(scene.saveData.flags.boss_sunken_conductor_defeated).toBe(true);
        expect(scene.saveData.flags.artery_1_severed).toBe(true);
        expect(scene.saveData.threads).toBe(130); // 10 + 120
        expect(scene.saveData.relics).toContain('conductor_resonator');
        expect(scene.saveData.unlockedCodex).toContain('artery_1_severed');
        expect(scene.saveData.discoveredEnemies).toContain('sunken_conductor');
        expect(restMock).toHaveBeenCalledTimes(1);
        expect(portalGlow.setFillStyle).toHaveBeenCalledWith(0x9ef0e6, 0.28);
        expect(emitMock).toHaveBeenCalledWith(Events.V3_BOSS_DEFEATED, {
            bossId: 'boss_sunken_conductor',
            archetype: 'sunken_conductor',
            zoneId: 'platform_zero_vault'
        });

        // Re-entering Platform Zero Vault after victory does NOT respawn Boss #1
        scene.physics = { add: { collider: vi.fn() } };
        scene.spawnAllZoneEnemies();
        expect(scene.enemies.length).toBe(0);
    });

    it('evolves Hollow Haven into Blooming Hollow Haven after artery_1_severed and passes BLIGHT_LORE checks', () => {
        const baseline = HOLLOW_HAVEN_ZONE;
        const blooming = buildHollowHavenZone({ artery_1_severed: true });
        const viaRegistry = getZoneById('hollow_haven', { artery_1_severed: true });

        expect(viaRegistry.subtitle).toBe(blooming.subtitle);
        expect(blooming.subtitle).toContain('Blooming');

        const countTile = (grid: number[][], tile: number) =>
            grid.flat().filter((t) => t === tile).length;

        expect(countTile(blooming.ground, V3_TILE.MOSS_GRASS)).toBeGreaterThan(
            countTile(baseline.ground, V3_TILE.MOSS_GRASS)
        );
        expect(countTile(blooming.decals, V3_TILE.WHITE_ROOT_BLOOM)).toBeGreaterThan(
            countTile(baseline.decals, V3_TILE.WHITE_ROOT_BLOOM)
        );
        expect(blooming.props.filter((p) => p.id.startsWith('haven_bloom_')).length).toBeGreaterThanOrEqual(6);

        // New bloom props must not collide with walls
        const grid = buildCollisionGrid(blooming);
        for (const p of blooming.props) {
            expect(blooming.walls[p.row][p.col], `Prop ${p.id} inside wall`).toBe(V3_TILE.EMPTY);
            if (!p.solid) {
                expect(isSolidAtTile(grid, p.col, p.row), `Bloom prop ${p.id} overlaps solid`).toBe(false);
            }
        }

        // Dynamic Archivist & Loom-Keeper dialogue updates cleanly with zero dev/WIP copy
        const archivist = blooming.interactables.find((i) => i.id === 'haven_archivist_npc')!;
        const loomKeeper = blooming.interactables.find((i) => i.id === 'haven_loom_keeper_npc')!;
        const combined = [...(archivist.dialoguePages ?? []), ...(loomKeeper.dialoguePages ?? [])].join(' ');
        expect(combined).toContain('Sunken Conductor');
        expect(combined).toContain('Sunken Rail Yard');
        expect(combined.toLowerCase()).not.toContain('todo');
        expect(combined.toLowerCase()).not.toContain('coming soon');
        expect(combined.toLowerCase()).not.toContain('not implemented');
    });

    it('wires Relic #6 (conductor_resonator), Bestiary (4), Codex (6), Quest Chapter V, and Boss SFX', () => {
        expect(V3_RELICS.length).toBe(6);
        expect(V3_BESTIARY_ENTRIES.length).toBe(4);
        expect(V3_CODEX_ENTRIES.length).toBe(6);

        const stats = computeDerivedPlayerStats({ bowLevel: 0, spoolLevel: 0, cloakLevel: 0 }, ['conductor_resonator']);
        expect(stats.bonusMaxHp).toBe(10);
        expect(stats.maxHp).toBe(110);
        expect(stats.postureDamageMul).toBeCloseTo(1.22, 4);
        expect(stats.hasConductorResonator).toBe(true);

        // PlayerStateMachine applies +10 Max HP, +22% full-draw posture dmg, and Spool Ward i-frames
        const fsm = new PlayerStateMachine();
        fsm.applyMetaStats(stats);
        expect(fsm.maxHp).toBe(110);

        fsm.step({
            moveX: 0,
            moveY: 0,
            aimX: 1,
            aimY: 0,
            bowHeld: true,
            bowReleased: false,
            dashPressed: false,
            healPressed: false,
            sparkyPressed: false,
            deltaMs: 500,
            nowMs: 1000
        });
        const fullShot = fsm.step({
            moveX: 0,
            moveY: 0,
            aimX: 1,
            aimY: 0,
            bowHeld: false,
            bowReleased: true,
            dashPressed: false,
            healPressed: false,
            sparkyPressed: false,
            deltaMs: 16,
            nowMs: 1500
        });
        expect(fullShot.emittedArrow?.postureDamage).toBe(Math.round(GameConfig.v3.bow.whiteRoot.fullPosture * 1.22));

        // Finish bow_release recovery (180ms) before starting Mending Spool
        fsm.step({
            moveX: 0,
            moveY: 0,
            aimX: 1,
            aimY: 0,
            bowHeld: false,
            bowReleased: false,
            dashPressed: false,
            healPressed: false,
            sparkyPressed: false,
            deltaMs: 200,
            nowMs: 1700
        });

        fsm.hp = 60;
        fsm.step({
            moveX: 0,
            moveY: 0,
            aimX: 1,
            aimY: 0,
            bowHeld: false,
            bowReleased: false,
            dashPressed: false,
            healPressed: true,
            sparkyPressed: false,
            deltaMs: 16,
            nowMs: 2000
        });
        const healOut = fsm.step({
            moveX: 0,
            moveY: 0,
            aimX: 1,
            aimY: 0,
            bowHeld: false,
            bowReleased: false,
            dashPressed: false,
            healPressed: false,
            sparkyPressed: false,
            deltaMs: GameConfig.v3.healSpool.castDurationMs,
            nowMs: 2450
        });
        expect(healOut.completedHeal).toBe(true);
        expect(fsm.isInvulnerable(2600)).toBe(true);

        // Objectives across Subway Sump -> Platform Zero Vault -> Blooming Hollow Haven
        expect(computeActiveObjective('platform_zero_vault', {}, [])).toContain('Sunken Conductor');
        expect(computeActiveObjective('platform_zero_vault', { artery_1_severed: true }, [])).toContain('Hollow Haven');
        expect(computeActiveObjective('hollow_haven', { artery_1_severed: true }, [])).toContain('Archivist');
        expect(
            computeActiveObjective('hollow_haven', { artery_1_severed: true, returned_blooming_haven: true }, [])
        ).toContain('Hollow Haven Blooms');

        const incompleteCh5 = evaluateQuestChapters(
            { entered_subway_sump: true, sump_bridge_active: true, subway_beacon_lit: true },
            ['conduit_arc_coil']
        ).find((c) => c.id === 'ch5_subway_sump');
        expect(incompleteCh5?.completed).toBe(false);

        const completeCh5 = evaluateQuestChapters(
            {
                entered_subway_sump: true,
                sump_bridge_active: true,
                subway_beacon_lit: true,
                artery_1_severed: true,
                returned_blooming_haven: true
            },
            ['conduit_arc_coil']
        ).find((c) => c.id === 'ch5_subway_sump');
        expect(completeCh5?.completed).toBe(true);

        // Boss DSP cues synthesize cleanly with zero preload .wav files
        const createdOscs: any[] = [];
        const mockParam = () => ({
            value: 0,
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
            setTargetAtTime: vi.fn()
        });
        const mockCtx: any = {
            state: 'running',
            currentTime: 1.0,
            sampleRate: 22050,
            destination: {},
            resume: vi.fn(),
            createGain: vi.fn(() => ({ gain: mockParam(), connect: vi.fn(), disconnect: vi.fn() })),
            createBiquadFilter: vi.fn(() => ({ type: 'lowpass', frequency: mockParam(), connect: vi.fn(), disconnect: vi.fn() })),
            createOscillator: vi.fn(() => {
                const osc = { type: 'sine', frequency: mockParam(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
                createdOscs.push(osc);
                return osc;
            }),
            createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(256) })),
            createBufferSource: vi.fn(() => ({ buffer: null, loop: false, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }))
        };
        const audio = new AudioSystem({
            audioContextFactory: () => mockCtx,
            settings: { masterVolume: 1, sfxVolume: 1, ambienceVolume: 1 }
        });
        audio.unlock();
        const before = createdOscs.length;
        audio.playSfx('sfx_conductor_cleave', { bypassCooldown: true });
        audio.playSfx('sfx_conductor_shockwave', { bypassCooldown: true });
        audio.playSfx('sfx_conductor_stagger', { bypassCooldown: true });
        audio.playSfx('sfx_artery_severed', { bypassCooldown: true });
        expect(createdOscs.length - before).toBe(4);
    });

    it('renders Weathered-Brass Boss HUD Bar at y=h-98 (desktop) & y=h-92 (mobile) without overlap and hides on defeat', () => {
        for (const [vw, vh] of [[1280, 720], [390, 844]] as const) {
            vi.stubGlobal('window', {
                innerWidth: vw,
                innerHeight: vh,
                location: { search: vw === 390 ? '?touch=1' : '' }
            });
            const hud = new V3HudScene() as any;
            const listeners = new Map<string, (...args: any[]) => void>();
            hud.cameras = { main: { width: vw, height: vh, setZoom: vi.fn() } };
            hud.registry = { set: vi.fn(), get: vi.fn() };
            hud.game = {
                events: {
                    on: vi.fn((ev: string, fn: any) => listeners.set(ev, fn)),
                    off: vi.fn(),
                    emit: vi.fn()
                }
            };
            hud.events = { on: vi.fn() };
            hud.textures = { exists: vi.fn(() => false) };
            hud.input = { keyboard: { on: vi.fn(), off: vi.fn() } };
            hud.tweens = { killTweensOf: vi.fn(), add: vi.fn() };
            hud.time = { delayedCall: vi.fn() };

            const fillRectCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
            const fillRoundedCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
            const makeHudObj = (x: number, y: number, txt = '') => ({
                x,
                y,
                text: txt,
                width: 20,
                visible: true,
                setOrigin: vi.fn().mockReturnThis(),
                setScale: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setInteractive: vi.fn().mockReturnThis(),
                setPadding: vi.fn().mockReturnThis(),
                setPosition: vi.fn(function (this: any, nx: number, ny: number) {
                    this.x = nx;
                    this.y = ny;
                    return this;
                }),
                setText: vi.fn(function (this: any, t: string) {
                    this.text = t;
                    return this;
                }),
                setColor: vi.fn().mockReturnThis(),
                setVisible: vi.fn(function (this: any, v: boolean) {
                    this.visible = v;
                    return this;
                }),
                setAlpha: vi.fn().mockReturnThis(),
                setFontSize: vi.fn().mockReturnThis(),
                on: vi.fn().mockReturnThis()
            });

            hud.add = {
                graphics: vi.fn(() => {
                    const g: any = {
                        visible: true,
                        setDepth: vi.fn().mockReturnThis(),
                        setVisible: vi.fn((v: boolean) => {
                            g.visible = v;
                            return g;
                        }),
                        clear: vi.fn().mockReturnThis(),
                        fillStyle: vi.fn().mockReturnThis(),
                        fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
                            fillRectCalls.push({ x, y, w, h });
                        }),
                        fillRoundedRect: vi.fn((x: number, y: number, w: number, h: number) => {
                            fillRoundedCalls.push({ x, y, w, h });
                        }),
                    fillCircle: vi.fn().mockReturnThis(),
                    lineStyle: vi.fn().mockReturnThis(),
                    strokeRect: vi.fn().mockReturnThis(),
                    strokeRoundedRect: vi.fn().mockReturnThis(),
                    strokeCircle: vi.fn().mockReturnThis(),
                    lineBetween: vi.fn().mockReturnThis(),
                    beginPath: vi.fn().mockReturnThis(),
                    moveTo: vi.fn().mockReturnThis(),
                    lineTo: vi.fn().mockReturnThis(),
                    closePath: vi.fn().mockReturnThis(),
                    fillPath: vi.fn().mockReturnThis(),
                    strokePath: vi.fn().mockReturnThis()
                    };
                    return g;
                }),
                rectangle: vi.fn(() => makeHudObj(0, 0)),
                image: vi.fn((x: number, y: number) => makeHudObj(x, y)),
                text: vi.fn((x: number, y: number, txt: string) => makeHudObj(x, y, txt)),
                container: vi.fn(() => ({ setDepth: vi.fn().mockReturnThis(), setAlpha: vi.fn().mockReturnThis(), setVisible: vi.fn().mockReturnThis() }))
            };

            hud.create();
            const bossSync: V3BossHudSyncPayload = {
                visible: true,
                name: 'THE SUNKEN CONDUCTOR',
                statusTag: 'CORE EXPOSED!',
                hp: 160,
                maxHp: 340,
                posture: 120,
                maxPosture: 120,
                phase2: true,
                staggered: true
            };
            listeners.get(Events.V3_BOSS_HUD_SYNC)?.(bossSync);

            expect(hud.bossNameText.visible).toBe(true);
            expect(hud.bossNameText.text).toBe('THE SUNKEN CONDUCTOR');
            expect(hud.bossStatusText.text).toBe('CORE EXPOSED!');

            const bossPlate = fillRoundedCalls.find((r) => r.h === 46)!;
            expect(bossPlate).toBeDefined();
            const expectedCenterY = vw === 390 ? vh - 92 : vh - 98;
            expect(bossPlate.y).toBe(expectedCenterY - 25);
            // Zero overlap with bottom action bar (dock at vh-46 on desktop, mobile pills at vh-62 on 390x844)
            const bottomUiTop = vw === 390 ? vh - 44 - 18 : vh - 46;
            expect(bossPlate.y + bossPlate.h).toBeLessThan(bottomUiTop);

            // Top-center toastText sits cleanly below objectiveText.y AND cleanly above bannerBg/bannerTitle
            const bannerRect = fillRectCalls.find((r) => r.w === 420 && r.h === 48)!;
            expect(bannerRect).toBeDefined();
            expect(hud.toastText.y).toBeGreaterThan(hud.objectiveText.y + 16);
            expect(hud.toastText.y + 20).toBeLessThan(bannerRect.y);
            expect(hud.bannerTitle.y).toBeGreaterThan(bannerRect.y);

            // [ESC] Pause immediately hides Boss HUD graphics/texts and restores on resume
            hud.bossBarGraphics.clear.mockClear();
            listeners.get(Events.V3_PAUSE_TOGGLED)?.(true);
            expect(hud.bossBarGraphics.clear).toHaveBeenCalled();
            expect(hud.bossBarGraphics.visible).toBe(false);
            expect(hud.bossNameText.visible).toBe(false);
            expect(hud.bossStatusText.visible).toBe(false);

            listeners.get(Events.V3_PAUSE_TOGGLED)?.(false);
            expect(hud.bossBarGraphics.visible).toBe(true);
            expect(hud.bossNameText.visible).toBe(true);
            expect(hud.bossStatusText.visible).toBe(true);

            // Station & Dialogue modals also hide and restore Boss HUD cleanly
            hud.metaModal.open = vi.fn();
            hud.dialogue.open = vi.fn();
            listeners.get(Events.V3_OPEN_STATION)?.('journal');
            expect(hud.bossBarGraphics.visible).toBe(false);
            expect(hud.bossNameText.visible).toBe(false);
            expect(hud.bossStatusText.visible).toBe(false);
            listeners.get(Events.V3_CLOSE_STATION)?.();
            expect(hud.bossBarGraphics.visible).toBe(true);
            expect(hud.bossNameText.visible).toBe(true);

            listeners.get(Events.V3_DIALOGUE_OPEN)?.({ speaker: 'Sparky', lines: ['Test'] });
            expect(hud.bossBarGraphics.visible).toBe(false);
            expect(hud.bossNameText.visible).toBe(false);
            listeners.get(Events.V3_DIALOGUE_CLOSE)?.();
            expect(hud.bossBarGraphics.visible).toBe(true);
            expect(hud.bossNameText.visible).toBe(true);

            // Hides cleanly when boss defeated
            listeners.get(Events.V3_BOSS_DEFEATED)?.({});
            expect(hud.bossBarGraphics.visible).toBe(false);
            expect(hud.bossNameText.visible).toBe(false);
            expect(hud.bossStatusText.visible).toBe(false);
            vi.unstubAllGlobals();
        }
    });

    it('clamps right-edge interact prompt container X inside zone bounds for sump_to_boss_vault near (45, 27)', () => {
        const scene = new PlayScene() as any;
        scene.loadedZone = { widthPx: 48 * 32, heightPx: 36 * 32 };
        scene.saveData = { flags: { sump_beacon_attuned: true } };
        scene.inputController = { isTouchEnabled: () => false };
        scene.nearestInteractable = {
            x: 45 * 32 + 16, // 1456px (near 1536px right edge)
            y: 27 * 32 + 16,
            def: {
                id: 'sump_to_boss_vault',
                kind: 'zone_portal',
                promptLabel: 'Enter Platform Zero Vault'
            }
        };
        scene.hoveredInteractable = null;

        let posX = 0;
        let posY = 0;
        let visible = false;
        scene.interactPromptText = {
            width: 212,
            setFontSize: vi.fn().mockReturnThis(),
            setText: vi.fn().mockReturnThis()
        };
        scene.interactPromptBg = {
            clear: vi.fn().mockReturnThis(),
            fillStyle: vi.fn().mockReturnThis(),
            fillRoundedRect: vi.fn().mockReturnThis(),
            lineStyle: vi.fn().mockReturnThis(),
            strokeRoundedRect: vi.fn().mockReturnThis()
        };
        scene.interactPromptContainer = {
            setPosition: vi.fn((x: number, y: number) => {
                posX = x;
                posY = y;
            }),
            setVisible: vi.fn((v: boolean) => {
                visible = v;
            })
        };

        scene.updateDiegeticInteractPrompt();

        const halfPromptW = Math.max(90, 212 * 0.5 + 16, Math.round(212 + 14) * 0.5);
        expect(visible).toBe(true);
        expect(posX).toBeLessThanOrEqual(scene.loadedZone.widthPx - halfPromptW - 12);
        expect(posX).toBeGreaterThanOrEqual(halfPromptW + 12);
        expect(posY).toBe(27 * 32 + 16 - 28);
    });
});
