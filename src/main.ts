import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { TitleScene } from './scenes/TitleScene';
import { PlayScene } from './scenes/PlayScene';
import { V3HudScene } from './scenes/V3HudScene';
import { MainScene } from './scenes/MainScene';
import { HudScene } from './scenes/HudScene';
import { DungeonScene } from './scenes/DungeonScene';
import { EndingScene } from './scenes/EndingScene';
import { NetworkManager } from './network/NetworkManager';
import { WeaversWatch } from './ui/WeaversWatch';

const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game-container',
    backgroundColor: '#0b0a10',
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 1280,
        height: 720
    },
    render: {
        pixelArt: true,
        roundPixels: true,
        antialias: false
    },
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { x: 0, y: 0 },
            debug: false
        }
    },
    scene: [BootScene, PreloadScene, TitleScene, PlayScene, V3HudScene, MainScene, HudScene, DungeonScene, WeaversWatch, EndingScene],
    input: { gamepad: true, activePointers: 4 }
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
