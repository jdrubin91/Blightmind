import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { HostManager } from '../core/HostManager';
import { Player } from '../entities/Player';
import { HeartStone } from '../entities/HeartStone';
import { FortificationEntity } from '../entities/FortificationEntity';
import { BlightNightHorde } from '../entities/BlightNightHorde';
import { SignalAlpha } from '../entities/SignalAlpha';
import { LootSystem } from './LootSystem';
import { SaveSystem } from './SaveSystem';
import { Owner } from '../types';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { DebugFlags } from '../config/DebugFlags';
import { triggerCameraShake } from '../utils/GameFeel';
import { AudioSystem } from './AudioSystem';

export interface FlowCell {
    cost: number;
    dirX: number;
    dirY: number;
}

/**
 * BlightNightSystem — Orchestrates Base Defense, Siege Waves, Flow Field Pathfinding & Soft Game Over
 *
 * Implements Phase 5.3 - 5.8:
 *  - Accelerated and scheduled Blight Night triggers
 *  - 30s pre-warning countdown with sky darkening
 *  - 3 waves (30s apart) sized 4 + worldAgeDays (cap 30)
 *  - 1-2 Signal-Alphas with 30% armor aura and Pure Scarf-Thread bounty (+50)
 *  - BFS Flow Field pathfinding from Heart-Stone (walls cost 50)
 *  - Horde attacks blocking structures (10 dmg/1.5s) or Heart-Stone (5 dmg/1.5s)
 *  - Kiting mechanic: horde re-targets Weaver if struck within 200px
 *  - Dawn victory transition (+100 threads, autosave)
 *  - Soft Game Over on stone collapse (corruptBaseZone, respawn far away, base-reclaim mode)
 *  - Offline mitigation calculation & report
 */
export class BlightNightSystem {
    private scene: Phaser.Scene;
    private worldState: WorldState;
    private hostManager?: HostManager;
    private player: Player;
    private heartStone: HeartStone;
    private lootSystem: LootSystem;
    private saveSystem?: SaveSystem;
    private fortifications: Map<string, FortificationEntity>;
    private cellSize: number;
    private margin: number;

    private isActive = false;
    private isWarning = false;
    private duskThreatNotified = false;
    private warningTimeRemainingMs = 0;
    private lastWarningSec = -1;
    private debugKeyHandler?: () => void;
    private wavesSpawned = 0;
    private lastWaveSpawnTime = 0;

    private hordeEntities: (BlightNightHorde | SignalAlpha)[] = [];
    private hordeGroup: Phaser.Physics.Arcade.Group | null = null;
    private signalAlphas: SignalAlpha[] = [];
    private flowField: FlowCell[][] = [];

    public static readonly WARNING_DURATION_MS = GameConfig.blightNight.prepCountdownMs;
    public static readonly WAVE_INTERVAL_MS = GameConfig.blightNight.waveIntervalMs;
    public static readonly TOTAL_WAVES = GameConfig.blightNight.waveCount;
    public static readonly HORDE_WALL_ATTACK_DAMAGE = GameConfig.blightNight.hordeWallAttackDamage;
    public static readonly HORDE_WALL_ATTACK_INTERVAL_MS = GameConfig.blightNight.hordeWallAttackIntervalMs;
    public static readonly HORDE_STONE_ATTACK_DAMAGE = GameConfig.blightNight.hordeStoneAttackDamage;
    public static readonly HORDE_STONE_ATTACK_INTERVAL_MS = GameConfig.blightNight.hordeStoneAttackIntervalMs;

    constructor(
        scene: Phaser.Scene,
        worldState: WorldState,
        player: Player,
        heartStone: HeartStone,
        lootSystem: LootSystem,
        fortifications: Map<string, FortificationEntity>,
        hostManager?: HostManager,
        saveSystem?: SaveSystem,
        cellSize: number = GameConfig.world.cellSize,
        margin: number = GameConfig.world.margin
    ) {
        this.scene = scene;
        this.worldState = worldState;
        this.player = player;
        this.heartStone = heartStone;
        this.lootSystem = lootSystem;
        this.fortifications = fortifications;
        this.hostManager = hostManager;
        this.saveSystem = saveSystem;
        this.cellSize = cellSize;
        this.margin = margin;

        if (this.scene.physics?.add && typeof this.scene.physics.add.group === 'function') {
            const candidate = this.scene.physics.add.group();
            if (candidate && typeof (candidate as any).add === 'function' && typeof (candidate as any).getChildren === 'function') {
                this.hordeGroup = candidate;
            }
        }

        this.initFlowField();
        this.computeFlowField();
        this.setupKeyboardDebug();
    }

    private setupKeyboardDebug() {
        if (!DebugFlags.enabled) return;
        if (this.scene.input?.keyboard) {
            this.debugKeyHandler = (event?: KeyboardEvent) => {
                event?.preventDefault?.();
                console.log('[BlightNightSystem] Debug F1 pressed: triggering Blight Night!');
                this.triggerBlightNight(true);
            };
            this.scene.input.keyboard.on('keydown-F1', this.debugKeyHandler);
        }
    }

    public triggerDuskThreat(): void {
        this.worldState.setBlightNightPending(true);
        this.duskThreatNotified = true;
        this.scene.game?.events?.emit?.(Events.BLIGHT_NIGHT_WARNING, { pending: true, active: false, remainingMs: 0 });
        this.scene.game?.events?.emit?.(Events.HUD_PROMPT, {
            message: 'Dusk Threat gathers. Return to Hollow Haven to prepare for Blight Night.',
            durationMs: 4500
        });
    }

    public triggerBlightNight(forceImmediateWarning: boolean = false) {
        if (this.isActive || this.isWarning) return;

        if (forceImmediateWarning) {
            this.startWarning(GameConfig.blightNight.debugWarningMs);
        } else {
            this.startWarning(GameConfig.blightNight.prepCountdownMs);
        }
    }

    private formatCountdownLabel(totalSeconds: number): string {
        if (totalSeconds >= 60) {
            const mins = Math.floor(totalSeconds / 60);
            const secs = totalSeconds % 60;
            return `${mins}m ${secs.toString().padStart(2, '0')}s`;
        }
        return `${totalSeconds}s`;
    }

    public startWarning(durationMs: number = GameConfig.blightNight.prepCountdownMs) {
        this.isWarning = true;
        this.duskThreatNotified = false;
        this.warningTimeRemainingMs = durationMs;
        this.lastWarningSec = Math.ceil(this.warningTimeRemainingMs / 1000);
        const label = this.formatCountdownLabel(this.lastWarningSec);

        this.scene.game?.events?.emit?.(Events.BLIGHT_NIGHT_WARNING, {
            pending: false,
            active: true,
            remainingMs: this.warningTimeRemainingMs
        });
        this.scene.game?.events?.emit?.(Events.HUD_PROMPT, {
            message: `Dusk Threat: Blight Night falls in ${label} — fortify Hollow Haven!`,
            durationMs: 4000
        });
        console.log(`[BlightNightSystem] Blight Night prep countdown started (${label}).`);

        // Sky darkens
        if (this.scene.cameras?.main) {
            this.scene.cameras.main.setBackgroundColor('#0b0512');
            this.scene.cameras.main.flash(500, 40, 10, 60);
        }
    }

    public startNight() {
        this.isWarning = false;
        this.isActive = true;
        this.duskThreatNotified = false;
        this.worldState.setBlightNightPending(false);
        this.wavesSpawned = 0;
        this.lastWaveSpawnTime = Date.now();

        console.log('[BlightNightSystem] Blight Night has begun! The horde advances on Hollow Haven.');
        this.scene.game?.events?.emit?.(Events.BLIGHT_NIGHT_STARTED);
        this.scene.game?.events?.emit?.(Events.HUD_PROMPT, 'BLIGHT NIGHT: Defend the Heart-Stone!');

        if (this.scene.cameras?.main) {
            triggerCameraShake(this.scene, 400, 0.02);
            this.scene.cameras.main.setBackgroundColor('#06020a');
        }

        this.spawnWave();
    }

    public computeFlowField(): void {
        const size = WorldState.GRID_SIZE;
        const targetR = GameConfig.world.baseCenterCell;
        const targetC = GameConfig.world.baseCenterCell;

        // Initialize cost matrix
        const costs: number[][] = Array.from({ length: size }, () => Array(size).fill(Infinity));
        const queue: [number, number][] = [];

        costs[targetR][targetC] = 0;
        queue.push([targetR, targetC]);

        const structures = this.worldState.getStructures();
        const wallCells = new Set<string>();
        for (const s of structures) {
            if (s.type === 'wall' && s.hp > 0) {
                wallCells.add(`${s.r}:${s.c}`);
            }
        }

        // BFS with weights
        while (queue.length > 0) {
            const [r, c] = queue.shift()!;
            const currentCost = costs[r][c];

            const neighbors: [number, number][] = [
                [r - 1, c],
                [r + 1, c],
                [r, c - 1],
                [r, c + 1]
            ];

            for (const [nr, nc] of neighbors) {
                if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;

                const stepCost = wallCells.has(`${nr}:${nc}`) ? GameConfig.blightNight.wallFlowCost : 1;
                const newCost = currentCost + stepCost;

                if (newCost < costs[nr][nc]) {
                    costs[nr][nc] = newCost;
                    queue.push([nr, nc]);
                }
            }
        }

        // Generate normalized gradient vectors pointing to lowest cost neighbor
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (r === targetR && c === targetC) {
                    this.flowField[r][c] = { cost: 0, dirX: 0, dirY: 0 };
                    continue;
                }

                let bestCost = costs[r][c];
                let bestDirX = 0;
                let bestDirY = 0;

                const dirs: [number, number][] = [
                    [0, -1],  // left (c - 1)
                    [0, 1],   // right (c + 1)
                    [-1, 0],  // up (r - 1)
                    [1, 0],   // down (r + 1)
                    [-1, -1],
                    [-1, 1],
                    [1, -1],
                    [1, 1]
                ];

                for (const [dr, dc] of dirs) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
                        if (costs[nr][nc] < bestCost) {
                            bestCost = costs[nr][nc];
                            const len = Math.hypot(dc, dr) || 1;
                            bestDirX = dc / len;
                            bestDirY = dr / len;
                        }
                    }
                }

                this.flowField[r][c] = {
                    cost: bestCost,
                    dirX: bestDirX,
                    dirY: bestDirY
                };
            }
        }
    }

    private initFlowField(): void {
        const size = WorldState.GRID_SIZE;
        this.flowField = Array.from({ length: size }, () =>
            Array.from({ length: size }, () => ({ cost: Infinity, dirX: 0, dirY: 0 }))
        );
    }

    public getFlowVectorAt(worldX: number, worldY: number): { x: number; y: number } {
        const c = Math.floor((worldX - this.margin) / this.cellSize);
        const r = Math.floor((worldY - this.margin) / this.cellSize);

        if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
            const cell = this.flowField[r]?.[c];
            if (cell) {
                return { x: cell.dirX, y: cell.dirY };
            }
        }
        return { x: 0, y: 0 };
    }

    public static calculateWaveSize(worldAgeMs: number): number {
        const worldAgeDays = worldAgeMs / (24 * 60 * 60 * 1000);
        return Math.min(
            GameConfig.blightNight.maxWaveSize,
            Math.max(GameConfig.blightNight.baseWaveSize, GameConfig.blightNight.baseWaveSize + Math.floor(worldAgeDays))
        );
    }

    public spawnWave(): void {
        this.wavesSpawned++;
        const waveSize = BlightNightSystem.calculateWaveSize(this.worldState.getWorldAgeMs());

        console.log(`[BlightNightSystem] Spawning Wave ${this.wavesSpawned}/${BlightNightSystem.TOTAL_WAVES} (Size: ${waveSize}).`);

        const frontiers = this.findNearestBlightFrontiers(GameConfig.blightNight.waveSpawnFrontierCount);
        const target = { x: this.heartStone.x, y: this.heartStone.y };

        for (let i = 0; i < waveSize; i++) {
            const spawnCell = frontiers[i % frontiers.length];
            const sx = this.margin + spawnCell.c * this.cellSize + this.cellSize / 2 + ((i % 3) - 1) * 12;
            const sy = this.margin + spawnCell.r * this.cellSize + this.cellSize / 2 + ((i % 2) - 0.5) * 12;

            const horde = new BlightNightHorde(this.scene, sx, sy, target, BlightNightHorde.BASE_SPEED);
            this.hordeEntities.push(horde);
            if (this.hordeGroup) {
                this.hordeGroup.add(horde);
            }
        }

        // 1-2 Signal-Alphas per wave
        const signalAlphaCount = Math.min(
            GameConfig.blightNight.maxSignalAlphasPerWave,
            1 + Math.floor(waveSize / GameConfig.blightNight.signalAlphaWaveStep)
        );
        for (let i = 0; i < signalAlphaCount; i++) {
            const spawnCell = frontiers[(i + 1) % frontiers.length];
            const sx = this.margin + spawnCell.c * this.cellSize + this.cellSize / 2;
            const sy = this.margin + spawnCell.r * this.cellSize + this.cellSize / 2;

            const alpha = new SignalAlpha(this.scene, sx, sy, target);
            this.signalAlphas.push(alpha);
            this.hordeEntities.push(alpha);
            if (this.hordeGroup) {
                this.hordeGroup.add(alpha);
            }
        }
    }

    public findNearestBlightFrontiers(count: number = GameConfig.blightNight.waveSpawnFrontierCount): { r: number; c: number }[] {
        const grid = this.worldState.getGrid();
        const baseCenter = GameConfig.world.baseCenterCell;
        const minDist = GameConfig.blightNight.minWaveSpawnRadiusCells;
        const candidates: { r: number; c: number; dist: number }[] = [];

        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (grid[r]?.[c]?.owner === Owner.BLIGHT) {
                    const dist = Math.hypot(r - baseCenter, c - baseCenter);
                    candidates.push({ r, c, dist });
                }
            }
        }

        candidates.sort((a, b) => a.dist - b.dist);
        const preferred = candidates.filter(c => c.dist >= minDist);
        const selected = preferred.length > 0 ? preferred : candidates;
        return selected.slice(0, count).map(c => ({ r: c.r, c: c.c }));
    }

    public update(time: number, delta: number): void {
        const now = Date.now();

        // 0. D13 Gameplay-driven Dusk Threat -> starts prep countdown once Weaver returns near Hollow Haven
        if (!this.isWarning && !this.isActive && this.worldState.isBlightNightPending()) {
            if (!this.duskThreatNotified) {
                this.triggerDuskThreat();
            }
            const baseCenterX = this.heartStone?.x ?? (this.margin + GameConfig.world.baseCenterCell * this.cellSize + this.cellSize / 2);
            const baseCenterY = this.heartStone?.y ?? (this.margin + GameConfig.world.baseCenterCell * this.cellSize + this.cellSize / 2);
            const distToHaven = Math.hypot(this.player.x - baseCenterX, this.player.y - baseCenterY);
            if (distToHaven <= GameConfig.blightNight.havenTriggerRadiusPx) {
                this.startWarning(GameConfig.blightNight.prepCountdownMs);
                return;
            }
        }

        // 1. Pre-warning phase
        if (this.isWarning) {
            this.warningTimeRemainingMs -= delta;
            const sec = Math.max(1, Math.ceil(this.warningTimeRemainingMs / 1000));
            if (sec !== this.lastWarningSec) {
                this.lastWarningSec = sec;
                this.scene.game?.events?.emit?.(Events.BLIGHT_NIGHT_WARNING, {
                    pending: false,
                    active: true,
                    remainingMs: Math.max(0, this.warningTimeRemainingMs)
                });
                if (sec === 180 || sec === 120 || sec === 60 || sec === 30 || sec <= 10) {
                    this.scene.game?.events?.emit?.(Events.HUD_PROMPT, {
                        message: `Blight Night falls in ${this.formatCountdownLabel(sec)}...`,
                        durationMs: 1400
                    });
                }
            }

            if (this.warningTimeRemainingMs <= 0) {
                this.startNight();
            }
            return;
        }

        if (!this.isActive) return;

        // 2. Wave Progression (30s apart)
        if (this.wavesSpawned < BlightNightSystem.TOTAL_WAVES) {
            if (now - this.lastWaveSpawnTime >= BlightNightSystem.WAVE_INTERVAL_MS) {
                this.lastWaveSpawnTime = now;
                this.spawnWave();
            }
        }

        // 3. Filter living entities & reset frame aura state
        if (this.hordeGroup && typeof (this.hordeGroup as any).remove === 'function') {
            for (const e of this.hordeEntities) {
                if (!e.active) {
                    this.hordeGroup.remove(e, false, false);
                }
            }
        }
        this.hordeEntities = this.hordeEntities.filter(e => e.active);
        this.signalAlphas = this.signalAlphas.filter(a => a.active);
        for (const entity of this.hordeEntities) {
            (entity as any)._signalArmored = false;
        }

        // 4. Signal-Alpha Auras (grants 30% damage reduction)
        for (const alpha of this.signalAlphas) {
            alpha.applyAura(this.hordeEntities as BlightNightHorde[]);
        }

        // 5. Flow-field movement & attacks
        const wallContactRadius = this.cellSize + 8;
        for (const enemy of this.hordeEntities) {
            const flow = this.getFlowVectorAt(enemy.x, enemy.y);
            enemy.flowDirection = flow;
            enemy.update(time);

            // Check own cell for hazards (spikePit / pit) or blocking structures
            const c = Math.floor((enemy.x - this.margin) / this.cellSize);
            const r = Math.floor((enemy.y - this.margin) / this.cellSize);
            const cellStructure = this.fortifications.get(`${r}_${c}`);

            if (cellStructure && cellStructure.record.hp > 0) {
                if (cellStructure.record.type === 'spikePit' || cellStructure.record.type === 'pit') {
                    cellStructure.onEnemyStep(enemy, time);
                }
            }

            // Find blocking wall/turret in own cell or adjacent cell within melee contact range
            let attackTarget: FortificationEntity | undefined =
                cellStructure && cellStructure.record.hp > 0 && (cellStructure.record.type === 'wall' || cellStructure.record.type === 'sentryTurret')
                    ? cellStructure
                    : undefined;

            if (!attackTarget) {
                for (let dr = -1; dr <= 1 && !attackTarget; dr++) {
                    for (let dc = -1; dc <= 1; dc++) {
                        const candidate = this.fortifications.get(`${r + dr}_${c + dc}`);
                        if (
                            candidate &&
                            candidate.record.hp > 0 &&
                            candidate.record.type === 'wall' &&
                            Math.hypot(enemy.x - candidate.x, enemy.y - candidate.y) <= wallContactRadius
                        ) {
                            attackTarget = candidate;
                            break;
                        }
                    }
                }
            }

            if (attackTarget && attackTarget.record.hp > 0) {
                if (now - (enemy.lastAttackTime || 0) >= BlightNightSystem.HORDE_WALL_ATTACK_INTERVAL_MS) {
                    enemy.lastAttackTime = now;
                    const remaining = attackTarget.takeDamage(BlightNightSystem.HORDE_WALL_ATTACK_DAMAGE);
                    if (remaining <= 0) {
                        this.computeFlowField();
                    }
                }
            }

            // Attack Heart-Stone (5 dmg / 1.5s)
            const distToStone = Math.hypot(enemy.x - this.heartStone.x, enemy.y - this.heartStone.y);
            if (distToStone <= GameConfig.blightNight.stoneAttackRadiusPx) {
                if (now - (enemy.lastAttackTime || 0) >= BlightNightSystem.HORDE_STONE_ATTACK_INTERVAL_MS) {
                    enemy.lastAttackTime = now;
                    const remainingHp = this.heartStone.takeDamage(BlightNightSystem.HORDE_STONE_ATTACK_DAMAGE);
                    this.worldState.setHeartStoneHp(remainingHp);
                    AudioSystem.playFromScene(this.scene, 'sfx_heartstone_hit', {
                        x: this.heartStone.x,
                        y: this.heartStone.y
                    });

                    if (remainingHp <= 0) {
                        this.handleSoftGameOver();
                        return;
                    }
                }
            }
        }

        // 6. Check Victory Condition
        if (this.wavesSpawned >= BlightNightSystem.TOTAL_WAVES && this.hordeEntities.length === 0) {
            this.endNight();
        }
    }

    public onWeaverHitHorde(enemy: BlightNightHorde | SignalAlpha, weaverX: number, weaverY: number): void {
        const dist = Math.hypot(enemy.x - weaverX, enemy.y - weaverY);
        if (dist <= GameConfig.blightNight.kiteAggroRadiusPx) {
            enemy.lureTo(weaverX, weaverY, GameConfig.blightNight.kiteLureDurationMs);
        }
    }

    public onEnemyDefeated(enemy: any): void {
        if (!enemy) return;
        if (enemy instanceof SignalAlpha || enemy.isSignalAlpha === true) {
            // Signal-Alpha drops Pure Scarf-Thread bounty (+50)
            this.lootSystem.spawnEnemyDrop(enemy.x, enemy.y, true);
        }
    }

    public endNight(): void {
        this.isActive = false;
        console.log('[BlightNightSystem] Dawn breaks. The siege has been broken.');

        // Dawn transition
        if (this.scene.cameras?.main) {
            this.scene.cameras.main.flash(800, 255, 230, 200);
            this.scene.cameras.main.setBackgroundColor('#1a1a1a');
        }

        const inv = this.worldState.getInventory();
        inv.threads += GameConfig.blightNight.dawnVictoryThreads;

        this.scene.game?.events?.emit?.(Events.BLIGHT_NIGHT_ENDED);
        this.scene.game?.events?.emit?.(
            Events.HUD_PROMPT,
            `The dawn holds. Hollow Haven survives the night. (+${GameConfig.blightNight.dawnVictoryThreads} Threads)`
        );
        this.saveSystem?.save();
    }

    public handleSoftGameOver(): void {
        this.isActive = false;
        this.worldState.setIsHeartStoneFallen(true);
        this.worldState.corruptBaseZone(GameConfig.world.baseSafeRadius);

        console.log('[BlightNightSystem] The Heart-Stone shatters. Base fallen.');
        AudioSystem.playFromScene(this.scene, 'sfx_heartstone_shatter');

        if (this.scene.cameras?.main) {
            triggerCameraShake(this.scene, 800, 0.04);
            this.scene.cameras.main.flash(1000, 255, 255, 255);
        }

        this.scene.game?.events?.emit?.(Events.HUD_PROMPT, 'The Heart-Stone shatters. Hollow Haven has fallen.');

        // Respawn far away
        const respawn = this.worldState.findRespawnCellFarFromBase(GameConfig.blightNight.softGameOverRespawnCells);
        const rx = respawn ? this.margin + respawn.col * this.cellSize + this.cellSize / 2 : this.margin + 10 * this.cellSize;
        const ry = respawn ? this.margin + respawn.row * this.cellSize + this.cellSize / 2 : this.margin + 10 * this.cellSize;

        this.scene.time?.delayedCall(2000, () => {
            this.player.respawn(rx, ry);
            this.player.setHealth(GameConfig.player.minMaxHealth);
            this.scene.cameras?.main?.centerOn(rx, ry);
            this.scene.cameras?.main?.fadeIn(800, 20, 10, 30);
        });
    }

    public checkOfflineBlightNight(): string | null {
        if (!this.hostManager) return null;

        const lastSaved = this.worldState.getLastSaved();
        const now = Date.now();
        const elapsedHours = (now - lastSaved) / (3600 * 1000);

        if (elapsedHours >= GameConfig.blightNight.offlineSiegeHours) {
            const rawDamage = GameConfig.blightNight.offlineSiegeRawDamage;
            const mitigatedDamage = this.hostManager.calculateFortificationMitigation(rawDamage);
            const currentHp = this.worldState.getHeartStoneHp();
            const newHp = Math.max(0, currentHp - mitigatedDamage);
            this.worldState.setHeartStoneHp(newHp);

            const report = `While you slept, the Blight tested your walls. Incoming damage: ${rawDamage}, Fortifications absorbed: ${rawDamage - mitigatedDamage}. Heart-Stone HP: ${newHp}/100.`;
            console.log(`[BlightNightSystem] ${report}`);
            return report;
        }

        return null;
    }

    public getIsActive(): boolean {
        return this.isActive;
    }

    public getIsWarning(): boolean {
        return this.isWarning;
    }

    public getWarningTimeRemainingMs(): number {
        return this.isWarning ? Math.max(0, this.warningTimeRemainingMs) : 0;
    }

    public getHordeEntities(): (BlightNightHorde | SignalAlpha)[] {
        return this.hordeEntities;
    }

    public getHordeGroup(): Phaser.Physics.Arcade.Group | (BlightNightHorde | SignalAlpha)[] {
        return this.hordeGroup ?? this.hordeEntities;
    }

    public destroy(): void {
        if (this.debugKeyHandler && this.scene.input?.keyboard && typeof this.scene.input.keyboard.off === 'function') {
            this.scene.input.keyboard.off('keydown-F1', this.debugKeyHandler);
            this.debugKeyHandler = undefined;
        }
        for (const e of this.hordeEntities) {
            if (e.active && e.scene) e.destroy();
        }
        this.hordeEntities = [];
        this.signalAlphas = [];
        if (this.hordeGroup && (this.hordeGroup as any).children && typeof (this.hordeGroup as any).clear === 'function') {
            this.hordeGroup.clear(false, false);
        }
        this.hordeGroup = null;
    }
}
