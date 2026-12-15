import { vi } from 'vitest';

vi.mock('phaser', () => ({
    default: {
        Scene: class {},
        Physics: {
            Arcade: {
                Sprite: class {
                    public scene: any;
                    public body: any;
                    public x: number;
                    public y: number;
                    public depth: number = 0;
                    public anims: any;
                    constructor(scene: any, x: number = 0, y: number = 0) { 
                        this.scene = scene || { anims: { exists: vi.fn(() => false), create: vi.fn(), generateFrameNumbers: vi.fn(() => []) } };
                        if (!this.scene.anims) {
                            this.scene.anims = { exists: vi.fn(() => false), create: vi.fn(), generateFrameNumbers: vi.fn(() => []) };
                        }
                        this.x = x;
                        this.y = y;
                        this.body = { setEnable: vi.fn(), setAllowGravity: vi.fn(), velocity: { x: 0, y: 0 } }; 
                        (this as any).active = true;
                        (this as any).visible = true;
                        this.anims = { play: vi.fn(), stop: vi.fn() };
                    }
                    setActive(v: boolean) { (this as any).active = v; return this; }
                    setVisible(v: boolean) { (this as any).visible = v; return this; }
                    setOrigin() { return this; }
                    setFrame() { return this; }
                    setOffset() { return this; }
                    setPosition(x: number, y: number) { this.x = x; this.y = y; return this; }
                    setCollideWorldBounds() { return this; }
                    setBodySize() { return this; }
                    setDisplaySize() { return this; }
                    setScale() { return this; }
                    setDepth(d: number) { this.depth = d; return this; }
                    setVelocity(x: number, y: number) {
                        this.body.velocity = { x, y };
                        return this;
                    }
                    setTint() { return this; }
                    clearTint() { return this; }
                    destroy() {}
                },
                Group: class {
                    constructor() { (this as any).children = { entries: [] }; }
                    add(item: any) { (this as any).children.entries.push(item); }
                    remove(item: any) {
                        const entries = (this as any).children.entries;
                        const idx = entries.indexOf(item);
                        if (idx !== -1) entries.splice(idx, 1);
                    }
                    getChildren() { return (this as any).children.entries; }
                    getFirstDead() { return (this as any).children.entries.find((e: any) => !e.active); }
                },
                Image: class {
                    public scene: any;
                    public x: number = 0;
                    public y: number = 0;
                    public body: any;
                    constructor(scene: any, x: number = 0, y: number = 0) {
                        this.scene = scene;
                        this.x = x; this.y = y;
                        this.body = { setAllowGravity: vi.fn(), setEnable: vi.fn(), velocity: { x: 0, y: 0 } };
                        (this as any).active = true;
                        (this as any).visible = true;
                    }
                    setActive(v: boolean) { (this as any).active = v; return this; }
                    setVisible(v: boolean) { (this as any).visible = v; return this; }
                    setDepth() { return this; }
                    setVelocity() { return this; }
                    setTint() { return this; }
                    clearTint() { return this; }
                    destroy() {}
                }
            }
        },
        GameObjects: {
            Graphics: class {
                clear() {}
                lineStyle() {}
                beginPath() {}
                moveTo() {}
                lineTo() {}
                strokePath() {}
                setDepth() {}
                fillStyle() {}
                fillRect() {}
                strokeRect() {}
                strokeCircle() {}
                fillCircle() {}
            },
            Rectangle: class { 
                public body: any;
                constructor() { this.body = { setAllowGravity: vi.fn(), setEnable: vi.fn() }; }
                getBounds = () => ({ x: 0, y: 0, width: 32, height: 32 })
                setPosition() {}
                setVisible() { return this; }
            },
            Sprite: class { getBounds = () => ({ x: 0, y: 0, width: 32, height: 32 }) },
            Image: class { getBounds = () => ({ x: 0, y: 0, width: 32, height: 32 }) },
            Container: class {
                public x: number;
                public y: number;
                public visible: boolean = true;
                constructor(_scene?: any, x: number = 0, y: number = 0) {
                    this.x = x;
                    this.y = y;
                    (this as any).list = [];
                }
                add(item: any) { (this as any).list.push(item); return this; }
                setScrollFactor() { return this; }
                setDepth() { return this; }
                setPosition(x: number, y: number) { this.x = x; this.y = y; return this; }
                setVisible(v: boolean) { this.visible = v; return this; }
            }
        },
        Input: {
            Keyboard: {
                KeyCodes: {
                    W: 87, A: 65, S: 83, D: 68, F: 70, SPACE: 32, E: 69, M: 77,
                    SHIFT: 16, TAB: 9, Q: 81, T: 84, ONE: 49, TWO: 50, THREE: 51
                },
                JustDown: (key: any) => key?.isDown ?? false
            }
        },
        Math: {
            Distance: {
                Between: (x1: number, y1: number, x2: number, y2: number) => Math.sqrt((x2-x1)**2 + (y2-y1)**2)
            },
            Angle: {
                Between: () => 0
            },
            Between: (min: number, max: number) => Math.floor(Math.random() * (max - min + 1) + min)
        },
        Geom: {
            Intersects: {
                RectangleToRectangle: () => true
            }
        }
    }
}));
