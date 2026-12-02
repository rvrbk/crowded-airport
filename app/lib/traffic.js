const RADIUS_NM = 15;
const CACHE_MS = 30 * 1000;
const STALE_MS = 5 * 60 * 1000;
const CLIMB_FPM = 256;
const MAX_DEPARTURE_ALTITUDE_FT = 12000;
const MAX_AIRBORNE_SHOWN = 60;
const API_BASE = process.env.ADSB_API_BASE || 'https://api.adsb.lol';

const cache = new Map();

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

    return { ...classifyAircraft(body.ac || []), updatedAt: new Date().toISOString() };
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
