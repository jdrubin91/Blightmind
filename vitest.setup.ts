import { vi } from 'vitest';

vi.mock('phaser', () => ({
    default: {
        Scene: class {},
        GameObjects: {
            Rectangle: class { getBounds = () => ({ x: 0, y: 0, width: 32, height: 32 }) },
            Sprite: class { getBounds = () => ({ x: 0, y: 0, width: 32, height: 32 }) },
            Image: class { getBounds = () => ({ x: 0, y: 0, width: 32, height: 32 }) }
        },
        Input: {
            Keyboard: {
                KeyCodes: { W: 87, A: 65, S: 83, D: 68, F: 70, SPACE: 32, E: 69, M: 77 }
            }
        },
        Math: {
            Distance: {
                Between: (x1, y1, x2, y2) => Math.sqrt((x2-x1)**2 + (y2-y1)**2)
            }
        },
        Geom: {
            Intersects: {
                RectangleToRectangle: () => true
            }
        }
    }
}));
