const WINDOW_MS = 24 * 60 * 60 * 1000;
const votes = new Map();

/**
 * Allows one vote per client and thing per day. Kept in memory, so it resets when the server
 * restarts, which is fine for a light abuse guard next to the voted cookie.
 *
 * @param {Request} request
 * @param {number} thingId
 * @returns {boolean} true when the vote may go through
 */
export function allowVote(request, thingId) {
    const ip = (request.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
    const key = `${ip}:${thingId}`;
    const now = Date.now();

    if (votes.size > 5000) {
        for (const [storedKey, at] of votes) {
            if (now - at > WINDOW_MS) {
                votes.delete(storedKey);
            }
        }
    }

    const last = votes.get(key);

    if (last && now - last < WINDOW_MS) {
        return false;
    }

    votes.set(key, now);

    return true;
}
