import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Owner, PackRecord, TerritoryCell } from '../types';
import { GameConfig } from '../config/GameConfig';
import { Events } from '../config/Events';
import { TrapInventory } from '../traps/TrapInventory';
import type { Player } from '../entities/Player';

export interface TerritorySystemOptions {
    cellSize?: number;
    margin?: number;
    onGridChanged?: () => void;
    onBeforeUnravelling?: () => void;
}

export interface BeaconVisualHandle {
    aura?: Phaser.GameObjects.Arc;
    ring?: Phaser.GameObjects.Arc;
    core: Phaser.GameObjects.Arc | Phaser.GameObjects.Sprite | Phaser.GameObjects.Image;
    label?: Phaser.GameObjects.Text;
}

export interface OutpostResupplyResult {
    rechargedTracking: number;
    restockedTraps: number;
    threadsSpent: number;
}

/**
 * TerritorySystem (Phase 4.3 + D11 + D12)
 *
 * Centralizes overworld territory ownership, pack-clear reclamation,
 * 90s real-time Unravelling with protection checks, Heart-Beacon
 * deployment, and D11 forward outpost resupply (free Tracking Arrows +
 * trap restock).
 */
export class TerritorySystem {
    private scene: Phaser.Scene;
    private worldState: WorldState;
    private cellSize: number;
    private margin: number;
    private onGridChanged?: () => void;
    private onBeforeUnravelling?: () => void;

    private beaconVisuals = new Map<string, BeaconVisualHandle>();
    private activeCorruptionRects = new Set<Phaser.GameObjects.Rectangle>();
    private unravellingTimer?: Phaser.Time.TimerEvent;
    private onPackClearedBound?: (packRecord: PackRecord) => void;

    constructor(scene: Phaser.Scene, worldState: WorldState, options: TerritorySystemOptions = {}) {
        this.scene = scene;
        this.worldState = worldState;
        this.cellSize = options.cellSize ?? GameConfig.world.cellSize;
        this.margin = options.margin ?? GameConfig.world.margin;
        this.onGridChanged = options.onGridChanged;
        this.onBeforeUnravelling = options.onBeforeUnravelling;

        this.setupEventListeners();
    }

    private setupEventListeners(): void {
        if (!this.scene?.events || typeof this.scene.events.on !== 'function') return;
        this.onPackClearedBound = (packRecord: PackRecord) => {
            this.handlePackCleared(packRecord);
        };
        this.scene.events.on(Events.PACK_CLEARED, this.onPackClearedBound);
    }

    private emitGameEvent(event: string, payload?: unknown): void {
        const emitter = this.scene?.game?.events ?? this.scene?.events;
        emitter?.emit?.(event, payload);
    }

    public startUnravellingTimer(onBeforeUnravelling?: () => void): void {
        if (onBeforeUnravelling) {
            this.onBeforeUnravelling = onBeforeUnravelling;
        }
        if (this.unravellingTimer) {
            this.unravellingTimer.remove?.(false);
        }
        if (this.scene?.time && typeof this.scene.time.addEvent === 'function') {
            this.unravellingTimer = this.scene.time.addEvent({
                delay: GameConfig.world.unravellingIntervalMs,
                callback: () => this.executeUnravelling(),
                loop: true
            });
        }
    }

    public isCellProtected(r: number, c: number): boolean {
        return this.worldState.isCellProtected(r, c);
    }

    public getUnprotectedFrontier(): TerritoryCell[] {
        return this.worldState.getUnprotectedHumanFrontier();
    }

    /**
     * Phase 4.3: Clearing a pack flips BLIGHT cells within radius 4 of its home
     * to HUMAN, awards +10 threads per newly flipped cell, emits HUD_PROMPT &
     * TERRITORY_UPDATED, and flashes the camera subtly.
     */
    public handlePackCleared(packRecord: PackRecord): number {
        const flipRadius = GameConfig.territory.packClearReclaimRadius;
        const rewardPerCell = GameConfig.territory.packClearThreadRewardPerCell;
        let flippedCount = 0;

        for (let r = packRecord.homeR - flipRadius; r <= packRecord.homeR + flipRadius; r++) {
            for (let c = packRecord.homeC - flipRadius; c <= packRecord.homeC + flipRadius; c++) {
                if (r < 0 || r >= WorldState.GRID_SIZE || c < 0 || c >= WorldState.GRID_SIZE) continue;
                const dist = Math.hypot(r - packRecord.homeR, c - packRecord.homeC);
                if (dist <= flipRadius) {
                    const cell = this.worldState.getCell(r, c);
                    if (cell && cell.owner === Owner.BLIGHT) {
                        this.worldState.updateCell(r, c, Owner.HUMAN, false);
                        this.worldState.getInventory().threads += rewardPerCell;
                        flippedCount++;
                    }
                }
            }
        }

        if (flippedCount > 0) {
            this.onGridChanged?.();
            this.emitGameEvent(Events.TERRITORY_UPDATED);
        }

        this.scene?.cameras?.main?.flash?.(400, 200, 240, 255);
        this.emitGameEvent(Events.HUD_PROMPT, {
            message: 'The Steady Breath falters here.',
            durationMs: 4000
        });

        console.log(
            `[TerritorySystem] Pack cleared at [${packRecord.homeR}, ${packRecord.homeC}]. Reclaimed ${flippedCount} cells (+${flippedCount * rewardPerCell} threads).`
        );
        return flippedCount;
    }

    /**
     * Phase 4.3: Every 90s pick an unprotected HUMAN frontier cell adjacent to BLIGHT,
     * skipping Hollow Haven base core, purifiedZones, and radius-3 Heart-Beacon zones.
     * Flips chosen cell to BLIGHT and animates a subtle 1s alpha tween on the cell.
     */
    public executeUnravelling(): { r: number; c: number } | null {
        this.onBeforeUnravelling?.();

        const candidates = this.getUnprotectedFrontier();
        if (candidates.length === 0) {
            console.log('[TerritorySystem] All frontier sectors held against the Unravelling.');
            return null;
        }

        const target = candidates[Math.floor(Math.random() * candidates.length)];
        this.worldState.updateCell(target.row, target.col, Owner.BLIGHT, false);
        this.onGridChanged?.();
        this.emitGameEvent(Events.TERRITORY_UPDATED);
        this.animateCorruptionPulse(target.row, target.col);
        this.scene?.cameras?.main?.shake?.(250, 0.004);

        console.log(`[TerritorySystem] The Unravelling has consumed sector [${target.row}:${target.col}].`);
        return { r: target.row, c: target.col };
    }

    private animateCorruptionPulse(r: number, c: number): void {
        if (!this.scene?.add || typeof this.scene.add.rectangle !== 'function') return;

        const cx = this.margin + c * this.cellSize + this.cellSize / 2;
        const cy = this.margin + r * this.cellSize + this.cellSize / 2;
        const pulseRect = this.scene.add
            .rectangle(cx, cy, this.cellSize, this.cellSize, 0x7c368d, 0.8)
            .setDepth(3);

        this.activeCorruptionRects.add(pulseRect);

        const tweenAdd = this.scene.tweens?.add?.bind(this.scene.tweens)
            ?? (this.scene.add as any)?.tween?.bind(this.scene.add);

        if (typeof tweenAdd === 'function') {
            tweenAdd({
                targets: pulseRect,
                alpha: 0,
                duration: 1000,
                ease: 'Sine.easeOut',
                onComplete: () => {
                    this.activeCorruptionRects.delete(pulseRect);
                    pulseRect.destroy?.();
                }
            });
        } else {
            this.activeCorruptionRects.delete(pulseRect);
            pulseRect.destroy?.();
        }
    }

    public canPlaceBeacon(r: number, c: number): { ok: boolean; reason?: string } {
        const beacons = this.worldState.getBeacons();
        if (beacons.length >= GameConfig.territory.maxBeacons) {
            return { ok: false, reason: `Maximum ${GameConfig.territory.maxBeacons} Beacons deployed.` };
        }
        if (beacons.some(b => b.r === r && b.c === c)) {
            return { ok: false, reason: 'A Heart-Beacon already anchors this sector.' };
        }
        const cell = this.worldState.getCell(r, c);
        if (!cell || cell.owner !== Owner.HUMAN) {
            return { ok: false, reason: `Requires ${GameConfig.territory.beaconThreadCost} threads on Human ground.` };
        }
        const inv = this.worldState.getInventory();
        if (inv.threads < GameConfig.territory.beaconThreadCost) {
            return { ok: false, reason: `Requires ${GameConfig.territory.beaconThreadCost} threads on Human ground.` };
        }
        return { ok: true };
    }

    public placeBeacon(r: number, c: number): boolean {
        const check = this.canPlaceBeacon(r, c);
        if (!check.ok) {
            if (check.reason) {
                this.emitGameEvent(Events.HUD_PROMPT, check.reason);
            }
            return false;
        }

        const inv = this.worldState.getInventory();
        inv.threads -= GameConfig.territory.beaconThreadCost;
        this.worldState.addBeacon(r, c);
        this.createBeaconVisual(r, c);

        this.scene?.cameras?.main?.flash?.(500, 255, 255, 200);
        this.emitGameEvent(Events.HUD_PROMPT, 'Heart-Beacon anchored.');
        this.onGridChanged?.();
        this.emitGameEvent(Events.TERRITORY_UPDATED);
        this.emitGameEvent(Events.BEACON_PLACED, { r, c });
        console.log(`[TerritorySystem] Heart-Beacon deployed at [${r}:${c}].`);
        return true;
    }

    public placeBeaconAtWorldPos(x: number, y: number): boolean {
        const c = Math.floor((x - this.margin) / this.cellSize);
        const r = Math.floor((y - this.margin) / this.cellSize);
        return this.placeBeacon(r, c);
    }

    public restoreBeacons(): void {
        for (const beacon of this.worldState.getBeacons()) {
            this.createBeaconVisual(beacon.r, beacon.c);
        }
    }

    public createBeaconVisual(r: number, c: number): void {
        const key = `${r}_${c}`;
        if (this.beaconVisuals.has(key)) return;

        const bx = this.margin + c * this.cellSize + this.cellSize / 2;
        const by = this.margin + r * this.cellSize + this.cellSize / 2;
        const auraRadius = this.cellSize * GameConfig.territory.beaconProtectionRadius;

        const hasBeaconTexture = Boolean(this.scene?.textures?.exists?.('beacon'));
        let aura: Phaser.GameObjects.Arc | undefined;
        let ring: Phaser.GameObjects.Arc | undefined;
        let core: Phaser.GameObjects.Arc | Phaser.GameObjects.Sprite | Phaser.GameObjects.Image | undefined;
        let label: Phaser.GameObjects.Text | undefined;

        if (typeof this.scene?.add?.circle === 'function') {
            aura = this.scene.add.circle(bx, by, auraRadius, 0x44d4cc, 0.12).setDepth(2);
            if (!hasBeaconTexture) {
                ring = this.scene.add.circle(bx, by, 13, 0xd8a848, 0.45).setDepth(3);
                core = this.scene.add.circle(bx, by, 9, 0xd0f8ff, 0.95).setDepth(4);
            }
        }

        if (hasBeaconTexture) {
            if (typeof this.scene?.add?.sprite === 'function') {
                const spr = this.scene.add.sprite(bx, by, 'beacon').setDepth(4);
                spr.setOrigin?.(0.5, 0.85);
                if (this.scene?.anims?.exists?.('beacon_lit')) {
                    spr.play?.('beacon_lit');
                }
                core = spr;
            } else if (typeof this.scene?.add?.image === 'function') {
                const img = this.scene.add.image(bx, by, 'beacon').setDepth(4);
                img.setOrigin?.(0.5, 0.85);
                core = img;
            }
        }

        if (!core) return;

        if (typeof this.scene?.add?.text === 'function') {
            label = this.scene.add
                .text(bx, by + 16, 'BEACON', {
                    fontFamily: GameConfig.ui.fontFamily,
                    fontSize: '10px',
                    color: '#b0f0ff',
                    fontStyle: 'bold'
                })
                .setOrigin(0.5)
                .setDepth(4);
        }

        this.beaconVisuals.set(key, { aura, ring, core, label });
    }

    public findNearbyBeacon(
        x: number,
        y: number,
        radiusPx: number = GameConfig.territory.beaconForwardOutpostRadiusPx
    ): { r: number; c: number; x: number; y: number; dist: number } | null {
        let closest: { r: number; c: number; x: number; y: number; dist: number } | null = null;
        let minDist = radiusPx;

        for (const b of this.worldState.getBeacons()) {
            const bx = this.margin + b.c * this.cellSize + this.cellSize / 2;
            const by = this.margin + b.r * this.cellSize + this.cellSize / 2;
            const dist = Math.hypot(x - bx, y - by);
            if (dist <= minDist) {
                minDist = dist;
                closest = { r: b.r, c: b.c, x: bx, y: by, dist };
            }
        }
        return closest;
    }

    /**
     * D11 Forward Outpost Loop:
     * Recharges Tracking Arrows FREE up to GameConfig.bow.trackingCharges (3),
     * and restocks missing traps at GameConfig.traps.restockCost (15T/trap) up to cap.
     */
    public restockAtOutpost(
        player: Pick<Player, 'getTrackingArrows' | 'restockTrackingArrows'>,
        trapInventory: TrapInventory,
        sourceName: string = 'Outpost'
    ): OutpostResupplyResult {
        const maxTracking = GameConfig.bow.trackingCharges;
        const currentTracking = player.getTrackingArrows();
        const rechargedTracking = Math.max(0, maxTracking - currentTracking);
        if (rechargedTracking > 0) {
            player.restockTrackingArrows(maxTracking);
        }

        const inv = this.worldState.getInventory();
        const unitCost = GameConfig.traps.restockCost;
        const missingTraps = trapInventory.getMissingTrapCount();
        const affordable = Math.min(missingTraps, Math.floor(inv.threads / unitCost));
        const restockedTraps = affordable > 0 ? trapInventory.restockUpTo(affordable, false) : 0;
        const threadsSpent = restockedTraps * unitCost;
        if (threadsSpent > 0) {
            inv.threads -= threadsSpent;
        }

        if (rechargedTracking > 0 || restockedTraps > 0) {
            this.scene?.cameras?.main?.flash?.(200, 180, 240, 255);
            const parts: string[] = [];
            if (rechargedTracking > 0) {
                parts.push(`Tracking Arrows recharged (${maxTracking}/${maxTracking})`);
            }
            if (restockedTraps > 0) {
                parts.push(`+${restockedTraps} Traps (-${threadsSpent}T)`);
            }
            this.emitGameEvent(Events.HUD_PROMPT, `${sourceName}: ${parts.join(', ')}.`);
        } else if (missingTraps > 0 && inv.threads < unitCost) {
            this.emitGameEvent(Events.HUD_PROMPT, `Requires ${unitCost} threads per trap.`);
        }

        return { rechargedTracking, restockedTraps, threadsSpent };
    }

    public resolveForwardOutpostInteract(
        player: Pick<Player, 'x' | 'y' | 'getTrackingArrows' | 'restockTrackingArrows'>,
        trapInventory: TrapInventory
    ): { prompt: string; execute: () => void } | null {
        const nearbyBeacon = this.findNearbyBeacon(player.x, player.y);
        if (!nearbyBeacon) return null;

        const maxTracking = GameConfig.bow.trackingCharges;
        const needsTracking = player.getTrackingArrows() < maxTracking;
        const missingTraps = trapInventory.getMissingTrapCount();
        if (!needsTracking && missingTraps === 0) {
            return null;
        }

        const inv = this.worldState.getInventory();
        const unitCost = GameConfig.traps.restockCost;
        const affordable = Math.min(missingTraps, Math.floor(inv.threads / unitCost));
        const trapCostLabel = affordable * unitCost;

        let prompt: string;
        if (needsTracking && affordable > 0) {
            prompt = `[E] Outpost Supply: Recharge Tracking Arrows (Free) & Restock Traps (${trapCostLabel}T)`;
        } else if (needsTracking) {
            prompt = `[E] Outpost Supply: Recharge Tracking Arrows (Free)`;
        } else if (affordable > 0) {
            prompt = `[E] Outpost Supply: Restock Traps (${trapCostLabel}T)`;
        } else {
            prompt = `[E] Outpost Supply (Traps: ${unitCost}T each)`;
        }

        return {
            prompt,
            execute: () => {
                this.restockAtOutpost(player, trapInventory, 'Heart-Beacon');
            }
        };
    }

    public getBeaconVisuals(): Map<string, BeaconVisualHandle> {
        return this.beaconVisuals;
    }

    public destroy(): void {
        if (this.scene?.events && this.onPackClearedBound && typeof this.scene.events.off === 'function') {
            this.scene.events.off(Events.PACK_CLEARED, this.onPackClearedBound);
        }
        this.onPackClearedBound = undefined;

        if (this.unravellingTimer) {
            this.unravellingTimer.remove?.(false);
            this.unravellingTimer = undefined;
        }

        for (const handle of this.beaconVisuals.values()) {
            handle.aura?.destroy?.();
            handle.ring?.destroy?.();
            handle.core?.destroy?.();
            handle.label?.destroy?.();
        }
        this.beaconVisuals.clear();

        for (const rect of this.activeCorruptionRects) {
            rect.destroy?.();
        }
        this.activeCorruptionRects.clear();
    }
}
