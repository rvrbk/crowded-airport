const RADIUS_NM = 15;
const CACHE_MS = 30 * 1000;
const STALE_MS = 5 * 60 * 1000;
const CLIMB_FPM = 256;
const MAX_DEPARTURE_ALTITUDE_FT = 12000;
const MAX_AIRBORNE_SHOWN = 60;
const API_BASE = process.env.ADSB_API_BASE || 'https://api.adsb.lol';
const ROUTES_BASE = process.env.ADSB_ROUTES_BASE || 'https://vrs-standing-data.adsb.lol/routes';
const ROUTE_CACHE_MS = 12 * 60 * 60 * 1000;
const ROUTE_MISS_CACHE_MS = 60 * 60 * 1000;
const ROUTE_WAIT_MS = 1500;
const ROUTE_CONCURRENCY = 6;

const cache = new Map();
const routeCache = new Map();
let routeLookupsRunning = 0;
const routeQueue = [];

/**
 * Picks the part of a callsign's route that matters at this airport: a departing plane is going to the airport
 * after it in the route, an arriving plane came from the airport before it. A route that does not include
 * this airport in the right place is out of date for this flight and is ignored.
 *
 * @param {{ _airports?: { iata?: string, name?: string, location?: string }[] } | null} data standing data for a callsign
 * @param {string} iata the airport the traffic is shown for
 * @param {'arriving' | 'departing'} state
 * @returns {{ code: string, city: string | null } | null}
 */
export function resolveRoute(data, iata, state) {
    const airports = data?._airports;

    if (!Array.isArray(airports)) {
        return null;
    }

    const index = airports.findIndex((airport) => airport.iata === iata);
    const other = state === 'departing' ? airports[index + 1] : airports[index - 1];

    if (index === -1 || !other || !other.iata || (state === 'arriving' && index === 0)) {
        return null;
    }

    return { code: other.iata, city: other.location || other.name || null };
}

function runRouteLookup(task) {
    routeQueue.push(task);
    drainRouteQueue();
}

function drainRouteQueue() {
    while (routeLookupsRunning < ROUTE_CONCURRENCY && routeQueue.length > 0) {
        const task = routeQueue.shift();
        routeLookupsRunning++;
        task().finally(() => {
            routeLookupsRunning--;
            drainRouteQueue();
        });
    }
}

/**
 * Standing route data for a callsign (which airports the flight number normally flies between).
 * Cached for 12 hours, misses for an hour. Resolves to null when unknown.
 */
function getRouteData(callsign) {
    if (!/^[A-Z0-9]{3,8}$/.test(callsign)) {
        return Promise.resolve(null);
    }

    const entry = routeCache.get(callsign);

    if (entry && (entry.promise || Date.now() < entry.until)) {
        return entry.promise || Promise.resolve(entry.data);
    }

    const promise = new Promise((resolve) => {
        runRouteLookup(async () => {
            try {
                const response = await fetch(`${ROUTES_BASE}/${callsign.slice(0, 2)}/${callsign}.json`, {
                    headers: { 'User-Agent': 'crowded-airport/1.0 (+https://crowded-airport.com)' },
                    signal: AbortSignal.timeout(6000),
                });
                const data = response.ok ? await response.json() : null;

                routeCache.set(callsign, { data, until: Date.now() + (data ? ROUTE_CACHE_MS : ROUTE_MISS_CACHE_MS) });
                resolve(data);
            } catch (error) {
                routeCache.set(callsign, { data: null, until: Date.now() + 5 * 60 * 1000 });
                resolve(null);
            }
        });
    });

    routeCache.set(callsign, { promise });

    return promise;
}

/**
 * Adds `route` to the airborne planes. Waits at most a moment for lookups that are not cached yet;
 * those finish in the background and show up on the next refresh.
 */
async function addRoutes(airport, result) {
    const lookups = result.airborne
        .filter((plane) => plane.callsign)
        .map(async (plane) => {
            plane.route = resolveRoute(await getRouteData(plane.callsign), airport.iata, plane.state);
        });

    await Promise.race([Promise.allSettled(lookups), new Promise((resolve) => setTimeout(resolve, ROUTE_WAIT_MS))]);
}

/**
 * Sorts raw ADS-B aircraft into arriving (descending), departing (climbing low), on the ground,
 * and everything else (cruising overflights), which is ignored.
 *
 * @param {object[]} aircraft
 */
export function classifyAircraft(aircraft) {
    const result = { arriving: 0, departing: 0, onGround: 0, airborne: [] };

    for (const plane of aircraft) {
        const isRotorcraft = plane.category === 'A7';
        const isGroundVehicle = typeof plane.category === 'string' && plane.category.startsWith('C');

        if (isRotorcraft || isGroundVehicle || typeof plane.lat !== 'number' || typeof plane.lon !== 'number') {
            continue;
        }

        if (plane.alt_baro === 'ground') {
            result.onGround++;
            continue;
        }

        if (typeof plane.alt_baro !== 'number' || typeof plane.baro_rate !== 'number') {
            continue;
        }

        let state = null;

        if (plane.baro_rate <= -CLIMB_FPM) {
            state = 'arriving';
        } else if (plane.baro_rate >= CLIMB_FPM && plane.alt_baro < MAX_DEPARTURE_ALTITUDE_FT) {
            state = 'departing';
        }

        if (!state) {
            continue;
        }

        result[state]++;

        if (result.airborne.length < MAX_AIRBORNE_SHOWN) {
            result.airborne.push({
                id: plane.hex,
                callsign: (plane.flight || '').trim() || null,
                type: plane.t || null,
                lat: plane.lat,
                lon: plane.lon,
                track: typeof plane.track === 'number' ? plane.track : 0,
                speed: typeof plane.gs === 'number' ? plane.gs : 0,
                altitude: plane.alt_baro,
                state,
                // Seconds between the aircraft reporting this position and the provider answering us.
                positionAge: typeof plane.seen_pos === 'number' ? plane.seen_pos : 0,
            });
        }
    }

    return result;
}

async function fetchTraffic(airport) {
    const response = await fetch(`${API_BASE}/v2/point/${airport.latitude}/${airport.longitude}/${RADIUS_NM}`, {
        headers: { 'User-Agent': 'crowded-airport/1.0 (+https://crowded-airport.com)' },
        signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
        throw new Error(`adsb.lol HTTP ${response.status}`);
    }

    const body = await response.json();
    const result = { ...classifyAircraft(body.ac || []), updatedAt: new Date().toISOString() };

    await addRoutes(airport, result);

    return result;
}

/**
 * Adds `age` to every airborne plane: how many milliseconds old its position is at this moment,
 * including the time the result has been in our cache.
 *
 * @param {{ updatedAt: string, airborne: object[] }} traffic
 * @param {number} now
 */
export function withPositionAges(traffic, now = Date.now()) {
    const cached = Math.max(0, now - Date.parse(traffic.updatedAt));

    return {
        ...traffic,
        airborne: traffic.airborne.map((plane) => ({ ...plane, age: Math.round(cached + (plane.positionAge || 0) * 1000) })),
    };
}

/**
 * Live traffic around an airport, cached for 30 seconds per airport so the number of visitors never
 * changes how often the upstream is called. A failed refresh serves the last result for up to 5 minutes.
 *
 * @param {{ iata: string, latitude: number, longitude: number }} airport
 * @returns {Promise<object | null>} null when there is nothing recent to show
 */
export async function getTraffic(airport) {
    const entry = cache.get(airport.iata);
    const now = Date.now();

    if (entry?.data && now - entry.at < CACHE_MS) {
        return entry.data;
    }

    if (entry?.pending) {
        return entry.pending;
    }

    const pending = fetchTraffic(airport)
        .then((data) => {
            cache.set(airport.iata, { data, at: Date.now() });
            return data;
        })
        .catch((error) => {
            console.error(`Traffic lookup failed for ${airport.iata}:`, error.message);
            cache.set(airport.iata, { data: entry?.data, at: entry?.at ?? 0 });
            return entry?.data && now - entry.at < STALE_MS ? entry.data : null;
        });

    cache.set(airport.iata, { data: entry?.data, at: entry?.at ?? 0, pending });

    return pending;
}
