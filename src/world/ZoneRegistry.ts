import { ZoneDefinition } from './ZoneTypes';
import { AWAKENING_APPROACH_ZONE } from './zones/awakening_approach';
import { buildHollowHavenZone, HOLLOW_HAVEN_ZONE } from './zones/hollow_haven';
import { HOLLOW_COURTYARD_ZONE } from './zones/hollow_courtyard';
import { OVERGROWN_AVENUE_ZONE } from './zones/overgrown_avenue';
import { SUBWAY_SUMP_ZONE } from './zones/subway_sump';
import { buildPlatformZeroVaultZone, PLATFORM_ZERO_VAULT_ZONE } from './zones/platform_zero_vault';
import { SUNKEN_RAILYARD_ZONE } from './zones/sunken_railyard';

export const V3_ZONES: Readonly<Record<string, ZoneDefinition>> = Object.freeze({
    [AWAKENING_APPROACH_ZONE.id]: AWAKENING_APPROACH_ZONE,
    [HOLLOW_HAVEN_ZONE.id]: HOLLOW_HAVEN_ZONE,
    [HOLLOW_COURTYARD_ZONE.id]: HOLLOW_COURTYARD_ZONE,
    [OVERGROWN_AVENUE_ZONE.id]: OVERGROWN_AVENUE_ZONE,
    [SUBWAY_SUMP_ZONE.id]: SUBWAY_SUMP_ZONE,
    [PLATFORM_ZERO_VAULT_ZONE.id]: PLATFORM_ZERO_VAULT_ZONE,
    [SUNKEN_RAILYARD_ZONE.id]: SUNKEN_RAILYARD_ZONE
});

export function getZoneById(
    zoneId: string | undefined | null,
    flags?: Readonly<Record<string, boolean>>
): ZoneDefinition {
    if (zoneId === HOLLOW_HAVEN_ZONE.id) {
        return flags ? buildHollowHavenZone(flags) : HOLLOW_HAVEN_ZONE;
    }
    if (zoneId === PLATFORM_ZERO_VAULT_ZONE.id) {
        return flags ? buildPlatformZeroVaultZone(flags) : PLATFORM_ZERO_VAULT_ZONE;
    }
    if (zoneId && V3_ZONES[zoneId]) {
        return V3_ZONES[zoneId];
    }
    return HOLLOW_COURTYARD_ZONE;
}
