import Phaser from 'phaser';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { loadSfxManifest } from '../config/AssetManifest';
import { ensureV3FallbackTextures, registerV3Animations, V3_ASSET_KEYS } from '../config/V3Assets';
import {
    canPurchaseUpgrade,
    computeActiveObjective,
    computeDerivedPlayerStats,
    getNextUpgradeCost,
    getRelicById,
    V3DerivedPlayerStats,
    V3StationMode,
    V3UpgradeTrack
} from '../config/V3Data';
import { SlingshotDragState, V3InputController } from '../core/V3InputController';
import { ArrowType, EmittedBowShot, PlayerStepOutput } from '../combat/PlayerStateMachine';
import { PlayerV3 } from '../entities/PlayerV3';
import { EnemyV3, isRalliedBySignalAlpha } from '../ai/EnemyV3';
import { EncounterDirector } from '../ai/EncounterDirector';
import { NeighborPos } from '../ai/Steering';
import { getZoneById } from '../world/ZoneRegistry';
import { LoadedInteractable, LoadedZone, ZoneLoader } from '../world/ZoneLoader';
import { isSolidAtWorld, tileToWorldCenter } from '../world/CollisionUtil';
import { CameraRig } from '../world/CameraRig';
import { V3_PROP_FRAME, V3_RAILYARD_PROP_FRAME, V3_SUBWAY_PROP_FRAME, ZoneDefinition } from '../world/ZoneTypes';
import { createDefaultV3Save, SaveManagerV3, SaveSlotDataV3, SaveSlotIndex } from '../state/SaveManagerV3';
import { AudioSystem } from '../systems/AudioSystem';
import { sampleWind } from '../utils/WindField';
import { spawnBurstParticles, triggerCameraShake, triggerHitStop } from '../utils/GameFeel';
import type { V3BossHudSyncPayload, V3HudSyncPayload } from './V3HudScene';

interface ActiveArrow {
    sprite: Phaser.GameObjects.Image;
    arrowType: ArrowType;
    x: number;
    y: number;
    vx: number;
    vy: number;
    damage: number;
    postureDamage: number;
    knockback: number;
    charged: boolean;
    pierceRemaining: number;
    hitIds: Set<string>;
    lifeMs: number;
    trailAccumMs: number;
}

interface ActiveSporeMortar {
    sprite: Phaser.GameObjects.Arc;
    shadow: Phaser.GameObjects.Arc;
    ring?: Phaser.GameObjects.Arc;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    elapsedMs: number;
    flightMs: number;
    damage: number;
}

interface ActiveHazardPool {
    graphic: Phaser.GameObjects.Arc;
    x: number;
    y: number;
    radiusPx: number;
    remainingMs: number;
    damage: number;
    damagedPlayer: boolean;
}

interface ActivePickup {
    kind: 'threads' | 'health';
    amount: number;
    sprite: Phaser.GameObjects.Arc;
    x: number;
    y: number;
    vx: number;
    vy: number;
}

export class PlayScene extends Phaser.Scene {
    private slotIndex: SaveSlotIndex = 0;
    private saveData!: SaveSlotDataV3;
    private currentZone!: ZoneDefinition;
    private derivedStats!: V3DerivedPlayerStats;

    private loadedZone!: LoadedZone;
    private player!: PlayerV3;
    private cameraRig!: CameraRig;
    private inputController!: V3InputController;
    private director = new EncounterDirector();

    private enemies: EnemyV3[] = [];
    private arrows: ActiveArrow[] = [];
    private mortars: ActiveSporeMortar[] = [];
    private hazards: ActiveHazardPool[] = [];
    private pickups: ActivePickup[] = [];
    private ambientMotes: Array<{ obj: Phaser.GameObjects.Arc; vx: number; vy: number }> = [];
    private shrineMoteAccumMs = 0;

    private interactPromptContainer!: Phaser.GameObjects.Container;
    private interactPromptBg!: Phaser.GameObjects.Graphics;
    private interactPromptText!: Phaser.GameObjects.Text;
    private nearestInteractable: LoadedInteractable | null = null;
    private hoveredInteractable: LoadedInteractable | null = null;
    private pendingAutoWalkTarget: LoadedInteractable | null = null;
    private pendingAutoWalkStartedAtMs = 0;

    private aimGuideGraphics!: Phaser.GameObjects.Graphics;
    private hoverHighlightGraphics!: Phaser.GameObjects.Graphics;

    private hudRequestedArrowIndex: 0 | 1 | 2 | null = null;
    private hudRequestedHeal = false;
    private hudRequestedDash = false;
    private sparkyStunVisualHoldUntilMs = 0;

    private isPaused = false;
    private isDialogueOpen = false;
    private isStationOpen = false;
    private isTransitioningZone = false;
    private wasPlayerRolling = false;
    private staticDashCooldownUntilMs = 0;
    private combatAudioIntensity = 0;
    private dialogueCloseGuardUntilMs = 0;
    private pauseToggleGuardUntilMs = 0;
    private respawnScheduled = false;
    private visitedRegions = new Set<string>();
    private hudSyncAccumMs = 0;

    private gameEventBindings: Array<{ event: string; fn: (...args: any[]) => void }> = [];

    constructor() {
        super('PlayScene');
    }

    public init(data?: {
        slotIndex?: SaveSlotIndex;
        isNewVoyage?: boolean;
        targetZoneId?: string;
        targetCol?: number;
        targetRow?: number;
    }): void {
        this.slotIndex = data?.slotIndex ?? SaveManagerV3.getActiveSlot();
        if (data?.isNewVoyage) {
            this.saveData = SaveManagerV3.resetSlotForNewVoyage(this.slotIndex);
        } else {
            this.saveData = SaveManagerV3.loadSlot(this.slotIndex) ?? createDefaultV3Save(this.slotIndex);
        }
        if (data?.targetZoneId) {
            const targetZone = getZoneById(data.targetZoneId, this.saveData.flags);
            this.saveData.zoneId = targetZone.id;
            const spawnCol = data.targetCol ?? targetZone.spawnTile.col;
            const spawnRow = data.targetRow ?? targetZone.spawnTile.row;
            const pos = tileToWorldCenter(spawnCol, spawnRow, targetZone.tileSize);
            this.saveData.spawnX = pos.x;
            this.saveData.spawnY = pos.y;
            if (targetZone.id === 'hollow_haven') {
                this.saveData.flags.reached_hollow_haven = true;
                if (this.saveData.flags.artery_1_severed) {
                    this.saveData.flags.returned_blooming_haven = true;
                }
            } else if (targetZone.id === 'overgrown_avenue') {
                this.saveData.flags.entered_overgrown_avenue = true;
            } else if (targetZone.id === 'subway_sump') {
                this.saveData.flags.entered_subway_sump = true;
            } else if (targetZone.id === 'sunken_railyard') {
                this.saveData.flags.entered_sunken_railyard = true;
            }
        }
        this.currentZone = getZoneById(this.saveData.zoneId, this.saveData.flags);
        if (this.currentZone.id === 'hollow_haven' && this.saveData.flags.artery_1_severed) {
            this.saveData.flags.returned_blooming_haven = true;
        } else if (this.currentZone.id === 'overgrown_avenue') {
            this.saveData.flags.entered_overgrown_avenue = true;
        } else if (this.currentZone.id === 'subway_sump') {
            this.saveData.flags.entered_subway_sump = true;
        } else if (this.currentZone.id === 'sunken_railyard') {
            this.saveData.flags.entered_sunken_railyard = true;
            this.unlockCodexEntry('sunken_railyard');
        }
        this.derivedStats = computeDerivedPlayerStats(this.saveData.upgrades, this.saveData.equippedRelics);
    }

    public create(): void {
        this.isPaused = false;
        this.isDialogueOpen = false;
        this.isStationOpen = false;
        this.isTransitioningZone = false;
        this.wasPlayerRolling = false;
        this.staticDashCooldownUntilMs = 0;
        this.combatAudioIntensity = 0;
        this.dialogueCloseGuardUntilMs = 0;
        this.pauseToggleGuardUntilMs = 0;
        this.respawnScheduled = false;
        this.pendingAutoWalkTarget = null;
        this.hoveredInteractable = null;
        this.hudRequestedArrowIndex = null;
        this.hudRequestedHeal = false;
        this.hudRequestedDash = false;
        this.sparkyStunVisualHoldUntilMs = 0;
        this.visitedRegions.clear();
        this.enemies = [];
        this.arrows = [];
        this.mortars = [];
        this.hazards = [];
        this.pickups = [];
        this.ambientMotes = [];
        this.director.reset();

        ensureV3FallbackTextures(this);
        registerV3Animations(this);

        const audio = AudioSystem.getInstance(this);
        const inActiveBossVault =
            this.currentZone.id === 'platform_zero_vault' &&
            !this.saveData.flags.artery_1_severed &&
            !this.saveData.flags.boss_sunken_conductor_defeated;
        audio.setMusicSlot(
            this.currentZone.safeZone
                ? 'sanctuary'
                : inActiveBossVault
                    ? 'boss'
                    : (this.currentZone.musicSlot ?? 'overworld')
        );
        audio.setCombatIntensity(0);
        audio.setDeepPulseProximity(inActiveBossVault ? 0.95 : 0);

        this.cameras.main.setBackgroundColor('#0b0a10');
        this.cameras.main.fadeIn?.(220, 11, 10, 16);

        // 1. Load active V3 zone (Awakening Approach, Hollow Haven Sanctuary, Hollow Courtyard, Overgrown Avenue, Subway Sump, or Platform Zero Vault)
        const openGateIds = new Set<string>();
        if (this.saveData.flags['cloister_gate_open']) {
            openGateIds.add('cloister_gate');
        }
        if (this.saveData.flags['avenue_shortcut_open']) {
            openGateIds.add('avenue_haven_gate');
        }
        if (this.saveData.flags['sump_bridge_active']) {
            openGateIds.add('sump_bridge_west');
        }
        if (this.saveData.flags['sump_north_bulkhead_open']) {
            openGateIds.add('sump_north_bulkhead');
        }
        if (this.saveData.flags['sump_return_shortcut_open']) {
            openGateIds.add('sump_return_bulkhead');
        }
        if (this.saveData.flags['subway_beacon_lit']) {
            openGateIds.add('sump_boss_vault_gate');
        }
        if (this.saveData.flags['railyard_bridge_active']) {
            openGateIds.add('railyard_bridge_west');
        }
        if (this.saveData.flags['railyard_vault_barrier_open']) {
            openGateIds.add('railyard_vault_barrier');
        }
        if (this.saveData.flags['railyard_shortcut_open']) {
            openGateIds.add('railyard_return_gate');
        }
        for (const inter of this.currentZone.interactables) {
            if (inter.targetGateId && this.saveData.pulledLevers.includes(inter.id)) {
                openGateIds.add(inter.targetGateId);
            }
        }

        this.loadedZone = ZoneLoader.load(this, this.currentZone, {
            openGateIds,
            openedChestIds: new Set(this.saveData.openedChests),
            pulledLeverIds: new Set(this.saveData.pulledLevers),
            flags: this.saveData.flags
        });

        this.physics.world.setBounds(0, 0, this.loadedZone.widthPx, this.loadedZone.heightPx);

        // 2. Spawn Weaver, apply Workbench/Relic derived stats & restore persisted vitals
        this.player = new PlayerV3(this, this.saveData.spawnX, this.saveData.spawnY);
        this.applyDerivedMetaStatsToPlayer();
        this.player.fsm.hp = Math.min(this.player.fsm.maxHp, this.saveData.hp);
        this.player.fsm.threadEnergy = this.saveData.threadEnergy;
        this.player.fsm.spoolCharges = Math.min(this.player.fsm.maxSpoolCharges, this.saveData.spoolCharges);
        const sparkyOnline = !this.currentZone.sparkyStartsDormant || Boolean(this.saveData.flags.sparky_awakened);
        this.player.setSparkyAwakened(sparkyOnline);

        this.physics.add.collider(this.player, this.loadedZone.solidGroup);

        // 3. Camera Rig & V3 Input Controller
        this.cameraRig = new CameraRig(
            this.cameras.main,
            this.loadedZone.widthPx,
            this.loadedZone.heightPx,
            this.player.x,
            this.player.y
        );
        this.inputController = new V3InputController(this);

        // 4. Spawn Zone Enemies (empty in Hollow Haven Sanctuary)
        this.spawnAllZoneEnemies();

        // 5. Diegetic [E]/Click Prompt, Hover Highlight Ring & Slingshot Aim Guide
        this.buildDiegeticInteractPrompt();
        this.hoverHighlightGraphics = this.add.graphics().setDepth(1550);
        this.aimGuideGraphics = this.add.graphics().setDepth(1560);

        // 6. Subtle floating twilight leaves & spores
        this.spawnAmbientMotes();

        // 7. Cross-scene event listeners
        this.bindGameEvent(Events.V3_DIALOGUE_CLOSE, () => {
            this.isDialogueOpen = false;
            this.inputController?.flushActionLatches();
            this.dialogueCloseGuardUntilMs = (this.time?.now ?? 0) + 220;
        });
        this.bindGameEvent(Events.V3_OPEN_STATION, () => {
            this.isStationOpen = true;
            this.inputController?.flushActionLatches();
        });
        this.bindGameEvent(Events.V3_CLOSE_STATION, () => {
            this.isStationOpen = false;
            this.inputController?.flushActionLatches();
            this.dialogueCloseGuardUntilMs = (this.time?.now ?? 0) + 220;
        });
        this.bindGameEvent(Events.V3_PURCHASE_UPGRADE, (track: V3UpgradeTrack) => {
            this.handlePurchaseUpgrade(track);
        });
        this.bindGameEvent(Events.V3_TOGGLE_RELIC, (relicId: string) => {
            this.handleToggleRelic(relicId);
        });
        this.bindGameEvent(Events.V3_PAUSE_TOGGLED, (paused?: boolean) => {
            const next = typeof paused === 'boolean' ? paused : !this.isPaused;
            this.inputController?.flushActionLatches();
            this.pauseToggleGuardUntilMs = (this.time?.now ?? 0) + 180;
            this.setPausedState(next);
        });
        this.bindGameEvent(Events.V3_REST_AT_SHRINE_REQUEST, () => {
            this.restAtHeartStone();
        });
        this.bindGameEvent(Events.V3_FAST_TRAVEL_REQUEST, (requestedZoneId?: string) => {
            const hasAvenue = Boolean(this.saveData.flags['avenue_beacon_lit']);
            const hasRailyard = Boolean(this.saveData.flags['railyard_beacon_lit']);
            if (!hasAvenue && !hasRailyard) return;

            if (requestedZoneId === 'hollow_haven') {
                this.transitionToZone('hollow_haven', 15, 13);
                return;
            }
            if (requestedZoneId === 'sunken_railyard' && hasRailyard) {
                this.transitionToZone('sunken_railyard', 35, 16);
                return;
            }
            if (requestedZoneId === 'overgrown_avenue' && hasAvenue) {
                this.transitionToZone('overgrown_avenue', 16, 9);
                return;
            }

            if (
                this.currentZone.id === 'overgrown_avenue' ||
                this.currentZone.id === 'subway_sump' ||
                this.currentZone.id === 'platform_zero_vault' ||
                this.currentZone.id === 'sunken_railyard'
            ) {
                this.transitionToZone('hollow_haven', 15, 13);
            } else if (hasRailyard) {
                this.transitionToZone('sunken_railyard', 35, 16);
            } else {
                this.transitionToZone('overgrown_avenue', 16, 9);
            }
        });
        this.bindGameEvent(Events.V3_HUD_SELECT_ARROW, (idx: 0 | 1 | 2) => {
            this.hudRequestedArrowIndex = idx;
        });
        this.bindGameEvent(Events.V3_HUD_TRIGGER_HEAL, () => {
            this.hudRequestedHeal = true;
        });
        this.bindGameEvent(Events.V3_HUD_TRIGGER_DASH, () => {
            this.hudRequestedDash = true;
        });
        this.bindGameEvent(Events.V3_RETURN_TITLE, () => {
            this.persistSave();
            this.scene.stop('V3HudScene');
            this.scene.start('TitleScene');
        });

        this.events.on('shutdown', () => this.cleanup());
        this.events.on('destroy', () => this.cleanup());

        // 8. Ensure V3HudScene is active and broadcast initial snapshot + Zone entry banner
        if (!this.scene.isActive('V3HudScene')) {
            this.scene.launch('V3HudScene');
        }
        this.syncHudImmediate();
        if (this.inputController.isTouchEnabled()) {
            this.game.events.emit(Events.V3_TOUCH_OVERLAY_SYNC, this.inputController.getTouchOverlaySnapshot());
        }
        this.time.delayedCall(250, () => {
            this.game.events.emit(Events.V3_ZONE_BANNER, {
                title: this.currentZone.name,
                subtitle: this.currentZone.subtitle
            });
            const startReg = this.loadedZone.getRegionAt(this.player.x, this.player.y);
            if (startReg) this.visitedRegions.add(startReg);
        });

        this.exposeDebugHookIfEnabled();

        // 9. Safari-safe post-gesture background SFX streaming (non-blocking; AudioSystem uses DSP fallback until decoded!)
        this.startBackgroundSfxLoad();
    }

    private startBackgroundSfxLoad(): void {
        if (!this.load || typeof this.load.start !== 'function') return;
        if (this.registry?.get?.('v3SfxBackgroundLoadStarted')) return;
        this.registry?.set?.('v3SfxBackgroundLoadStarted', true);

        try {
            this.load.maxParallelDownloads = 4;
            if (this.load.xhr) {
                this.load.xhr.timeout = 6000;
            }
            this.load.on('loaderror', (file: { key?: string }) => {
                console.warn('[PlayScene] Non-fatal background SFX load error:', file?.key ?? 'unknown');
            });
            const count = loadSfxManifest(this);
            if (count > 0 && !this.load.isLoading()) {
                this.load.start();
            }
        } catch (err) {
            console.warn('[PlayScene] Background SFX loader skipped:', err);
        }
    }

    public update(time: number, delta: number): void {
        const clampedDelta = Math.min(delta, 50);
        const audio = AudioSystem.getInstance(this);
        audio.update(time, clampedDelta);

        if (this.isDialogueOpen || this.isStationOpen || this.isTransitioningZone) {
            this.inputController.flushActionLatches();
            this.aimGuideGraphics?.clear();
            this.hoverHighlightGraphics?.clear();
            this.player.setVelocity(0, 0);
            for (const e of this.enemies) {
                if (e.isAlive()) e.setVelocity(0, 0);
            }
            return;
        }

        const input = this.inputController.poll({ x: this.player.x, y: this.player.y });

        if (input.pausePressed && time >= this.dialogueCloseGuardUntilMs && time >= this.pauseToggleGuardUntilMs) {
            this.inputController.flushActionLatches();
            this.pauseToggleGuardUntilMs = time + 180;
            this.setPausedState(!this.isPaused);
            this.game.events.emit(Events.V3_PAUSE_TOGGLED, this.isPaused);
            return;
        }

        if (this.isPaused) {
            this.player.setVelocity(0, 0);
            for (const e of this.enemies) {
                if (e.isAlive()) e.setVelocity(0, 0);
            }
            return;
        }

        this.saveData.playTimeMs += clampedDelta;

        // 1. Interactable Hover Highlight, Direct Click/Tap-to-Use & Auto-Walk
        this.nearestInteractable = this.findNearestInteractable();
        this.updateInteractableHover(input.hoverScreenPos, time);
        this.updateDiegeticInteractPrompt();

        // Cancel click-to-walk immediately if player gives manual movement, dash, or bow drag
        if (Math.hypot(input.moveX, input.moveY) > 0.1 || input.bowHeld || input.dashPressed) {
            this.pendingAutoWalkTarget = null;
        }

        // Direct Click/Tap-to-Use on world interactables!
        if (input.worldClickScreenPos && time >= this.dialogueCloseGuardUntilMs) {
            this.handleWorldClickToUse(input.worldClickScreenPos, time);
        }

        // Keyboard E shortcut (still works cleanly for desktop keyboard players!)
        if (input.interactPressed && time >= this.dialogueCloseGuardUntilMs) {
            if (this.nearestInteractable) {
                this.pendingAutoWalkTarget = null;
                this.triggerInteractable(this.nearestInteractable);
            }
        }

        // Smooth click-to-walk toward a distant clicked interactable (with generous 64px arrival & 3.5s safety timeout)
        let moveX = input.moveX;
        let moveY = input.moveY;
        if (this.pendingAutoWalkTarget) {
            const dx = this.pendingAutoWalkTarget.x - this.player.x;
            const dy = this.pendingAutoWalkTarget.y - this.player.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= GameConfig.v3.interact.autoWalkArriveRadiusPx) {
                const target = this.pendingAutoWalkTarget;
                this.pendingAutoWalkTarget = null;
                this.triggerInteractable(target);
            } else if (time - this.pendingAutoWalkStartedAtMs >= GameConfig.v3.interact.autoWalkTimeoutMs) {
                this.pendingAutoWalkTarget = null;
            } else {
                moveX = dx / dist;
                moveY = dy / dist;
            }
        }

        const selectArrowIndex = this.hudRequestedArrowIndex ?? input.selectArrowIndex;
        const healPressed = input.healPressed || this.hudRequestedHeal;
        const dashPressed = input.dashPressed || this.hudRequestedDash;
        this.hudRequestedArrowIndex = null;
        this.hudRequestedHeal = false;
        this.hudRequestedDash = false;

        // 2. Step Player FSM & Slingshot Bow-First Combat + Independent Dodge-Roll
        const stepOut = this.player.stepPlayer({
            moveX,
            moveY,
            aimX: input.aimX,
            aimY: input.aimY,
            bowHeld: input.bowHeld,
            bowReleased: input.bowReleased,
            bowCancelled: input.bowCancelled,
            bowPull01: input.bowPull01,
            cycleArrowDelta: input.cycleArrowDelta,
            selectArrowIndex,
            dashPressed,
            rollDirX: input.rollDir?.x,
            rollDirY: input.rollDir?.y,
            healPressed,
            sparkyPressed: false,
            deltaMs: clampedDelta,
            nowMs: time
        });

        this.renderSlingshotAimGuide(stepOut, input.dragState, time);

        if (stepOut.switchedArrow) {
            AudioSystem.playFromScene(this, 'sfx_ui_move', { rate: 1.25 });
            this.syncHudImmediate();
        }
        if (stepOut.startedDash) {
            AudioSystem.playFromScene(this, 'sfx_dodge');
            if (this.derivedStats?.hasStaticDash) {
                this.triggerStaticDashBurst(time);
            }
        }
        if (this.wasPlayerRolling && stepOut.state !== 'dash' && this.derivedStats?.hasStaticDash) {
            this.triggerStaticDashBurst(time);
        }
        this.wasPlayerRolling = stepOut.state === 'dash';

        if (stepOut.startedBowDraw) {
            AudioSystem.playFromScene(this, 'sfx_draw', { volume: 0.55 });
        }
        if (stepOut.emittedArrow) {
            this.spawnArrow(stepOut.emittedArrow);
        }
        if (stepOut.completedHeal) {
            AudioSystem.playFromScene(this, 'sfx_repair');
            this.spawnFloatingNumber(this.player.x, this.player.y - 24, `+${GameConfig.v3.healSpool.healAmount}`, '#9ef0e6');
            spawnBurstParticles(this, this.player.x, this.player.y - 8, 'particle_thread', 7, { tint: 0xc83748 });
            if (this.derivedStats?.hasConductorResonator) {
                this.triggerResonatorWardPulse();
            }
        }

        // 2b. Cold-Open Auto-Awaken Sparky when walking within 56px of Dormant Cradle!
        if (this.currentZone?.sparkyStartsDormant && !this.saveData.flags.sparky_awakened) {
            for (const inter of this.loadedZone.interactables) {
                if (inter.def.kind === 'sparky_cradle' && !inter.used) {
                    if (Math.hypot(inter.x - this.player.x, inter.y - this.player.y) <= GameConfig.v3.interact.radiusPx) {
                        this.awakenSparky(inter);
                    }
                }
            }
        }

        // 3. Update Enemies with Steering & Attack Token Director
        const aliveEnemies = this.enemies.filter((e) => e.isAlive());
        const activeIds = new Set(aliveEnemies.map((e) => e.enemyId));
        this.director.pruneInactive(activeIds);

        const neighbors: NeighborPos[] = aliveEnemies.map((e) => ({ id: e.enemyId, x: e.x, y: e.y }));
        const flankingIds = aliveEnemies.filter((e) => e.isRepositioning()).map((e) => e.enemyId);

        for (const enemy of aliveEnemies) {
            const rallied = isRalliedBySignalAlpha(enemy, aliveEnemies);
            enemy.updateAI({
                playerX: this.player.x,
                playerY: this.player.y,
                playerDead: this.player.fsm.state === 'dead',
                collisionGrid: this.loadedZone.collisionGrid,
                neighbors,
                flankingIds,
                director: this.director,
                nowMs: time,
                deltaMs: clampedDelta,
                pursuitSpeedMul: rallied ? GameConfig.v3.enemies.signalAlpha.auraSpeedMul : 1,
                zoneBoundsPx: { width: this.loadedZone.widthPx, height: this.loadedZone.heightPx },
                onMeleeHitPlayer: (attacker, dmg) => this.damagePlayer(dmg, attacker.x, attacker.y, time),
                onLobSporeMortar: (attacker, tx, ty, dmg) =>
                    this.spawnSporeMortar(attacker.x, attacker.y - 10, tx, ty, dmg, attacker.archetype === 'sunken_conductor'),
                onBruteSlam: (attacker, cx, cy, radius, dmg) => this.resolveBruteSlam(attacker, cx, cy, radius, dmg, time),
                onConductorShockwave: (attacker, cx, cy, radius, dmg, isPhase2) =>
                    this.resolveConductorShockwave(attacker, cx, cy, radius, dmg, isPhase2, time)
            });
        }

        // 3b. Automatic Sparky Tactical Stun & Auto-Loot Swoop + Reactive Combat Audio Intensity!
        this.updateAutonomousSparky(aliveEnemies, time);
        this.updateReactiveAudioIntensity(aliveEnemies, clampedDelta, audio);

        // 4. Step Projectiles, Spore Mortars, Hazards, Pickups & Wind-Synchronized Courtyard
        this.updateArrows(clampedDelta);
        this.updateSporeMortars(clampedDelta, time);
        this.updateHazards(clampedDelta, time);
        this.updatePickups(clampedDelta);
        this.updateSwayingGrass(time, clampedDelta);
        this.updateLanternWindFlicker(time);
        this.updateHeartStoneMotes(clampedDelta);
        this.updateAmbientMotes(time, clampedDelta);

        // 5. Update Camera Rig (velocity + aim look-ahead, draw focus zoom, clamped to zone bounds)
        this.cameraRig.update(
            this.player.x,
            this.player.y - 8,
            input.aimX,
            input.aimY,
            input.hasAimInput,
            clampedDelta,
            stepOut.velocityX,
            stepOut.velocityY,
            stepOut.bowCharge01
        );

        // 6. Region Discovery Check
        const currentRegion = this.loadedZone.getRegionAt(this.player.x, this.player.y);
        if (currentRegion && !this.visitedRegions.has(currentRegion)) {
            this.visitedRegions.add(currentRegion);
            this.game.events.emit(Events.V3_ZONE_BANNER, {
                title: currentRegion,
                subtitle: this.currentZone.name
            });
        }

        // 7. Throttled HUD & Touch Sync (20 Hz is plenty smooth & GC-friendly)
        this.hudSyncAccumMs += clampedDelta;
        if (this.hudSyncAccumMs >= 50) {
            this.hudSyncAccumMs = 0;
            this.syncHudImmediate();
            if (this.inputController.isTouchEnabled()) {
                this.game.events.emit(Events.V3_TOUCH_OVERLAY_SYNC, this.inputController.getTouchOverlaySnapshot());
            }
        }
    }

    // ─── Bow-First Combat Resolution ──────────────────────────────────────

    private spawnArrow(shot: EmittedBowShot): void {
        const key = (shot.charged || shot.arrowType === 'white_root') && this.textures?.exists?.('white_root_arrow')
            ? 'white_root_arrow'
            : this.textures?.exists?.('damage_arrow')
                ? 'damage_arrow'
                : 'particle_thread';

        const startX = this.player.x + shot.dirX * 14;
        const startY = this.player.y - 8 + shot.dirY * 14;
        const sprite = this.add.image(startX, startY, key);
        sprite.setRotation(Math.atan2(shot.dirY, shot.dirX));
        sprite.setDepth(1200);

        if (shot.arrowType === 'shock_bolt') {
            sprite.setScale(shot.charged ? 1.25 : 1.08);
            sprite.setTint(0xffd166);
        } else if (shot.arrowType === 'vine_barb') {
            sprite.setScale(shot.charged ? 1.22 : 1.08);
            sprite.setTint(0x5fe39b);
        } else if (shot.charged) {
            sprite.setScale(1.3);
            sprite.setTint(0x9ef0e6);
        }

        this.arrows.push({
            sprite,
            arrowType: shot.arrowType,
            x: startX,
            y: startY,
            vx: shot.dirX * shot.speed,
            vy: shot.dirY * shot.speed,
            damage: shot.damage,
            postureDamage: shot.postureDamage,
            knockback: shot.knockback,
            charged: shot.charged,
            pierceRemaining: shot.pierceCount,
            hitIds: new Set(),
            lifeMs: GameConfig.v3.bow.projectileLifetimeMs,
            trailAccumMs: 0
        });

        // Split-Shaft Loom Relic: full-draw release weaves 2 flanking micro-needle shafts (45% dmg, ±10° spread)!
        if (shot.charged && this.derivedStats?.hasSplitShaft) {
            const baseAngle = Math.atan2(shot.dirY, shot.dirX);
            const spreadRad = Phaser.Math.DegToRad(GameConfig.v3.relics.splitShaftSpreadDeg);
            const subDamage = Math.max(4, Math.round(shot.damage * GameConfig.v3.relics.splitShaftDamageMul));
            for (const sign of [-1, 1]) {
                const ang = baseAngle + sign * spreadRad;
                const dx = Math.cos(ang);
                const dy = Math.sin(ang);
                const subSprite = this.add.image(startX, startY, key)
                    .setRotation(ang)
                    .setScale(0.75)
                    .setTint(0x5fe39b)
                    .setDepth(1200);
                this.arrows.push({
                    sprite: subSprite,
                    arrowType: 'white_root',
                    x: startX,
                    y: startY,
                    vx: dx * shot.speed * 0.94,
                    vy: dy * shot.speed * 0.94,
                    damage: subDamage,
                    postureDamage: Math.round(shot.postureDamage * 0.35),
                    knockback: Math.round(shot.knockback * 0.5),
                    charged: false,
                    pierceRemaining: 0,
                    hitIds: new Set(),
                    lifeMs: Math.round(GameConfig.v3.bow.projectileLifetimeMs * 0.72),
                    trailAccumMs: 0
                });
            }
        }

        // Directional camera micro-kick on arrow release!
        this.cameraRig.applyRecoilKick(
            shot.dirX,
            shot.dirY,
            shot.charged ? GameConfig.v3.cameraRecoilPx : GameConfig.v3.cameraRecoilPx * 0.55
        );

        if (shot.fellBackToWhiteRoot) {
            AudioSystem.playFromScene(this, 'sfx_ui_back', { volume: 0.28, rate: 1.2 });
        }
        AudioSystem.playFromScene(this, shot.charged ? 'sfx_release_full' : 'sfx_release');
        if (shot.charged) {
            triggerCameraShake(this, GameConfig.juice.fullDrawShakeMs, GameConfig.juice.fullDrawShakeIntensity);
        }
    }

    private updateArrows(deltaMs: number): void {
        const dt = deltaMs / 1000;
        for (let i = this.arrows.length - 1; i >= 0; i--) {
            const a = this.arrows[i];
            a.lifeMs -= deltaMs;
            a.x += a.vx * dt;
            a.y += a.vy * dt;
            a.sprite.setPosition(a.x, a.y);

            // Subtle trailing glow spark on full-draw or elemental arrows
            if (a.charged || a.arrowType !== 'white_root') {
                a.trailAccumMs += deltaMs;
                if (a.trailAccumMs >= 38) {
                    a.trailAccumMs = 0;
                    const trailTint = a.arrowType === 'shock_bolt'
                        ? 0xffd166
                        : a.arrowType === 'vine_barb'
                            ? 0x5fe39b
                            : 0x9ef0e6;
                    spawnBurstParticles(this, a.x, a.y, 'particle_thread', 1, {
                        minSpeed: 5,
                        maxSpeed: 18,
                        lifespanMs: 140,
                        startScale: 0.55,
                        tint: trailTint,
                        depth: 1180
                    });
                }
            }

            if (a.lifeMs <= 0 || isSolidAtWorld(this.loadedZone.collisionGrid, a.x, a.y)) {
                const wallTint = a.arrowType === 'shock_bolt' ? 0xffd166 : a.arrowType === 'vine_barb' ? 0x5fe39b : a.charged ? 0x9ef0e6 : 0xf2d9a2;
                this.spawnImpactVfx(a.x, a.y, wallTint);
                a.sprite.destroy();
                this.arrows.splice(i, 1);
                continue;
            }

            // Check destructibles (smashing crates/canisters/cysts restores +15 Thread Energy!)
            let consumed = false;
            for (const d of this.loadedZone.destructibles) {
                if (d.broken) continue;
                if (Math.hypot(a.x - d.x, a.y - d.y) <= 18) {
                    this.breakDestructible(d);
                    if (!a.charged) {
                        consumed = true;
                        break;
                    }
                }
            }

            // Check Old Engineer Capacitor Switches (arrows energize dormant switches!)
            if (!consumed) {
                for (const inter of this.loadedZone.interactables) {
                    if (inter.used || inter.def.kind !== 'capacitor_switch') continue;
                    if (Math.hypot(a.x - inter.x, a.y - inter.y) <= 22) {
                        this.spawnImpactVfx(inter.x, inter.y - 4, 0x9ef0e6);
                        this.activateCapacitorSwitch(inter);
                        consumed = true;
                        break;
                    }
                }
            }

            // Check enemies
            if (!consumed) {
                for (const enemy of this.enemies) {
                    if (!enemy.isAlive() || a.hitIds.has(enemy.enemyId)) continue;
                    const hitR = enemy.archetype === 'sunken_conductor'
                        ? 28
                        : enemy.archetype === 'ash_brute' || enemy.archetype === 'signal_alpha'
                            ? 22
                            : 16;
                    if (Math.hypot(a.x - enemy.x, a.y - (enemy.y - 6)) <= hitR) {
                        a.hitIds.add(enemy.enemyId);
                        const isEliteOrBoss =
                            enemy.archetype === 'ash_brute' ||
                            enemy.archetype === 'signal_alpha' ||
                            enemy.archetype === 'sunken_conductor';
                        const postureMul = isEliteOrBoss ? (this.derivedStats?.elitePostureDamageMul ?? 1) : 1;
                        const res = enemy.takeHit({
                            damage: a.damage,
                            postureDamage: Math.round(a.postureDamage * postureMul),
                            knockbackSpeed: a.knockback,
                            fromX: a.x - a.vx * 0.05,
                            fromY: a.y - a.vy * 0.05,
                            director: this.director
                        });
                        this.onEnemyDamagedVisuals(enemy, res.appliedDamage, res.staggered, res.died, a.charged || a.arrowType !== 'white_root');

                        // ── Arrow Type Special Effects ──
                        if (a.arrowType === 'white_root' && a.charged) {
                            const wr = GameConfig.v3.bow.whiteRoot;
                            let energyGain = wr.fullHitEnergyGain;
                            if (this.derivedStats?.hasThreadSiphon) {
                                energyGain += wr.relicBonusEnergy;
                                const healed = this.player.fsm.heal(wr.relicHealHp);
                                if (healed > 0) {
                                    this.spawnFloatingNumber(this.player.x, this.player.y - 26, `+${healed}`, '#9ef0e6');
                                }
                            }
                            this.player.fsm.gainThreadEnergy(energyGain);
                            triggerHitStop(this, GameConfig.juice.hitStopWhiteRootMs);
                            AudioSystem.playFromScene(this, 'sfx_hit_tagged');
                        } else if (a.arrowType === 'shock_bolt') {
                            this.resolveShockBoltImpact(enemy, res.died);
                        } else if (a.arrowType === 'vine_barb') {
                            this.resolveVineBarbImpact(enemy, res.died);
                        } else {
                            AudioSystem.playFromScene(this, 'sfx_hit');
                        }

                        if (a.pierceRemaining > 0) {
                            a.pierceRemaining--;
                        } else {
                            consumed = true;
                            break;
                        }
                    }
                }
            }

            if (consumed) {
                a.sprite.destroy();
                this.arrows.splice(i, 1);
            }
        }
    }

    private resolveShockBoltImpact(primaryTarget: EnemyV3, primaryDied: boolean): void {
        const cfg = GameConfig.v3.bow.shockBolt;
        AudioSystem.playFromScene(this, 'sfx_sparky_zap', { x: primaryTarget.x, y: primaryTarget.y });
        triggerHitStop(this, GameConfig.juice.hitStopWhiteRootMs);
        spawnBurstParticles(this, primaryTarget.x, primaryTarget.y - 8, 'particle_thread', 7, { tint: 0xffd166 });

        if (!primaryDied) {
            primaryTarget.applyStunOrStagger(cfg.stunMs, this.director);
        }

        // Chain jagged teal-gold lightning arcs to nearby enemies (augmented by Conduit Arc Coil relic!)
        const chainRadius = this.derivedStats?.shockBoltChainRadiusPx ?? cfg.chainRadiusPx;
        const chainTargets = this.derivedStats?.shockBoltChainTargets ?? cfg.chainMaxTargets;
        const chainDamage = this.derivedStats?.shockBoltChainDamage ?? cfg.chainDamage;
        const candidates = this.enemies
            .filter((e) => e.isAlive() && e.enemyId !== primaryTarget.enemyId)
            .map((e) => ({ enemy: e, dist: Math.hypot(e.x - primaryTarget.x, e.y - primaryTarget.y) }))
            .filter((c) => c.dist <= chainRadius)
            .sort((a, b) => a.dist - b.dist)
            .slice(0, chainTargets);

        for (const { enemy: chained } of candidates) {
            this.drawLightningArc(primaryTarget.x, primaryTarget.y - 10, chained.x, chained.y - 10);
            const cRes = chained.takeHit({
                damage: chainDamage,
                postureDamage: 18,
                knockbackSpeed: 80,
                fromX: primaryTarget.x,
                fromY: primaryTarget.y,
                director: this.director
            });
            if (!cRes.died) {
                chained.applyStunOrStagger(Math.round(cfg.stunMs * 0.65), this.director);
            }
            this.onEnemyDamagedVisuals(chained, cRes.appliedDamage, false, cRes.died, true);
        }
    }

    private drawLightningArc(x1: number, y1: number, x2: number, y2: number): void {
        const g = this.add.graphics().setDepth(1360);
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;

        // Crisp 3-segment jagged lightning bolt (outer teal glow + bright gold-white core)
        const p1x = x1 + dx * 0.33 + nx * (Math.random() > 0.5 ? 11 : -11);
        const p1y = y1 + dy * 0.33 + ny * (Math.random() > 0.5 ? 11 : -11);
        const p2x = x1 + dx * 0.67 + nx * (Math.random() > 0.5 ? -10 : 10);
        const p2y = y1 + dy * 0.67 + ny * (Math.random() > 0.5 ? -10 : 10);

        g.lineStyle(4, 0x9ef0e6, 0.72);
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(p1x, p1y);
        g.lineTo(p2x, p2y);
        g.lineTo(x2, y2);
        g.strokePath();

        g.lineStyle(1.8, 0xfff5c2, 1);
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(p1x, p1y);
        g.lineTo(p2x, p2y);
        g.lineTo(x2, y2);
        g.strokePath();

        this.tweens.add({
            targets: g,
            alpha: 0,
            duration: 210,
            ease: 'Quad.easeOut',
            onComplete: () => g.destroy()
        });
    }

    private resolveVineBarbImpact(target: EnemyV3, died: boolean): void {
        const cfg = GameConfig.v3.bow.vineBarb;
        AudioSystem.playFromScene(this, 'sfx_trap_vine', { x: target.x, y: target.y });
        spawnBurstParticles(this, target.x, target.y - 4, 'particle_thread', 7, { tint: 0x5fe39b });
        if (!died) {
            const rootMs = Math.round(cfg.rootMs * (this.derivedStats?.vineRootDurationMul ?? 1));
            target.applyVineRootAndMark(rootMs, cfg.markDurationMs);
            this.spawnFloatingNumber(target.x - 14, target.y - 34, 'ROOTED!', '#5fe39b');
        }
    }

    private resolveSparkyArcPulse(originX?: number, originY?: number): void {
        const sx = originX ?? this.player.sparkySprite.x;
        const sy = originY ?? this.player.sparkySprite.y;
        const radius = this.derivedStats?.sparkyRadiusPx ?? GameConfig.v3.sparky.arcPulseRadiusPx;
        AudioSystem.playFromScene(this, 'sfx_sparky_zap');
        triggerCameraShake(this, 75, 0.003);

        let stunnedCount = 0;
        for (const enemy of this.enemies) {
            if (!enemy.isAlive()) continue;
            if (Math.hypot(enemy.x - sx, enemy.y - sy) <= radius) {
                stunnedCount++;
                const res = enemy.takeHit({
                    damage: GameConfig.v3.sparky.arcPulseDamage,
                    postureDamage: 20,
                    knockbackSpeed: 90,
                    fromX: sx,
                    fromY: sy,
                    director: this.director
                });
                if (!res.died) {
                    enemy.applyStunOrStagger(GameConfig.v3.sparky.arcPulseStunMs, this.director);
                }
                this.onEnemyDamagedVisuals(enemy, res.appliedDamage, true, res.died, true);
            }
        }

        if (stunnedCount > 0) {
            AudioSystem.playFromScene(this, 'sfx_panic_stun');
        }
    }

    private spawnSporeMortar(
        startX: number,
        startY: number,
        targetX: number,
        targetY: number,
        damage: number,
        showLandingRing: boolean = false
    ): void {
        const shadow = this.add.circle(startX, startY, 6, 0x0b0a10, 0.45).setDepth(9);
        const sprite = this.add.circle(startX, startY, 6, 0xc084fc, 0.95).setStrokeStyle(2, 0xffe169, 1).setDepth(1250);
        const ring = showLandingRing
            ? this.add.circle(targetX, targetY, GameConfig.v3.enemies.sporeLobber.splashRadiusPx, 0x9d4edd, 0.16)
                .setStrokeStyle(2, 0xc084fc, 0.9)
                .setDepth(8)
            : undefined;

        this.mortars.push({
            sprite,
            shadow,
            ring,
            startX,
            startY,
            targetX,
            targetY,
            elapsedMs: 0,
            flightMs: GameConfig.v3.enemies.sporeLobber.projectileFlightMs,
            damage
        });
        AudioSystem.playFromScene(this, 'sfx_release', { x: startX, y: startY, rate: 0.72 });
    }

    private updateSporeMortars(deltaMs: number, nowMs: number): void {
        const splashR = GameConfig.v3.enemies.sporeLobber.splashRadiusPx;
        for (let i = this.mortars.length - 1; i >= 0; i--) {
            const m = this.mortars[i];
            m.elapsedMs += deltaMs;
            const t = Math.min(1, m.elapsedMs / m.flightMs);
            const gx = Phaser.Math.Linear(m.startX, m.targetX, t);
            const gy = Phaser.Math.Linear(m.startY, m.targetY, t);
            const arcHeight = Math.sin(t * Math.PI) * 52;

            m.shadow.setPosition(gx, gy);
            m.sprite.setPosition(gx, gy - arcHeight);

            if (t >= 1) {
                m.sprite.destroy();
                m.shadow.destroy();
                m.ring?.destroy();
                this.mortars.splice(i, 1);

                AudioSystem.playFromScene(this, 'sfx_trap_vine', { x: m.targetX, y: m.targetY, rate: 0.8 });
                spawnBurstParticles(this, m.targetX, m.targetY, 'particle_blight', 8, { tint: 0xc084fc });

                if (Math.hypot(this.player.x - m.targetX, this.player.y - m.targetY) <= splashR) {
                    this.damagePlayer(m.damage, m.targetX, m.targetY, nowMs);
                }

                // Brief glowing spore puddle hazard (1200ms)
                const pool = this.add.circle(m.targetX, m.targetY, splashR * 0.75, 0x8b3fa8, 0.34)
                    .setStrokeStyle(1.5, 0xc084fc, 0.7)
                    .setDepth(8);
                this.hazards.push({
                    graphic: pool,
                    x: m.targetX,
                    y: m.targetY,
                    radiusPx: splashR * 0.75,
                    remainingMs: GameConfig.v3.enemies.sporeLobber.hazardDurationMs,
                    damage: Math.round(m.damage * 0.65),
                    damagedPlayer: false
                });
            }
        }
    }

    private updateHazards(deltaMs: number, nowMs: number): void {
        for (let i = this.hazards.length - 1; i >= 0; i--) {
            const h = this.hazards[i];
            h.remainingMs -= deltaMs;
            h.graphic.setAlpha(Math.max(0, (h.remainingMs / GameConfig.v3.enemies.sporeLobber.hazardDurationMs) * 0.55));

            if (!h.damagedPlayer && Math.hypot(this.player.x - h.x, this.player.y - h.y) <= h.radiusPx) {
                const res = this.damagePlayer(h.damage, h.x, h.y, nowMs);
                if (res.applied) {
                    h.damagedPlayer = true;
                }
            }

            if (h.remainingMs <= 0) {
                h.graphic.destroy();
                this.hazards.splice(i, 1);
            }
        }
    }

    private resolveBruteSlam(
        _attacker: EnemyV3,
        cx: number,
        cy: number,
        radiusPx: number,
        damage: number,
        nowMs: number
    ): void {
        AudioSystem.playFromScene(this, 'sfx_boss_slam', { x: cx, y: cy });
        triggerCameraShake(this, 160, 0.0075);
        spawnBurstParticles(this, cx, cy, 'particle_ash', 8, { maxSpeed: 135 });

        const shock = this.add.circle(cx, cy, 14, 0xff7b54, 0.22).setStrokeStyle(3, 0xffd166, 0.95).setDepth(12);
        this.tweens.add({
            targets: shock,
            radius: radiusPx,
            alpha: 0,
            duration: 260,
            ease: 'Quad.easeOut',
            onComplete: () => shock.destroy()
        });

        if (Math.hypot(this.player.x - cx, this.player.y - cy) <= radiusPx) {
            this.damagePlayer(damage, cx, cy, nowMs);
        }
    }

    private resolveConductorShockwave(
        _attacker: EnemyV3,
        cx: number,
        cy: number,
        radiusPx: number,
        damage: number,
        isPhase2: boolean,
        nowMs: number
    ): void {
        AudioSystem.playFromScene(this, 'sfx_conductor_shockwave', { x: cx, y: cy });
        triggerCameraShake(this, isPhase2 ? 220 : 180, isPhase2 ? 0.009 : 0.0075);
        spawnBurstParticles(this, cx, cy, 'particle_blight', isPhase2 ? 14 : 10, { maxSpeed: 165, tint: 0xc084fc });

        const shock = this.add.circle(cx, cy, 18, isPhase2 ? 0xc084fc : 0x9ef0e6, 0.24)
            .setStrokeStyle(3, 0x9ef0e6, 0.95)
            .setDepth(12);
        this.tweens.add({
            targets: shock,
            radius: radiusPx,
            alpha: 0,
            duration: 300,
            ease: 'Quad.easeOut',
            onComplete: () => shock.destroy()
        });

        if (Math.hypot(this.player.x - cx, this.player.y - cy) <= radiusPx) {
            this.damagePlayer(damage, cx, cy, nowMs);
        }
    }

    private damagePlayer(amount: number, fromX: number, fromY: number, nowMs: number): { applied: boolean; died: boolean } {
        const res = this.player.applyIncomingDamage(amount, fromX, fromY, nowMs);
        if (res.perfectDash) {
            AudioSystem.playFromScene(this, 'sfx_tag', { rate: 1.2 });
            const bonusE = GameConfig.v3.player.perfectDashEnergyBonus + (this.derivedStats?.perfectRollBonusEnergy ?? 0);
            this.spawnFloatingNumber(
                this.player.x,
                this.player.y - 34,
                `PERFECT ROLL! +${bonusE}E`,
                '#9ef0e6'
            );
            this.syncHudImmediate();
            return { applied: false, died: false };
        }
        if (!res.applied) return { applied: false, died: false };

        if (res.autoMended) {
            AudioSystem.playFromScene(this, 'sfx_repair');
            AudioSystem.playFromScene(this, 'sfx_pickup_pure');
            triggerCameraShake(this, 130, 0.0055);
            spawnBurstParticles(this, this.player.x, this.player.y - 8, 'particle_thread', 8, { tint: 0xc83748 });
            this.spawnFloatingNumber(this.player.x, this.player.y - 34, `AUTO-MEND! +${GameConfig.v3.healSpool.healAmount} HP`, '#f2d9a2');
            this.game.events.emit(Events.V3_TOAST, 'Scarf Auto-Mended! Mending Spool woven automatically.');
            this.syncHudImmediate();
            return { applied: true, died: false };
        }

        triggerHitStop(this, GameConfig.juice.hitStopPlayerHurtMs);
        triggerCameraShake(this, 120, 0.006);
        this.spawnFloatingNumber(this.player.x, this.player.y - 24, `-${res.damage}`, '#ff6b6b');
        AudioSystem.playFromScene(this, res.died ? 'sfx_death' : 'sfx_hurt');

        if (res.died && !this.respawnScheduled) {
            this.respawnScheduled = true;
            this.cameras.main.flash(280, 140, 24, 38);
            this.game.events.emit(Events.V3_TOAST, 'THE SCARF UNRAVELS... Returning to Hollow Haven');
            this.time.delayedCall(GameConfig.v3.player.respawnDelayMs, () => {
                this.respawnScheduled = false;
                const spawn = tileToWorldCenter(
                    this.currentZone.spawnTile.col,
                    this.currentZone.spawnTile.row,
                    this.currentZone.tileSize
                );
                this.player.respawnAt(spawn.x, spawn.y);
                this.cameraRig.snapTo(spawn.x, spawn.y);
                this.spawnAllZoneEnemies();
                this.syncHudImmediate();
                AudioSystem.playFromScene(this, 'sfx_repair');
            });
        }

        return { applied: true, died: res.died };
    }

    private onEnemyDamagedVisuals(
        enemy: EnemyV3,
        damage: number,
        staggered: boolean,
        died: boolean,
        heavy: boolean
    ): void {
        // Log enemy archetype into Archivist-Unit 04 Bestiary on first encounter!
        if (!this.saveData.discoveredEnemies.includes(enemy.archetype)) {
            this.saveData.discoveredEnemies.push(enemy.archetype);
        }

        this.spawnImpactVfx(enemy.x, enemy.y - 8, heavy ? 0x9ef0e6 : 0xfff4d6);
        this.spawnFloatingNumber(
            enemy.x + 16,
            enemy.y - 22,
            staggered ? `${damage}!` : String(damage),
            staggered ? '#9ef0e6' : heavy ? '#f2d9a2' : '#ffffff'
        );

        if (staggered && !died) {
            this.spawnFloatingNumber(
                enemy.x - 16,
                enemy.y - (enemy.archetype === 'sunken_conductor' ? 74 : 62),
                enemy.archetype === 'sunken_conductor' ? 'CORE EXPOSED!' : 'BREAK!',
                '#9ef0e6'
            );
            AudioSystem.playFromScene(
                this,
                enemy.archetype === 'sunken_conductor' ? 'sfx_conductor_stagger' : 'sfx_vessel_break',
                { x: enemy.x, y: enemy.y, rate: enemy.archetype === 'sunken_conductor' ? 1 : 1.25 }
            );
        }

        if (enemy.archetype === 'sunken_conductor' && !died) {
            this.syncBossHud();
        }

        if (died) {
            if (enemy.archetype === 'sunken_conductor') {
                this.handleSunkenConductorDefeated(enemy);
                return;
            }
            AudioSystem.playFromScene(this, 'sfx_enemy_die', { x: enemy.x, y: enemy.y });
            spawnBurstParticles(this, enemy.x, enemy.y - 6, 'particle_blight', 8);
            this.spawnPickup('threads', enemy.threadsDrop, enemy.x, enemy.y);
            if (enemy.archetype === 'ash_brute') {
                this.spawnPickup('health', GameConfig.v3.pickups.healthMoteAmount * 2, enemy.x + 10, enemy.y - 6);
                this.game.events.emit(Events.V3_TOAST, 'Ash-Brute Shattered!');
            } else if (enemy.archetype === 'signal_alpha') {
                this.spawnPickup('health', GameConfig.v3.pickups.healthMoteAmount * 2, enemy.x + 10, enemy.y - 6);
                this.game.events.emit(Events.V3_TOAST, 'Signal-Alpha Silenced!');
            }
            // Sparky happy celebratory spin-hop when an encounter clears!
            const remainingInEncounter = this.enemies.filter((e) => e.isAlive() && e.encounterId === enemy.encounterId);
            if (remainingInEncounter.length === 0) {
                if (this.player.isSparkyAwakened()) {
                    this.player.celebrateSparky();
                }
                if (!this.saveData.defeatedEncounters.includes(enemy.encounterId)) {
                    this.saveData.defeatedEncounters.push(enemy.encounterId);
                }
                // Clearing the Overgrown Plaza skirmish unlocks the Split-Shaft Loom Relic!
                if (enemy.encounterId === 'plaza_skirmish' && !this.saveData.relics.includes('split_shaft')) {
                    this.grantRelic('split_shaft', 'Overgrown Plaza Cleared! RELIC: Split-Shaft Loom');
                }
            }
        }
    }

    private handleSunkenConductorDefeated(boss: EnemyV3): void {
        AudioSystem.playFromScene(this, 'sfx_artery_severed', { x: boss.x, y: boss.y });
        triggerHitStop(this, 85);
        triggerCameraShake(this, 260, 0.009);
        spawnBurstParticles(this, boss.x, boss.y - 10, 'particle_thread', 16, { tint: 0x9ef0e6, maxSpeed: 175 });
        spawnBurstParticles(this, boss.x, boss.y - 10, 'particle_blight', 14, { tint: 0xc084fc, maxSpeed: 145 });

        this.saveData.flags['boss_sunken_conductor_defeated'] = true;
        this.saveData.flags['artery_1_severed'] = true;
        if (!this.saveData.defeatedEncounters.includes(boss.encounterId)) {
            this.saveData.defeatedEncounters.push(boss.encounterId);
        }
        this.unlockCodexEntry('artery_1_severed');

        this.saveData.threads += boss.threadsDrop;
        this.spawnFloatingNumber(boss.x, boss.y - 36, `+${boss.threadsDrop} Threads`, '#f2d9a2');

        // Mend Scarf & refill Spools on Boss #1 Victory
        this.player.fsm.restAtShrine();
        if (this.player.isSparkyAwakened()) {
            this.player.celebrateSparky();
        }

        // Brighten Artery Exit Portal back to Blooming Hollow Haven
        const havenPortal = this.loadedZone?.interactables?.find((i) => i.def.id === 'vault_haven_return');
        if (havenPortal?.glow) {
            havenPortal.glow.setFillStyle(0x9ef0e6, 0.28);
            havenPortal.glow.setRadius(44);
        }

        const audio = AudioSystem.getInstance(this);
        audio.setMusicSlot('victory');
        audio.setDeepPulseProximity(0);

        this.game.events.emit(Events.V3_BOSS_DEFEATED, {
            bossId: boss.enemyId,
            archetype: boss.archetype,
            zoneId: this.currentZone?.id ?? 'platform_zero_vault'
        });
        this.game.events.emit(Events.V3_ZONE_BANNER, {
            title: 'ARTERY #1 SEVERED',
            subtitle: 'The Sunken Conductor Silenced — Return Portal Unsealed'
        });

        this.grantRelic('conductor_resonator', "ARTERY #1 SEVERED! +120T & RELIC: Conductor's Brass Resonator");
        this.syncBossHud();
    }

    private breakDestructible(d: LoadedZone['destructibles'][number]): void {
        if (d.broken) return;
        d.broken = true;
        if (
            d.def.kind === 'barricade' ||
            d.def.sheet === 'subway_props' ||
            d.def.sheet === 'avenue_props' ||
            d.def.sheet === 'railyard_props'
        ) {
            d.sprite.setTexture(V3_ASSET_KEYS.PROPS, d.def.brokenFrame);
        } else {
            d.sprite.setFrame(d.def.brokenFrame);
        }
        d.sprite.setDepth(3);
        if (d.colliderBody) {
            this.loadedZone.solidGroup.remove(d.colliderBody, true, true);
            d.colliderBody = undefined;
        }
        if (d.def.setsFlagOnBreak) {
            this.saveData.flags[d.def.setsFlagOnBreak] = true;
            this.persistSave();
            this.syncHudImmediate();
        }

        const isBlightObstacle =
            d.def.kind === 'barricade' ||
            d.def.kind === 'blight_cyst' ||
            d.def.kind === 'blight_drum';
        AudioSystem.playFromScene(
            this,
            d.def.kind === 'canister' ? 'sfx_trap_glass' : isBlightObstacle ? 'sfx_barricade_break' : 'sfx_build',
            { x: d.x, y: d.y }
        );
        spawnBurstParticles(
            this,
            d.x,
            d.y,
            d.def.kind === 'canister' ? 'particle_thread' : isBlightObstacle ? 'particle_blight' : 'particle_dust',
            isBlightObstacle ? 10 : 7,
            { tint: d.def.kind === 'canister' ? 0x9ef0e6 : isBlightObstacle ? 0x9d4edd : 0x8c6340 }
        );
        this.player.fsm.gainThreadEnergy(GameConfig.v3.destructibles.smashEnergyGain);
        this.spawnPickup('threads', d.def.threadsDrop, d.x, d.y);
        if (d.def.dropsHealthMote) {
            this.spawnPickup('health', GameConfig.v3.pickups.healthMoteAmount, d.x + 6, d.y - 4);
        }
    }

    // ─── Pickups, VFX & Ambient Polish ────────────────────────────────────

    private spawnPickup(kind: 'threads' | 'health', amount: number, x: number, y: number): void {
        const color = kind === 'threads' ? 0xf2d9a2 : 0xc83748;
        const stroke = kind === 'threads' ? 0xb6894a : 0x9ef0e6;
        const orb = this.add.circle(x, y, kind === 'threads' ? 4 : 5, color, 0.95)
            .setStrokeStyle(1.5, stroke, 1)
            .setDepth(Math.round(y + 6));
        const ang = Math.random() * Math.PI * 2;
        this.pickups.push({
            kind,
            amount,
            sprite: orb,
            x,
            y,
            vx: Math.cos(ang) * 58,
            vy: Math.sin(ang) * 58
        });
    }

    private updatePickups(deltaMs: number): void {
        const dt = deltaMs / 1000;
        const magR = GameConfig.v3.pickups.magnetRadiusPx;
        const collectR = GameConfig.v3.pickups.collectRadiusPx;

        for (let i = this.pickups.length - 1; i >= 0; i--) {
            const p = this.pickups[i];
            p.vx *= 0.88;
            p.vy *= 0.88;

            const dx = this.player.x - p.x;
            const dy = this.player.y - p.y;
            const dist = Math.hypot(dx, dy);
            const sparkyDist = Math.hypot(this.player.sparkySprite.x - p.x, this.player.sparkySprite.y - p.y);

            if (dist <= magR && dist > 1) {
                const pull = GameConfig.v3.pickups.magnetSpeed * (1 - dist / (magR * 1.3));
                p.vx += (dx / dist) * pull * dt * 6;
                p.vy += (dy / dist) * pull * dt * 6;
            }

            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.sprite.setPosition(p.x, p.y);

            if (dist <= collectR || sparkyDist <= collectR + 4) {
                const popX = sparkyDist < dist ? this.player.sparkySprite.x : this.player.x;
                const popY = sparkyDist < dist ? this.player.sparkySprite.y - 16 : this.player.y - 22;
                if (p.kind === 'threads') {
                    this.saveData.threads += p.amount;
                    this.spawnFloatingNumber(popX, popY, `+${p.amount} Threads`, '#f2d9a2');
                    AudioSystem.playFromScene(this, 'sfx_pickup');
                } else {
                    const healed = this.player.fsm.heal(p.amount);
                    this.spawnFloatingNumber(popX, popY, `+${healed || p.amount} HP`, '#9ef0e6');
                    AudioSystem.playFromScene(this, 'sfx_pickup_pure');
                }
                p.sprite.destroy();
                this.pickups.splice(i, 1);
            }
        }
    }

    private spawnImpactVfx(x: number, y: number, tint: number): void {
        if (!this.textures?.exists?.(V3_ASSET_KEYS.IMPACTS)) return;
        const vfx = this.add.sprite(x, y, V3_ASSET_KEYS.IMPACTS, 0);
        vfx.setTint(tint);
        vfx.setDepth(1350);
        if (this.anims?.exists?.('v3_impacts_play')) {
            vfx.play('v3_impacts_play');
            vfx.once('animationcomplete', () => vfx.destroy());
        } else {
            this.time.delayedCall(120, () => vfx.destroy());
        }
    }

    private spawnFloatingNumber(x: number, y: number, text: string, color: string): void {
        const label = this.add.text(x, y, text, {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '12px',
            color,
            stroke: '#0b0a10',
            strokeThickness: 3
        }).setOrigin(0.5).setDepth(1500);

        this.tweens.add({
            targets: label,
            y: y - 22,
            alpha: 0,
            duration: 580,
            ease: 'Quad.easeOut',
            onComplete: () => label.destroy()
        });
    }

    private spawnAmbientMotes(): void {
        for (let i = 0; i < 22; i++) {
            const mx = 64 + Math.random() * (this.loadedZone.widthPx - 128);
            const my = 64 + Math.random() * (this.loadedZone.heightPx - 128);
            const isTeal = i % 3 === 0;
            const mote = this.add.circle(mx, my, 1.5, isTeal ? 0x9ef0e6 : 0xf2d9a2, 0.25 + Math.random() * 0.2);
            mote.setDepth(1150);
            this.ambientMotes.push({
                obj: mote,
                vx: (Math.random() - 0.5) * 9,
                vy: -4 - Math.random() * 7
            });
        }
    }

    private updateSwayingGrass(timeMs: number, deltaMs: number): void {
        const grassList = this.loadedZone?.swayingGrass;
        if (!grassList || grassList.length === 0) return;
        const dt = Math.min(0.05, deltaMs / 1000);
        const px = this.player.x;
        const py = this.player.y;

        for (const g of grassList) {
            // Synchronized with shared WindField gusts sweeping across the courtyard!
            const wind = sampleWind(timeMs, g.x, g.y);
            const breezeDeg = 2.5 + wind.gust01 * 11 + Math.sin(timeMs * 0.0028 + g.phase) * (3 + wind.gust01 * 4.5);

            // Physical rustle when Weaver walks through the tuft!
            const dx = g.x - px;
            const dy = g.y - py;
            const dist = Math.hypot(dx, dy);
            if (dist < 22 && timeMs - g.lastRustledMs > 260) {
                g.lastRustledMs = timeMs;
                const pushDir = dx >= 0 ? 1 : -1;
                g.rustleVel += pushDir * 195;
                spawnBurstParticles(this, g.x, g.y - 4, 'particle_dust', 2, {
                    minSpeed: 12,
                    maxSpeed: 32,
                    lifespanMs: 240,
                    startScale: 0.6,
                    tint: 0x56855d,
                    depth: Math.round(g.y + 4)
                });
            }

            const springK = 52;
            const damping = 7.5;
            const accel = -springK * g.rustleDeg - damping * g.rustleVel;
            g.rustleVel += accel * dt;
            g.rustleDeg = Math.max(-16, Math.min(16, g.rustleDeg + g.rustleVel * dt));

            g.sprite.setAngle(breezeDeg + g.rustleDeg);
        }
    }

    private updateLanternWindFlicker(timeMs: number): void {
        const halos = this.loadedZone?.lanternHalos;
        if (!halos || halos.length === 0) return;
        for (const item of halos) {
            const wind = sampleWind(timeMs, item.x, item.y);
            const flicker = Math.sin(timeMs * 0.0045 + item.x * 0.03) * 0.025 + Math.sin(timeMs * 0.013 + item.y) * 0.015 * wind.gust01;
            item.halo.setAlpha(0.19 + flicker);
            item.halo.setScale(1 + wind.gust01 * 0.04 + flicker * 0.4);
        }
    }

    private updateHeartStoneMotes(deltaMs: number): void {
        const hs = this.loadedZone?.heartStonePos;
        if (!hs) return;
        this.shrineMoteAccumMs += deltaMs;
        if (this.shrineMoteAccumMs < 460) return;
        this.shrineMoteAccumMs = 0;

        const ox = hs.x + (Math.random() - 0.5) * 26;
        const oy = hs.y + 4;
        const mote = this.add.circle(ox, oy, 1.8, Math.random() > 0.35 ? 0x9ef0e6 : 0xf2d9a2, 0.72).setDepth(1160);
        this.tweens.add({
            targets: mote,
            y: oy - 34 - Math.random() * 14,
            x: ox + (Math.random() - 0.5) * 14,
            alpha: 0,
            duration: 1450,
            ease: 'Sine.easeOut',
            onComplete: () => mote.destroy()
        });
    }

    private updateAmbientMotes(timeMs: number, deltaMs: number): void {
        const dt = deltaMs / 1000;
        for (let i = 0; i < this.ambientMotes.length; i++) {
            const m = this.ambientMotes[i];
            const wind = sampleWind(timeMs, m.obj.x, m.obj.y);
            const curl = Math.sin(timeMs * 0.003 + i * 1.3) * (8 + wind.gust01 * 18);
            m.obj.x += (m.vx + wind.vx * 0.55) * dt;
            m.obj.y += (m.vy + wind.vy * 0.35 + curl * 0.35) * dt;
            if (m.obj.y < 32) m.obj.y = this.loadedZone.heightPx - 48;
            if (m.obj.y > this.loadedZone.heightPx - 32) m.obj.y = 48;
            if (m.obj.x < 32) m.obj.x = this.loadedZone.widthPx - 48;
            if (m.obj.x > this.loadedZone.widthPx - 32) m.obj.x = 48;
        }
    }

    // ─── Slingshot Aim Guide, Autonomous Sparky & Click-to-Use ───────────

    private renderSlingshotAimGuide(stepOut: PlayerStepOutput, drag: SlingshotDragState, timeMs: number): void {
        if (!this.aimGuideGraphics) return;
        this.aimGuideGraphics.clear();

        if (stepOut.state !== 'bow_charge') return;

        const arrowColor = stepOut.activeArrowType === 'shock_bolt'
            ? 0xffd166
            : stepOut.activeArrowType === 'vine_barb'
                ? 0x5fe39b
                : 0x9ef0e6;

        const charge = stepOut.bowCharge01;
        const startX = this.player.x + stepOut.facingX * 14;
        const startY = this.player.y - 8 + stepOut.facingY * 14;

        // 1. Sleek world-space dotted trajectory sightline extending forward (stops at first wall)
        const maxSightPx = 95 + charge * 95;
        const stepPx = 12;
        const pulse = 0.72 + Math.sin(timeMs * 0.018) * 0.22;
        let tipX = startX;
        let tipY = startY;

        for (let d = 12; d <= maxSightPx; d += stepPx) {
            const px = startX + stepOut.facingX * d;
            const py = startY + stepOut.facingY * d;
            if (isSolidAtWorld(this.loadedZone.collisionGrid, px, py)) break;
            tipX = px;
            tipY = py;
            const fade = 1 - (d / maxSightPx) * 0.65;
            const r = charge >= 1 ? 2.1 : 1.5;
            this.aimGuideGraphics.fillStyle(arrowColor, fade * (0.45 + charge * 0.5) * pulse);
            this.aimGuideGraphics.fillCircle(px, py, r);
        }

        // Crisp focus pip at sightline tip when nearing full draw
        if (charge >= 0.65) {
            this.aimGuideGraphics.lineStyle(1.4, arrowColor, 0.85 * charge);
            this.aimGuideGraphics.strokeCircle(tipX, tipY, charge >= 1 ? 5.5 : 4);
        }

        // 2. Tactile slingshot pull-tension anchor & cord when dragging on screen
        if (drag.active && this.cameras?.main?.getWorldPoint) {
            const origW = this.cameras.main.getWorldPoint(drag.originScreenX, drag.originScreenY);
            const curW = this.cameras.main.getWorldPoint(drag.curScreenX, drag.curScreenY);

            this.aimGuideGraphics.lineStyle(1.2, 0xf2d9a2, 0.48);
            this.aimGuideGraphics.strokeCircle(origW.x, origW.y, 7);

            this.aimGuideGraphics.lineStyle(charge >= 1 ? 2.2 : 1.5, arrowColor, 0.75);
            this.aimGuideGraphics.lineBetween(origW.x, origW.y, curW.x, curW.y);

            this.aimGuideGraphics.fillStyle(arrowColor, 0.88);
            this.aimGuideGraphics.fillCircle(curW.x, curW.y, 3.8);
        }
    }

    private updateAutonomousSparky(aliveEnemies: readonly EnemyV3[], timeMs: number): void {
        if (!this.player.isSparkyAwakened?.()) return;
        // Hold visual dart position briefly right after an auto-stun zap
        if (timeMs < this.sparkyStunVisualHoldUntilMs) return;

        // 1. Automatic Tactical Stun when an enemy nears climax of windup_telegraph within 175px!
        if (this.player.fsm.isSparkyReady()) {
            let urgentThreat: EnemyV3 | null = null;
            let bestProg: number = GameConfig.v3.sparky.autoStunTelegraphThreshold01;

            for (const enemy of aliveEnemies) {
                const dist = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
                if (dist > GameConfig.v3.sparky.autoStunRangePx) continue;
                const prog = enemy.getTelegraphProgress01();
                if (prog >= bestProg) {
                    bestProg = prog;
                    urgentThreat = enemy;
                }
            }

            if (urgentThreat && this.player.fsm.consumeSparkyAutoPulse()) {
                this.sparkyStunVisualHoldUntilMs = timeMs + 340;
                // Snap Sparky close to the threat and unleash Arc-Pulse!
                const midX = Phaser.Math.Linear(this.player.x, urgentThreat.x, 0.65);
                const midY = Phaser.Math.Linear(this.player.y - 8, urgentThreat.y - 8, 0.65);
                this.player.setSparkyOverrideTarget({ x: midX, y: midY, kind: 'stun' });
                this.player.sparkySprite.setPosition(midX, midY);
                this.player.playSparkyArcPulseVfx(midX, midY);
                this.spawnFloatingNumber(midX, midY - 22, 'SPARKY STUN!', '#ffd166');
                this.resolveSparkyArcPulse(midX, midY);
                this.syncHudImmediate();
                return;
            }
        }

        // 2. Auto-Loot Swoop: scoop up nearby Thread orbs & Health motes within 190px!
        let nearestLoot: ActivePickup | null = null;
        let bestLootDist: number = GameConfig.v3.sparky.autoLootRangePx;
        for (const p of this.pickups) {
            const dist = Math.hypot(p.x - this.player.x, p.y - this.player.y);
            if (dist <= bestLootDist) {
                bestLootDist = dist;
                nearestLoot = p;
            }
        }

        if (nearestLoot) {
            this.player.setSparkyOverrideTarget({ x: nearestLoot.x, y: nearestLoot.y, kind: 'loot' });
        } else {
            this.player.setSparkyOverrideTarget(null);
        }
    }

    private distanceToInteractableHitbox(inter: LoadedInteractable, wx: number, wy: number): number {
        const distBody = Math.hypot(inter.x - wx, inter.y - wy);
        const distPrompt = Math.hypot(inter.x - wx, (inter.y - 24) - wy);
        return Math.min(distBody, distPrompt);
    }

    private findInteractableAtWorldPoint(wx: number, wy: number, hitRadiusPx: number = GameConfig.v3.interact.hitRadiusDesktopPx): LoadedInteractable | null {
        let best: LoadedInteractable | null = null;
        let bestDist = hitRadiusPx;
        for (const inter of this.loadedZone.interactables) {
            if (
                inter.used &&
                (inter.def.kind === 'relic_chest' ||
                    inter.def.kind === 'shortcut_lever' ||
                    inter.def.kind === 'capacitor_switch' ||
                    inter.def.kind === 'sparky_cradle')
            ) {
                continue;
            }
            const dist = this.distanceToInteractableHitbox(inter, wx, wy);
            if (dist <= bestDist) {
                bestDist = dist;
                best = inter;
            }
        }
        return best;
    }

    private updateInteractableHover(hoverScreenPos: { x: number; y: number } | null, timeMs: number): void {
        if (!this.hoverHighlightGraphics) return;
        this.hoverHighlightGraphics.clear();
        this.hoveredInteractable = null;

        if (!hoverScreenPos || !this.cameras?.main?.getWorldPoint) {
            this.input?.setDefaultCursor?.('default');
            return;
        }

        const wp = this.cameras.main.getWorldPoint(hoverScreenPos.x, hoverScreenPos.y);
        const target = this.findInteractableAtWorldPoint(wp.x, wp.y, GameConfig.v3.interact.hitRadiusDesktopPx);
        if (!target) {
            this.input?.setDefaultCursor?.('default');
            return;
        }

        const distFromPlayer = Math.hypot(target.x - this.player.x, target.y - this.player.y);
        if (distFromPlayer > GameConfig.v3.interact.clickWalkMaxRadiusPx) {
            this.input?.setDefaultCursor?.('default');
            return;
        }

        this.hoveredInteractable = target;
        this.input?.setDefaultCursor?.('pointer');

        const pulse = 1 + Math.sin(timeMs * 0.008) * 0.1;
        this.hoverHighlightGraphics.lineStyle(1.8, 0xf2d9a2, 0.9);
        this.hoverHighlightGraphics.strokeCircle(target.x, target.y, 18 * pulse);
        this.hoverHighlightGraphics.lineStyle(1, 0x9ef0e6, 0.65);
        this.hoverHighlightGraphics.strokeCircle(target.x, target.y, 22 * pulse);
    }

    private handleWorldClickToUse(screenPos: { x: number; y: number }, nowMs: number): void {
        if (!this.cameras?.main?.getWorldPoint) return;
        const wp = this.cameras.main.getWorldPoint(screenPos.x, screenPos.y);
        const isTouch = this.inputController?.isTouchEnabled?.() ?? false;
        const hitRadius = isTouch
            ? GameConfig.v3.interact.hitRadiusTouchPx
            : GameConfig.v3.interact.hitRadiusDesktopPx;

        let clicked = this.findInteractableAtWorldPoint(wp.x, wp.y, hitRadius);

        // Generous bonus tap zone around the nearest interactable & its prompt pill so nearby taps NEVER miss!
        if (!clicked && this.nearestInteractable) {
            const distNear = this.distanceToInteractableHitbox(this.nearestInteractable, wp.x, wp.y);
            if (distNear <= GameConfig.v3.interact.nearestTapBonusRadiusPx) {
                clicked = this.nearestInteractable;
            }
        }
        if (!clicked) return;

        const dist = Math.hypot(clicked.x - this.player.x, clicked.y - this.player.y);
        if (dist <= GameConfig.v3.interact.clickDirectRadiusPx || clicked === this.nearestInteractable) {
            this.pendingAutoWalkTarget = null;
            this.triggerInteractable(clicked);
        } else if (dist <= GameConfig.v3.interact.clickWalkMaxRadiusPx) {
            this.pendingAutoWalkTarget = clicked;
            this.pendingAutoWalkStartedAtMs = nowMs;
            AudioSystem.playFromScene(this, 'sfx_ui_move', { volume: 0.45, rate: 1.15 });
        }
    }

    // ─── Interactables & Diegetic [E] Prompt ──────────────────────────────

    private buildDiegeticInteractPrompt(): void {
        this.interactPromptBg = this.add.graphics();
        this.interactPromptText = this.add.text(0, 0, '', {
            fontFamily: GameConfig.ui.fontFamily,
            fontSize: '10px',
            color: '#f2d9a2',
            stroke: '#0b0a10',
            strokeThickness: 2
        }).setOrigin(0.5);

        this.interactPromptContainer = this.add.container(0, 0, [this.interactPromptBg, this.interactPromptText]);
        this.interactPromptContainer.setDepth(1600).setVisible(false);
    }

    private findNearestInteractable(): LoadedInteractable | null {
        let best: LoadedInteractable | null = null;
        let bestDist: number = GameConfig.v3.interact.radiusPx;

        for (const inter of this.loadedZone.interactables) {
            if (
                inter.used &&
                (inter.def.kind === 'relic_chest' ||
                    inter.def.kind === 'shortcut_lever' ||
                    inter.def.kind === 'capacitor_switch' ||
                    inter.def.kind === 'sparky_cradle')
            ) {
                continue;
            }
            const dist = Math.hypot(inter.x - this.player.x, inter.y - this.player.y);
            if (dist <= bestDist) {
                bestDist = dist;
                best = inter;
            }
        }
        return best;
    }

    private updateDiegeticInteractPrompt(): void {
        const activeTarget = this.hoveredInteractable ?? this.nearestInteractable;
        if (!activeTarget) {
            this.interactPromptContainer.setVisible(false);
            return;
        }
        const isTouch = this.inputController?.isTouchEnabled?.() ?? false;
        const isSealed = Boolean(
            activeTarget.def.requiresFlag && !this.saveData.flags[activeTarget.def.requiresFlag]
        );
        const promptBase = isSealed
            ? `${activeTarget.def.promptLabel} (Sealed)`
            : activeTarget.def.promptLabel;
        const label = isTouch
            ? `TAP · ${promptBase}`
            : `CLICK / [E] ${promptBase}`;
        this.interactPromptText.setFontSize?.(isTouch ? '12px' : '10px');
        this.interactPromptText.setText(label);

        const padX = isTouch ? 10 : 7;
        const bw = Math.max(isTouch ? 64 : 46, Math.round(this.interactPromptText.width + padX * 2));
        const bh = isTouch ? 22 : 18;
        this.interactPromptBg.clear();
        this.interactPromptBg.fillStyle(GameConfig.ui.darkGlass, 0.94);
        this.interactPromptBg.fillRoundedRect(-bw * 0.5, -bh * 0.5, bw, bh, 5);
        this.interactPromptBg.lineStyle(isTouch ? 1.5 : 1, GameConfig.ui.brassLight, 0.95);
        this.interactPromptBg.strokeRoundedRect(-bw * 0.5, -bh * 0.5, bw, bh, 5);

        const halfPromptW = Math.max(90, this.interactPromptText.width * 0.5 + 16, bw * 0.5);
        const minX = halfPromptW + 12;
        const maxX = Math.max(minX, this.loadedZone.widthPx - halfPromptW - 12);
        const promptX = Math.max(minX, Math.min(maxX, Math.round(activeTarget.x)));
        this.interactPromptContainer.setPosition(promptX, Math.round(activeTarget.y - 28));
        this.interactPromptContainer.setVisible(true);
    }

    private triggerInteractable(inter: LoadedInteractable): void {
        const def = inter.def;

        if (def.kind === 'heart_stone') {
            this.restAtHeartStone();
            return;
        }

        if (def.kind === 'sparky_cradle' && !inter.used) {
            this.awakenSparky(inter);
            return;
        }

        if (def.kind === 'workbench') {
            this.isStationOpen = true;
            this.inputController?.flushActionLatches();
            this.syncHudImmediate();
            this.game.events.emit(Events.V3_OPEN_STATION, 'workbench' as V3StationMode);
            return;
        }

        if (def.kind === 'loom_altar') {
            this.isStationOpen = true;
            this.inputController?.flushActionLatches();
            this.syncHudImmediate();
            this.game.events.emit(Events.V3_OPEN_STATION, 'altar' as V3StationMode);
            return;
        }

        if (def.kind === 'npc_archivist') {
            this.saveData.flags.met_archivist = true;
            this.unlockCodexEntry('old_engineers');
            this.unlockCodexEntry('echo_mind');
            this.isDialogueOpen = true;
            this.inputController?.flushActionLatches();
            this.persistSave();
            this.syncHudImmediate();
            this.game.events.emit(Events.V3_DIALOGUE_OPEN, {
                speaker: def.dialogueSpeaker ?? 'ARCHIVIST-UNIT 04',
                pages: def.dialoguePages ?? [],
                portraitFrame: def.portraitFrame ?? 0,
                onCloseOpenStation: 'bestiary' as V3StationMode
            });
            return;
        }

        if (def.kind === 'npc_loom_keeper') {
            this.saveData.flags.met_loom_keeper = true;
            if (!this.saveData.relics.includes('sparky_overclock')) {
                this.grantRelic('sparky_overclock', 'Loom-Keeper Gift! RELIC: Sparky Overclock Cell');
            }
            this.isDialogueOpen = true;
            this.inputController?.flushActionLatches();
            this.persistSave();
            this.syncHudImmediate();
            this.game.events.emit(Events.V3_DIALOGUE_OPEN, {
                speaker: def.dialogueSpeaker ?? 'LOOM-KEEPER AUTOMATON',
                pages: def.dialoguePages ?? [],
                portraitFrame: def.portraitFrame ?? 1,
                onCloseOpenStation: 'journal' as V3StationMode
            });
            return;
        }

        if (def.kind === 'zone_portal' && def.targetZoneId) {
            if (def.requiresFlag && !this.saveData.flags[def.requiresFlag]) {
                AudioSystem.playFromScene(this, 'sfx_ui_back');
                this.game.events.emit(Events.V3_TOAST, def.lockedToast ?? 'This threshold remains sealed.');
                return;
            }
            this.transitionToZone(def.targetZoneId, def.targetCol, def.targetRow);
            return;
        }

        if (def.kind === 'lore_terminal') {
            this.saveData.flags['lore_terminal_read'] = true;
            this.unlockCodexEntry('old_engineers');
            if (this.currentZone?.id === 'sunken_railyard') {
                this.unlockCodexEntry('sunken_railyard');
            }
            this.isDialogueOpen = true;
            this.inputController?.flushActionLatches();
            this.game.events.emit(Events.V3_DIALOGUE_OPEN, {
                speaker: def.dialogueSpeaker ?? 'OLD ENGINEER RELAY',
                pages: def.dialoguePages ?? []
            });
            this.persistSave();
            return;
        }

        if (def.kind === 'relic_chest' && !inter.used) {
            inter.used = true;
            inter.sprite.setFrame(V3_PROP_FRAME.CHEST_OPEN);
            inter.glow?.destroy();
            if (!this.saveData.openedChests.includes(def.id)) {
                this.saveData.openedChests.push(def.id);
            }
            if (def.threadsReward) {
                this.saveData.threads += def.threadsReward;
            }
            AudioSystem.playFromScene(this, 'sfx_pickup_pure');
            spawnBurstParticles(this, inter.x, inter.y - 4, 'particle_thread', 8, { tint: 0xf2d9a2 });
            if (this.player.isSparkyAwakened()) this.player.celebrateSparky();
            if (def.relicId) {
                const rDef = getRelicById(def.relicId);
                this.grantRelic(def.relicId, `RELIC FOUND: ${def.relicName ?? rDef?.name ?? def.relicId}`);
            } else {
                this.persistSave();
                this.syncHudImmediate();
            }
            return;
        }

        if (def.kind === 'heart_beacon') {
            this.activateHeartBeacon(inter);
            return;
        }

        if (def.kind === 'subway_entrance') {
            const firstDiscovery = !this.saveData.flags['subway_sump_discovered'];
            this.saveData.flags['subway_sump_discovered'] = true;
            this.unlockCodexEntry('subway_sump_warning');
            if (firstDiscovery) {
                this.saveData.threads += 20;
                AudioSystem.playFromScene(this, 'sfx_quest_complete');
                this.game.events.emit(Events.V3_TOAST, 'ARTERY #1 DISCOVERED: The Subway Sump (+20 Threads)');
            }
            this.persistSave();
            this.syncHudImmediate();
            this.transitionToZone(def.targetZoneId ?? 'subway_sump', def.targetCol ?? 5, def.targetRow ?? 30);
            return;
        }

        if (def.kind === 'capacitor_switch' && !inter.used) {
            this.activateCapacitorSwitch(inter);
            return;
        }

        if (def.kind === 'shortcut_lever' && !inter.used) {
            inter.used = true;
            inter.sprite.setFrame(V3_PROP_FRAME.LEVER_ON);
            if (!this.saveData.pulledLevers.includes(def.id)) {
                this.saveData.pulledLevers.push(def.id);
            }
            if (def.targetGateId) {
                this.loadedZone.openGate(def.targetGateId);
                if (def.flagKey) {
                    this.saveData.flags[def.flagKey] = true;
                } else if (def.targetGateId === 'avenue_haven_gate') {
                    this.saveData.flags['avenue_shortcut_open'] = true;
                } else {
                    this.saveData.flags['cloister_gate_open'] = true;
                }
            }
            AudioSystem.playFromScene(this, 'sfx_door_membrane');
            triggerCameraShake(this, 180, 0.004);
            if (this.player.isSparkyAwakened()) this.player.celebrateSparky();
            this.game.events.emit(Events.V3_GATE_OPENED, { gateId: def.targetGateId });
            this.game.events.emit(
                Events.V3_TOAST,
                def.targetGateId === 'avenue_haven_gate'
                    ? 'AVENUE SHORTCUT OPENED! Fast-Link back to Hollow Haven unsealed.'
                    : def.targetGateId === 'sump_return_bulkhead'
                        ? 'RETURN BULKHEAD UNSEALED! Shortcut to Entry Mezzanine open.'
                        : def.targetGateId === 'railyard_return_gate'
                            ? 'VIADUCT RETURN BARRIER OPENED! Shortcut to Arrival unsealed.'
                            : 'CLOISTER SHORTCUT OPENED! Path back to Hollow Haven linked.'
            );
            this.persistSave();
            this.syncHudImmediate();
            return;
        }

        if (def.kind === 'zone_archway') {
            const reqFlag = def.requiresFlag ?? 'cloister_gate_open';
            if (!this.saveData.flags[reqFlag]) {
                AudioSystem.playFromScene(this, 'sfx_ui_back');
                this.game.events.emit(Events.V3_TOAST, def.lockedToast ?? 'The Avenue Ward holds — pull the Cloister Lever first.');
                return;
            }

            this.saveData.flags['courtyard_cleared'] = true;
            AudioSystem.playFromScene(this, 'sfx_quest_complete');
            this.persistSave();
            this.syncHudImmediate();

            if (def.targetZoneId) {
                this.game.events.emit(Events.V3_TOAST, 'OVERGROWN AVENUE UNLOCKED — Stepping onto the Boulevard!');
                this.transitionToZone(def.targetZoneId, def.targetCol, def.targetRow);
                return;
            }

            this.game.events.emit(Events.V3_ZONE_BANNER, {
                title: 'OVERGROWN AVENUE UNLOCKED',
                subtitle: 'Hollow Courtyard Cleared'
            });
            this.isDialogueOpen = true;
            this.inputController?.flushActionLatches();
            this.game.events.emit(Events.V3_DIALOGUE_OPEN, {
                speaker: def.dialogueSpeaker ?? 'NORTH AVENUE ARCHWAY',
                pages: def.dialoguePages ?? []
            });
        }
    }

    private restAtHeartStone(): void {
        const spawn = tileToWorldCenter(
            this.currentZone.spawnTile.col,
            this.currentZone.spawnTile.row,
            this.currentZone.tileSize
        );
        this.player.fsm.restAtShrine();
        this.saveData.spawnX = spawn.x;
        this.saveData.spawnY = spawn.y;

        const firstHavenAttune =
            this.currentZone.id === 'hollow_haven' && !this.saveData.flags['haven_heartstone_attuned'];
        if (this.currentZone.id === 'hollow_haven') {
            this.saveData.flags['haven_heartstone_attuned'] = true;
            this.unlockCodexEntry('heart_stone');
        }

        // Refresh enemies cleanly in combat zones (Hollow Haven has 0 enemies)
        this.spawnAllZoneEnemies();

        AudioSystem.playFromScene(this, firstHavenAttune ? 'sfx_quest_complete' : 'sfx_pickup_pure');
        spawnBurstParticles(this, this.player.x, this.player.y - 8, 'particle_thread', 8, { tint: 0x9ef0e6 });
        this.game.events.emit(Events.V3_SHRINE_RESTED);
        this.game.events.emit(
            Events.V3_TOAST,
            firstHavenAttune
                ? 'Heart-Stone Attuned! North Sanctuary Gate to Hollow Courtyard Unsealed!'
                : 'Heart-Stone Attuned — Scarf Mended, Spools Refilled & Voyage Saved.'
        );
        this.persistSave();
        this.syncHudImmediate();
    }

    private activateHeartBeacon(inter: LoadedInteractable): void {
        const flagKey = inter.def.flagKey ?? 'avenue_beacon_lit';
        const firstIgnite = !this.saveData.flags[flagKey];
        this.saveData.flags[flagKey] = true;

        this.player.fsm.restAtShrine();
        this.saveData.spawnX = inter.x;
        this.saveData.spawnY = inter.y + this.currentZone.tileSize * 2;

        if (flagKey === 'subway_beacon_lit') {
            if (this.loadedZone.openGate('sump_boss_vault_gate')) {
                this.game.events.emit(Events.V3_GATE_OPENED, { gateId: 'sump_boss_vault_gate' });
            }
        }

        if (firstIgnite) {
            this.saveData.threads += 25;
            if (this.textures?.exists?.('beacon') && this.anims?.exists?.('beacon_lit')) {
                inter.sprite.play('beacon_lit');
            }
            if (inter.glow) {
                inter.glow.setFillStyle(0x9ef0e6, 0.22);
                inter.glow.setRadius(54);
            }
            AudioSystem.playFromScene(this, 'sfx_quest_complete');
            triggerCameraShake(this, 140, 0.004);
            if (this.player.isSparkyAwakened()) this.player.celebrateSparky();
            this.game.events.emit(
                Events.V3_TOAST,
                flagKey === 'subway_beacon_lit'
                    ? 'Sump Heart-Beacon Attuned! (+25T) Platform Zero Bulkhead unsealed!'
                    : flagKey === 'railyard_beacon_lit'
                        ? 'Rail Yard Heart-Beacon Ignited! (+25T) Fast Travel linked with Hollow Haven (Pause / Journal).'
                        : 'Heart-Beacon Ignited! (+25T) Fast Travel linked with Hollow Haven (Pause / Journal).'
            );
        } else {
            AudioSystem.playFromScene(this, 'sfx_pickup_pure');
            this.game.events.emit(
                Events.V3_TOAST,
                'Heart-Beacon Rested — Scarf Mended & Checkpoint Saved. Fast Travel ready in Pause / Journal.'
            );
        }

        spawnBurstParticles(this, inter.x, inter.y - 10, 'particle_thread', 10, { tint: 0x9ef0e6 });
        this.game.events.emit(Events.V3_SHRINE_RESTED);
        this.persistSave();
        this.syncHudImmediate();
    }

    private activateCapacitorSwitch(inter: LoadedInteractable): void {
        if (inter.used) return;
        const def = inter.def;
        inter.used = true;

        if (inter.sprite.texture?.key === V3_ASSET_KEYS.RAILYARD_PROPS) {
            inter.sprite.setFrame(V3_RAILYARD_PROP_FRAME.SIGNAL_ON);
        } else if (inter.sprite.texture?.key === V3_ASSET_KEYS.SUBWAY_PROPS) {
            inter.sprite.setFrame(V3_SUBWAY_PROP_FRAME.CAPACITOR_ON);
        } else {
            inter.sprite.setFrame(V3_PROP_FRAME.LEVER_ON);
        }

        if (inter.glow) {
            inter.glow.setFillStyle(0x9ef0e6, 0.28);
            inter.glow.setRadius(38);
        } else {
            inter.glow = this.add.circle(inter.x, inter.y - 2, 38, 0x9ef0e6, 0.26).setDepth(4);
            inter.glow.setBlendMode?.(Phaser.BlendModes.ADD);
        }

        spawnBurstParticles(this, inter.x, inter.y - 4, 'particle_thread', 10, { tint: 0x9ef0e6 });
        AudioSystem.playFromScene(this, 'sfx_quest_complete');
        AudioSystem.playFromScene(this, 'sfx_sparky_zap', { x: inter.x, y: inter.y, volume: 0.75 });

        if (!this.saveData.pulledLevers.includes(def.id)) {
            this.saveData.pulledLevers.push(def.id);
        }
        if (def.flagKey) {
            this.saveData.flags[def.flagKey] = true;
        } else if (def.targetGateId === 'sump_bridge_west') {
            this.saveData.flags['sump_bridge_active'] = true;
        } else if (def.targetGateId === 'sump_north_bulkhead') {
            this.saveData.flags['sump_north_bulkhead_open'] = true;
        }

        if (def.targetGateId) {
            this.loadedZone.openGate(def.targetGateId);
        }

        const energyGain = GameConfig.v3.destructibles.capacitorSwitchEnergyGain;
        this.player.fsm.gainThreadEnergy(energyGain);
        this.spawnFloatingNumber(inter.x, inter.y - 26, `+${energyGain}E`, '#9ef0e6');

        triggerCameraShake(this, 160, 0.004);
        if (this.player.isSparkyAwakened()) this.player.celebrateSparky();
        this.game.events.emit(Events.V3_GATE_OPENED, { gateId: def.targetGateId });
        this.game.events.emit(
            Events.V3_TOAST,
            def.targetGateId === 'sump_bridge_west'
                ? 'Capacitor Energized! Conduit Bridge extended across the Sump.'
                : def.targetGateId === 'railyard_bridge_west'
                    ? 'Crossing Signal Energized! Rail Bridge extended across the Freight Channel.'
                    : def.targetGateId === 'railyard_vault_barrier'
                        ? 'Crossing Signal Energized! Freight Concourse Barrier raised.'
                        : 'Capacitor Energized! North Pump Bulkhead unsealed.'
        );
        this.persistSave();
        this.syncHudImmediate();
    }

    private awakenSparky(inter: LoadedInteractable): void {
        if (inter.used) return;
        inter.used = true;
        inter.sprite.setVisible(false);
        inter.glow?.destroy();
        this.saveData.flags.sparky_awakened = true;
        this.player.setSparkyAwakened(true, inter.x, inter.y - 6);
        this.player.celebrateSparky();
        AudioSystem.playFromScene(this, 'sfx_quest_complete');
        spawnBurstParticles(this, inter.x, inter.y - 6, 'particle_thread', 10, { tint: 0x9ef0e6 });
        this.game.events.emit(Events.V3_TOAST, 'Sparky Reconnected! Auto-Stun & Auto-Loot online.');
        this.persistSave();
        this.syncHudImmediate();
    }

    private triggerStaticDashBurst(nowMs: number): void {
        if (nowMs < this.staticDashCooldownUntilMs) return;
        this.staticDashCooldownUntilMs = nowMs + GameConfig.v3.relics.staticDashCooldownMs;

        const r = GameConfig.v3.relics.staticDashRadiusPx;
        const dmg = GameConfig.v3.relics.staticDashDamage;
        const stunMs = GameConfig.v3.relics.staticDashStunMs;

        const ring = this.add.circle(this.player.x, this.player.y - 6, 12, 0xffd166, 0.22)
            .setStrokeStyle(2.2, 0x9ef0e6, 0.95)
            .setDepth(this.player.depth + 6);
        this.tweens.add({
            targets: ring,
            radius: r,
            alpha: 0,
            duration: 210,
            ease: 'Quad.easeOut',
            onComplete: () => ring.destroy()
        });

        let hitAny = false;
        for (const enemy of this.enemies) {
            if (!enemy.isAlive()) continue;
            if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) <= r) {
                hitAny = true;
                const res = enemy.takeHit({
                    damage: dmg,
                    postureDamage: 16,
                    knockbackSpeed: 100,
                    fromX: this.player.x,
                    fromY: this.player.y,
                    director: this.director
                });
                if (!res.died) {
                    enemy.applyStunOrStagger(stunMs, this.director);
                }
                this.onEnemyDamagedVisuals(enemy, res.appliedDamage, res.staggered, res.died, true);
            }
        }
        if (hitAny) {
            AudioSystem.playFromScene(this, 'sfx_sparky_zap', { volume: 0.72, rate: 1.15 });
        }
    }

    private triggerResonatorWardPulse(): void {
        const cfg = GameConfig.v3.relics;
        const r = cfg.conductorResonatorWardRadiusPx;
        const ring = this.add.circle(this.player.x, this.player.y - 6, 14, 0xff9f43, 0.22)
            .setStrokeStyle(2.4, 0x9ef0e6, 0.95)
            .setDepth(this.player.depth + 6);
        this.tweens.add({
            targets: ring,
            radius: r,
            alpha: 0,
            duration: 240,
            ease: 'Quad.easeOut',
            onComplete: () => ring.destroy()
        });
        this.spawnFloatingNumber(this.player.x, this.player.y - 36, 'RESONATOR WARD!', '#ff9f43');

        for (const enemy of this.enemies) {
            if (!enemy.isAlive()) continue;
            if (Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y) <= r) {
                const res = enemy.takeHit({
                    damage: 8,
                    postureDamage: cfg.conductorResonatorWardPostureDmg,
                    knockbackSpeed: 120,
                    fromX: this.player.x,
                    fromY: this.player.y,
                    director: this.director
                });
                if (!res.died) {
                    enemy.applyStunOrStagger(cfg.conductorResonatorWardStunMs, this.director);
                }
                this.onEnemyDamagedVisuals(enemy, res.appliedDamage, res.staggered, res.died, true);
            }
        }
    }

    private grantRelic(relicId: string, toastMessage: string): void {
        if (!this.saveData.relics.includes(relicId)) {
            this.saveData.relics.push(relicId);
        }
        if (
            !this.saveData.equippedRelics.includes(relicId) &&
            this.saveData.equippedRelics.length < GameConfig.v3.relics.maxEquipped
        ) {
            this.saveData.equippedRelics.push(relicId);
        }
        this.applyDerivedMetaStatsToPlayer();
        AudioSystem.playFromScene(this, 'sfx_relic');
        const def = getRelicById(relicId);
        this.game.events.emit(Events.V3_RELIC_ACQUIRED, { relicId, name: def?.name ?? relicId });
        this.game.events.emit(Events.V3_TOAST, toastMessage);
        this.persistSave();
        this.syncHudImmediate();
    }

    private unlockCodexEntry(codexId: string): void {
        if (!this.saveData.unlockedCodex.includes(codexId)) {
            this.saveData.unlockedCodex.push(codexId);
        }
    }

    private applyDerivedMetaStatsToPlayer(): void {
        this.derivedStats = computeDerivedPlayerStats(this.saveData.upgrades, this.saveData.equippedRelics);
        this.player?.fsm?.applyMetaStats(this.derivedStats);
    }

    private handlePurchaseUpgrade(track: V3UpgradeTrack): void {
        if (!canPurchaseUpgrade(this.saveData.threads, this.saveData.upgrades, track)) {
            AudioSystem.playFromScene(this, 'sfx_ui_back');
            return;
        }
        const cost = getNextUpgradeCost(track, this.saveData.upgrades[track]);
        if (cost === null) return;

        this.saveData.threads = Math.max(0, this.saveData.threads - cost);
        this.saveData.upgrades[track] += 1;
        this.applyDerivedMetaStatsToPlayer();
        AudioSystem.playFromScene(this, 'sfx_forge');
        this.game.events.emit(Events.V3_TOAST, `Workbench Upgrade Forged! (${track.replace('Level', '').toUpperCase()} Lv ${this.saveData.upgrades[track]})`);
        this.persistSave();
        this.syncHudImmediate();
    }

    private handleToggleRelic(relicId: string): void {
        if (!this.saveData.relics.includes(relicId)) return;
        const idx = this.saveData.equippedRelics.indexOf(relicId);
        if (idx >= 0) {
            this.saveData.equippedRelics.splice(idx, 1);
            AudioSystem.playFromScene(this, 'sfx_ui_back');
        } else {
            if (this.saveData.equippedRelics.length >= GameConfig.v3.relics.maxEquipped) {
                this.saveData.equippedRelics.shift();
            }
            this.saveData.equippedRelics.push(relicId);
            AudioSystem.playFromScene(this, 'sfx_relic');
        }
        this.applyDerivedMetaStatsToPlayer();
        this.persistSave();
        this.syncHudImmediate();
    }

    private transitionToZone(targetZoneId: string, targetCol?: number, targetRow?: number): void {
        if (this.isTransitioningZone) return;
        this.isTransitioningZone = true;
        this.inputController?.flushActionLatches();

        const targetZone = getZoneById(targetZoneId, this.saveData.flags);
        const col = targetCol ?? targetZone.spawnTile.col;
        const row = targetRow ?? targetZone.spawnTile.row;
        const pos = tileToWorldCenter(col, row, targetZone.tileSize);

        this.saveData.zoneId = targetZone.id;
        this.saveData.spawnX = pos.x;
        this.saveData.spawnY = pos.y;
        if (targetZone.id === 'hollow_haven') {
            this.saveData.flags.reached_hollow_haven = true;
            this.unlockCodexEntry('heart_stone');
            if (this.saveData.flags.artery_1_severed) {
                this.saveData.flags.returned_blooming_haven = true;
            }
        } else if (targetZone.id === 'overgrown_avenue') {
            this.saveData.flags.entered_overgrown_avenue = true;
        } else if (targetZone.id === 'subway_sump') {
            this.saveData.flags.entered_subway_sump = true;
        } else if (targetZone.id === 'sunken_railyard') {
            this.saveData.flags.entered_sunken_railyard = true;
            this.unlockCodexEntry('sunken_railyard');
        }
        this.persistSave();

        AudioSystem.playFromScene(this, 'sfx_door_membrane');
        this.game.events.emit(Events.V3_ZONE_TRANSITION, { zoneId: targetZone.id });

        if (this.cameras?.main?.fadeOut) {
            this.cameras.main.fadeOut(220, 11, 10, 16);
            this.time.delayedCall(230, () => {
                this.scene.restart({
                    slotIndex: this.slotIndex,
                    targetZoneId: targetZone.id,
                    targetCol: col,
                    targetRow: row
                });
            });
        } else {
            this.scene.restart({
                slotIndex: this.slotIndex,
                targetZoneId: targetZone.id,
                targetCol: col,
                targetRow: row
            });
        }
    }

    private updateReactiveAudioIntensity(aliveEnemies: readonly EnemyV3[], deltaMs: number, audio: AudioSystem): void {
        let target = 0;
        if (!this.currentZone?.safeZone && aliveEnemies.length > 0) {
            for (const e of aliveEnemies) {
                const activeThreat = e.aiState !== 'patrol';
                const dist = Math.hypot(e.x - this.player.x, e.y - this.player.y);
                if (activeThreat || dist <= 260) {
                    target = 1;
                    break;
                }
            }
        }
        const dt = deltaMs / 1000;
        const rate = target > this.combatAudioIntensity ? 1.8 : 0.55;
        const step = rate * dt;
        if (Math.abs(target - this.combatAudioIntensity) <= step) {
            this.combatAudioIntensity = target;
        } else {
            this.combatAudioIntensity += Math.sign(target - this.combatAudioIntensity) * step;
        }
        audio.setCombatIntensity(this.combatAudioIntensity);
    }

    // ─── Spawning, Persistence & Lifecycle ────────────────────────────────

    private spawnAllZoneEnemies(): void {
        for (const existing of this.enemies) {
            existing.destroyEnemyVisuals(this.director);
        }
        this.enemies = [];
        this.director.reset();

        const ts = this.currentZone.tileSize;
        for (const def of this.currentZone.enemies) {
            if (
                def.archetype === 'sunken_conductor' &&
                (this.saveData.flags.boss_sunken_conductor_defeated || this.saveData.flags.artery_1_severed)
            ) {
                continue;
            }
            const pos = tileToWorldCenter(def.col, def.row, ts);
            const waypoints = (def.patrolWaypoints ?? []).map((wp) => tileToWorldCenter(wp.col, wp.row, ts));
            const enemy = new EnemyV3(this, def.id, def.encounterId, def.archetype, pos.x, pos.y, waypoints);
            this.physics.add.collider(enemy, this.loadedZone.solidGroup);
            this.enemies.push(enemy);
        }
    }

    private syncBossHud(): void {
        const isVault = this.currentZone?.id === 'platform_zero_vault';
        const boss = isVault
            ? this.enemies.find((e) => e.archetype === 'sunken_conductor' && e.isAlive())
            : undefined;
        const payload: V3BossHudSyncPayload = boss
            ? {
                visible: true,
                name: 'THE SUNKEN CONDUCTOR',
                statusTag: boss.aiState === 'staggered'
                    ? 'CORE EXPOSED!'
                    : boss.isPhase2()
                        ? 'PHASE II — SURGE'
                        : 'ARTERY #1 CORE',
                hp: boss.hp,
                maxHp: boss.maxHp,
                posture: boss.posture,
                maxPosture: boss.maxPosture,
                phase2: boss.isPhase2(),
                staggered: boss.aiState === 'staggered'
            }
            : {
                visible: false,
                name: 'THE SUNKEN CONDUCTOR',
                statusTag: 'ARTERY #1 CORE',
                hp: 0,
                maxHp: GameConfig.v3.bosses.sunkenConductor.maxHp,
                posture: 0,
                maxPosture: GameConfig.v3.bosses.sunkenConductor.maxPosture,
                phase2: false,
                staggered: false
            };
        this.game.events.emit(Events.V3_BOSS_HUD_SYNC, payload);
    }

    private getActiveObjective(): string {
        return computeActiveObjective(
            this.currentZone?.id ?? this.saveData.zoneId,
            this.saveData.flags,
            this.saveData.relics
        );
    }

    private syncHudImmediate(): void {
        const payload: V3HudSyncPayload = {
            zoneId: this.currentZone?.id ?? this.saveData.zoneId,
            hp: this.player.fsm.hp,
            maxHp: this.player.fsm.maxHp,
            threadEnergy: this.player.fsm.threadEnergy,
            maxThreadEnergy: this.player.fsm.maxThreadEnergy,
            activeArrowType: this.player.fsm.activeArrowType,
            spoolCharges: this.player.fsm.spoolCharges,
            maxSpoolCharges: this.player.fsm.maxSpoolCharges,
            dashCharges: this.player.fsm.dashCharges,
            maxDashCharges: this.player.fsm.maxDashCharges,
            sparkyCooldown01: this.player.fsm.getSparkyCooldown01(),
            threads: this.saveData.threads,
            relics: [...this.saveData.relics],
            equippedRelics: [...(this.saveData.equippedRelics ?? [])],
            upgrades: { ...(this.saveData.upgrades ?? { bowLevel: 0, spoolLevel: 0, cloakLevel: 0 }) },
            flags: { ...this.saveData.flags },
            discoveredEnemies: [...(this.saveData.discoveredEnemies ?? [])],
            unlockedCodex: [...(this.saveData.unlockedCodex ?? ['unravelling'])],
            objective: this.getActiveObjective(),
            nearInteractable: this.nearestInteractable !== null
        };
        this.game.events.emit(Events.V3_HUD_SYNC, payload);
        this.syncBossHud();
    }

    private persistSave(): void {
        this.saveData.hp = this.player.fsm.hp;
        this.saveData.maxHp = this.player.fsm.maxHp;
        this.saveData.threadEnergy = this.player.fsm.threadEnergy;
        this.saveData.spoolCharges = this.player.fsm.spoolCharges;
        SaveManagerV3.saveSlot(this.slotIndex, this.saveData);
    }

    private setPausedState(paused: boolean): void {
        this.isPaused = paused;
        if (paused) {
            this.physics.pause();
        } else {
            this.physics.resume();
        }
    }

    private bindGameEvent(event: string, fn: (...args: any[]) => void): void {
        this.game.events.on(event, fn);
        this.gameEventBindings.push({ event, fn });
    }

    private exposeDebugHookIfEnabled(): void {
        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        if (params.get('debug') !== '1') return;

        (window as any).__BLIGHTMIND_V3__ = {
            getState: () => ({
                zoneId: this.loadedZone.zone.id,
                player: {
                    x: Math.round(this.player.x),
                    y: Math.round(this.player.y),
                    hp: this.player.fsm.hp,
                    maxHp: this.player.fsm.maxHp,
                    energy: Math.round(this.player.fsm.threadEnergy),
                    arrowType: this.player.fsm.activeArrowType,
                    spools: this.player.fsm.spoolCharges,
                    dashCharges: this.player.fsm.dashCharges,
                    state: this.player.fsm.state
                },
                threads: this.saveData.threads,
                relics: [...this.saveData.relics],
                equippedRelics: [...this.saveData.equippedRelics],
                upgrades: { ...this.saveData.upgrades },
                flags: { ...this.saveData.flags },
                enemiesAlive: this.enemies.filter((e) => e.isAlive()).map((e) => ({
                    id: e.enemyId,
                    archetype: e.archetype,
                    hp: e.hp,
                    state: e.aiState,
                    x: Math.round(e.x),
                    y: Math.round(e.y)
                })),
                activeMeleeTokens: this.director.getActiveTokenCount()
            }),
            teleportTo: (col: number, row: number) => {
                const pos = tileToWorldCenter(col, row, this.currentZone.tileSize);
                this.player.setPosition(pos.x, pos.y);
                this.cameraRig.snapTo(pos.x, pos.y);
            },
            goToZone: (zoneId: string, col?: number, row?: number) => {
                this.transitionToZone(zoneId, col, row);
            },
            grantThreads: (amount: number) => {
                this.saveData.threads += Math.max(0, Math.floor(amount));
                this.persistSave();
                this.syncHudImmediate();
            },
            openCloisterGate: () => {
                this.loadedZone.openGate('cloister_gate');
                this.saveData.flags['cloister_gate_open'] = true;
                this.persistSave();
                this.syncHudImmediate();
            }
        };
    }

    private cleanup(): void {
        this.persistSave();
        this.game?.events?.emit?.(Events.V3_BOSS_HUD_SYNC, {
            visible: false,
            name: 'THE SUNKEN CONDUCTOR',
            statusTag: 'ARTERY #1 CORE',
            hp: 0,
            maxHp: GameConfig.v3.bosses.sunkenConductor.maxHp,
            posture: 0,
            maxPosture: GameConfig.v3.bosses.sunkenConductor.maxPosture,
            phase2: false,
            staggered: false
        });
        for (const { event, fn } of this.gameEventBindings) {
            this.game?.events?.off?.(event, fn);
        }
        this.gameEventBindings = [];
        this.inputController?.destroy();
        for (const a of this.arrows) a.sprite.destroy();
        for (const m of this.mortars) {
            m.sprite.destroy();
            m.shadow.destroy();
            m.ring?.destroy();
        }
        for (const h of this.hazards) h.graphic.destroy();
        for (const p of this.pickups) p.sprite.destroy();
        for (const e of this.enemies) e.destroyEnemyVisuals(this.director);
        this.arrows = [];
        this.mortars = [];
        this.hazards = [];
        this.pickups = [];
        this.enemies = [];
        AudioSystem.getInstance(this).detachScene(this);
    }
}
