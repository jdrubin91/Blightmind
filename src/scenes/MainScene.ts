import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Owner } from '../types';
import { InputManager } from '../core/InputManager';
import { Minimap } from '../ui/Minimap';

/**
 * MainScene (Tactical Grid View)
 * 
 * Displays the current state of the 50x50 territory with panning and culling.
 */
export class MainScene extends Phaser.Scene {
    private worldState!: WorldState;
    private inputManager!: InputManager;
    private minimap!: Minimap;
    private gridGraphics: Phaser.GameObjects.Graphics | null = null;
    private cellSize: number = 40;
    private margin: number = 80;

    constructor() {
        super('MainScene');
    }

    public init() {
        this.worldState = this.registry.get('worldState');
        this.inputManager = new InputManager(this);
        console.log('[MainScene] Strategic scope expanded to 50x50.');
    }

    public create() {
        const { width, height } = this.scale;
        
        this.gridGraphics = this.add.graphics();
        
        // Initial Camera Setup
        this.cameras.main.setZoom(1); // Zoom out to see more by default
        const centerPos = (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin;
        this.cameras.main.centerOn(centerPos, centerPos);

        // UI Layer
        this.add.text(width / 2, 40, 'GLOBAL TERRITORY OVERVIEW', { fontSize: '24px', color: '#fff' })
            .setOrigin(0.5).setScrollFactor(0);
        
        // Minimap in bottom-right
        this.minimap = new Minimap(this, width - 60, height - 60, this.worldState);

        this.renderGrid();

        this.events.on('wake', () => {
            this.renderGrid();
            this.minimap.updateMap();
        });
        
        this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
            const rx = Math.floor((worldPoint.x - this.margin) / this.cellSize);
            const ry = Math.floor((worldPoint.y - this.margin) / this.cellSize);

            if (rx >= 0 && rx < WorldState.GRID_SIZE && ry >= 0 && ry < WorldState.GRID_SIZE) {
                this.deployCombat(rx, ry);
            }
        });
    }

    public update() {
        const input = this.inputManager.poll();
        const cam = this.cameras.main;
        const panSpeed = 10;

        if (input.moveX !== 0) cam.scrollX += input.moveX * panSpeed;
        if (input.moveY !== 0) cam.scrollY += input.moveY * panSpeed;

        // Dynamic Culling: Re-render if camera moved significantly?
        // For simplicity, we redraw on movement OR we could just draw everything once 
        // if Graphics object is persistent, but with 2500 rects, redraw is safer for state sync.
        this.renderGrid();
    }

    private renderGrid() {
        if (!this.gridGraphics) return;
        this.gridGraphics.clear();
        
        const grid = this.worldState.getGrid();
        const cam = this.cameras.main;
        
        // Optimization: Culling
        // Calculate visible bounds
        const startCol = Math.max(0, Math.floor((cam.worldView.x - this.margin) / this.cellSize));
        const endCol = Math.min(WorldState.GRID_SIZE - 1, Math.ceil((cam.worldView.right - this.margin) / this.cellSize));
        const startRow = Math.max(0, Math.floor((cam.worldView.y - this.margin) / this.cellSize));
        const endRow = Math.min(WorldState.GRID_SIZE - 1, Math.ceil((cam.worldView.bottom - this.margin) / this.cellSize));

        for (let r = startRow; r <= endRow; r++) {
            for (let c = startCol; c <= endCol; c++) {
                const cell = grid[r][c];
                const x = this.margin + c * this.cellSize;
                const y = this.margin + r * this.cellSize;

                let color = 0x222222;
                if (cell.owner === Owner.HUMAN) color = 0x44ff44;
                else if (cell.owner === Owner.BLIGHT) color = 0x880088;
                else if (cell.owner === Owner.MOUNTAIN) color = 0x555555;
                else if (cell.owner === Owner.WATER) color = 0x000088;

                this.gridGraphics.fillStyle(color, 1.0);
                this.gridGraphics.fillRect(x, y, this.cellSize - 1, this.cellSize - 1);
                
                if (cell.owner === Owner.BLIGHT && this.isAdjacentToHuman(r, c)) {
                    this.gridGraphics.lineStyle(2, 0xffff00);
                    this.gridGraphics.strokeRect(x, y, this.cellSize - 1, this.cellSize - 1);
                }
            }
        }
    }

    private isAdjacentToHuman(r: number, c: number): boolean {
        const neighbors = [[r-1, c], [r+1, c], [r, c-1], [r, c+1]];
        for (const [nr, nc] of neighbors) {
            if (this.worldState.getCell(nr, nc)?.owner === Owner.HUMAN) return true;
        }
        return false;
    }

    private deployCombat(col: number, row: number) {
        const cell = this.worldState.getCell(row, col);
        if (cell && cell.owner === Owner.BLIGHT && this.isAdjacentToHuman(row, col)) {
            console.log(`[MainScene] Deploying to Sector ${row}:${col}`);
            this.scene.start('CombatScene', { cell });
        }
    }
}
