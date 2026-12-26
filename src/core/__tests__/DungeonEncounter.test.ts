import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DungeonScene } from '../../scenes/DungeonScene';
import { WorldState } from '../WorldState';
import { DungeonGenerator } from '../../dungeons/DungeonGenerator';
import { Events } from '../../config/Events';
import { GameConfig } from '../../config/GameConfig';
import { DebugFlags } from '../../config/DebugFlags';
import { DamageType } from '../../types';

describe('DungeonEncounter Integration (Phase 6.2 - 6.8)', () => {
    let scene: any;
    let worldState: WorldState;

    beforeEach(() => {
        worldState = new WorldState();
        scene = new DungeonScene() as any;
        scene.registry = { get: vi.fn(() => worldState) };
        scene.scale = { width: 1280, height: 720 };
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
                fillStyle: vi.fn().mockReturnThis(),
                fillRect: vi.fn().mockReturnThis(),
                clear: vi.fn().mockReturnThis(),
                lineStyle: vi.fn().mockReturnThis(),
                beginPath: vi.fn().mockReturnThis(),
                moveTo: vi.fn().mockReturnThis(),
                lineTo: vi.fn().mockReturnThis(),
                strokePath: vi.fn().mockReturnThis()
            }),
            sprite: vi.fn().mockImplementation((x, y, key, frame) => ({
                x,
                y,
                key,
                frame,
                setDepth: vi.fn().mockReturnThis(),
                setFrame: vi.fn().mockReturnThis(),
                setTint: vi.fn().mockReturnThis(),
                play: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            text: vi.fn().mockImplementation(() => ({
                setOrigin: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setText: vi.fn().mockReturnThis(),
                setColor: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            })),
            renderTexture: vi.fn().mockReturnValue({
                setOrigin: vi.fn().mockReturnThis(),
                setScrollFactor: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                clear: vi.fn(),
                fill: vi.fn(),
                erase: vi.fn()
            }),
            tileSprite: vi.fn().mockReturnValue({
                setOrigin: vi.fn().mockReturnThis(),
                setScrollFactor: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                setAlpha: vi.fn().mockReturnThis(),
                tilePositionX: 0,
                tilePositionY: 0
            }),
            circle: vi.fn().mockReturnValue({
                setVisible: vi.fn().mockReturnThis()
            }),
            existing: vi.fn()
        };
        scene.physics = {
            add: {
                existing: vi.fn(),
                staticGroup: () => ({
                    create: vi.fn(() => ({
                        setDepth: vi.fn().mockReturnThis(),
                        refreshBody: vi.fn()
                    }))
                }),
                staticSprite: () => ({
                    setVisible: vi.fn(),
                    body: { enable: true }
                }),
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
                collider: vi.fn(),
                overlap: vi.fn()
            },
            world: {}
        };
        scene.cameras = {
            main: {
                startFollow: vi.fn(),
                centerOn: vi.fn(),
                setZoom: vi.fn(),
                flash: vi.fn(),
                shake: vi.fn(),
                worldView: { x: 0, y: 0 },
                zoom: 2
            }
        };
        scene.time = { delayedCall: vi.fn((_delay: number, cb: () => void) => cb()) };
        scene.events = { on: vi.fn(), emit: vi.fn() };
        scene.scene = {
            stop: vi.fn(),
            resume: vi.fn(),
            pause: vi.fn(),
            launch: vi.fn(),
            start: vi.fn(),
            bringToTop: vi.fn(),
            get: vi.fn(() => ({ syncPlayer: vi.fn() }))
        };
        scene.tweens = { add: vi.fn() };
    });

    it('generates layout with BFS connectivity and renders walls and doors', () => {
        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        expect(scene.getLayout()).toBeDefined();
        expect(DungeonGenerator.verifyBfsConnectivity(scene.getLayout())).toBe(true);
        expect(scene.getActiveStrainHeart()).not.toBeNull();
    });

    it('unseals puzzle room door when both pressure plates are held (6.3)', () => {
        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        const plates = scene['plateEntities'];
        expect(plates.length).toBe(2);

        // Position player on plate 1
        scene.player.x = plates[0].x;
        scene.player.y = plates[0].y;

        // Position Sparky on plate 2
        scene.spiderBot.x = plates[1].x;
        scene.spiderBot.y = plates[1].y;

        scene['updatePressurePlates']();

        expect(plates[0].isPressed).toBe(true);
        expect(plates[1].isPressed).toBe(true);

        // Find puzzle door
        const puzzleDoor = scene['doorEntities'].find((d: any) => d.id.includes('puzzle'));
        if (puzzleDoor) {
            expect(puzzleDoor.sealed).toBe(false);
            expect(puzzleDoor.collider.body.enable).toBe(false);
        }
    });

    it('restores health and restocks tracking arrows on White-Root rest shrine interact (6.2)', () => {
        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        // Damage player
        scene.player.setHealth(20);
        expect(scene.player.getHealth()).toBe(20);

        // Position player at shrine
        const restRoom = scene.getLayout().rooms.find((r: any) => r.type === 'rest_shrine');
        expect(restRoom?.shrine).toBeDefined();

        scene.player.x = restRoom.shrine.x;
        scene.player.y = restRoom.shrine.y;

        scene.inputManager = {
            poll: () => ({ interact: true })
        };

        scene['handleInteractions']();

        expect(scene.player.getHealth()).toBe(scene.player.getMaxHealth());
        expect(scene.player.getTrackingArrows()).toBe(3);
    });

    it('bypasses pack room 2 when interacting with crawlspace vent (6.3)', () => {
        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        const pack2 = scene.getLayout().rooms.find((r: any) => r.id === 'room_pack_2');
        expect(pack2?.vents).toBeDefined();
        const ventIn = pack2.vents[0];
        const ventOut = pack2.vents[1];

        // Move player to ventIn
        scene.player.x = ventIn.x;
        scene.player.y = ventIn.y;

        scene.inputManager = {
            poll: () => ({ interact: true })
        };

        scene['handleInteractions']();

        // Player should be transported to ventOut
        expect(scene.player.x).toBe(ventOut.x);
        expect(scene.player.y).toBe(ventOut.y);
    });

    it('purifies artery and awards +20 max scarf and Neural Skill on boss victory (6.7)', () => {
        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        const initialMaxScarf = scene.player.getMaxHealth();

        // Trigger boss victory
        scene['handleBossVictory']();

        // Scarf expanded by +20
        expect(scene.player.getMaxHealth()).toBe(initialMaxScarf + 20);

        // Zone purified in WorldState
        expect(worldState.isPurified(55, 55)).toBe(true);

        // Player acquired neural skill
        const profile = worldState.getPlayerProfile();
        expect(profile.neuralSkills.length).toBeGreaterThan(0);
    });

    it('reclaims Hollow Haven in base-reclaim mode when corrupted Heart-Stone is destroyed (6.8)', () => {
        scene.init({ isBaseReclaim: true, artery: { r: 50, c: 50 } });
        scene.create();

        worldState.setHeartStoneHp(0);
        worldState.setIsHeartStoneFallen(true);

        // Strike corrupted heart stone 10 times
        for (let i = 0; i < 10; i++) {
            scene.player.x = scene.corruptedHeartStoneSprite.x;
            scene.player.y = scene.corruptedHeartStoneSprite.y;
            scene.inputManager = { poll: () => ({ interact: true }) };
            scene['handleInteractions']();
        }

        // Base reclaimed: Heart-Stone restored to 50 HP and fallen flag cleared
        expect(worldState.getHeartStoneHp()).toBe(50);
        expect(worldState.getIsHeartStoneFallen()).toBe(false);
    });

    it('P0-3: binds player-door colliders, seals pack room on entry, unseals on all enemies defeated, and does not re-seal on re-entry', () => {
        const listeners = new Map<string, Function[]>();
        scene.events = {
            on: vi.fn((ev: string, fn: Function) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev)!.push(fn);
            }),
            emit: vi.fn((ev: string, ...args: any[]) => {
                for (const fn of listeners.get(ev) ?? []) fn(...args);
            })
        };
        scene.game = { events: { emit: vi.fn() } };
        scene.physics.add.staticSprite = vi.fn(() => ({
            setVisible: vi.fn(),
            setSize: vi.fn(),
            refreshBody: vi.fn(),
            body: { enable: true }
        }));

        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        const pack1Doors = scene['doorEntities'].filter((d: any) => d.roomId === 'room_pack_1');
        expect(pack1Doors.length).toBe(2);

        // Player-vs-door colliders were bound for every door
        for (const door of pack1Doors) {
            expect(scene.physics.add.collider).toHaveBeenCalledWith(scene.player, door.collider);
        }

        // Enter Pack Room 1 -> seals Pack Room 1 doors and spawns Alpha + Stalkers registered in EnemyPool
        const pack1 = scene.getLayout().rooms.find((r: any) => r.id === 'room_pack_1');
        scene.player.x = pack1.center.x;
        scene.player.y = pack1.center.y;
        scene['checkRoomTriggers']();

        for (const door of pack1Doors) {
            expect(door.sealed).toBe(true);
            expect(door.collider.body.enable).toBe(true);
        }

        const trackedEnemies = scene['roomEnemies'].get('room_pack_1') as any[];
        expect(trackedEnemies.length).toBe(pack1.packSpawns.length);
        // Alpha is registered in EnemyPool so CombatSystem arrows/Sparky hit it
        const alpha = trackedEnemies.find(e => e.isAlpha);
        expect(alpha).toBeDefined();
        expect(scene.enemies.getChildren()).toContain(alpha);

        // Kill all but the last enemy -> doors stay sealed
        for (let i = 0; i < trackedEnemies.length - 1; i++) {
            trackedEnemies[i].takeDamage(999, DamageType.PIERCE);
        }
        expect(pack1Doors[0].sealed).toBe(true);

        // Kill final enemy -> room cleared, doors unseal, event emitted
        trackedEnemies[trackedEnemies.length - 1].takeDamage(999, DamageType.PIERCE);

        expect(scene['clearedRoomIds'].has('room_pack_1')).toBe(true);
        for (const door of pack1Doors) {
            expect(door.sealed).toBe(false);
            expect(door.collider.body.enable).toBe(false);
        }
        expect(scene.events.emit).toHaveBeenCalledWith(Events.DUNGEON_ROOM_CLEARED, { roomId: 'room_pack_1' });

        // Leave room and re-enter -> doors must NEVER re-seal and no new enemies spawn
        const entryRoom = scene.getLayout().rooms.find((r: any) => r.id === 'room_entry');
        scene.player.x = entryRoom.center.x;
        scene.player.y = entryRoom.center.y;
        scene['checkRoomTriggers']();

        scene.player.x = pack1.center.x;
        scene.player.y = pack1.center.y;
        scene['checkRoomTriggers']();

        for (const door of pack1Doors) {
            expect(door.sealed).toBe(false);
            expect(door.collider.body.enable).toBe(false);
        }
        expect(scene['roomEnemies'].has('room_pack_1')).toBe(false);
    });

    it('P0-3: renderDarknessLayer reuses a single persistent stamp with zero per-frame add.circle allocations', () => {
        const stamp = {
            setVisible: vi.fn().mockReturnThis(),
            setRadius: vi.fn().mockReturnThis(),
            setScale: vi.fn().mockReturnThis(),
            destroy: vi.fn()
        };
        const listeners = new Map<string, Function[]>();
        scene.events = {
            on: vi.fn((ev: string, fn: Function) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev)!.push(fn);
            }),
            emit: vi.fn((ev: string, ...args: any[]) => {
                for (const fn of listeners.get(ev) ?? []) fn(...args);
            })
        };
        scene.add.circle = vi.fn().mockReturnValue(stamp);

        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        // Created exactly once during setupDarknessLayer()
        expect(scene.add.circle).toHaveBeenCalledTimes(1);

        // Render 120 frames (2 full seconds at 60 FPS)
        for (let f = 0; f < 120; f++) {
            scene.player.x += 1;
            scene['renderDarknessLayer']();
        }
        expect(scene.add.circle).toHaveBeenCalledTimes(1);
        expect(scene.darknessTexture.erase).toHaveBeenCalledTimes(120);

        // Trigger Blight-Fog radius shrink -> updates existing stamp radius in 1:1 world-pixel RT space
        scene.events.emit(Events.BLIGHT_FOG_ACTIVE);
        scene['renderDarknessLayer']();
        expect(scene.add.circle).toHaveBeenCalledTimes(1);
        expect(stamp.setRadius).toHaveBeenCalledWith(90);

        // Shutdown destroys stamp cleanly
        scene.events.emit('shutdown');
        expect(stamp.destroy).toHaveBeenCalledTimes(1);
    });

    it('P1-7: brings HudScene to top and sizes/aligns darkness RenderTexture & light cutout 1:1 under camera zoom 2', () => {
        const stamp = {
            setVisible: vi.fn().mockReturnThis(),
            setRadius: vi.fn().mockReturnThis(),
            setScale: vi.fn().mockReturnThis(),
            destroy: vi.fn()
        };
        scene.add.circle = vi.fn().mockReturnValue(stamp);

        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        // HudScene must always sit above DungeonScene
        expect(scene.scene.bringToTop).toHaveBeenCalledWith('HudScene');

        // Darkness RenderTexture & fogSprite cover full 1280x720 viewport under zoom=2 via 640x360 centered at (640, 360)
        expect(scene.add.renderTexture).toHaveBeenCalledWith(640, 360, 640, 360);
        expect(scene.darknessTexture.setOrigin).toHaveBeenCalledWith(0.5, 0.5);
        expect(scene.darknessTexture.setScrollFactor).toHaveBeenCalledWith(0);
        expect(scene.darknessTexture.setDepth).toHaveBeenCalledWith(GameConfig.dungeon.darknessDepth);
        expect(scene.add.tileSprite).toHaveBeenCalledWith(640, 360, 640, 360, 'blight_fog');

        // Place Weaver at arbitrary dungeon world position and align camera worldView around it
        scene.player.x = 512;
        scene.player.y = 384;
        scene.cameras.main.worldView = { x: 192, y: 204 }; // 512 - 320, 384 - 180

        scene['renderDarknessLayer']();

        // Cutout erases at exact 1:1 world-pixel offset inside the 640x360 RT (center = 320, 180)
        expect(scene.darknessTexture.erase).toHaveBeenCalledWith(stamp, 320, 180);

        // When Weaver moves off-center relative to camera worldView, cutout tracks exact offset
        scene.player.x = 542;
        scene.player.y = 399;
        scene['renderDarknessLayer']();
        expect(scene.darknessTexture.erase).toHaveBeenLastCalledWith(stamp, 350, 195);
    });

    it('P0-1: registers StrainHeartBoss vessels in CombatSystem so arrows break all 3 vessels and trigger EndingScene on 3rd artery', () => {
        const listeners = new Map<string, Function[]>();
        scene.events = {
            on: vi.fn((ev: string, fn: Function) => {
                if (!listeners.has(ev)) listeners.set(ev, []);
                listeners.get(ev)!.push(fn);
            }),
            emit: vi.fn((ev: string, ...args: any[]) => {
                for (const fn of listeners.get(ev) ?? []) fn(...args);
            })
        };
        scene.physics.add.existing = vi.fn((obj: any, isStatic?: boolean) => {
            if (isStatic || !obj.body) {
                obj.body = { enable: true, setEnable: vi.fn(), setSize: vi.fn(), updateFromGameObject: vi.fn(), velocity: { x: 0, y: 0 } };
            }
        });

        // Pre-purify 2 of the 3 tunnels so defeating this 3rd artery completes the run
        const tunnels = worldState.getTunnels();
        expect(tunnels.length).toBeGreaterThanOrEqual(3);
        worldState.purifyArtery(tunnels[0].r, tunnels[0].c, 6);
        worldState.purifyArtery(tunnels[1].r, tunnels[1].c, 6);

        scene.init({ artery: { r: tunnels[2].r, c: tunnels[2].c } });
        scene.create();

        // Enter boss arena
        const bossRoom = scene.getLayout().rooms.find((r: any) => r.type === 'boss_arena');
        scene.player.x = bossRoom.center.x;
        scene.player.y = bossRoom.center.y;
        scene['checkRoomTriggers']();

        expect(scene['bossInstance']).not.toBeNull();
        const vesselTargets = scene['bossInstance'].getVesselCombatTargets();
        expect(vesselTargets).toHaveLength(3);

        // CombatSystem registered physics overlaps in Phaser (sprite, group) order for all 3 vessels
        for (const v of vesselTargets) {
            expect(scene.physics.add.overlap).toHaveBeenCalledWith(
                v,
                scene.projectileSystem.damageArrows,
                expect.any(Function)
            );
        }

        // Fire arrows through the registered Phaser collideSpriteVsGroup (vessel, arrow) overlap callbacks
        for (let i = 0; i < 3; i++) {
            const arrow: any = {
                active: true,
                arrowType: 'damage',
                damage: 100,
                damageType: DamageType.HOLY,
                pierceCount: 0,
                setActive: vi.fn(),
                setVisible: vi.fn(),
                body: { stop: vi.fn(), enable: true }
            };
            const overlapCall = scene.physics.add.overlap.mock.calls.find(
                (call: any[]) => call[0] === vesselTargets[i] && call[1] === scene.projectileSystem.damageArrows
            );
            expect(overlapCall).toBeDefined();
            overlapCall[2](vesselTargets[i], arrow);
        }

        expect(scene['bossInstance'].getIsDefeated()).toBe(true);
        expect(worldState.isPurified(tunnels[2].r, tunnels[2].c)).toBe(true);
        expect(scene.scene.start).toHaveBeenCalledWith('EndingScene', { worldState });
    });

    it('D14: Sparky Panic Stun stays active in dungeon pack rooms and is disabled ONLY inside StrainHeartBoss arena', () => {
        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        // Entry room: Panic Stun active
        expect(scene.spiderBot.isBossEncounterActive).toBe(false);

        // Pack Room 1: Panic Stun STILL active
        const pack1 = scene.getLayout().rooms.find((r: any) => r.id === 'room_pack_1');
        scene.player.x = pack1.center.x;
        scene.player.y = pack1.center.y;
        scene['checkRoomTriggers']();
        expect(scene.spiderBot.isBossEncounterActive).toBe(false);

        // Boss Arena: Panic Stun disabled strictly upon entering boss_arena
        const bossRoom = scene.getLayout().rooms.find((r: any) => r.type === 'boss_arena');
        scene.player.x = bossRoom.center.x;
        scene.player.y = bossRoom.center.y;
        scene['checkRoomTriggers']();
        expect(scene.spiderBot.isBossEncounterActive).toBe(true);
    });

    it('P1-8: sets physics & camera bounds to full dungeon pixel dimensions so Weaver moves freely from spawnPoint and darkness aligns', () => {
        const setWorldBounds = vi.fn();
        const setCamBounds = vi.fn();
        scene.physics.world = { setBounds: setWorldBounds };
        scene.cameras.main.setBounds = setCamBounds;
        scene.cameras.main.scrollX = 640;
        scene.cameras.main.scrollY = 2232;
        scene.cameras.main.width = 1280;
        scene.cameras.main.height = 720;
        scene.cameras.main.worldView = { x: 0, y: 0, width: 0, height: 0 };

        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        const layout = scene.getLayout();
        const expectedW = layout.width * DungeonGenerator.TILE_SIZE;   // 80 * 32 = 2560
        const expectedH = layout.height * DungeonGenerator.TILE_SIZE; // 90 * 32 = 2880

        expect(setWorldBounds).toHaveBeenCalledWith(0, 0, expectedW, expectedH);
        expect(setCamBounds).toHaveBeenCalledWith(0, 0, expectedW, expectedH);
        expect(scene.player.x).toBe(1280);
        expect(scene.player.y).toBe(2592);
        expect(scene.player.y).toBeLessThan(expectedH);

        // Uninitialized worldView (width=0) still resolves to exact camera-centered 640x360 RT center (320, 180)
        scene['renderDarknessLayer']();
        expect(scene.darknessTexture.erase).toHaveBeenCalledWith(expect.anything(), 320, 180);

        // Pressing W (moveY = -1) from spawnPoint drives upward velocity cleanly
        scene.player.update({
            moveX: 0,
            moveY: -1,
            aimX: 0,
            aimY: -1,
            drawHeld: false,
            drawRelease: false,
            dodge: false,
            interact: false,
            watch: false,
            map: false,
            switchArrow: false,
            selectTrap: null,
            placeTrap: false
        });
        expect(scene.player.body.velocity.y).toBeLessThan(0);
    });

    it('P1-13: calls refreshBody() BEFORE sizing sealed door StaticBody to 3 tiles centered on corridor', () => {
        const TILE = DungeonGenerator.TILE_SIZE;
        const createdColliders: any[] = [];

        scene.physics.add.staticSprite = vi.fn((wx: number, wy: number) => {
            const callOrder: string[] = [];
            const body: any = {
                enable: true,
                width: TILE,
                height: TILE,
                x: wx - TILE / 2,
                y: wy - TILE / 2,
                offset: { x: 0, y: 0 },
                setSize: vi.fn((w: number, h: number, center: boolean = true) => {
                    callOrder.push('body.setSize');
                    body.width = w;
                    body.height = h;
                    if (center) {
                        body.offset.x = TILE / 2 - w / 2;
                        body.offset.y = TILE / 2 - h / 2;
                        body.x = wx - w / 2;
                        body.y = wy - h / 2;
                    }
                    return body;
                })
            };
            const collider: any = {
                x: wx,
                y: wy,
                callOrder,
                body,
                setVisible: vi.fn().mockReturnThis(),
                refreshBody: vi.fn(() => {
                    callOrder.push('refreshBody');
                    // Mimic Phaser StaticBody.updateFromGameObject() resetting body to 32x32 frame size
                    body.width = TILE;
                    body.height = TILE;
                    body.x = wx - TILE / 2;
                    body.y = wy - TILE / 2;
                    return collider;
                }),
                setSize: vi.fn((w: number, h: number) => {
                    callOrder.push('sprite.setSize');
                    body.setSize(w, h, true);
                    return collider;
                })
            };
            createdColliders.push(collider);
            return collider;
        });

        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        expect(createdColliders.length).toBeGreaterThan(0);
        for (const col of createdColliders) {
            expect(col.callOrder[0]).toBe('refreshBody');
            expect(col.callOrder[1]).toBe('body.setSize');
            expect(col.body.width).toBe(TILE * 3);
            expect(col.body.height).toBe(TILE);
            // Spans wx - 48 to wx + 48, blocking corridor edge tiles x=39, 40, 41
            expect(col.body.x).toBe(col.x - (TILE * 3) / 2);
            expect(col.body.x + col.body.width).toBe(col.x + (TILE * 3) / 2);
        }
    });

    it('P1-14: puts Sparky into guard mode anchored on puzzle plate so Sparky stays held across update() and latches door open', () => {
        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        const plates = scene['plateEntities'];
        expect(plates.length).toBe(2);

        // Player walks to plate 0 and presses E to assign Sparky
        scene.player.x = plates[0].x;
        scene.player.y = plates[0].y;
        scene.inputManager = { poll: () => ({ interact: true }) };
        scene['handleInteractions']();

        expect(scene.spiderBot.getBehaviorMode()).toBe('guard');
        expect(scene.spiderBot.x).toBe(plates[0].x);
        expect(scene.spiderBot.y).toBe(plates[0].y);

        // Player walks away to plate 1; run multiple Sparky updates -> Sparky MUST remain on plate 0
        scene.player.x = plates[1].x;
        scene.player.y = plates[1].y;
        const setVelSpy = vi.spyOn(scene.spiderBot, 'setVelocity');
        for (let frame = 0; frame < 10; frame++) {
            scene.spiderBot.update(1000 + frame * 16, 16);
        }
        expect(scene.spiderBot.getBehaviorMode()).toBe('guard');
        expect(scene.spiderBot.x).toBe(plates[0].x);
        expect(scene.spiderBot.y).toBe(plates[0].y);
        expect(setVelSpy).toHaveBeenLastCalledWith(0, 0);

        // Both plates pressed -> puzzle door unseals and latches open even after player walks off plate 1
        scene['updatePressurePlates']();
        const puzzleDoor = scene['doorEntities'].find((d: any) => d.id.includes('puzzle'));
        expect(puzzleDoor).toBeDefined();
        expect(puzzleDoor.sealed).toBe(false);
        expect(puzzleDoor.collider.body.enable).toBe(false);

        // Player walks off plate 1 toward the door -> puzzle door stays unsealed
        scene.player.x = puzzleDoor.sprite.x;
        scene.player.y = puzzleDoor.sprite.y + 32;
        scene['updatePressurePlates']();
        expect(puzzleDoor.sealed).toBe(false);
        expect(puzzleDoor.collider.body.enable).toBe(false);

        // Pressing E on plate 0 again recalls Sparky cleanly back to follow mode
        scene.player.x = plates[0].x;
        scene.player.y = plates[0].y;
        scene['handleInteractions']();
        expect(scene.spiderBot.getBehaviorMode()).toBe('follow');
    });

    it('P2-14 & Polish-2: orders DungeonScene depths strictly as entities < fogSprite < darknessTexture < ChargeReticle < header', () => {
        const graphicsDepths: number[] = [];
        const textDepths: Array<{ text: string; depth: number }> = [];
        let fogDepth = -1;
        let darknessDepth = -1;

        scene.add.graphics = vi.fn(() => ({
            setDepth: vi.fn((d: number) => {
                graphicsDepths.push(d);
                return { setVisible: vi.fn() };
            }),
            setVisible: vi.fn().mockReturnThis(),
            clear: vi.fn().mockReturnThis(),
            fillStyle: vi.fn().mockReturnThis(),
            fillRect: vi.fn().mockReturnThis(),
            lineStyle: vi.fn().mockReturnThis(),
            beginPath: vi.fn().mockReturnThis(),
            moveTo: vi.fn().mockReturnThis(),
            lineTo: vi.fn().mockReturnThis(),
            strokePath: vi.fn().mockReturnThis()
        }));
        scene.add.text = vi.fn((_x: number, _y: number, txt: string) => {
            const obj: any = {
                setOrigin: vi.fn().mockReturnThis(),
                setDepth: vi.fn((d: number) => {
                    textDepths.push({ text: txt, depth: d });
                    return obj;
                }),
                setText: vi.fn().mockReturnThis(),
                setColor: vi.fn().mockReturnThis(),
                setVisible: vi.fn().mockReturnThis(),
                setPosition: vi.fn().mockReturnThis(),
                destroy: vi.fn()
            };
            return obj;
        });
        scene.add.renderTexture = vi.fn().mockReturnValue({
            setOrigin: vi.fn().mockReturnThis(),
            setScrollFactor: vi.fn().mockReturnThis(),
            setDepth: vi.fn((d: number) => { darknessDepth = d; return {}; }),
            clear: vi.fn(),
            fill: vi.fn(),
            erase: vi.fn(),
            destroy: vi.fn()
        });
        scene.add.tileSprite = vi.fn().mockReturnValue({
            setOrigin: vi.fn().mockReturnThis(),
            setScrollFactor: vi.fn().mockReturnThis(),
            setDepth: vi.fn((d: number) => { fogDepth = d; return {}; }),
            setAlpha: vi.fn().mockReturnThis(),
            tilePositionX: 0,
            tilePositionY: 0,
            destroy: vi.fn()
        });

        scene.init({ artery: { r: 55, c: 55 } });
        scene.create();

        const maxDungeonY = scene.getLayout().height * DungeonGenerator.TILE_SIZE; // 2880
        const reticleDepth = graphicsDepths.find(d => d === GameConfig.dungeon.reticleDepth);
        const headerEntry = textDepths.find(t => t.text.includes('BLIGHT ARTERY'));

        expect(fogDepth).toBe(GameConfig.dungeon.fogDepth);
        expect(darknessDepth).toBe(GameConfig.dungeon.darknessDepth);
        expect(reticleDepth).toBe(GameConfig.dungeon.reticleDepth);
        expect(headerEntry?.depth).toBe(GameConfig.dungeon.headerDepth);

        expect(maxDungeonY).toBeLessThan(fogDepth);
        expect(fogDepth).toBeLessThan(darknessDepth);
        expect(darknessDepth).toBeLessThan(reticleDepth!);
        expect(reticleDepth!).toBeLessThan(headerEntry!.depth);
    });

    it('P2-15: installs F6 debug enemy-clear hotkey in DungeonScene when DebugFlags.enabled is true and uninstalls on shutdown', () => {
        const kbHandlers = new Map<string, Function>();
        const sceneListeners = new Map<string, Function[]>();
        scene.input.keyboard = {
            createCursorKeys: vi.fn(() => ({})),
            addKeys: vi.fn(() => ({})),
            on: vi.fn((ev: string, fn: Function) => kbHandlers.set(ev, fn)),
            off: vi.fn((ev: string) => kbHandlers.delete(ev))
        };
        scene.events = {
            on: vi.fn((ev: string, fn: Function) => {
                if (!sceneListeners.has(ev)) sceneListeners.set(ev, []);
                sceneListeners.get(ev)!.push(fn);
            }),
            emit: vi.fn((ev: string, ...args: any[]) => {
                for (const fn of sceneListeners.get(ev) ?? []) fn(...args);
            })
        };
        scene.game = { events: { emit: vi.fn() } };

        try {
            DebugFlags.setDebugOverride(true);
            scene.init({ artery: { r: 55, c: 55 } });
            scene.create();

            const f6Handler = kbHandlers.get('keydown-F6');
            expect(f6Handler).toBeDefined();

            // Enter Pack Room 1 -> spawns Alpha + Stalkers and seals doors
            const pack1 = scene.getLayout().rooms.find((r: any) => r.id === 'room_pack_1');
            scene.player.x = pack1.center.x;
            scene.player.y = pack1.center.y;
            scene['checkRoomTriggers']();

            const pack1Doors = scene['doorEntities'].filter((d: any) => d.roomId === 'room_pack_1');
            expect(pack1Doors.every((d: any) => d.sealed)).toBe(true);
            expect(scene.enemies.getChildren().some((e: any) => e.active)).toBe(true);

            // Press F6 -> preventDefault called, all active dungeon pack enemies defeated, doors unseal
            const fakeEvent = { preventDefault: vi.fn() };
            f6Handler!(fakeEvent);

            expect(fakeEvent.preventDefault).toHaveBeenCalledTimes(1);
            expect(scene.enemies.getChildren().some((e: any) => e.active)).toBe(false);
            expect(scene['clearedRoomIds'].has('room_pack_1')).toBe(true);
            expect(pack1Doors.every((d: any) => !d.sealed)).toBe(true);

            // Shutdown uninstalls debug hotkeys cleanly
            scene.events.emit('shutdown');
            expect(scene.input.keyboard.off).toHaveBeenCalledWith('keydown-F6', expect.any(Function));
            expect(kbHandlers.has('keydown-F6')).toBe(false);
        } finally {
            DebugFlags.setDebugOverride(null);
            DebugFlags.isGodMode = false;
        }
    });
});
