import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Owner, TerritoryCell } from '../types';
import { InputManager } from '../core/InputManager';
import { Minimap } from '../ui/Minimap';
import { Player } from '../entities/Player';
import { CombatEngine } from '../core/CombatEngine';

/**
 * MainScene (Tactical Grid View) — Now with Infinite Horizon Exploration
 * 
 * Displays the 100x100 territory with player-following and fog of war.
 */
export class MainScene extends Phaser.Scene {
    private worldState!: WorldState;
    private inputManager!: InputManager;
    private combatEngine!: CombatEngine;
    private minimap!: Minimap;
    private player!: Player;
    
    private gridGraphics: Phaser.GameObjects.Graphics | null = null;
    private cellSize: number = 40;
    private margin: number = 80;
    private fragment: Phaser.GameObjects.Arc | null = null;
    private fragmentPos: { x: number, y: number } | null = null;

    constructor() {
        super('MainScene');
    }

    public init() {
        this.worldState = this.registry.get('worldState');
        this.inputManager = new InputManager(this);
        this.combatEngine = new CombatEngine(this);
        console.log('[MainScene] Infinite Horizon initialized.');
    }

    public create() {
        const { width, height } = this.scale;
        const totalSize = 4400; // Unified physics/graphics bounds
        this.physics.world.setBounds(0, 0, totalSize, totalSize);
        this.cameras.main.setBounds(0, 0, totalSize, totalSize);
        
        // Solid Background
        this.add.rectangle(0, 0, totalSize, totalSize, 0x0a0a0a).setOrigin(0);

        this.gridGraphics = this.add.graphics();
        
        // 2. Instantiate Player for direct control
        const centerPos = (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin;
        this.player = new Player(this, centerPos, centerPos, this.combatEngine, this.inputManager);
        this.player.setDepth(5);
        
        // 3. Camera Follow
        this.cameras.main.setZoom(1); 
        this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

        // UI Layer
        this.add.text(width / 2, 40, 'GLOBAL TERRITORY OVERVIEW', { fontSize: '24px', color: '#fff' })
            .setOrigin(0.5).setScrollFactor(0).setDepth(10);
        
        // Debug Layer
        const debugText = this.add.text(20, height - 20, 'CENTER: LOADING...', { fontSize: '14px', color: '#fff' })
            .setOrigin(0, 1).setScrollFactor(0).setDepth(15);

        this.minimap = new Minimap(this, width - 150, height - 150, this.worldState);
        this.minimap.setDepth(10);

        this.events.on('update', () => {
             const px = Math.floor((this.player.x - this.margin) / this.cellSize);
             const py = Math.floor((this.player.y - this.margin) / this.cellSize);
             debugText.setText(`POS: [${px}:${py}] THREADS: [${this.worldState.getInventory().threads}]`);

             // Deep-Pulse Vignette: Distance to nearest tunnel
             this.updateDeepPulse();
        });

        // 6. The Unravelling (60s Real-time siege)
        this.time.addEvent({
            delay: 60000,
            callback: () => this.executeUnravelling(),
            loop: true
        });

        this.renderGrid();

        // 7. Input Listeners
        this.input.keyboard?.on('keydown-R', () => {
            localStorage.clear();
            window.location.reload();
        });

        this.input.keyboard?.on('keydown-E', () => {
            this.tryBuildBeacon();
        });

        this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            if (this.scene.isActive('CombatScene')) return; // Critical Input Lockout

            const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
            const rx = Math.floor((worldPoint.x - this.margin) / this.cellSize);
            const ry = Math.floor((worldPoint.y - this.margin) / this.cellSize);

            if (rx >= 0 && rx < WorldState.GRID_SIZE && ry >= 0 && ry < WorldState.GRID_SIZE) {
                this.deployCombat(rx, ry);
            }
        });

        this.events.on('wake', () => {
            if (this.gridGraphics) this.renderGrid();
            if (this.minimap) this.minimap.updateMap();
        });

        this.events.on('resume', () => {
            if (this.gridGraphics) this.renderGrid();
            if (this.minimap) this.minimap.updateMap();
        });
    }

    private tryBuildBeacon() {
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        const cell = this.worldState.getCell(py, px);
        const inv = this.worldState.getInventory();

        if (cell && cell.owner === Owner.HUMAN && inv.threads >= 50) {
            (this.worldState as any).inventory.threads -= 50;
            this.worldState.addBeacon(py, px);
            console.log(`[MainScene] Heart-Beacon deployed at [${py}:${px}]`);
            this.cameras.main.flash(500, 255, 255, 200);
            this.renderGrid();
        } else {
            console.log('[MainScene] Insufficient threads or invalid location for Beacon.');
        }
    }

    private updateDeepPulse() {
        const tunnels = this.worldState.getTunnels();
        const px = this.player.x;
        const py = this.player.y;
        
        let minDist = 99999;
        tunnels.forEach(t => {
            const tx = this.margin + t.c * this.cellSize;
            const ty = this.margin + t.r * this.cellSize;
            const d = Phaser.Math.Distance.Between(px, py, tx, ty) / this.cellSize;
            if (d < minDist) minDist = d;
        });

        // Threshold 15 cells
        if (minDist < 15) {
            const intensity = 1 - (minDist / 15);
            const pulse = (Math.sin(this.time.now / 300) + 1) / 2; // Rhythmic beat
            this.cameras.main.setBackgroundColor(`rgba(20, 0, 10, ${intensity * pulse * 0.5})`);
        } else {
            this.cameras.main.setBackgroundColor('#1a1a1a');
        }
    }

    private executeUnravelling() {
        const grid = this.worldState.getGrid();
        const beacons = this.worldState.getBeacons();
        const candidates: { r: number, c: number }[] = [];

        // Find boundary human cells
        for (let r = 0; r < WorldState.GRID_SIZE; r++) {
            for (let c = 0; c < WorldState.GRID_SIZE; c++) {
                if (grid[r][c].owner === Owner.HUMAN && this.isAdjacentToBlight(r, c)) {
                    candidates.push({ r, c });
                }
            }
        }

        if (candidates.length > 0) {
            const target = candidates[Math.floor(Math.random() * candidates.length)];
            
            // Check Beacon Protection (Radius 3)
            const isProtected = beacons.some(b => 
                Math.abs(b.r - target.r) <= 3 && Math.abs(b.c - target.c) <= 3
            );

            if (isProtected) {
                console.log(`[MainScene] Beacon protected sector [${target.r}:${target.c}] from the Unravelling.`);
                this.cameras.main.flash(200, 255, 255, 255);
            } else {
                this.worldState.updateCell(target.r, target.c, Owner.BLIGHT);
                console.log(`[MainScene] The Unravelling has consumed sector [${target.r}:${target.c}]!`);
                this.cameras.main.shake(300, 0.005);
            }
            this.renderGrid();
            this.minimap.updateMap();
        }
    }

    private isAdjacentToBlight(r: number, c: number): boolean {
        const neighbors = [[r-1, c], [r+1, c], [r, c-1], [r, c+1]];
        for (const [nr, nc] of neighbors) {
            if (this.worldState.getCell(nr, nc)?.owner === Owner.BLIGHT) return true;
        }
        return false;
    }

    public update() {
        const combatScene = this.scene.get('CombatScene') as any;
        const isCombat = this.scene.isActive('CombatScene');
        
        // Decide which player is our 'Discovery Source'
        let discoverySource = this.player;
        if (isCombat && combatScene && combatScene.player) {
            discoverySource = combatScene.player;
        }

        if (!isCombat) {
            this.player.update();
        }

        // Fog of War: Discovery around the active character (Strategic or Combat)
        const px = Math.floor((discoverySource.x - this.margin) / this.cellSize);
        const py = Math.floor((discoverySource.y - this.margin) / this.cellSize);
        
        let discoveredNew = false;
        for (let r = py - 8; r <= py + 8; r++) {
            for (let c = px - 8; c <= px + 8; c++) {
                if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
                    const cell = this.worldState.getGrid()[r][c];
                    if (cell && !cell.discovered) {
                        this.worldState.discoverCell(r, c);
                        discoveredNew = true;
                    }
                }
            }
        }

        if (discoveredNew) {
            this.minimap.updateMap();
        }

        // 3. Scarf Fragment Check
        if (this.fragmentPos) {
            const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.fragmentPos.x, this.fragmentPos.y);
            if (dist < 40) {
                this.player.recoverFragment();
                this.fragment?.destroy();
                this.fragment = null;
                this.fragmentPos = null;
            }
        }

        this.renderGrid();
    }

    private renderGrid() {
        if (!this.gridGraphics) return;
        this.gridGraphics.clear();
        
        const grid: TerritoryCell[][] = this.worldState.getGrid();
        
        // 4. Procedural Window: Only render around camera center to stay in viewport
        const cam = this.cameras.main;
        const cx = Math.floor((cam.scrollX + cam.width / 2 - this.margin) / this.cellSize);
        const cy = Math.floor((cam.scrollY + cam.height / 2 - this.margin) / this.cellSize);
        const viewDist = 15; // Radius of window

        const startR = Math.max(0, cy - viewDist);
        const endR = Math.min(WorldState.GRID_SIZE - 1, cy + viewDist);
        const startC = Math.max(0, cx - viewDist);
        const endC = Math.min(WorldState.GRID_SIZE - 1, cx + viewDist);

        for (let r = startR; r <= endR; r++) {
            for (let c = startC; c <= endC; c++) {
                const cell = grid[r][c];
                
                // 5. Fog of War: Skip if not discovered
                if (!cell.discovered) continue;

                const x = this.margin + c * this.cellSize;
                const y = this.margin + r * this.cellSize;

                let color = 0x222222;
                if (cell.owner === Owner.HUMAN) color = 0x44ff44;
                else if (cell.owner === Owner.BLIGHT) color = 0x880088;
                else if (cell.owner === Owner.MOUNTAIN) color = 0x555555;
                else if (cell.owner === Owner.WATER) color = 0x000088;

                this.gridGraphics!.fillStyle(color, 1.0);
                this.gridGraphics!.fillRect(x, y, this.cellSize - 1, this.cellSize - 1);
                
                // Render Heart-Beacons
                if (this.worldState.getBeacons().some(b => b.r === r && b.c === c)) {
                    this.gridGraphics!.lineStyle(3, 0xffcc00);
                    this.gridGraphics!.strokeCircle(x + this.cellSize/2, y + this.cellSize/2, this.cellSize/3);
                    this.gridGraphics!.fillStyle(0xffffff, 0.8);
                    this.gridGraphics!.fillCircle(x + this.cellSize/2, y + this.cellSize/2, this.cellSize/6);
                }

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
            const worldX = this.margin + col * this.cellSize + (this.cellSize / 2);
            const worldY = this.margin + row * this.cellSize + (this.cellSize / 2);
            console.log(`[MainScene] Deployment at [${worldX}:${worldY}]`);
            
            // Hide strategic player during combat overlay
            this.player.setVisible(false);
            this.player.setActive(false);

            this.scene.launch('CombatScene', { cell, spawnX: worldX, spawnY: worldY });
        }
    }

    public syncPlayer(x: number, y: number, isDeath: boolean = false) {
        if (this.player) {
            this.player.setPosition(x, y);
            this.player.setVisible(true);
            this.player.setActive(true);
            
            if (isDeath) {
                // Drop a fragment at death position
                this.fragmentPos = { x, y };
                this.fragment = this.add.circle(x, y, 10, 0xff0000).setDepth(4);
                this.add.tween({
                    targets: this.fragment,
                    alpha: 0.3,
                    duration: 500,
                    yoyo: true,
                    repeat: -1
                });
            }

            // Force a camera snap to avoid lerp lag after teleport
            this.cameras.main.centerOn(x, y);
        }
    }
}

