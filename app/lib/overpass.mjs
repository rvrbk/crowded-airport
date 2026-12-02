/**
 * Minimal Overpass API client shared by the amenity refresh and the airport layout lookup.
 * The public servers are often "at capacity" (502/504/429), so requests are retried with a growing wait,
 * alternating between mirrors.
 */
export const OVERPASS_URLS = process.env.OVERPASS_URL
    ? process.env.OVERPASS_URL.split(',').map((url) => url.trim())
    // The French mirror answers reliably from the server; the main instance is often "at capacity".
    : [
        'https://overpass.openstreetmap.fr/api/interpreter',
        'https://overpass-api.de/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter',
    ];

const USER_AGENT = 'crowded-airport/1.0 (+https://crowded-airport.com)';
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Throws when the request keeps failing, so a failure is never mistaken for "no results".
 * A response with a remark (for example a runtime error) is a failure too.
 *
 * @param {string} query Overpass QL
 * @param {{ retryWaitsMs?: number[], timeoutMs?: number, onRequest?: () => void }} options
 * @returns {Promise<object[]>} the elements
 */
export async function queryOverpass(query, { retryWaitsMs = [15000, 30000, 60000], timeoutMs = 120000, onRequest } = {}) {
    let lastError;

    for (let attempt = 0; attempt <= retryWaitsMs.length; attempt++) {
        if (attempt > 0) {
            await delay(retryWaitsMs[attempt - 1]);
        }

        onRequest?.();
        const url = OVERPASS_URLS[attempt % OVERPASS_URLS.length];

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ data: query }),
                signal: AbortSignal.timeout(timeoutMs),
            });

            if (response.ok) {
                const body = await response.json();

                if (!body.remark) {
                    return body.elements || [];
                }

                lastError = new Error(`Overpass remark: ${String(body.remark).slice(0, 200)}`);
            } else if (response.status === 429 || response.status >= 500) {
                lastError = new Error(`Overpass HTTP ${response.status} (${new URL(url).host})`);
            } else {
                throw Object.assign(new Error(`Overpass HTTP ${response.status}`), { fatal: true });
            }
        } catch (error) {
            if (error.fatal) {
                throw error;
            }

            lastError = error;
        }
    }

    throw lastError;
}
