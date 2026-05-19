import Phaser from 'phaser';
import { WorldState } from '../core/WorldState';
import { Owner, TerritoryCell } from '../types';
import { InputManager } from '../core/InputManager';
import { Minimap } from '../ui/Minimap';
import { Player } from '../entities/Player';
import { CombatEngine } from '../core/CombatEngine';
import { SpiderBot } from '../entities/SpiderBot';
import { EnemyPool } from '../entities/EnemyPool';
import { TelemetryBuffer } from '../core/TelemetryBuffer';
import { DamageType } from '../types';
import { createFortification, FortificationType } from '../entities/Fortification';
import { BlightNightHorde } from '../entities/BlightNightHorde';
import { HostManager } from '../core/HostManager';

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
    private spiderBot!: SpiderBot;
    private enemies!: EnemyPool;
    private telemetryBuffer!: TelemetryBuffer;
    
    private gridGraphics: Phaser.GameObjects.Graphics | null = null;
    private structureGraphics: Phaser.GameObjects.Graphics | null = null;
    private tileImages: Phaser.GameObjects.Image[] = [];
    private tileImageIndex: number = 0;
    private cellSize: number = 40;
    private margin: number = 80;
    private fragment: Phaser.GameObjects.Arc | null = null;
    private fragmentPos: { x: number, y: number } | null = null;
    private nextSpawnTime: number = 0;
    private heartStone!: Phaser.GameObjects.Arc;
    private heartStoneAura!: Phaser.GameObjects.Arc;
    private heartStoneLabel!: Phaser.GameObjects.Text;
    private selectedFortificationType: FortificationType = 'wall';
    private blightNightHorde: BlightNightHorde[] = [];
    private blightNightActive: boolean = false;

    constructor() {
        super('MainScene');
    }

    public init() {
        this.worldState = this.registry.get('worldState');
        this.inputManager = new InputManager(this);
        this.combatEngine = new CombatEngine(this);
        this.telemetryBuffer = new TelemetryBuffer(this.worldState.getTelemetry());
        console.log('[MainScene] Persistent World Engine initialized.');
    }

    public create() {
        const { width, height } = this.scale;
        const totalSize = (WorldState.GRID_SIZE * this.cellSize) + (this.margin * 2); 
        this.physics.world.setBounds(0, 0, totalSize, totalSize);
        this.cameras.main.setBounds(0, 0, totalSize, totalSize);
        console.log(`[MainScene] Bounds stabilized at ${totalSize}px`);
        
        // No solid background rectangle - allowing canvas transparency/darkness

        this.gridGraphics = this.add.graphics();
        this.gridGraphics.setDepth(1);

        this.structureGraphics = this.add.graphics();
        this.structureGraphics.setDepth(3);
        
        // 2. Instantiate Player & Follower
        const centerPos = (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin;
        this.player = new Player(this, centerPos, centerPos, this.combatEngine, this.inputManager);
        this.player.setDepth(5);
        
        this.spiderBot = new SpiderBot(this, centerPos - 50, centerPos, this.player);
        this.spiderBot.setDepth(5);

        // 3. Enemy Pool
        const resistanceProfile = this.telemetryBuffer.getResistanceProfile();
        this.enemies = new EnemyPool(this, this.player, resistanceProfile);

        this.setupCombatListeners();

        // 4. Camera Follow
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

        this.createHeartStoneVisual(centerPos);

        this.events.on('update', () => {
             const px = Math.floor((this.player.x - this.margin) / this.cellSize);
             const py = Math.floor((this.player.y - this.margin) / this.cellSize);
             debugText.setText(`POS: [${px}:${py}] THREADS: [${this.worldState.getInventory().threads}]`);

             // Deep-Pulse Vignette: Distance to nearest tunnel
             this.updateDeepPulse();

             // Contextual Prompt: Tunnel Descent
             const isNearTunnel = this.worldState.getTunnels().some(t => t.r === py && t.c === px);
             const isPurified = (this.worldState as any).isPurified(py, px);
             
             if (isNearTunnel && !isPurified) {
                 debugText.setText('POS: TUNNEL NEARBY | [PRESS E TO DESCEND]');
                 debugText.setColor('#ff00ff');
             } else {
                 debugText.setColor('#ffffff');
             }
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

        this.input.keyboard?.on('keydown-TAB', () => {
            if (this.scene.isActive('WeaversWatch')) {
                this.scene.stop('WeaversWatch');
            } else {
                this.scene.launch('WeaversWatch', { spiderBot: this.spiderBot });
            }
        });

        this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
            if (this.scene.isActive('NexusScene')) {
                console.log('[MainScene] Interaction blocked: NexusScene active.');
                return; 
            }

            const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
            const rx = Math.floor((worldPoint.x - this.margin) / this.cellSize);
            const ry = Math.floor((worldPoint.y - this.margin) / this.cellSize);

            console.log(`[MainScene] Pointer Click: [${worldPoint.x.toFixed(0)}, ${worldPoint.y.toFixed(0)}] -> Cell [${ry}:${rx}]`);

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

    private createHeartStoneVisual(centerPos: number) {
        this.heartStoneAura = this.add.circle(centerPos, centerPos, 54, 0x66ddff, 0.14).setDepth(3);
        this.heartStone = this.add.circle(centerPos, centerPos, 18, 0xcff7ff, 0.92).setDepth(4);
        this.heartStoneLabel = this.add.text(centerPos, centerPos + 34, 'HEART-STONE', {
            fontSize: '12px',
            color: '#cfefff',
            fontStyle: 'bold'
        }).setOrigin(0.5).setDepth(4);

        this.updateHeartStoneVisual();
    }

    private updateHeartStoneVisual() {
        if (!this.heartStone || !this.heartStoneAura) return;

        const ratio = this.worldState.getHeartStoneHp() / 100;
        const auraRadius = 24 + (ratio * 36);
        const auraAlpha = 0.08 + (ratio * 0.22);

        this.heartStoneAura.setRadius(auraRadius);
        this.heartStoneAura.setFillStyle(0x66ddff, auraAlpha);
        this.heartStone.setFillStyle(ratio > 0.35 ? 0xcff7ff : 0xffaa88, 0.9);

        if (this.heartStoneLabel) {
            this.heartStoneLabel.setText(`HEART-STONE ${Math.ceil(this.worldState.getHeartStoneHp())}/100`);
        }
    }

    private tryBuildBeacon() {
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        
        // Priority 1: Tunnel Descent if standing over one
        const tunnels = this.worldState.getTunnels();
        const onTunnel = tunnels.find(t => t.r === py && t.c === px);
        if (onTunnel && !(this.worldState as any).isPurified(onTunnel.r, onTunnel.c)) {
            this.deployCombat(px, py);
            return;
        }

        if (this.worldState.isBasePerimeterCell(py, px)) {
            this.tryPlaceFortification(py, px);
            return;
        }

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

    private resolveFortificationTypeFromFacing(): FortificationType {
        const fx = this.player.getFacingX();
        const fy = this.player.getFacingY();

        if (fy < 0) return 'wall';
        if (fy > 0) return 'sentryTurret';
        if (fx < 0) return 'spikePit';
        if (fx > 0) return 'pit';
        return this.selectedFortificationType;
    }

    private tryPlaceFortification(row: number, col: number) {
        const existing = this.worldState.getStructureAt(row, col);
        if (existing) {
            return this.tryRepairFortification(existing);
        }

        const type = this.resolveFortificationTypeFromFacing();
        this.selectedFortificationType = type;
        const fortification = createFortification(type);
        const inventory = this.worldState.getInventory();

        if (inventory.threads < fortification.threadCost) {
            console.log('[MainScene] Insufficient threads for base fortification.');
            return false;
        }

        const placed = this.worldState.addStructure(fortification.toRecord(row, col));
        if (!placed) {
            console.log('[MainScene] A fortification already holds this perimeter sector.');
            return false;
        }

        inventory.threads -= fortification.threadCost;
        console.log(`[MainScene] ${fortification.type} raised at Blue Heron Estates [${row}:${col}].`);
        this.cameras.main.flash(250, 180, 220, 255);
        this.renderGrid();
        return true;
    }

    private tryRepairFortification(structure: { id: string; hp: number; maxHp: number; repairCost: number; type: string }) {
        if (structure.hp >= structure.maxHp) {
            console.log('[MainScene] This fortification is already holding steady.');
            return false;
        }

        const inventory = this.worldState.getInventory();
        if (inventory.threads < structure.repairCost) {
            console.log('[MainScene] Insufficient threads to repair the fortification.');
            return false;
        }

        inventory.threads -= structure.repairCost;
        this.worldState.repairStructure(structure.id, Math.ceil(structure.maxHp * 0.35));
        console.log(`[MainScene] ${structure.type} repaired under pressure at Blue Heron Estates.`);
        this.cameras.main.flash(180, 120, 255, 180);
        this.renderGrid();
        return true;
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
        const hostManager = this.registry.get('hostManager') as HostManager;
        if (!this.blightNightActive && hostManager?.shouldTriggerBlightNight()) {
            this.beginBlightNight();
        }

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
            
            // Check Protection: Beacon (Radius 3) or Nexus Purification (Radius 2)
            const isProtected = beacons.some(b => 
                Math.abs(b.r - target.r) <= 3 && Math.abs(b.c - target.c) <= 3
            ) || this.worldState.isPurified(target.r, target.c);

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

    private getBlightNightWaveSize(): number {
        return Math.max(4, 4 + Math.floor(this.worldState.getWorldAgeMs() / (24 * 60 * 60 * 1000)));
    }

    private beginBlightNight() {
        this.blightNightActive = true;
        this.spawnBlightNightHorde(this.getBlightNightWaveSize());
    }

    private spawnBlightNightHorde(count: number) {
        const centerPos = (WorldState.GRID_SIZE * this.cellSize) / 2 + this.margin;
        const target = { x: centerPos, y: centerPos };

        for (let i = 0; i < count; i++) {
            const offsetX = ((i % 4) - 1.5) * 60;
            const offsetY = (Math.floor(i / 4) % 3) * 50;
            const horde = new BlightNightHorde(this, centerPos + 260 + offsetX, centerPos - 180 + offsetY, target);
            this.blightNightHorde.push(horde);
        }
    }

    private isAdjacentToBlight(r: number, c: number): boolean {
        const neighbors = [[r-1, c], [r+1, c], [r, c-1], [r, c+1]];
        for (const [nr, nc] of neighbors) {
            if (this.worldState.getCell(nr, nc)?.owner === Owner.BLIGHT) return true;
        }
        return false;
    }

    public update(time: number, delta: number) {
        if (this.scene.isActive('NexusScene')) return;

        this.player.update();
        this.spiderBot.update(time, delta);
        
        // Overworld Spawning from Tunnels
        if (time > this.nextSpawnTime) {
            this.spawnFromTunnels();
            this.nextSpawnTime = time + 10000; // Spawn every 10s
        }

        // Update all active enemies
        this.enemies.getChildren().forEach((enemy: any) => {
            if (enemy.active) {
                enemy.update(time);
            }
        });

        this.blightNightHorde = this.blightNightHorde.filter(enemy => enemy.active);
        this.blightNightHorde.forEach(enemy => enemy.update());

        // Fog of War: Discovery around the active character
        const px = Math.floor((this.player.x - this.margin) / this.cellSize);
        const py = Math.floor((this.player.y - this.margin) / this.cellSize);
        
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

        this.updateHeartStoneVisual();
        this.renderGrid();
    }

    private setupCombatListeners() {
        this.events.on('player_attack', (hitbox: any) => {
            this.enemies.getChildren().forEach((enemy: any) => {
                if (enemy.active && this.combatEngine.checkHitbox(hitbox, enemy)) {
                    enemy.takeDamage(15, DamageType.SLASH);
                    this.telemetryBuffer.logDamage(DamageType.SLASH, 15);
                }
            });
        });

        this.events.on('stalker_defeated', (enemy: any) => {
            const r = Math.floor((enemy.y - this.margin) / this.cellSize);
            const c = Math.floor((enemy.x - this.margin) / this.cellSize);
            
            // Dynamic Territory Capture
            if (r >= 0 && r < WorldState.GRID_SIZE && c >= 0 && c < WorldState.GRID_SIZE) {
                this.worldState.updateCell(r, c, Owner.HUMAN);
                this.renderGrid();
                this.minimap.updateMap();
            }
        });

        this.events.on('stalker_attack', (enemy: any) => {
            const dist = Phaser.Math.Distance.Between(enemy.x, enemy.y, this.player.x, this.player.y);
            if (dist < 45) {
                const incomingDamage = 10;
                const intercepted = this.spiderBot.checkPreLethalIntercept(this.player.getHealth(), incomingDamage);
                if (!intercepted) {
                    this.player.takeDamage(incomingDamage);
                    console.log('[MainScene] Weaver Child struck by Soot-Walker.');
                }
            }
        });

        this.events.on('player_death', (data: any) => {
            this.syncPlayer(data.x, data.y, true);
        });

        this.events.on('panic_stun', (data: any) => {
            this.enemies.getChildren().forEach((enemy: any) => {
                const dist = Phaser.Math.Distance.Between(data.x, data.y, enemy.x, enemy.y);
                if (dist <= data.radius) (enemy as any).stun(3000);
            });
        });

        this.events.on('spider_bot_request_target', (s: SpiderBot) => {
             const nearest = this.physics.closest(s, this.enemies.getChildren() as any);
             if (nearest) s.performAttack(nearest, this.time.now);
        });

        this.events.on('spider_bot_attack', (enemy: any) => {
             if (enemy && enemy.active) {
                enemy.setTint(0xffcc00);
                this.time.delayedCall(100, () => { if (enemy.active) enemy.setTint(0x660066); });
             }
        });

        this.events.on('enemy_tagged', ({ enemyId }: { enemyId: string }) => {
            this.worldState.tagEnemy(enemyId);
        });
    }

    private spawnFromTunnels() {
        const tunnels = this.worldState.getTunnels();
        tunnels.forEach(t => {
            if (!(this.worldState as any).isPurified(t.r, t.c)) {
                const worldX = this.margin + t.c * this.cellSize + (this.cellSize / 2);
                const worldY = this.margin + t.r * this.cellSize + (this.cellSize / 2);
                
                // Euclidean Distance difficulty scaling
                const dist = Phaser.Math.Distance.Between(t.r, t.c, 50, 50);
                const diff = 1.0 + (dist / 50);
                
                this.enemies.spawn(worldX, worldY, diff);
            }
        });
    }

    private hash2D(x: number, y: number): number {
        const val = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        return val - Math.floor(val);
    }

    private noise2D(x: number, y: number): number {
        const ix = Math.floor(x);
        const iy = Math.floor(y);
        const fx = x - ix;
        const fy = y - iy;

        // Smoothstep interpolation
        const ux = fx * fx * (3.0 - 2.0 * fx);
        const uy = fy * fy * (3.0 - 2.0 * fy);

        const a = this.hash2D(ix, iy);
        const b = this.hash2D(ix + 1, iy);
        const c = this.hash2D(ix, iy + 1);
        const d = this.hash2D(ix + 1, iy + 1);

        return a * (1 - ux) * (1 - uy) +
               b * ux * (1 - uy) +
               c * (1 - ux) * uy +
               d * ux * uy;
    }

    private getTileImage(): Phaser.GameObjects.Image {
        if (this.tileImageIndex < this.tileImages.length) {
            return this.tileImages[this.tileImageIndex++];
        }
        const img = this.add.image(0, 0, 'bush1');
        img.setDepth(2);
        this.tileImages.push(img);
        this.tileImageIndex++;
        return img;
    }

    private renderGrid() {
        if (!this.gridGraphics || !this.structureGraphics) return;
        this.gridGraphics.clear();
        this.structureGraphics.clear();
        this.tileImageIndex = 0;
        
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
                let isNormalTerrain = false;
                let isBlightTerrain = false;

                if (cell.owner === Owner.HUMAN) {
                    color = 0x4e7b3f;
                    isNormalTerrain = true;
                } else if (cell.owner === Owner.BLIGHT) {
                    // Check distance to nearest tunnel to restrict blight tiles to tunnel vicinity
                    const tunnels = this.worldState.getTunnels();
                    let minDist = 99999;
                    tunnels.forEach(t => {
                        const d = Phaser.Math.Distance.Between(r, c, t.r, t.c);
                        if (d < minDist) minDist = d;
                    });

                    if (minDist <= 12) {
                        color = 0x4e465c;
                        isBlightTerrain = true;
                    } else {
                        // Rest of the world renders as healthy green normal terrain
                        color = 0x4e7b3f;
                        isNormalTerrain = true;
                    }
                } else if (cell.owner === Owner.MOUNTAIN) {
                    color = 0x555555;
                } else if (cell.owner === Owner.WATER) {
                    color = 0x000088;
                }

                // Draw background color cell
                this.gridGraphics.fillStyle(color, 1.0);
                this.gridGraphics.fillRect(x, y, this.cellSize, this.cellSize);

                // Place assets randomly based on a deterministic hash and coherent noise maps
                if (isNormalTerrain || isBlightTerrain) {
                    const randVal = this.hash2D(r, c);
                    let tileKey: string = '';
                    
                    if (isNormalTerrain) {
                        const treeNoise = this.noise2D(r * 0.15, c * 0.15);
                        const rockNoise = this.noise2D(r * 0.2, c * 0.2);
                        const flowerNoise = this.noise2D(r * 0.25, c * 0.25);
                        const grassNoise = this.noise2D(r * 0.3, c * 0.3);

                        if (treeNoise > 0.65) {
                            // Clustered forest grove
                            const choices = ['tree1', 'youngtree1', 'sapling1', 'bush1'];
                            tileKey = choices[Math.floor(randVal * choices.length)];
                        } else if (rockNoise > 0.72) {
                            // Rocky outcropping
                            const choices = ['rocks1', 'rocks2', 'dirt1'];
                            tileKey = choices[Math.floor(randVal * choices.length)];
                        } else if (flowerNoise > 0.65) {
                            // Meadow with flowers interspersed in grass
                            if (randVal > 0.4) {
                                tileKey = 'smallflowers1';
                            } else {
                                const choices = ['grass1', 'grass2'];
                                tileKey = choices[Math.floor(randVal * choices.length)];
                            }
                        } else {
                            // General grassy meadows / dirt clusters
                            if (grassNoise > 0.4) {
                                const choices = ['grass1', 'grass2', 'shortgrass1', 'tallgrass1'];
                                tileKey = choices[Math.floor(randVal * choices.length)];
                            } else if (randVal > 0.85) {
                                const choices = ['bush2', 'bush3'];
                                tileKey = choices[Math.floor(randVal * choices.length)];
                            } else {
                                tileKey = 'dirt1';
                            }
                        }
                    } else if (isBlightTerrain) {
                        const blightRiftNoise = this.noise2D(r * 0.1, c * 0.1);
                        const blightTreeNoise = this.noise2D(r * 0.15, c * 0.15);
                        const blightShroomNoise = this.noise2D(r * 0.25, c * 0.25);
                        const blightPlantNoise = this.noise2D(r * 0.2, c * 0.2);

                        if (blightRiftNoise > 0.78) {
                            // Corrupted rifts cluster
                            const choices = ['blightrift1', 'blightrift2', 'blightrift3', 'blightrift4'];
                            tileKey = choices[Math.floor(randVal * choices.length)];
                        } else if (blightTreeNoise > 0.65) {
                            // Blighted forest
                            const choices = ['blighttree1', 'blighttree2', 'blighttree3', 'blighttree4'];
                            tileKey = choices[Math.floor(randVal * choices.length)];
                        } else if (blightShroomNoise > 0.72) {
                            // Fungal infestation patch
                            const choices = ['blightshroom1', 'blightshroom2'];
                            tileKey = choices[Math.floor(randVal * choices.length)];
                        } else if (blightPlantNoise > 0.55) {
                            // Blighted flora meadow
                            const choices = ['blightplant1', 'blightplant2', 'blightplant3', 'blightplant4', 'blightplant5', 'blightplant6'];
                            tileKey = choices[Math.floor(randVal * choices.length)];
                        } else {
                            // Blighted ground cover
                            if (randVal > 0.85) {
                                tileKey = 'blightboulder1';
                            } else {
                                tileKey = 'blightshortgrass1';
                            }
                        }
                    }

                    if (tileKey) {
                        const img = this.getTileImage();
                        img.setPosition(x + this.cellSize / 2, y + this.cellSize / 2);
                        img.setTexture(tileKey);
                        img.setDisplaySize(this.cellSize, this.cellSize);
                        img.setVisible(true);
                    }
                }
                
                // Render Heart-Beacons
                if (this.worldState.getBeacons().some(b => b.r === r && b.c === c)) {
                    this.structureGraphics.lineStyle(3, 0xffcc00);
                    this.structureGraphics.strokeCircle(x + this.cellSize/2, y + this.cellSize/2, this.cellSize/3);
                    this.structureGraphics.fillStyle(0xffffff, 0.8);
                    this.structureGraphics.fillCircle(x + this.cellSize/2, y + this.cellSize/2, this.cellSize/6);
                }

                const structure = this.worldState.getStructureAt(r, c);
                if (structure) {
                    const integrity = Math.max(0.15, structure.hp / structure.maxHp);
                    if (structure.type === 'wall') {
                        this.structureGraphics.lineStyle(4, 0xc9d6df, integrity);
                        this.structureGraphics.strokeRect(x + 6, y + 6, this.cellSize - 13, this.cellSize - 13);
                    } else if (structure.type === 'sentryTurret') {
                        this.structureGraphics.lineStyle(3, 0x88f5ff, integrity);
                        this.structureGraphics.strokeCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 4);
                        this.structureGraphics.fillStyle(0x88f5ff, integrity * 0.7);
                        this.structureGraphics.fillCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 7);
                    } else if (structure.type === 'spikePit') {
                        this.structureGraphics.lineStyle(2, 0xffaa44, integrity);
                        this.structureGraphics.strokeCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 4);
                        this.structureGraphics.lineBetween(x + 10, y + 10, x + this.cellSize - 10, y + this.cellSize - 10);
                        this.structureGraphics.lineBetween(x + this.cellSize - 10, y + 10, x + 10, y + this.cellSize - 10);
                    } else if (structure.type === 'pit') {
                        this.structureGraphics.fillStyle(0x111111, integrity);
                        this.structureGraphics.fillCircle(x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize / 4);
                    }
                }

                const center = Math.floor(WorldState.GRID_SIZE / 2);
                const isBaseCell = r >= center - 2 && r <= center + 1 && c >= center - 2 && c <= center + 1;
                if (isBaseCell) {
                    this.structureGraphics.lineStyle(2, 0x88ddff, 0.95);
                    this.structureGraphics.strokeRect(x + 2, y + 2, this.cellSize - 5, this.cellSize - 5);
                }

                // Render Tunnels (Nexus Points)
                const isTunnel = this.worldState.getTunnels().some(t => t.r === r && t.c === c);
                if (isTunnel) {
                    const isPurified = (this.worldState as any).isPurified(r, c);
                    const pulse = (Math.sin(this.time.now / 400) + 1) / 2;
                    
                    this.structureGraphics.lineStyle(4, isPurified ? 0x00ffff : 0xff00ff);
                    this.structureGraphics.strokeRect(x + 5, y + 5, this.cellSize - 11, this.cellSize - 11);
                    
                    if (!isPurified) {
                        this.structureGraphics.fillStyle(0x330033, 0.5 + pulse * 0.5);
                        this.structureGraphics.fillRect(x + 8, y + 8, this.cellSize - 17, this.cellSize - 17);
                    }
                }

                if (cell.owner === Owner.BLIGHT && this.isAdjacentToHuman(r, c)) {
                    this.structureGraphics.lineStyle(2, 0xffff00);
                    this.structureGraphics.strokeRect(x, y, this.cellSize - 1, this.cellSize - 1);
                }
            }
        }

        // Hide any unused images in the pool
        for (let i = this.tileImageIndex; i < this.tileImages.length; i++) {
            this.tileImages[i].setVisible(false);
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
        const isTunnel = this.worldState.getTunnels().some(t => t.r === row && t.c === col);
        const isPurified = (this.worldState as any).isPurified(row, col);

        console.log(`[MainScene] Interaction detected for [${row}:${col}]. IsTunnel: ${isTunnel}`);

        if (isTunnel && !isPurified) {
             console.log(`[MainScene] LAUNCHING NEXUS SCENE at [${row}:${col}]`);
             this.player.setVisible(false);
             this.player.setActive(false);
             this.scene.launch('NexusScene', { cell, tunnel: { r: row, c: col } });
             return;
        }

        // Note: Generic cell clicking no longer launches CombatScene.
        // Engagement is now purely real-time on the map.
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

    public getBlightNightHorde() {
        return this.blightNightHorde;
    }

    public getBlightNightActive() {
        return this.blightNightActive;
    }
}
