import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MainScene } from './scenes/MainScene';
import { CombatScene } from './scenes/CombatScene';
import { NetworkManager } from './network/NetworkManager';

const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    width: 600,
    height: 600,
    parent: 'game-container',
    backgroundColor: '#111111',
    pixelArt: true,
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { x: 0, y: 0 },
            debug: false
        }
    },
    scene: [BootScene, MainScene, CombatScene],
    input: { gamepad: true }
};

async function initGame() {
    console.log('[Blightmind] Securing Network Coil...');
    await NetworkManager.initialize();
    new Phaser.Game(config);
    console.log('[Blightmind] Systems live.');
}

initGame();

