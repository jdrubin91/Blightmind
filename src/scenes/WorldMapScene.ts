import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Owner, TerritoryCell } from '../types';

/**
 * WorldMapScene (Tactical Grid View)
 * 
 * Displays the current state of the 10x10 territory.
 * Players click on a cell to deploy and capture it.
 */
export class WorldMapScene extends Phaser.Scene {
    private worldState!: WorldState;
    private gridGraphics: Phaser.GameObjects.Graphics | null = null;
    private cellSize: number = 40;
    private margin: number = 80;

    constructor() {
        super('WorldMapScene');
    }

    public init() {
        this.worldState = this.registry.get('worldState');
        console.log('[WorldMapScene] Entering territory overview.');
    }

    public create() {
        const { width, height } = this.scale;
        this.add.text(width / 2, 40, 'GLOBAL TERRITORY OVERVIEW', { fontSize: '24px', color: '#fff' }).setOrigin(0.5);
        this.add.text(width / 2, height - 40, 'CLICK A BLIGHT CELL TO DEPLOY', { fontSize: '14px', color: '#999' }).setOrigin(0.5);

        this.gridGraphics = this.add.graphics();
        this.renderGrid();

        this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            const rx = Math.floor((pointer.x - this.margin) / this.cellSize);
            const ry = Math.floor((pointer.y - this.margin) / this.cellSize);

            if (rx >= 0 && rx < 10 && ry >= 0 && ry < 10) {
                this.deployCombat(rx, ry);
            }
        });
    }

    private renderGrid() {
        this.gridGraphics?.clear();
        const grid = this.worldState.getGrid();

        for (let r = 0; r < 10; r++) {
            for (let c = 0; c < 10; c++) {
                const cell = grid[r][c];
                const x = this.margin + c * this.cellSize;
                const y = this.margin + r * this.cellSize;

                // Color based on owner
                let color = 0x333333; // Default
                if (cell.owner === Owner.HUMAN) color = 0x44ff44; // Green
                else if (cell.owner === Owner.BLIGHT) color = 0x880088; // Purple

                this.gridGraphics?.fillStyle(color, 0.8);
                this.gridGraphics?.fillRect(x, y, this.cellSize - 2, this.cellSize - 2);
                
                // Highlight frontiers (cells the player can invade)
                if (cell.owner === Owner.BLIGHT && this.isAdjacentToHuman(r, c)) {
                    this.gridGraphics?.lineStyle(2, 0xffff00);
                    this.gridGraphics?.strokeRect(x, y, this.cellSize - 2, this.cellSize - 2);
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
            console.log(`[WorldMapScene] Deploying to Sector ${row}:${col}`);
            this.scene.start('CombatScene', { cell });
        }
    }
}
