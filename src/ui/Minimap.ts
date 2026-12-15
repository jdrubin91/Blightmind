import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { GameConfig } from '../config/GameConfig';
import { Owner } from '../types';

/**
 * Minimap (Global Navigation)
 * 
 * Renders a 1:1 pixel representation of the 100x100 world grid.
 * Lives in HudScene (zoom 1.0) so it stays unclipped regardless of MainScene camera zoom.
 */
export class Minimap extends Phaser.GameObjects.Container {
    private graphics: Phaser.GameObjects.Graphics;
    private worldState: WorldState;
    private size: number = GameConfig.ui.minimapSize;

    constructor(scene: Phaser.Scene, x: number, y: number, worldState: WorldState) {
        super(scene, x, y);
        this.worldState = worldState;

        const bg = scene.add.rectangle(0, 0, this.size + 4, this.size + 4, 0x000000);
        bg.setStrokeStyle(2, 0xffffff);
        this.add(bg);

        this.graphics = scene.add.graphics({ x: -this.size / 2, y: -this.size / 2 });
        this.add(this.graphics);

        this.updateMap();
        this.setScrollFactor(0);
        scene.add.existing(this);
    }

    public updateMap() {
        this.graphics.clear();
        const grid = this.worldState.getGrid();
        const pixelSize = this.size / WorldState.GRID_SIZE;

        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                const cell = grid[r][c];
                
                // Fog of War on Minimap
                if (!cell.discovered) continue;

                let color = 0x222222;
                if (cell.owner === Owner.HUMAN) color = 0x44ff44;
                else if (cell.owner === Owner.BLIGHT) color = 0x880088;
                else if (cell.owner === Owner.MOUNTAIN) color = 0x555555;
                else if (cell.owner === Owner.WATER) color = 0x000088;

                this.graphics.fillStyle(color, 1.0);
                this.graphics.fillRect(c * pixelSize, r * pixelSize, pixelSize, pixelSize);
            }
        }
    }
}

