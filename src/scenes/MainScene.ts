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
        
        // Solid Background for orientation
        this.add.rectangle(0, 0, WorldState.GRID_SIZE * this.cellSize + this.margin * 2, WorldState.GRID_SIZE * this.cellSize + this.margin * 2, 0x0a0a0a)
            .setOrigin(0).setAlpha(0.5);

        this.gridGraphics = this.add.graphics();
        
        // Initial Camera Setup
        this.cameras.main.setZoom(1); 
        const centerPos = (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin;
        this.cameras.main.centerOn(centerPos, centerPos);

        // UI Layer
        this.add.text(width / 2, 40, 'GLOBAL TERRITORY OVERVIEW', { fontSize: '24px', color: '#fff' })
            .setOrigin(0.5).setScrollFactor(0).setDepth(10);
        
        // Debug Layer
        const debugText = this.add.text(20, height - 20, 'CENTER: LOADING...', { fontSize: '14px', color: '#fff' })
            .setOrigin(0, 1).setScrollFactor(0).setDepth(15);

        this.minimap = new Minimap(this, width - 60, height - 60, this.worldState);
        this.minimap.setDepth(10);

        this.events.on('update', () => {
             debugText.setText(`CAMERA: [${Math.floor(this.cameras.main.scrollX)}:${Math.floor(this.cameras.main.scrollY)}] TR: [${this.worldState.getInventory().supplies}]`);
        });

        this.renderGrid();



        this.events.on('wake', () => {
            this.renderGrid();
            this.minimap.updateMap();
        });

        this.events.on('resume', () => {
            this.renderGrid();
            this.minimap.updateMap();
        });
        
        this.input.keyboard?.on('keydown-R', () => {
            console.log('[MainScene] Emergency State Purge initiated.');
            localStorage.clear();
            window.location.reload();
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
        // Only allow strategic panning if no active combat overlay is present
        const isCombat = this.scene.isActive('CombatScene');
        
        if (!isCombat) {
            const input = this.inputManager.poll();
            const cam = this.cameras.main;
            const panSpeed = 10;

            if (input.moveX !== 0) cam.scrollX += input.moveX * panSpeed;
            if (input.moveY !== 0) cam.scrollY += input.moveY * panSpeed;
        }

        // Always render grid (even if combat is on top) so the background stays synced
        this.renderGrid();
    }

    private renderGrid() {
        if (!this.gridGraphics) return;
        this.gridGraphics.clear();
        
        const grid = this.worldState.getGrid();
        const cam = this.cameras.main;
        const chunkSize = 20;
        
        // Chunk-based Culling
        // Ensure cam bounds are valid (first frame check)
        const vw = Math.max(800, cam.worldView.width);
        const vh = Math.max(600, cam.worldView.height);
        const vx = cam.worldView.x || (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin - 400;
        const vy = cam.worldView.y || (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin - 300;

        const startChunkX = Math.max(0, Math.floor((vx - this.margin) / (this.cellSize * chunkSize)));
        const endChunkX = Math.min(4, Math.ceil((vx + vw - this.margin) / (this.cellSize * chunkSize)));
        const startChunkY = Math.max(0, Math.floor((vy - this.margin) / (this.cellSize * chunkSize)));
        const endChunkY = Math.min(4, Math.ceil((vy + vh - this.margin) / (this.cellSize * chunkSize)));

        for (let cy = startChunkY; cy <= endChunkY; cy++) {
            for (let cx = startChunkX; cx <= endChunkX; cx++) {
                this.renderChunk(cx, cy, grid, chunkSize);
            }
        }
    }


    private renderChunk(cx: number, cy: number, grid: any[][], size: number) {
        const startR = cy * size;
        const startC = cx * size;

        for (let r = startR; r < startR + size; r++) {
            for (let c = startC; c < startC + size; c++) {
                if (r >= WorldState.GRID_SIZE || c >= WorldState.GRID_SIZE) continue;
                
                const cell = grid[r][c];
                const x = this.margin + c * this.cellSize;
                const y = this.margin + r * this.cellSize;

                let color = 0x222222;
                if (cell.owner === Owner.HUMAN) color = 0x44ff44;
                else if (cell.owner === Owner.BLIGHT) color = 0x880088;
                else if (cell.owner === Owner.MOUNTAIN) color = 0x555555;
                else if (cell.owner === Owner.WATER) color = 0x000088;

                this.gridGraphics!.fillStyle(color, 1.0);
                this.gridGraphics!.fillRect(x, y, this.cellSize - 1, this.cellSize - 1);
                
                if (cell.owner === Owner.BLIGHT && this.isAdjacentToHuman(r, c)) {
                    this.gridGraphics!.lineStyle(2, 0xffff00);
                    this.gridGraphics!.strokeRect(x, y, this.cellSize - 1, this.cellSize - 1);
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
            // Calculate absolute world coordinates for combat spawn
            const worldX = this.margin + col * this.cellSize + (this.cellSize / 2);
            const worldY = this.margin + row * this.cellSize + (this.cellSize / 2);

            console.log(`[MainScene] Tactical Deployment to Sector ${row}:${col} at [${worldX}:${worldY}]`);
            
            // Sync strategic camera to deployment point
            this.cameras.main.centerOn(worldX, worldY);

            // Seamless Overlay: Launch combat ADDITIVELY (MainScene stays active)
            this.scene.launch('CombatScene', { cell, spawnX: worldX, spawnY: worldY });
        }
    }
}

