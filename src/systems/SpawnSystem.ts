import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { PackRecord } from '../types';
import { Player } from '../entities/Player';
import { EnemyPool } from '../entities/EnemyPool';
import { Stalker } from '../entities/Stalker';
import { Alpha } from '../entities/Alpha';
import { PackManager, Pack } from '../core/PackManager';
import { AwarenessSystem } from './AwarenessSystem';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';

export interface ActivePackEntry {
    record: PackRecord;
    pack: Pack;
    alpha: Alpha | null;
    members: Stalker[];
}

/**
 * SpawnSystem — Manages Finite Blight Population, Streaming & Pack Lifecycles
 *
 * Implements Phase 4.2:
 *  - Streams packs in when Weaver is within 25 cells of home; streams out at > 30 cells
 *  - Attrition persists across stream-in/stream-out (alive counts, crippled speed multipliers)
 *  - Decrements totalBlightPopulation on kills and prevents spawning beyond capacity
 *  - Applies Alpha mutators based on WorldState world age tier (tier 2: hardenedBark, tier 3: shadowStep)
 *  - Emits 'pack_cleared' when all members and Alpha are defeated
 */
export class SpawnSystem {
    private scene: Phaser.Scene;
    private worldState: WorldState;
    private player: Player;
    private enemyPool: EnemyPool;
    private packManager: PackManager;
    private awarenessSystem: AwarenessSystem;
    private cellSize: number;
    private margin: number;

    private activePacks = new Map<string, ActivePackEntry>();
    private lastStreamCheckTime = 0;
    private static readonly STREAM_CHECK_INTERVAL_MS = 500;
    private onStalkerDefeatedBound?: (enemy: Stalker) => void;
    private onAlphaKilledBound?: (alpha: Alpha) => void;

    constructor(
        scene: Phaser.Scene,
        worldState: WorldState,
        player: Player,
        enemyPool: EnemyPool,
        packManager: PackManager,
        awarenessSystem: AwarenessSystem,
        cellSize: number = GameConfig.world.cellSize,
        margin: number = GameConfig.world.margin
    ) {
        this.scene = scene;
        this.worldState = worldState;
        this.player = player;
        this.enemyPool = enemyPool;
        this.packManager = packManager;
        this.awarenessSystem = awarenessSystem;
        this.cellSize = cellSize;
        this.margin = margin;

        this.setupEventListeners();
    }

    private setupEventListeners(): void {
        if (!this.scene?.events) return;

        this.onStalkerDefeatedBound = (enemy: Stalker) => {
            this.handleEnemyDefeated(enemy);
        };
        this.onAlphaKilledBound = (alpha: Alpha) => {
            this.handleAlphaKilled(alpha);
        };

        this.scene.events.on(Events.STALKER_DEFEATED, this.onStalkerDefeatedBound);
        this.scene.events.on(Events.ALPHA_KILLED, this.onAlphaKilledBound);
    }

    public update(time: number): void {
        if (time - this.lastStreamCheckTime < SpawnSystem.STREAM_CHECK_INTERVAL_MS) {
            return;
        }
        this.lastStreamCheckTime = time;
        this.checkStreaming();
    }

    public checkStreaming(): void {
        if (!this.player || !this.player.active) return;

        const playerCellR = Math.floor((this.player.y - this.margin) / this.cellSize);
        const playerCellC = Math.floor((this.player.x - this.margin) / this.cellSize);

        const inRadius = GameConfig.packs.streamInRadiusCells;
        const outRadius = GameConfig.packs.streamOutRadiusCells;

        const allPacks = this.worldState.getPacks();

        for (const record of allPacks) {
            if (record.alive <= 0 && !record.alphaAlive) continue;

            const distCells = Math.hypot(record.homeR - playerCellR, record.homeC - playerCellC);
            const isSpawned = this.activePacks.has(record.id);

            if (!isSpawned && distCells <= inRadius) {
                this.spawnPack(record);
            } else if (isSpawned && distCells > outRadius) {
                this.despawnPack(record.id);
            }
        }
    }

    public spawnPack(record: PackRecord): ActivePackEntry | null {
        if (!this.worldState.canSpawnEnemy()) return null;
        if (this.activePacks.has(record.id)) return this.activePacks.get(record.id)!;

        const homeX = this.margin + record.homeC * this.cellSize + this.cellSize / 2;
        const homeY = this.margin + record.homeR * this.cellSize + this.cellSize / 2;

        let alpha: Alpha | null = null;
        const members: Stalker[] = [];

        // 1. Spawn Alpha if alive and register in EnemyPool physics group for CombatSystem hit-registration
        if (record.alphaAlive && this.worldState.canSpawnEnemy()) {
            const resistanceProfile = typeof (this.enemyPool as any).getResistanceProfile === 'function'
                ? (this.enemyPool as any).getResistanceProfile()
                : {};
            alpha = new Alpha(this.scene, homeX, homeY, this.player, resistanceProfile);
            alpha.packRecordId = record.id;
            alpha.homePosition = { x: homeX, y: homeY };
            if (typeof (this.enemyPool as any).add === 'function') {
                this.enemyPool.add(alpha);
            }
            this.awarenessSystem.registerEnemy(alpha);
        }

        // 2. Spawn regular members
        for (let i = 0; i < record.alive; i++) {
            if (!this.worldState.canSpawnEnemy()) break;

            const offsetX = (i - 1) * 24;
            const offsetY = 24;
            const stalker = this.enemyPool.spawn(homeX + offsetX, homeY + offsetY, 1.0);
            if (stalker) {
                stalker.packRecordId = record.id;
                stalker.homePosition = { x: homeX, y: homeY };

                if (record.crippled && record.crippled[i]) {
                    stalker.setSpeedMultiplier(record.crippled[i].speedMul);
                }

                members.push(stalker);
                this.awarenessSystem.registerEnemy(stalker);
            }
        }

        // 3. Connect Alpha & Members
        const pack: Pack = {
            alpha,
            members,
            state: 'roaming'
        };

        if (alpha) {
            alpha.setPack(members);
            alpha.assignEngagementSlots();
            alpha.grantMutatorsForWorldAgeTier(this.worldState.getWorldAgeTier());
        }

        this.packManager.addPack(pack);

        const entry: ActivePackEntry = {
            record,
            pack,
            alpha,
            members
        };
        this.activePacks.set(record.id, entry);
        return entry;
    }

    public despawnPack(packId: string): void {
        const entry = this.activePacks.get(packId);
        if (!entry) return;

        const livingMembers = entry.members.filter(m => m.active);
        entry.record.alive = livingMembers.length;
        entry.record.alphaAlive = Boolean(entry.alpha && entry.alpha.active);

        entry.record.crippled = livingMembers
            .map(m => ({ speedMul: m.getSpeedMultiplier() }))
            .filter(c => c.speedMul < 1);

        this.worldState.updatePack(entry.record);

        for (const member of entry.members) {
            this.awarenessSystem.unregisterEnemy(member);
            if (member.scene) {
                member.setActive(false);
                member.setVisible(false);
                if (member.body && typeof (member.body as Phaser.Physics.Arcade.Body).setEnable === 'function') {
                    (member.body as Phaser.Physics.Arcade.Body).setEnable(false);
                }
            }
        }

        if (entry.alpha) {
            this.awarenessSystem.unregisterEnemy(entry.alpha);
            const poolAny = this.enemyPool as any;
            const poolAlive = !('children' in poolAny) || Boolean(poolAny.children);
            if (poolAlive && typeof poolAny.remove === 'function') {
                this.enemyPool.remove(entry.alpha, false, false);
            }
            if (entry.alpha.scene) {
                entry.alpha.destroy();
            }
            entry.alpha = null;
        }

        this.packManager.removePack(entry.pack);
        this.activePacks.delete(packId);
    }

    private handleEnemyDefeated(enemy: Stalker): void {
        if (!enemy.packRecordId) return;

        const entry = this.activePacks.get(enemy.packRecordId);
        if (!entry) return;

        const idx = entry.members.indexOf(enemy);
        if (idx !== -1) {
            entry.members.splice(idx, 1);
            entry.record.alive = Math.max(0, entry.record.alive - 1);
            this.worldState.decrementBlightPopulation(1);
            this.worldState.updatePack(entry.record);
            this.awarenessSystem.unregisterEnemy(enemy);
            this.checkPackExtinct(entry);
        }
    }

    private handleAlphaKilled(alpha: Alpha): void {
        if (!alpha.packRecordId) return;

        const entry = this.activePacks.get(alpha.packRecordId);
        if (!entry) return;

        if (entry.alpha === alpha) {
            entry.alpha = null;
            entry.record.alphaAlive = false;
            this.worldState.decrementBlightPopulation(1);
            this.worldState.updatePack(entry.record);
            this.awarenessSystem.unregisterEnemy(alpha);
            if (typeof (this.enemyPool as any).remove === 'function') {
                this.enemyPool.remove(alpha, false, false);
            }
            alpha.destroy();
            this.checkPackExtinct(entry);
        }
    }

    private checkPackExtinct(entry: ActivePackEntry): void {
        if (entry.record.alive <= 0 && !entry.record.alphaAlive) {
            console.log(`[SpawnSystem] Pack ${entry.record.id} cleared at [${entry.record.homeR}, ${entry.record.homeC}].`);
            this.scene.events.emit(Events.PACK_CLEARED, entry.record);
            this.packManager.removePack(entry.pack);
            this.activePacks.delete(entry.record.id);
        }
    }

    public getActivePacks(): Map<string, ActivePackEntry> {
        return this.activePacks;
    }

    public destroy(): void {
        if (this.scene?.events) {
            this.scene.events.off(Events.STALKER_DEFEATED, this.onStalkerDefeatedBound);
            this.scene.events.off(Events.ALPHA_KILLED, this.onAlphaKilledBound);
        }
        for (const packId of Array.from(this.activePacks.keys())) {
            this.despawnPack(packId);
        }
        this.activePacks.clear();
    }
}
