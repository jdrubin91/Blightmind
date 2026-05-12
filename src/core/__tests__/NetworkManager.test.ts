import { describe, expect, it } from 'vitest';
import { CRDTManager } from '../../network/CRDTManager';
import { NetworkManager } from '../../network/NetworkManager';
import { SessionManager } from '../../network/SessionManager';

describe('CRDTManager', () => {
    it('merges discovery as a G-Set union', () => {
        const merged = CRDTManager.mergeDiscovery(['1:1', '1:2'], ['1:2', '1:3']);
        expect([...merged].sort()).toEqual(['1:1', '1:2', '1:3']);
    });

    it('merges traps as a G-Set union', () => {
        const merged = CRDTManager.mergeTraps(['vine:1', 'glass:2'], ['glass:2', 'noise:3']);
        expect([...merged].sort()).toEqual(['glass:2', 'noise:3', 'vine:1']);
    });

    it('merges player positions with LWW timestamp semantics', () => {
        const merged = CRDTManager.mergePlayerPos(
            { x: 1, y: 1, timestamp: 100 },
            { x: 2, y: 2, timestamp: 200 }
        );

        expect(merged).toEqual({ x: 2, y: 2, timestamp: 200 });
    });
});

describe('SessionManager', () => {
    it('elects the master by highest log height, then earliest join, then id', () => {
        const manager = new SessionManager();
        manager.registerPeer({ id: 'peer-b', logHeight: 4, joinedAt: 20 });
        manager.registerPeer({ id: 'peer-a', logHeight: 5, joinedAt: 30 });
        manager.registerPeer({ id: 'peer-c', logHeight: 5, joinedAt: 10 });

        expect(manager.electMaster()).toEqual({ id: 'peer-c', logHeight: 5, joinedAt: 10 });
    });
});

describe('NetworkManager', () => {
    it('uses namespaced session paths', async () => {
        await NetworkManager.initialize('session-42');
        expect(NetworkManager.getNamespacePath('world')).toBe('blightmind/session-42/world');
        expect(NetworkManager.getNamespacePath('players', 'peer-1')).toBe('blightmind/session-42/players/peer-1');
    });
});
