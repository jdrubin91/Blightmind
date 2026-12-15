import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { DebugFlags } from '../config/DebugFlags';
import { Events } from '../config/Events';
import { GameConfig } from '../config/GameConfig';
import { Minimap } from '../ui/Minimap';

export type HudToastPayload = string | { message: string; durationMs?: number };

/**
 * HudScene
 * 
 * Crisp, non-zoomed overlay scene (zoom 1.0) providing diegetic and tactical status:
 * - Scarf Integrity (Health)
 * - Active Arrow Type & Tracking Charges
 * - Thread balance
 * - Active Trap & inventory counts
 * - Sparky Ancient Light (Panic Stun) readiness
 * - Top-right Overworld Minimap (unclipped at zoom 1.0)
 * - Contextual Interaction Prompt (`[E] ...` via HUD_INTERACT_PROMPT)
 * - Timed Toast Banner (`HUD_PROMPT`)
 * - Debug telemetry when `?debug=1`
 */
export class HudScene extends Phaser.Scene {
    private scarfText!: Phaser.GameObjects.Text;
    private arrowText!: Phaser.GameObjects.Text;
    private threadText!: Phaser.GameObjects.Text;
    private trapText!: Phaser.GameObjects.Text;
    private sparkyText!: Phaser.GameObjects.Text;
    private promptText!: Phaser.GameObjects.Text;
    private toastText!: Phaser.GameObjects.Text;
    private minimap?: Minimap;
    private debugText?: Phaser.GameObjects.Text;
    private toastTimer?: Phaser.Time.TimerEvent;
    private onInteractPromptHandler?: (prompt: string) => void;
    private onHudToastHandler?: (payload: HudToastPayload) => void;
    private onTerritoryUpdatedHandler?: () => void;

    constructor() {
        super('HudScene');
    }

    public create(): void {
        const width = this.cameras?.main?.width ?? 1280;
        const height = this.cameras?.main?.height ?? 720;
        this.cameras?.main?.setZoom?.(1);

        // Top Left: Status block
        this.scarfText = this.add.text(20, 20, 'SCARF: 100 / 100', {
            fontFamily: 'monospace',
            fontSize: '16px',
            color: '#e2d7c5',
            backgroundColor: '#13101bcc',
            padding: { x: 8, y: 4 }
        });

        this.arrowText = this.add.text(20, 52, 'ARROW: DAMAGE [Q]', {
            fontFamily: 'monospace',
            fontSize: '14px',
            color: '#93b589',
            backgroundColor: '#13101bcc',
            padding: { x: 8, y: 4 }
        });

        this.trapText = this.add.text(20, 84, 'TRAPS [T]: [1:VINE(3)] 2:GLASS(3) 3:NOISE(3)', {
            fontFamily: 'monospace',
            fontSize: '13px',
            color: '#b0a6bf',
            backgroundColor: '#13101bcc',
            padding: { x: 8, y: 4 }
        });

        // Top Right: Economy, Companion & Minimap
        this.threadText = this.add.text(width - 20, 20, 'THREADS: 0', {
            fontFamily: 'monospace',
            fontSize: '16px',
            color: '#d0c8b0',
            backgroundColor: '#13101bcc',
            padding: { x: 8, y: 4 }
        }).setOrigin(1, 0);

        this.sparkyText = this.add.text(width - 20, 52, 'SPARKY: READY', {
            fontFamily: 'monospace',
            fontSize: '14px',
            color: '#ffdd66',
            backgroundColor: '#13101bcc',
            padding: { x: 8, y: 4 }
        }).setOrigin(1, 0);

        const worldState: WorldState | undefined = this.registry?.get?.('worldState');
        if (worldState) {
            const minimapSize = GameConfig.ui.minimapSize;
            const pad = GameConfig.ui.minimapPadding;
            const minimapX = width - pad - minimapSize / 2 - 2;
            const minimapY = 92 + minimapSize / 2 + 2;
            this.minimap = new Minimap(this, minimapX, minimapY, worldState);
            this.minimap.setDepth(10);
        }

        // Top Center: Timed Lore / Status Toast Banner
        this.toastText = this.add.text(width / 2, 36, '', {
            fontFamily: 'monospace',
            fontSize: '15px',
            color: '#f3e5c8',
            backgroundColor: '#1b1426e6',
            padding: { x: 14, y: 6 }
        })
            .setOrigin(0.5, 0)
            .setDepth(30)
            .setVisible(false);

        // Bottom Center: Persistent Contextual Interaction Prompt
        this.promptText = this.add.text(width / 2, height - 70, '', {
            fontFamily: 'monospace',
            fontSize: '18px',
            color: '#ffffaa',
            backgroundColor: '#231d30ee',
            padding: { x: 16, y: 8 }
        })
            .setOrigin(0.5)
            .setDepth(25)
            .setVisible(false);

        // Debug overlay
        if (DebugFlags.enabled) {
            this.debugText = this.add.text(20, height - 40, 'DEBUG MODE ACTIVE', {
                fontFamily: 'monospace',
                fontSize: '12px',
                color: '#66ff88',
                backgroundColor: '#0b0a10cc',
                padding: { x: 6, y: 4 }
            });
        }

        // Global event listeners
        this.onInteractPromptHandler = (prompt: string) => {
            if (prompt) {
                this.promptText.setText(prompt);
                this.promptText.setVisible(true);
            } else {
                this.promptText.setVisible(false);
            }
        };
        this.onHudToastHandler = (payload: HudToastPayload) => {
            const message = typeof payload === 'string' ? payload : payload?.message ?? '';
            const durationMs = typeof payload === 'object' && payload !== null ? payload.durationMs : undefined;
            this.showToast(message, durationMs);
        };
        this.onTerritoryUpdatedHandler = () => {
            this.minimap?.updateMap();
        };

        this.game.events.on(Events.HUD_INTERACT_PROMPT, this.onInteractPromptHandler);
        this.game.events.on(Events.HUD_PROMPT, this.onHudToastHandler);
        this.game.events.on(Events.TERRITORY_UPDATED, this.onTerritoryUpdatedHandler);

        this.events?.on?.('shutdown', () => {
            if (this.onInteractPromptHandler) {
                this.game?.events?.off?.(Events.HUD_INTERACT_PROMPT, this.onInteractPromptHandler);
            }
            if (this.onHudToastHandler) {
                this.game?.events?.off?.(Events.HUD_PROMPT, this.onHudToastHandler);
            }
            if (this.onTerritoryUpdatedHandler) {
                this.game?.events?.off?.(Events.TERRITORY_UPDATED, this.onTerritoryUpdatedHandler);
            }
            this.toastTimer?.remove?.(false);
            this.toastTimer = undefined;
        });
    }

    public showToast(message: string, durationMs: number = GameConfig.ui.toastDurationMs): void {
        if (!this.toastText) return;

        this.toastTimer?.remove?.(false);
        this.toastTimer = undefined;
        this.tweens?.killTweensOf?.(this.toastText);

        if (!message) {
            this.toastText.setVisible(false);
            return;
        }

        this.toastText.setText(message);
        this.toastText.setAlpha?.(1);
        this.toastText.setVisible(true);

        if (this.time?.delayedCall) {
            this.toastTimer = this.time.delayedCall(durationMs, () => {
                if (this.tweens?.add) {
                    this.tweens.add({
                        targets: this.toastText,
                        alpha: 0,
                        duration: GameConfig.ui.toastFadeMs,
                        onComplete: () => {
                            this.toastText?.setVisible(false);
                            this.toastText?.setAlpha?.(1);
                        }
                    });
                } else {
                    this.toastText?.setVisible(false);
                }
            });
        }
    }

    public getMinimap(): Minimap | undefined {
        return this.minimap;
    }

    public update(): void {
        const worldState: WorldState = this.registry.get('worldState');
        if (!worldState) return;

        // Sync threads
        const inv = worldState.getInventory();
        this.threadText.setText(`THREADS: ${inv.threads}`);

        // Try reading player & trap state from active scenes
        const mainScene: any = this.scene.get('MainScene');
        const dungeonScene: any = this.scene.get('DungeonScene');
        const inDungeon = Boolean(dungeonScene?.scene?.isActive());
        const activeScene = inDungeon ? dungeonScene : mainScene;

        this.minimap?.setVisible?.(!inDungeon);

        const profile = worldState.getPlayerProfile();
        if (profile?.traps) {
            const selected = activeScene?.getSelectedTrap ? activeScene.getSelectedTrap() : 'vineSnare';
            const vine = selected === 'vineSnare'
                ? `[1:VINE(${profile.traps.vineSnare})]`
                : `1:VINE(${profile.traps.vineSnare})`;
            const glass = selected === 'glassSpikes'
                ? `[2:GLASS(${profile.traps.glassSpikes})]`
                : `2:GLASS(${profile.traps.glassSpikes})`;
            const noise = selected === 'noisemaker'
                ? `[3:NOISE(${profile.traps.noisemaker})]`
                : `3:NOISE(${profile.traps.noisemaker})`;
            this.trapText.setText(`TRAPS [T]: ${vine} ${glass} ${noise}`);
        }

        if (activeScene && activeScene.player) {
            const player = activeScene.player;
            const hp = player.getHealth ? player.getHealth() : 100;
            const maxHp = player.getMaxHealth ? player.getMaxHealth() : 100;
            this.scarfText.setText(`SCARF: ${hp} / ${maxHp}`);

            const arrowType = player.getArrowType ? player.getArrowType() : 'damage';
            const trackingRemaining = player.getTrackingArrows ? player.getTrackingArrows() : 3;
            if (arrowType === 'tracking') {
                this.arrowText.setText(`ARROW: TRACKING (${trackingRemaining}/3) [Q]`);
                this.arrowText.setColor('#88ddff');
            } else {
                this.arrowText.setText(`ARROW: WHITE-ROOT DAMAGE [Q]`);
                this.arrowText.setColor('#93b589');
            }
        }

        if (activeScene && activeScene.spiderBot) {
            const spiderBot = activeScene.spiderBot;
            if (spiderBot.isStunReady && spiderBot.isStunReady()) {
                this.sparkyText.setText('SPARKY: ANCIENT LIGHT READY');
                this.sparkyText.setColor('#ffdd66');
            } else if (spiderBot.getCooldownRemainingMs) {
                const remainingSec = Math.ceil(spiderBot.getCooldownRemainingMs() / 1000);
                const hours = Math.floor(remainingSec / 3600);
                const mins = Math.floor((remainingSec % 3600) / 60);
                this.sparkyText.setText(`SPARKY: RECHARGING (${hours}h ${mins}m)`);
                this.sparkyText.setColor('#887d99');
            }
        }

        if (this.debugText && activeScene && activeScene.player) {
            const px = inDungeon
                ? Math.floor(activeScene.player.x / 32)
                : Math.floor((activeScene.player.x - GameConfig.world.margin) / GameConfig.world.cellSize);
            const py = inDungeon
                ? Math.floor(activeScene.player.y / 32)
                : Math.floor((activeScene.player.y - GameConfig.world.margin) / GameConfig.world.cellSize);
            const fps = Math.round(this.game?.loop?.actualFps ?? 0);
            const pop = worldState.getTotalBlightPopulation();
            const god = DebugFlags.isGodMode ? 'ON' : 'OFF';
            this.debugText.setText(`DEBUG | POS: [${px}:${py}] | POP: ${pop} | GOD: ${god} | FPS: ${fps}`);
        }
    }
}
