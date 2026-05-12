import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MainScene } from './scenes/MainScene';
import { CombatScene } from './scenes/CombatScene';
import { NexusScene } from './scenes/NexusScene';
import { DungeonScene } from './scenes/DungeonScene';
import { NetworkManager } from './network/NetworkManager';
import { WeaversWatch } from './ui/WeaversWatch';

const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    parent: 'game-container',
    backgroundColor: '#1a1a1a',
    pixelArt: true,
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { x: 0, y: 0 },
            debug: false,
            width: 4400, // Covering the 100x100 grid + margin
            height: 4400
        }
    },
    scene: [BootScene, MainScene, CombatScene, NexusScene, DungeonScene, WeaversWatch],
    input: { gamepad: true }
};

async function initGame() {
    console.log('[Blightmind] Securing Network Coil...');
    await NetworkManager.initialize();
    try {
        console.log('[Blightmind] Phaser Engine Ignition.');
        new Phaser.Game(config);
        console.log('[Blightmind] Systems live.');
    } catch (e) {
        console.error('[Blightmind] Critical Launch Failure:', e);
    }
}

initGame();
