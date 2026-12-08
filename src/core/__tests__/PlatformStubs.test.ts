import { describe, it, expect, vi } from 'vitest';
import { WebPlatform } from '../../platform/WebPlatform';
import { SteamPlatform } from '../../platform/SteamPlatform';
import { MobilePlatform } from '../../platform/MobilePlatform';
import { ReceiptVerifier } from '../../network/ReceiptVerifier';
import { ReceiptGossip } from '../../network/ReceiptGossip';
import { TouchInput } from '../TouchInput';
import { GunAdapter } from '../../network/GunAdapter';
import { InputState } from '../../types';

describe('Platform & Network Stubs', () => {
    describe('WebPlatform', () => {
        it('returns expected browser metadata and haptic call fallback', async () => {
            const web = new WebPlatform();
            expect(web.getPlayerName()).toBe('Weaver-Web');
            const receipt = await web.getSignedReceipt();
            expect(receipt).toBe('web-mock-receipt-jws-signature');

            // Test vibration api mock check
            const vibrateSpy = vi.fn();
            if (typeof globalThis !== 'undefined') {
                (globalThis as any).navigator = { vibrate: vibrateSpy };
            }
            await web.triggerHaptic(100);
            expect(vibrateSpy).toHaveBeenCalledWith(100);
        });
    });

    describe('SteamPlatform', () => {
        it('falls back to window electron wrappers or returns default weaver name', async () => {
            const steam = new SteamPlatform();
            expect(steam.getPlayerName()).toBe('Weaver-Steam');
            const receipt = await steam.getSignedReceipt();
            expect(receipt).toBe('steam-mock-ticket-token');
        });
    });

    describe('MobilePlatform', () => {
        it('returns placeholder mobile receipt payloads', async () => {
            const mobile = new MobilePlatform();
            expect(mobile.getPlayerName()).toBe('Weaver-Handheld');
            const receipt = await mobile.getSignedReceipt();
            expect(receipt).toBe('mobile-app-store-receipt-payload');
        });
    });

    describe('ReceiptVerifier', () => {
        it('validates development and mock tickets', async () => {
            const isValid = await ReceiptVerifier.verify('mobile-app-store-receipt-payload', 'player-1');
            expect(isValid).toBe(true);
        });
    });

    describe('ReceiptGossip', () => {
        it('sends receipt over mesh adapter node paths', async () => {
            const mockPlatform = {
                getSignedReceipt: vi.fn().mockResolvedValue('test-mock-ticket'),
                showAchievement: vi.fn(),
                triggerHaptic: vi.fn(),
                getPlayerName: () => 'Weaver-Test'
            };

            const putSpy = vi.fn();
            const getSpy = vi.fn().mockReturnValue({ put: putSpy });
            const mockGun = { get: getSpy };

            // Mock GunAdapter methods
            vi.spyOn(GunAdapter, 'me').mockReturnValue('player-test-id');
            vi.spyOn(GunAdapter, 'getNamespacePath').mockReturnValue('blightmind/session-test/players/player-test-id');
            vi.spyOn(GunAdapter, 'getGunInstance').mockReturnValue(mockGun);

            const gossip = new ReceiptGossip(mockPlatform, GunAdapter);
            await gossip.broadcastReceipt();

            expect(mockPlatform.getSignedReceipt).toHaveBeenCalled();
            expect(getSpy).toHaveBeenCalledWith('blightmind/session-test/players/player-test-id/receipt');
            expect(putSpy).toHaveBeenCalledWith(expect.objectContaining({
                playerId: 'player-test-id',
                receipt: 'test-mock-ticket'
            }));
        });
    });

    describe('TouchInput', () => {
        it('polls virtual button states correctly', () => {
            const mockScene: any = {
                input: { on: vi.fn() },
                scale: { width: 800, height: 600 }
            };
            const touch = new TouchInput(mockScene);
            touch.triggerVirtualDodge();
            touch.triggerVirtualInteract();
            touch.triggerVirtualWatch();

            const state: InputState = {
                moveX: 0,
                moveY: 0,
                aimX: 0,
                aimY: 0,
                drawHeld: false,
                drawRelease: false,
                dodge: false,
                interact: false,
                watch: false,
                map: false,
                switchArrow: false,
                selectTrap: null,
                placeTrap: false
            };

            const result = touch.poll(state);
            expect(result.dodge).toBe(true);
            expect(result.interact).toBe(true);
            expect(result.watch).toBe(true);
        });
    });
});
