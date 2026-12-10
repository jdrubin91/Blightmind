import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { DebugFlags } from '../config/DebugFlags';
import { Events } from '../config/Events';

/**
 * HudScene
 * 
 * Crisp, non-zoomed overlay scene (zoom 1.0) providing diegetic and tactical status:
 * - Scarf Integrity (Health)
 * - Active Arrow Type & Tracking Charges
 * - Thread balance
 * - Active Trap & inventory counts
 * - Sparky Ancient Light (Panic Stun) readiness
 * - Contextual Interaction Prompt (`[E] ...`)
 * - Debug telemetry when `?debug=1`
 */
export class HudScene extends Phaser.Scene {
    private scarfText!: Phaser.GameObjects.Text;
    private arrowText!: Phaser.GameObjects.Text;
    private threadText!: Phaser.GameObjects.Text;
    private trapText!: Phaser.GameObjects.Text;
    private sparkyText!: Phaser.GameObjects.Text;
    private promptText!: Phaser.GameObjects.Text;
    private debugText?: Phaser.GameObjects.Text;

    constructor() {
        super('HudScene');
    }

    public create(): void {
        const width = this.cameras.main.width;
        const height = this.cameras.main.height;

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

        // Top Right: Economy & Companion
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

        // Bottom Center: Interaction Prompt
        this.promptText = this.add.text(width / 2, height - 70, '', {
            fontFamily: 'monospace',
            fontSize: '18px',
            color: '#ffffaa',
            backgroundColor: '#231d30ee',
            padding: { x: 16, y: 8 }
        })
            .setOrigin(0.5)
            .setVisible(false);

        // Debug overlay
        if (DebugFlags.isDebug) {
            this.debugText = this.add.text(20, height - 40, 'DEBUG MODE ACTIVE', {
                fontFamily: 'monospace',
                fontSize: '12px',
                color: '#66ff88',
                backgroundColor: '#0b0a10cc',
                padding: { x: 6, y: 4 }
            });
        }

        // Global event listeners
        this.game.events.on(Events.HUD_PROMPT, (prompt: string) => {
            if (prompt) {
                this.promptText.setText(prompt);
                this.promptText.setVisible(true);
            } else {
                this.promptText.setVisible(false);
            }
        });

        this.events.on('shutdown', () => {
            this.game.events.off(Events.HUD_PROMPT);
        });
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
        const activeScene = (dungeonScene?.scene?.isActive() ? dungeonScene : mainScene);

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
            const px = Math.floor(activeScene.player.x / 40);
            const py = Math.floor(activeScene.player.y / 40);
            this.debugText.setText(`DEBUG | POS: [${px}:${py}] FPS: ${Math.round(this.game.loop.actualFps)}`);
        }
    }
}
