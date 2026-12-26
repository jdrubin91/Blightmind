/**
 * GameConfig — Frozen Central Configuration & Balance Constants
 *
 * All tunables, timings, speeds, damage values, and thresholds are centralized here.
 * No magic numbers in gameplay entities or scenes.
 */
export const GameConfig = Object.freeze({
    world: Object.freeze({
        gridSize: 100,
        cellSize: 40,
        margin: 80,
        unravellingIntervalMs: 90000,
        spawnIntervalMs: 10000,
        baseCenterCell: 50,
        baseSafeRadius: 2,
        baseOuterPerimeterRadius: 3,
        cameraZoom: 2,
        tagDurationMs: 10 * 60 * 1000,
        tagReportIntervalMs: 1000,
        interactRadiusPx: 60,
        baseReclaimInteractRadiusPx: 120,
        deepPulseRadiusCells: 15,
        fogDiscoveryRadiusCells: 8,
        renderWindowRadiusCells: 15
    }),
    player: Object.freeze({
        baseSpeed: 160,
        momentumSpeed: 192,
        baseMaxHealth: 100,
        deathMaxHealthPenalty: 20,
        minMaxHealth: 30,
        deathBlightSurgeCells: 3,
        deathRespawnDelayMs: 1500,
        scarfMendAmount: 20,
        scarfMendCostThreads: 40,
        dodgeImpulse: 320,
        dodgeOveruseWindowMs: 2000,
        dodgeOveruseThreshold: 3,
        stumbleDurationMs: 400
    }),
    bow: Object.freeze({
        arrowSpeed: 600,
        fullDrawMs: 700,
        minDrawMs: 150,
        drawSpeedMultiplier: 0.55,
        damageMin: 8,
        damageMax: 30,
        trackingCharges: 3,
        trackingDamage: 4,
        taggedDamageMultiplier: 1.25,
        trackingRestockCost: 10,
        handOffsets: Object.freeze({
            east: Object.freeze({ row: 0, flipX: false, flipY: false, x: 9, y: -14, behind: false }),
            'north-east': Object.freeze({ row: 1, flipX: false, flipY: false, x: 7, y: -18, behind: false }),
            north: Object.freeze({ row: 2, flipX: false, flipY: false, x: 3, y: -20, behind: true }),
            'north-west': Object.freeze({ row: 1, flipX: true, flipY: false, x: -7, y: -18, behind: false }),
            west: Object.freeze({ row: 0, flipX: true, flipY: false, x: -9, y: -14, behind: false }),
            'south-west': Object.freeze({ row: 1, flipX: true, flipY: true, x: -7, y: -10, behind: false }),
            south: Object.freeze({ row: 2, flipX: false, flipY: true, x: -3, y: -8, behind: false }),
            'south-east': Object.freeze({ row: 1, flipX: false, flipY: true, x: 7, y: -10, behind: false })
        })
    }),
    sparky: Object.freeze({
        baseSpeed: 112,
        legServoSpeedBonus: 20,
        followDistance: 50,
        zapDamage: 4,
        zapIntervalMs: 1200,
        zapRange: 140,
        panicStunRadius: 200,
        panicStunProximityRadius: 150,
        panicStunCooldownMs: 12 * 60 * 1000, // 12 min active play (D12)
        panicStunCooldownPerUpgradeMs: 140 * 1000, // 3 upgrades -> 5 min (300_000ms)
        panicStunMinCooldownMs: 5 * 60 * 1000, // 5 min floor
        panicStunSpeedBuffMultiplier: 1.5,
        panicStunSpeedBuffDurationMs: 3000,
        tagPulseRadius: 300,
        tagPulseCheckIntervalMs: 500,
        tagPulseDurationMs: 300,
        autoLootRadius: 150
    }),
    enemies: Object.freeze({
        poolSize: 100,
        stalkerBaseHealth: 30,
        stalkerBaseSpeed: 90,
        stalkerBurstSpeed: 180,
        stalkerKillThreads: 5,
        burstDurationMs: 1800,
        burstCooldownMs: 4200,
        stalkerAttackCooldownMs: 1500,
        stalkerAttackDamage: 10,
        signalAlphaHealth: 80,
        signalAlphaSpeed: 90,
        signalAlphaDamageReduction: 0.3,
        signalAlphaBountyThreads: 50,
        hordeBaseSpeed: 60,
        hardenedBarkHits: 2,
        shadowStepMultiplier: 1.25
    }),
    telemetry: Object.freeze({
        maxResistance: 0.35,
        resistanceThresholdShare: 0.5,
        resistanceMultiplier: 0.7,
        adaptationDisplayThreshold: 0.1,
        resistanceSheenThreshold: 0.1
    }),
    traps: Object.freeze({
        startingCounts: Object.freeze({
            vineSnare: 3,
            glassSpikes: 3,
            noisemaker: 3
        }),
        vineSnareRootMs: 5000,
        glassSpikesSpeedPenalty: 0.4,
        noisemakerDurationMs: 8000,
        noisemakerRadius: 250,
        noisemakerPingIntervalMs: 1500,
        triggerRadius: 28,
        restockCost: 15,
        restockCostPerTrap: 15
    }),
    territory: Object.freeze({
        packClearReclaimRadius: 4,
        packClearThreadRewardPerCell: 10,
        maxBeacons: 8,
        beaconThreadCost: 50,
        beaconProtectionRadius: 3,
        offlineDriftMaxCells: 8,
        beaconForwardOutpostRadiusPx: 90
    }),
    structures: Object.freeze({
        beaconThreadCost: 50,
        beaconProtectionRadius: 3,
        wallCost: 30,
        sentryCost: 45,
        spikePitCost: 25,
        pitCost: 20,
        sentryFireIntervalMs: 1000,
        sentryRangeCells: 3,
        sentryDamage: 6,
        spikePitDamage: 6,
        spikePitSlowMultiplier: 0.4,
        spikePitCooldownMs: 1000,
        pitRootMs: 2000,
        pitCooldownMs: 3000
    }),
    fortifications: Object.freeze({
        hazardTriggerRadiusPx: 24,
        wallBodySizePx: 38,
        hazardBodySizePx: 36,
        spikePitSelfDamage: 2,
        pitSelfDamage: 3,
        repairRatio: 0.35,
        damagedRatio: 0.66,
        crumbledRatio: 0.33,
        nearbyRadiusPx: 50
    }),
    blightNight: Object.freeze({
        accelerated: true,
        waveCount: 3,
        waveIntervalMs: 30000,
        baseWaveSize: 4,
        maxWaveSize: 30,
        prepCountdownMs: 4 * 60 * 1000, // 4 min generous prep once back near Hollow Haven (D13)
        debugWarningMs: 30000,
        havenTriggerRadiusPx: 240,
        minWaveSpawnRadiusCells: 9,
        waveSpawnFrontierCount: 4,
        maxSignalAlphasPerWave: 2,
        signalAlphaWaveStep: 8,
        wallFlowCost: 50,
        hordeWallAttackDamage: 10,
        hordeWallAttackIntervalMs: 1500,
        hordeStoneAttackDamage: 5,
        hordeStoneAttackIntervalMs: 1500,
        stoneAttackRadiusPx: 42,
        kiteAggroRadiusPx: 200,
        kiteLureDurationMs: 4000,
        dawnVictoryThreads: 100,
        softGameOverRespawnCells: 30,
        offlineSiegeHours: 24,
        offlineSiegeRawDamage: 35
    }),
    boss: Object.freeze({
        vesselMaxHp: 100,
        vesselRegenPerHour: 0.05
    }),
    dungeon: Object.freeze({
        fogDepth: 4800,
        darknessDepth: 4900,
        reticleDepth: 5000,
        headerDepth: 5100
    }),
    save: Object.freeze({
        autosaveIntervalMs: 30000,
        storageKey: 'blightmind_world_state'
    }),
    awareness: Object.freeze({
        baseSightRadius: 220,
        stillnessMultiplier: 0.6,
        silentThreadMultiplier: 0.5,
        lostTargetDurationMs: 5000,
        suspiciousDurationMs: 4000,
        noiseFullDrawRadius: 260,
        noiseDodgeRadius: 120,
        noiseTrapTriggerRadius: 200,
        lodDistance: 900,
        lodTickIntervalMs: 500
    }),
    packs: Object.freeze({
        streamInRadiusCells: 25,
        streamOutRadiusCells: 30,
        blightCellsPerPack: 120,
        minClusterSizeCells: 12,
        minBaseDistanceCells: 10,
        minInterPackDistanceCells: 8,
        maxPacks: 35,
        defaultPackSize: 3, // 1 alpha + 3 regular = 4 members
        feralEvolutionMs: 2 * 60 * 60 * 1000 // 2 hours
    }),
    ui: Object.freeze({
        fontFamily: '"Pixelify Sans", monospace',
        toastDurationMs: 3500,
        toastFadeMs: 300,
        toastY: 44,
        minimapSize: 100,
        minimapPadding: 20,
        settingsStorageKey: 'blightmind_settings',
        brassLight: 0xb6894a,
        brassDark: 0x6b4e28,
        darkGlass: 0x13101b,
        scarfHealthyColor: 0xc83748,
        scarfLowColor: 0x6f7582,
        scarfLowThreshold: 0.35,
        screenShakeDefault: true,
        mobileAimSnapDefault: true,
        reticleBaseRadiusPx: 11,
        reticleMaxExpandPx: 6,
        reticleTouchProjectPx: 84,
        reticleWhiteRootColor: 0x9ef0e6,
        tutorialBannerYOffset: 124,
        hudCompactScale: 1.35
    }),
    touch: Object.freeze({
        moveDeadzonePx: 10,
        aimDeadzonePx: 14,
        stickMaxRadiusPx: 54,
        compactViewportWidthPx: 900,
        compactPortraitScale: 1.65,
        compactStickScale: 1.5,
        buttonRadiusPx: 26,
        aimSnapConeCos: 0.85,
        aimSnapMaxRangePx: 360
    }),
    juice: Object.freeze({
        hitStopWhiteRootMs: 35,
        hitStopHeavyMs: 45,
        hitStopPlayerHurtMs: 45,
        hitStopVesselBreakMs: 50,
        hitStopMaxMs: 50,
        hitFlashMs: 60,
        arrowKnockbackSpeed: 150,
        whiteRootKnockbackSpeed: 220,
        arrowKnockbackMs: 120,
        playerHurtKnockbackSpeed: 200,
        playerHurtKnockbackMs: 110,
        dodgeSquashX: 1.1,
        dodgeSquashY: 0.9,
        dodgeSquashMs: 110,
        bowReleaseSquashX: 0.95,
        bowReleaseSquashY: 1.06,
        bowReleaseSquashMs: 80,
        scarfNodes: 8,
        scarfMaxLength: 44,
        scarfIdleSwayAmp: 3.2,
        scarfIdleSwayHz: 2.2,
        scarfDodgeWhipMul: 1.8,
        fullDrawShakeMs: 70,
        fullDrawShakeIntensity: 0.004,
        maxBurstParticles: 8
    }),
    audio: Object.freeze({
        defaultMaxRangePx: 720,
        sfxCooldownMs: 65,
        uiMoveCooldownMs: 45,
        deepPulseBpm: 60,
        deepPulseIntervalMs: 1000,
        deepPulseZeroThreshold: 0.02,
        ambienceMotifMinIntervalMs: 7000,
        ambienceMotifMaxIntervalMs: 14000,
        proximityUpdateIntervalMs: 1000,
        maxActiveVoices: 16
    })
});
