import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { SpiderBot } from '../entities/SpiderBot';
import { TrapCounts, TrapInventory } from '../traps/TrapInventory';
import { NetworkManager } from '../network/NetworkManager';
import { Events } from '../config/Events';

interface WeaversWatchInitData {
    spiderBot?: SpiderBot;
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
    private trapInventory!: TrapInventory;

    // Persistent UI elements that update each frame
    private cooldownText: Phaser.GameObjects.Text | null = null;
    private modeText: Phaser.GameObjects.Text | null = null;
    private heatZoneGraphics: Phaser.GameObjects.Graphics | null = null;
    private heatZoneCountText: Phaser.GameObjects.Text | null = null;
    private trapItemTexts: Phaser.GameObjects.Text[] = [];
    private upgradeStatusTexts: Phaser.GameObjects.Text[] = [];

    constructor() {
        super('WeaversWatch');
    }

    public init(data: WeaversWatchInitData = {}) {
        this.worldState = this.registry.get('worldState');
        this.spiderBot = data.spiderBot ?? null;
        this.trapInventory = TrapInventory.forPlayer(NetworkManager.me(), this.worldState);
    }

    public create() {
        if (typeof this.scene?.bringToTop === 'function') {
            this.scene.bringToTop('WeaversWatch');
        }
        const { width, height } = this.scale;

        // Backdrop
        this.add.rectangle(width / 2, height / 2, width, height, 0x05080d, 0.82).setScrollFactor(0);
        this.add.text(width / 2, 32, "WEAVER'S WATCH", {
            fontSize: '22px',
            color: '#d7f6ff',
            fontStyle: 'bold'
        }).setOrigin(0.5).setScrollFactor(0);

        // Panel frames
        this.renderPanel(24, 70, 220, 170, 'Sparky');
        this.renderPanel(264, 70, 220, 170, 'Trap Inventory');
        this.renderPanel(504, 70, 272, 280, 'Map Table');
        this.renderPanel(24, 260, 460, 140, 'Upgrades');

        // Build interactive panels
        this.buildSparkyPanel(36, 104);
        this.buildTrapPanel(276, 104);
        this.buildMapPanel(516, 104);
        this.buildUpgradePanel(36, 294);

        // Close button in top-right
        const closeBtn = this.add.text(width - 48, 24, '[ X ]', {
            fontSize: '16px',
            color: '#8dd8ff',
            fontStyle: 'bold'
        }).setScrollFactor(0).setInteractive({ useHandCursor: true });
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

        this.add.text(x, y, `Threads: ${threads}`, {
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
                    console.log(`[WeaversWatch] Upgrade purchased: ${upg.label}`);
                    this.cameras.main.flash(200, 100, 200, 255);
                } else {
                    console.log('[WeaversWatch] Insufficient Threads.');
                }
            });

            btn.on('pointerover', () => btn.setColor('#ffffff'));
            btn.on('pointerout', () => btn.setColor('#88ddff'));

            const statusText = this.add.text(x + 280, btnY + 2, upg.statusFn(), style).setScrollFactor(0);
            this.upgradeStatusTexts.push(statusText);
            // Store statusFn for update
            (statusText as any)._statusFn = upg.statusFn;
        });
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
                this.cooldownText.setText(`Cooldown: ${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`);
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

        // Heat zone pulsing overlay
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
            const grid = this.worldState.getGrid();

            if (taggedLocations.length > 0) {
                for (const loc of taggedLocations) {
                    const hx = mapX + loc.c * cellSize;
                    const hy = mapY + loc.r * cellSize;
                    // Fades over 10 min (600,000 ms)
                    const fade = Math.max(0.1, 1 - (loc.ageMs / (10 * 60 * 1000)));
                    const alpha = fade * (0.3 + pulse * 0.4);

                    this.heatZoneGraphics!.fillStyle(0xff3355, alpha);
                    this.heatZoneGraphics!.fillCircle(hx, hy, 5);
                    this.heatZoneGraphics!.fillStyle(0xff1144, alpha * 0.45);
                    this.heatZoneGraphics!.fillCircle(hx, hy, 9);
                    zoneCount++;
                }
            } else {
                const taggedIds = this.worldState.getTaggedEnemyIds();
                taggedIds.forEach((_id: string) => {
                    const hash = this.simpleHash(_id);
                    const r = hash % WorldState.GRID_SIZE;
                    const c = (hash * 7 + 13) % WorldState.GRID_SIZE;
                    if (grid[r]?.[c]?.discovered) {
                        const hx = mapX + c * cellSize;
                        const hy = mapY + r * cellSize;
                        const alpha = 0.3 + pulse * 0.4;

                        this.heatZoneGraphics!.fillStyle(0xff4488, alpha);
                        this.heatZoneGraphics!.fillCircle(hx, hy, 6);
                        this.heatZoneGraphics!.fillStyle(0xff2266, alpha * 0.5);
                        this.heatZoneGraphics!.fillCircle(hx, hy, 10);
                        zoneCount++;
                    }
                });
            }

            if (this.heatZoneCountText) {
                this.heatZoneCountText.setText(`Tagged Heat Zones: ${zoneCount}`);
            }
        }

        // Live trap counts
        this.refreshTrapPanel();

        // Upgrade status texts
        this.upgradeStatusTexts.forEach(text => {
            const fn = (text as any)._statusFn;
            if (fn) text.setText(fn());
        });
    }

    private simpleHash(str: string): number {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = ((hash << 5) - hash) + str.charCodeAt(i);
            hash |= 0;
        }
        return Math.abs(hash);
    }
}
