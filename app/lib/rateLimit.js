const hits = new Map();

/**
 * Allows `limit` calls per client and key within the window. In memory, like the vote limit.
 *
 * @param {Request} request
 * @param {string} key
 * @param {number} limit
 * @param {number} windowMs
 * @returns {boolean} true when the call may go through
 */
export function allowCall(request, key, limit, windowMs) {
    const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
    const bucket = `${key}:${ip}`;
    const now = Date.now();
    const recent = (hits.get(bucket) || []).filter((at) => now - at < windowMs);

    if (recent.length >= limit) {
        hits.set(bucket, recent);

        return false;
    }

    recent.push(now);
    hits.set(bucket, recent);

    if (hits.size > 5000) {
        for (const [storedKey, times] of hits) {
            if (times.every((at) => now - at >= windowMs)) {
                hits.delete(storedKey);
            }
        }
    }

    return true;
}
