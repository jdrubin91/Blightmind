import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DungeonScene } from '../../scenes/DungeonScene';
import { WorldState } from '../WorldState';
import { DungeonGenerator } from '../../dungeons/DungeonGenerator';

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
                clear: vi.fn().mockReturnThis()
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
            text: vi.fn().mockReturnValue({
                setOrigin: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis()
            }),
            renderTexture: vi.fn().mockReturnValue({
                setScrollFactor: vi.fn().mockReturnThis(),
                setDepth: vi.fn().mockReturnThis(),
                clear: vi.fn(),
                fill: vi.fn(),
                erase: vi.fn()
            }),
            tileSprite: vi.fn().mockReturnValue({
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

    it('reclaims Blue Heron Estates in base-reclaim mode when corrupted Heart-Stone is destroyed (6.8)', () => {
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
});
