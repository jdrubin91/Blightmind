import { ZoneDefinition } from './ZoneTypes';
import { AWAKENING_APPROACH_ZONE } from './zones/awakening_approach';
import { HOLLOW_HAVEN_ZONE } from './zones/hollow_haven';
import { HOLLOW_COURTYARD_ZONE } from './zones/hollow_courtyard';

export const V3_ZONES: Readonly<Record<string, ZoneDefinition>> = Object.freeze({
    [AWAKENING_APPROACH_ZONE.id]: AWAKENING_APPROACH_ZONE,
    [HOLLOW_HAVEN_ZONE.id]: HOLLOW_HAVEN_ZONE,
    [HOLLOW_COURTYARD_ZONE.id]: HOLLOW_COURTYARD_ZONE
});

export function getZoneById(zoneId: string | undefined | null): ZoneDefinition {
    if (zoneId && V3_ZONES[zoneId]) {
        return V3_ZONES[zoneId];
    }
    return HOLLOW_COURTYARD_ZONE;
}
