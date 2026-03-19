import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { CombatScene } from './scenes/CombatScene';

/**
 * Phaser Game Configuration
 * 
 * Target Platforms: 
 * - Steam Deck (Electron shell uses standard Gamepad API)
 * - Desktop Browser (WASD)
 * - Mobile (Webview / Capacitor - Virtual Joystick ready)
 */
const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    width: 600,
    height: 600,
    parent: 'game-container',
    backgroundColor: '#000000',
    pixelArt: true,
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { x: 0, y: 0 },
            debug: false
        }
    },
    scene: [
        BootScene,
        WorldMapScene,
        CombatScene
    ],
    input: {
        gamepad: true
    }
};

new Phaser.Game(config);
console.log('[Blightmind] Bootstrap sequence complete. System online.');
