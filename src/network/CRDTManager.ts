export interface TimestampedPosition {
    x: number;
    y: number;
    timestamp: number;
}

export class CRDTManager {
    public static mergeDiscovery<T>(local: Iterable<T>, remote: Iterable<T>): Set<T> {
        return new Set([...local, ...remote]);
    }

    public static mergeTraps<T>(local: Iterable<T>, remote: Iterable<T>): Set<T> {
        return new Set([...local, ...remote]);
    }

    public static mergePlayerPos(
        local: TimestampedPosition | null | undefined,
        remote: TimestampedPosition | null | undefined
    ): TimestampedPosition | null {
        if (!local && !remote) return null;
        if (!local) return remote ?? null;
        if (!remote) return local;
        return remote.timestamp >= local.timestamp ? remote : local;
    }
}
