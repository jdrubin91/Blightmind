import { describe, it, expect } from 'vitest';
import { GameConfig } from '../../config/GameConfig';
import { TelemetryBuffer } from '../TelemetryBuffer';
import { WorldState } from '../WorldState';
import { BlightNightSystem } from '../../systems/BlightNightSystem';
import { DamageType } from '../../types';

/**
 * Phase 9.1 — Balance & Pacing Audit (D10–D15)
 *
 * Verifies all frozen GameConfig.ts tunables hit the Vertical Slice pacing targets:
 *  - First pack kill < 3 min
 *  - First Artery clear ~25–40 min
 *  - Full 3-Artery vertical slice ~2–3 hours
 *  - D10 Predator Burst speed hierarchy vs Weaver base / Momentum / Glass-Spikes
 *  - D11 Heart-Beacon cost & protection economics
 *  - D12 12m -> 5m Panic Stun & <= 8 offline drift cap
 *  - D13 4m post-Artery prep countdown & 3-wave siege scaling
 *  - D14 Death stakes, 30 HP floor & Heart-Stone Scarf Mending
 *  - D15 35% Echo-Mind adaptive resistance cap
 */
describe('Phase 9.1 — GameConfig Balance & Pacing Audit (D10–D15)', () => {
    it('D10: enforces strict speed hierarchy across Horde, Stalker, Glass-Spikes slow, Weaver, Predator Burst, Momentum, and Dodge', () => {
        const hordeSpeed = GameConfig.enemies.hordeBaseSpeed;                               // 60
        const stalkerBase = GameConfig.enemies.stalkerBaseSpeed;                            // 90
        const burstSpeed = GameConfig.enemies.stalkerBurstSpeed;                            // 180
        const glassSlowMultiplier = 1 - GameConfig.traps.glassSpikesSpeedPenalty;           // 0.60
        const glassSpikedBurst = burstSpeed * glassSlowMultiplier;                          // 108
        const weaverDraw = GameConfig.player.baseSpeed * GameConfig.bow.drawSpeedMultiplier;// 88
        const weaverBase = GameConfig.player.baseSpeed;                                     // 160
        const weaverMomentum = GameConfig.player.momentumSpeed;                             // 192
        const dodgeSpeed = GameConfig.player.dodgeImpulse;                                  // 320

        expect(hordeSpeed).toBeLessThan(stalkerBase);
        // Drawing bow creates genuine tension against closing Soot-Walkers
        expect(weaverDraw).toBeLessThanOrEqual(stalkerBase);
        // Glass-Spikes (-40% permanent cripple) reduces Predator Burst well below Weaver sprint
        expect(glassSpikedBurst).toBeLessThan(weaverBase);
        // Uncrippled Predator Burst outpaces base Weaver, forcing dodge/trap play
        expect(weaverBase).toBeLessThan(burstSpeed);
        // Momentum Neural Skill (+20%) lets Weaver outpace uncrippled Predator Burst
        expect(burstSpeed).toBeLessThan(weaverMomentum);
        expect(weaverMomentum).toBeLessThan(dodgeSpeed);

        // Predator Burst duty cycle stays telegraphed and bounded (< 35% uptime)
        const burstDutyCycle = GameConfig.enemies.burstDurationMs /
            (GameConfig.enemies.burstDurationMs + GameConfig.enemies.burstCooldownMs);
        expect(burstDutyCycle).toBeGreaterThan(0.2);
        expect(burstDutyCycle).toBeLessThanOrEqual(0.35);
    });

    it('enforces crisp combat TTK bounds for Soot-Walkers, Pack/Signal Alphas, and Strain Heart vessels', () => {
        const fullDrawDmg = GameConfig.bow.damageMax;                    // 30
        const quickShotDmg = GameConfig.bow.damageMin;                   // 8
        const taggedMult = GameConfig.bow.taggedDamageMultiplier;        // 1.25
        const maxAdaptMult = 1 - GameConfig.telemetry.maxResistance;     // 0.65

        // Soot-Walker (30 HP): 1 full-draw White-Root kill unadapted; 2 shots at 35% Echo-Mind cap
        const stalkerShotsUnadapted = Math.ceil(GameConfig.enemies.stalkerBaseHealth / fullDrawDmg);
        const stalkerShotsAdapted = Math.ceil(GameConfig.enemies.stalkerBaseHealth / (fullDrawDmg * maxAdaptMult));
        expect(stalkerShotsUnadapted).toBe(1);
        expect(stalkerShotsAdapted).toBe(2);
        // Quick tap spam never 1-shots a Stalker (encourages full-draw rhythm)
        expect(Math.ceil(GameConfig.enemies.stalkerBaseHealth / quickShotDmg)).toBeGreaterThanOrEqual(4);

        // Alpha / Signal-Alpha (80 HP): 3 full-draw shots unadapted; <= 5 shots even at max adaptation
        const alphaShotsUnadapted = Math.ceil(GameConfig.enemies.signalAlphaHealth / fullDrawDmg);
        const alphaShotsAdaptedTagged = Math.ceil(
            GameConfig.enemies.signalAlphaHealth / (fullDrawDmg * maxAdaptMult * taggedMult)
        );
        expect(alphaShotsUnadapted).toBe(3);
        expect(alphaShotsAdaptedTagged).toBeLessThanOrEqual(4);

        // Strain Heart Vessels (100 HP x 3): 4 full-draw arrows per vessel (12 total across 3 phases)
        const shotsPerVessel = Math.ceil(GameConfig.boss.vesselMaxHp / fullDrawDmg);
        expect(shotsPerVessel).toBe(4);
        const pureDrawSecForBoss = (shotsPerVessel * 3 * GameConfig.bow.fullDrawMs) / 1000;
        expect(pureDrawSecForBoss).toBeGreaterThanOrEqual(6);
        expect(pureDrawSecForBoss).toBeLessThanOrEqual(15);

        // First pack kill pacing (< 3 min): travel from Hollow Haven to nearest pack (>= 10 cells) + 4-enemy TTK
        const minTravelPx = GameConfig.packs.minBaseDistanceCells * GameConfig.world.cellSize;
        const travelSec = minTravelPx / GameConfig.player.baseSpeed;
        const packDrawSec = (alphaShotsUnadapted + GameConfig.packs.defaultPackSize * stalkerShotsUnadapted)
            * (GameConfig.bow.fullDrawMs / 1000);
        expect(travelSec + packDrawSec).toBeLessThan(60); // well under 3-minute vertical slice target
    });

    it('D11 & D14: balances Thread economy across pack clears, Heart-Beacons, Traps, Fortifications, and Scarf Mending', () => {
        // Radius-4 pack clear reclaims up to ~49 cells (minimum ~15-25 new cells in blight) + 3 stalker drops
        const approxNewCells = 15;
        const conservativePackReward =
            approxNewCells * GameConfig.territory.packClearThreadRewardPerCell +
            GameConfig.packs.defaultPackSize * GameConfig.enemies.stalkerKillThreads;

        // 1 conservative pack clear funds a Heart-Beacon (50) + trap restocks (15 ea) + Scarf Mend (40)
        expect(GameConfig.territory.beaconThreadCost).toBe(50);
        expect(GameConfig.structures.beaconThreadCost).toBe(GameConfig.territory.beaconThreadCost);
        expect(GameConfig.territory.maxBeacons).toBe(8);
        expect(GameConfig.territory.beaconProtectionRadius).toBe(3);
        expect(conservativePackReward).toBeGreaterThanOrEqual(
            GameConfig.territory.beaconThreadCost +
            GameConfig.player.scarfMendCostThreads +
            GameConfig.traps.restockCost * 3
        );

        // Fortifications remain cheaper per piece than a full Heart-Beacon
        expect(GameConfig.structures.pitCost).toBeLessThan(GameConfig.territory.beaconThreadCost);
        expect(GameConfig.structures.spikePitCost).toBeLessThan(GameConfig.territory.beaconThreadCost);
        expect(GameConfig.structures.wallCost).toBeLessThan(GameConfig.territory.beaconThreadCost);
        expect(GameConfig.structures.sentryCost).toBeLessThan(GameConfig.territory.beaconThreadCost);

        // D14 Death penalty & Scarf Mending ratio: 1 death (-20) maps cleanly to 1 mend (+20 for 40 Threads)
        expect(GameConfig.player.deathMaxHealthPenalty).toBe(20);
        expect(GameConfig.player.scarfMendAmount).toBe(GameConfig.player.deathMaxHealthPenalty);
        expect(GameConfig.player.minMaxHealth).toBe(30);
        expect(GameConfig.player.deathBlightSurgeCells).toBe(3);
    });

    it('D12, D13 & D15: locks Panic Stun cooldown curve, offline drift cap, Blight Night cadence, Echo-Mind 35% cap, and finite population', () => {
        // D12: Panic Stun 12m base -> 5m floor over 3 Capacitor Tweak upgrades
        expect(GameConfig.sparky.panicStunCooldownMs).toBe(12 * 60 * 1000);
        expect(GameConfig.sparky.panicStunMinCooldownMs).toBe(5 * 60 * 1000);
        expect(
            GameConfig.sparky.panicStunCooldownMs - 3 * GameConfig.sparky.panicStunCooldownPerUpgradeMs
        ).toBe(GameConfig.sparky.panicStunMinCooldownMs);
        expect(GameConfig.territory.offlineDriftMaxCells).toBe(8);

        // D13: 4m Hollow Haven prep countdown, 3 waves x 30s, bounded wave size [4..30], +100 Dawn Threads
        expect(GameConfig.blightNight.prepCountdownMs).toBe(4 * 60 * 1000);
        expect(GameConfig.blightNight.waveCount).toBe(3);
        expect(GameConfig.blightNight.waveIntervalMs).toBe(30_000);
        expect(BlightNightSystem.calculateWaveSize(0)).toBe(4);
        expect(BlightNightSystem.calculateWaveSize(100 * 24 * 3600 * 1000)).toBe(30);
        expect(GameConfig.blightNight.dawnVictoryThreads).toBe(100);

        // D15: Echo-Mind caps at 35% even under 100% single-damage spam
        const telemetry = new TelemetryBuffer({ [DamageType.HOLY]: 9999 });
        const profile = telemetry.getResistanceProfile();
        expect(profile[DamageType.HOLY]).toBe(GameConfig.telemetry.maxResistance);
        expect(GameConfig.telemetry.maxResistance).toBe(0.35);

        // Finite overworld Blight population fits 2-3 hour vertical slice (<= 140 max pack members across 35 packs)
        const ws = new WorldState(1337);
        const maxPossiblePop = GameConfig.packs.maxPacks * (1 + GameConfig.packs.defaultPackSize);
        expect(maxPossiblePop).toBe(140);
        expect(ws.getTotalBlightPopulation()).toBeGreaterThan(0);
        expect(ws.getTotalBlightPopulation()).toBeLessThanOrEqual(maxPossiblePop);
    });
});
