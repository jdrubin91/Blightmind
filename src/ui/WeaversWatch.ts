import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { SpiderBot } from '../entities/SpiderBot';
import { TrapCounts, TrapInventory } from '../traps/TrapInventory';
import { NetworkManager } from '../network/NetworkManager';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { ResourceNodeType } from '../systems/LootSystem';

interface WeaversWatchInitData {
    spiderBot?: SpiderBot;
    nearHeartStone?: boolean;
}

/**
 * WeaversWatch — The Weaver's primary diegetic UI
 *
 * Panels:
 *  - Sparky: Real-time cooldown, mode, recall button, upgrade levels
 *  - Trap Inventory: Counts with color-coded availability
 *  - Map Table: 100×100 minimap with tagged enemy heat zones
 *  - Upgrades: Spend PureScarfThread on Sparky upgrades
 */
export class WeaversWatch extends Phaser.Scene {
    private worldState!: WorldState;
    private spiderBot: SpiderBot | null = null;
    private nearHeartStone: boolean = false;
    private trapInventory!: TrapInventory;

    // Persistent UI elements that update each frame
    private cooldownText: Phaser.GameObjects.Text | null = null;
    private modeText: Phaser.GameObjects.Text | null = null;
    private threadsText: Phaser.GameObjects.Text | null = null;
    private heatZoneGraphics: Phaser.GameObjects.Graphics | null = null;
    private heatZoneCountText: Phaser.GameObjects.Text | null = null;
    private echoMindStatusText: Phaser.GameObjects.Text | null = null;
    private scarfMendStatusText: Phaser.GameObjects.Text | null = null;
    private trapItemTexts: Phaser.GameObjects.Text[] = [];
    private upgradeStatusTexts: Phaser.GameObjects.Text[] = [];
    private filterToggleTexts = new Map<ResourceNodeType, Phaser.GameObjects.Text>();

    constructor() {
        super('WeaversWatch');
    }

    public init(data: WeaversWatchInitData = {}) {
        this.worldState = this.registry.get('worldState');
        this.spiderBot = data.spiderBot ?? null;
        this.nearHeartStone = Boolean(data.nearHeartStone);
        this.trapInventory = TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
    }

    public create() {
        if (typeof this.scene?.bringToTop === 'function') {
            this.scene.bringToTop('WeaversWatch');
        }
        const { width, height } = this.scale;
        const offsetX = width > 800 ? Math.round((width - 800) / 2) : 0;
        const offsetY = height > 600 ? Math.round((height - 600) / 2) : 0;

        // Backdrop
        this.add.rectangle(width / 2, height / 2, width, height, 0x05080d, 0.82).setScrollFactor(0);
        const headerY = offsetY > 0 ? offsetY + 38 : 32;
        this.add.text(width / 2, headerY, "WEAVER'S WATCH", {
            fontSize: '22px',
            color: '#d7f6ff',
            fontStyle: 'bold'
        }).setOrigin(0.5).setScrollFactor(0);

        // Panel frames
        this.renderPanel(offsetX + 24, offsetY + 70, 220, 170, 'Sparky');
        this.renderPanel(offsetX + 264, offsetY + 70, 220, 170, 'Trap Inventory');
        this.renderPanel(offsetX + 504, offsetY + 70, 272, 280, 'Map Table');
        this.renderPanel(offsetX + 24, offsetY + 260, 460, 140, 'Upgrades');
        this.renderPanel(offsetX + 24, offsetY + 414, 460, 162, 'Echo-Mind & Heart-Stone');
        this.renderPanel(offsetX + 504, offsetY + 366, 272, 210, 'Auto-Loot Filter');

        // Build interactive panels
        this.buildSparkyPanel(offsetX + 36, offsetY + 104);
        this.buildTrapPanel(offsetX + 276, offsetY + 104);
        this.buildMapPanel(offsetX + 516, offsetY + 104);
        this.buildUpgradePanel(offsetX + 36, offsetY + 294);
        this.buildTelemetryAndHeartStonePanel(offsetX + 36, offsetY + 446);
        this.buildAutoLootFilterPanel(offsetX + 516, offsetY + 400);

        // Close button anchored inside Watch frame header/panel bar, clear of HudScene THREADS:
        const closeX = offsetX + 768;
        const closeY = offsetY > 0 ? headerY : offsetY + 76;
        const closeBtn = this.add.text(closeX, closeY, '[ X ]', {
            fontSize: '16px',
            color: '#8dd8ff',
            fontStyle: 'bold'
        }).setOrigin(1, offsetY > 0 ? 0.5 : 0).setScrollFactor(0).setInteractive({ useHandCursor: true });
        closeBtn.on('pointerdown', () => this.closeWatch());
        closeBtn.on('pointerover', () => closeBtn.setColor('#ffffff'));
        closeBtn.on('pointerout', () => closeBtn.setColor('#8dd8ff'));

        // Close on ESC
        this.input.keyboard?.on('keydown-ESC', () => this.closeWatch());
    }

    private closeWatch() {
        this.game.events.emit(Events.WATCH_CLOSED);
        this.scene.stop('WeaversWatch');
    }

    // ─── Panel frame ──────────────────────────────────────────────────────────

    private renderPanel(x: number, y: number, w: number, h: number, title: string) {
        this.add.rectangle(x + w / 2, y + h / 2, w, h, 0x0f1b24, 0.92).setOrigin(0.5).setScrollFactor(0);
        this.add.text(x + 10, y + 8, title, {
            fontSize: '14px',
            color: '#8dd8ff',
            fontStyle: 'bold'
        }).setScrollFactor(0);
    }

    // ─── Sparky Panel (real-time cooldown + recall) ───────────────────────────

    private buildSparkyPanel(x: number, y: number) {
        const style = { fontSize: '13px', color: '#eef7fb' };

        this.cooldownText = this.add.text(x, y, '', style).setScrollFactor(0);
        this.modeText = this.add.text(x, y + 20, '', style).setScrollFactor(0);

        this.add.text(x, y + 40, [
            `Leg Servos: ${this.spiderBot?.upgrades.legServos ?? 0}`,
            `Capacitor: ${this.spiderBot?.upgrades.capacitorTweak ?? 0}`,
            `Deep-Scan: ${this.spiderBot?.upgrades.deepScan ? 'ONLINE' : 'OFFLINE'}`
        ], style).setScrollFactor(0);

        // Recall button (only visible when detached)
        const recallBtn = this.add.text(x, y + 100, '[ RECALL SPARKY ]', {
            fontSize: '13px',
            color: '#ffcc00',
            fontStyle: 'bold',
            backgroundColor: '#1a2a3a',
            padding: { x: 8, y: 4 }
        }).setScrollFactor(0).setInteractive({ useHandCursor: true });

        recallBtn.on('pointerdown', () => {
            if (this.spiderBot?.isDetached) {
                this.spiderBot.returnToPlayer();
            }
        });

        recallBtn.on('pointerover', () => recallBtn.setColor('#ffffff'));
        recallBtn.on('pointerout', () => recallBtn.setColor('#ffcc00'));

        // Visibility managed in update
        recallBtn.setVisible(this.spiderBot?.isDetached ?? false);
        (this as any)._recallBtn = recallBtn;
    }

    // ─── Trap Panel (color-coded availability) ────────────────────────────────

    private buildTrapPanel(x: number, y: number) {
        this.trapItemTexts = [];
        const traps: TrapCounts = this.trapInventory.getCounts();
        const items: [string, number][] = [
            ['Vine-Snare', traps.vineSnare],
            ['Glass-Spikes', traps.glassSpikes],
            ['Noisemaker', traps.noisemaker]
        ];

        items.forEach(([name, count], i) => {
            const color = count > 0 ? '#66ffaa' : '#ff6666';
            const indicator = count > 0 ? '●' : '○';
            const textObj = this.add.text(x, y + i * 22, `${indicator} ${name}: ${count}`, {
                fontSize: '14px',
                color
            }).setScrollFactor(0);
            this.trapItemTexts.push(textObj);
        });
    }

    private refreshTrapPanel() {
        if (this.trapItemTexts.length < 3 || !this.trapInventory) return;
        const traps: TrapCounts = this.trapInventory.getCounts();
        const items: [string, number][] = [
            ['Vine-Snare', traps.vineSnare],
            ['Glass-Spikes', traps.glassSpikes],
            ['Noisemaker', traps.noisemaker]
        ];
        items.forEach(([name, count], i) => {
            const textObj = this.trapItemTexts[i];
            if (!textObj) return;
            const color = count > 0 ? '#66ffaa' : '#ff6666';
            const indicator = count > 0 ? '●' : '○';
            textObj.setText(`${indicator} ${name}: ${count}`);
            textObj.setColor(color);
        });
    }

    // ─── Map Table Panel (heat zones from tagged enemies) ─────────────────────

    private buildMapPanel(x: number, y: number) {
        // Static grid backdrop
        const map = this.add.graphics().setScrollFactor(0);
        const cellSize = 2;
        const grid = this.worldState.getGrid();

        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                const cell = grid[r][c];
                const color = cell.discovered ? (cell.owner === 'human' ? 0x66ffaa : 0x552255) : 0x0b1116;
                map.fillStyle(color, 1);
                map.fillRect(x + c * cellSize, y + r * cellSize, cellSize, cellSize);
            }
        }

        // Heat zone overlay (updated each frame)
        this.heatZoneGraphics = this.add.graphics().setScrollFactor(0);
        this.heatZoneCountText = this.add.text(x, y + 210, '', {
            fontSize: '12px',
            color: '#eef7fb'
        }).setScrollFactor(0);

        // Store layout position for update loop
        (this as any)._mapPanelX = x;
        (this as any)._mapPanelY = y;
    }

    // ─── Upgrade Panel (interactive spend buttons) ────────────────────────────

    private buildUpgradePanel(x: number, y: number) {
        const style = { fontSize: '13px', color: '#eef7fb' };
        const threads = this.worldState.getInventory().threads;

        this.threadsText = this.add.text(x, y, `Threads: ${threads}`, {
            fontSize: '14px',
            color: '#ffcc88',
            fontStyle: 'bold'
        }).setScrollFactor(0);

        const upgrades: { label: string; cost: number; action: () => void; statusFn: () => string }[] = [
            {
                label: 'Leg Servos +1',
                cost: 100,
                action: () => { if (this.spiderBot) this.spiderBot.upgrades.legServos++; },
                statusFn: () => `Lv ${this.spiderBot?.upgrades.legServos ?? 0}`
            },
            {
                label: 'Capacitor Tweak +1',
                cost: 150,
                action: () => { if (this.spiderBot && this.spiderBot.upgrades.capacitorTweak < 3) this.spiderBot.upgrades.capacitorTweak++; },
                statusFn: () => `Lv ${this.spiderBot?.upgrades.capacitorTweak ?? 0}/3`
            },
            {
                label: 'Deep-Scan',
                cost: 200,
                action: () => { if (this.spiderBot) this.spiderBot.upgrades.deepScan = true; },
                statusFn: () => this.spiderBot?.upgrades.deepScan ? 'ONLINE' : 'OFFLINE'
            }
        ];

        upgrades.forEach((upg, i) => {
            const btnY = y + 24 + i * 28;

            const btn = this.add.text(x, btnY, `[ ${upg.label} — ${upg.cost} threads ]`, {
                fontSize: '13px',
                color: '#88ddff',
                backgroundColor: '#0f1b24',
                padding: { x: 6, y: 3 }
            }).setScrollFactor(0).setInteractive({ useHandCursor: true });

            btn.on('pointerdown', () => {
                const inv = this.worldState.getInventory();
                if (inv.threads >= upg.cost) {
                    inv.threads -= upg.cost;
                    upg.action();
                    this.threadsText?.setText(`Threads: ${inv.threads}`);
                    console.log(`[WeaversWatch] Upgrade purchased: ${upg.label}`);
                    this.cameras.main.flash(200, 100, 200, 255);
                } else {
                    console.log('[WeaversWatch] Insufficient Threads.');
                }
            });

            btn.on('pointerover', () => btn.setColor('#ffffff'));
            btn.on('pointerout', () => btn.setColor('#88ddff'));

            const statusColX = x + 436;
            const statusText = this.add.text(statusColX, btnY + 3, upg.statusFn(), style)
                .setOrigin(1, 0)
                .setScrollFactor(0);
            this.upgradeStatusTexts.push(statusText);
            // Store statusFn for update
            (statusText as any)._statusFn = upg.statusFn;
        });
    }

    // ─── D14 & D15: Echo-Mind Telemetry + Heart-Stone Scarf Mending ───────────

    private buildTelemetryAndHeartStonePanel(x: number, y: number) {
        const dominant = TelemetryBuffer.getDominantAdaptationFrom(this.worldState.getTelemetry());
        const statusMsg = dominant
            ? `ECHO-MIND: ADAPTING TO ${dominant.type.toUpperCase()} (${dominant.percent}%)`
            : 'ECHO-MIND: NO ADAPTATION ACTIVE (<10%)';

        this.echoMindStatusText = this.add.text(x, y, statusMsg, {
            fontSize: '13px',
            color: dominant ? '#e08cff' : '#9ab0bf',
            fontStyle: 'bold'
        }).setScrollFactor(0);

        this.add.text(x, y + 20, 'Counters: Tracking (+25%), White-Root (HOLY), Sparky, Traps', {
            fontSize: '11px',
            color: '#93d5b2'
        }).setScrollFactor(0);

        const profile = this.worldState.getPlayerProfile();
        const mendCost = GameConfig.player.scarfMendCostThreads;
        const mendAmt = GameConfig.player.scarfMendAmount;

        this.scarfMendStatusText = this.add.text(
            x,
            y + 46,
            `Heart-Stone Scarf: ${profile.currentMaxScarf}/${profile.maxScarf}`,
            { fontSize: '12px', color: '#eef7fb' }
        ).setScrollFactor(0);

        const mendBtn = this.add.text(x, y + 70, `[ Mend Lost Scarf (+${mendAmt} Max) — ${mendCost} Threads ]`, {
            fontSize: '12px',
            color: '#ffdd88',
            backgroundColor: '#1a2433',
            padding: { x: 6, y: 4 }
        }).setScrollFactor(0).setInteractive({ useHandCursor: true });

        mendBtn.on('pointerdown', () => {
            this.tryMendScarfFromWatch();
        });
        mendBtn.on('pointerover', () => mendBtn.setColor('#ffffff'));
        mendBtn.on('pointerout', () => mendBtn.setColor('#ffdd88'));
    }

    public tryMendScarfFromWatch(): boolean {
        if (!this.nearHeartStone) {
            console.log('[WeaversWatch] Return near Hollow Haven Heart-Stone to mend lost Scarf.');
            return false;
        }
        const profile = this.worldState.getPlayerProfile();
        const missing = Math.max(0, profile.maxScarf - profile.currentMaxScarf);
        const cost = GameConfig.player.scarfMendCostThreads;
        const inv = this.worldState.getInventory();
        if (missing <= 0 || inv.threads < cost) {
            return false;
        }
        inv.threads -= cost;
        const mended = Math.min(missing, GameConfig.player.scarfMendAmount);
        profile.currentMaxScarf += mended;
        profile.scarf = Math.min(profile.currentMaxScarf, profile.scarf + mended);
        this.worldState.setPlayerProfile(profile);
        this.threadsText?.setText(`Threads: ${inv.threads}`);
        this.scarfMendStatusText?.setText(`Heart-Stone Scarf: ${profile.currentMaxScarf}/${profile.maxScarf}`);
        this.game?.events?.emit?.(Events.SCARF_MENDED, {
            currentMaxScarf: profile.currentMaxScarf,
            scarf: profile.scarf
        });
        this.cameras?.main?.flash?.(200, 180, 220, 255);
        return true;
    }

    // ─── Phase 4.4: Sparky Idle Auto-Loot Filter Toggles ──────────────────────

    private buildAutoLootFilterPanel(x: number, y: number) {
        this.filterToggleTexts.clear();
        this.add.text(x, y, 'Idle Auto-Loot (<=150px):', {
            fontSize: '12px',
            color: '#b0cde0'
        }).setScrollFactor(0);

        const entries: Array<{ type: ResourceNodeType; label: string }> = [
            { type: 'scrap', label: 'Scrap' },
            { type: 'wood', label: 'Wood' },
            { type: 'rubble', label: 'Rubble' }
        ];
        const filter = this.worldState.getAutoLootFilter();

        entries.forEach((entry, idx) => {
            const enabled = filter[entry.type];
            const btn = this.add.text(
                x,
                y + 24 + idx * 28,
                this.formatFilterLabel(entry.label, enabled),
                {
                    fontSize: '13px',
                    color: enabled ? '#66ffaa' : '#ff6666',
                    backgroundColor: '#111d28',
                    padding: { x: 8, y: 4 }
                }
            ).setScrollFactor(0).setInteractive({ useHandCursor: true });

            btn.on('pointerdown', () => {
                const next = this.worldState.toggleAutoLootFilter(entry.type);
                btn.setText(this.formatFilterLabel(entry.label, next));
                btn.setColor(next ? '#66ffaa' : '#ff6666');
            });
            btn.on('pointerover', () => btn.setColor('#ffffff'));
            btn.on('pointerout', () => {
                const curr = this.worldState.getAutoLootFilter()[entry.type];
                btn.setColor(curr ? '#66ffaa' : '#ff6666');
            });
            this.filterToggleTexts.set(entry.type, btn);
        });
    }

    private formatFilterLabel(label: string, enabled: boolean): string {
        return `[${enabled ? 'ON ' : 'OFF'}] ${label}`;
    }

    // ─── Per-frame update ─────────────────────────────────────────────────────

    public update(time: number) {
        // Sparky cooldown (real-time)
        if (this.cooldownText && this.spiderBot) {
            const remainMs = this.spiderBot.getCooldownRemainingMs();
            if (remainMs > 0) {
                const totalSec = Math.ceil(remainMs / 1000);
                const h = Math.floor(totalSec / 3600);
                const m = Math.floor((totalSec % 3600) / 60);
                const s = totalSec % 60;
                const label = h > 0
                    ? `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`
                    : `${m}m ${s.toString().padStart(2, '0')}s`;
                this.cooldownText.setText(`Cooldown: ${label}`);
                this.cooldownText.setColor('#ff8888');
            } else {
                this.cooldownText.setText('Cooldown: READY');
                this.cooldownText.setColor('#66ffaa');
            }
        }

        // Sparky mode
        if (this.modeText && this.spiderBot) {
            this.modeText.setText(`Mode: ${this.spiderBot.isDetached ? 'LOOTING' : 'FOLLOWING'}`);
        }

        // Recall button visibility
        const recallBtn = (this as any)._recallBtn;
        if (recallBtn) {
            recallBtn.setVisible(this.spiderBot?.isDetached ?? false);
        }

        // Heat zone pulsing overlay (Phase 4.5: real-cell blurred heat zones fading over 10 min)
        if (this.heatZoneGraphics) {
            this.heatZoneGraphics.clear();
            const mapX = (this as any)._mapPanelX ?? 516;
            const mapY = (this as any)._mapPanelY ?? 104;
            const cellSize = 2;

            const taggedLocations = typeof this.worldState.getTaggedLocations === 'function'
                ? this.worldState.getTaggedLocations()
                : [];
            const pulse = (Math.sin(time / 400) + 1) / 2; // 0..1 oscillation

            let zoneCount = 0;
            for (const loc of taggedLocations) {
                const hx = mapX + loc.c * cellSize + cellSize / 2;
                const hy = mapY + loc.r * cellSize + cellSize / 2;
                const fade = Math.max(0.08, 1 - (loc.ageMs / GameConfig.world.tagDurationMs));
                const alpha = fade * (0.3 + pulse * 0.4);

                // Layered soft circles create a blurred heat-zone read
                this.heatZoneGraphics.fillStyle(0xff1144, alpha * 0.25);
                this.heatZoneGraphics.fillCircle(hx, hy, 12);
                this.heatZoneGraphics.fillStyle(0xff3355, alpha * 0.55);
                this.heatZoneGraphics.fillCircle(hx, hy, 7);
                this.heatZoneGraphics.fillStyle(0x3fb6b0, alpha * 0.85);
                this.heatZoneGraphics.fillCircle(hx, hy, 3);
                zoneCount++;
            }

            if (this.heatZoneCountText) {
                this.heatZoneCountText.setText(`Tagged Heat Zones: ${zoneCount}`);
            }
        }

        // Live Echo-Mind telemetry
        if (this.echoMindStatusText) {
            const dominant = TelemetryBuffer.getDominantAdaptationFrom(this.worldState.getTelemetry());
            if (dominant) {
                this.echoMindStatusText.setText(`ECHO-MIND: ADAPTING TO ${dominant.type.toUpperCase()} (${dominant.percent}%)`);
                this.echoMindStatusText.setColor('#e08cff');
            } else {
                this.echoMindStatusText.setText('ECHO-MIND: NO ADAPTATION ACTIVE (<10%)');
                this.echoMindStatusText.setColor('#9ab0bf');
            }
        }

        // Live threads & Scarf mend status
        this.threadsText?.setText(`Threads: ${this.worldState.getInventory().threads}`);
        if (this.scarfMendStatusText) {
            const prof = this.worldState.getPlayerProfile();
            this.scarfMendStatusText.setText(`Heart-Stone Scarf: ${prof.currentMaxScarf}/${prof.maxScarf}`);
        }

        // Live trap counts
        this.refreshTrapPanel();

        // Upgrade status texts
        this.upgradeStatusTexts.forEach(text => {
            const fn = (text as any)._statusFn;
            if (fn) text.setText(fn());
        });
    }
}
