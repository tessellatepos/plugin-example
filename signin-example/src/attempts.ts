/**
 * Counts failed PIN attempts per key (the email address) and locks the key
 * for the rest of the window after too many. In memory: each backend process
 * keeps its own count, and a restart clears it. See README.md for why that is
 * only a demonstration.
 */
export class PinAttemptLimiter {
    private readonly failures = new Map<
        string,
        { count: number; windowStart: number }
    >();

    private readonly maxFailures: number;
    private readonly windowMs: number;
    private readonly maxKeys: number;

    constructor(maxFailures = 5, windowMs = 15 * 60 * 1000, maxKeys = 10_000) {
        this.maxFailures = maxFailures;
        this.windowMs = windowMs;
        this.maxKeys = maxKeys;
    }

    /** Whether `key` may try now, and how long until it may again. */
    check(
        key: string,
        now: number,
    ): { allowed: boolean; retryAfterMs: number } {
        const entry = this.live(key, now);
        if (!entry || entry.count < this.maxFailures) {
            return { allowed: true, retryAfterMs: 0 };
        }
        return {
            allowed: false,
            retryAfterMs: entry.windowStart + this.windowMs - now,
        };
    }

    /** Records a failed attempt. */
    fail(key: string, now: number): void {
        if (this.failures.size >= this.maxKeys) this.prune(now);
        const entry = this.live(key, now);
        if (entry) {
            entry.count += 1;
        } else {
            this.failures.set(key, { count: 1, windowStart: now });
        }
    }

    /** Clears the count after a successful sign-in. */
    reset(key: string): void {
        this.failures.delete(key);
    }

    private live(key: string, now: number) {
        const entry = this.failures.get(key);
        if (entry && now - entry.windowStart >= this.windowMs) {
            this.failures.delete(key);
            return undefined;
        }
        return entry;
    }

    private prune(now: number): void {
        for (const key of this.failures.keys()) this.live(key, now);
    }
}
