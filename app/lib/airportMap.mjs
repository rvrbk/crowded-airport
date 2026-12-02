import { queryOverpass } from './overpass.mjs';

/**
 * The physical layout of an airport (boundary, runways, taxiways, aprons, terminals) from OpenStreetMap
 * (data © OpenStreetMap contributors, ODbL). It rarely changes, so callers store it in the database; this
 * module only fetches it, and remembers recent failures so a struggling Overpass is not hammered.
 */
const FAILURE_RETRY_MS = 2 * 60 * 1000;
const EMPTY_RETRY_MS = 6 * 60 * 60 * 1000;
const FALLBACK_RADIUS_METERS = 3000;
const FEATURES = '^(runway|taxiway|apron|terminal)$';

const pending = new Map();

export function buildLayoutQuery(airport, radius = null) {
    if (radius) {
        return `[out:json][timeout:60];way(around:${radius},${airport.latitude},${airport.longitude})[aeroway~"${FEATURES}"];out geom;`;
    }

    const iata = airport.iata.replace(/[^A-Z0-9]/gi, '');

    return `[out:json][timeout:60];area["aeroway"="aerodrome"]["iata"="${iata}"]->.a;(way["aeroway"="aerodrome"]["iata"="${iata}"];relation["aeroway"="aerodrome"]["iata"="${iata}"];way(area.a)[aeroway~"${FEATURES}"];way(area.a)[building=terminal];);out geom;`;
}

const round = (value) => Math.round(value * 100000) / 100000;
const toPoints = (geometry) => (geometry || []).map((point) => [round(point.lat), round(point.lon)]);
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

/**
 * Joins the member ways of a multipolygon into rings by matching their end points.
 */
export function stitchRings(segments) {
    const pool = segments.filter((segment) => segment.length > 1).map((segment) => segment.slice());
    const rings = [];

    while (pool.length > 0) {
        let ring = pool.pop();
        let joined = true;

        while (joined && !same(ring[0], ring[ring.length - 1])) {
            joined = false;

            for (let i = 0; i < pool.length; i++) {
                const segment = pool[i];
                const end = ring[ring.length - 1];

                if (same(end, segment[0])) {
                    ring = ring.concat(segment.slice(1));
                } else if (same(end, segment[segment.length - 1])) {
                    ring = ring.concat(segment.slice(0, -1).reverse());
                } else if (same(ring[0], segment[segment.length - 1])) {
                    ring = segment.concat(ring.slice(1));
                } else if (same(ring[0], segment[0])) {
                    ring = segment.slice().reverse().concat(ring.slice(1));
                } else {
                    continue;
                }

                pool.splice(i, 1);
                joined = true;
                break;
            }
        }

        if (ring.length >= 4) {
            rings.push(ring);
        }
    }

    return rings;
}

/**
 * @param {object[]} elements Overpass elements fetched with `out geom`
 */
export function parseLayout(elements) {
    const layout = { boundary: [], runways: [], taxiways: [], aprons: [], terminals: [] };

    for (const element of elements) {
        const tags = element.tags || {};

        if (element.type === 'relation' && tags.aeroway === 'aerodrome') {
            const outer = (element.members || []).filter((member) => member.type === 'way' && member.role === 'outer').map((member) => toPoints(member.geometry));
            layout.boundary.push(...stitchRings(outer));
            continue;
        }

        if (element.type !== 'way' || !element.geometry) {
            continue;
        }

        const points = toPoints(element.geometry);

        if (tags.aeroway === 'aerodrome') {
            layout.boundary.push(points);
        } else if (tags.aeroway === 'runway') {
            layout.runways.push({ ref: tags.ref || null, points });
        } else if (tags.aeroway === 'taxiway') {
            layout.taxiways.push(points);
        } else if (tags.aeroway === 'apron') {
            layout.aprons.push(points);
        } else if (tags.aeroway === 'terminal' || tags.building === 'terminal') {
            layout.terminals.push({ name: tags.name || null, points });
        }
    }

    return layout;
}

const isEmpty = (layout) => layout.runways.length + layout.taxiways.length + layout.aprons.length + layout.terminals.length + layout.boundary.length === 0;

async function fetchLayout(airport) {
    const options = { retryWaitsMs: [2000], timeoutMs: 30000 };
    let layout = parseLayout(await queryOverpass(buildLayoutQuery(airport), options));

    if (layout.boundary.length === 0 && layout.runways.length === 0) {
        layout = parseLayout(await queryOverpass(buildLayoutQuery(airport, FALLBACK_RADIUS_METERS), options));
    }

    return layout;
}

/**
 * Fetches the layout of an airport from Overpass. Concurrent calls for the same airport share one request.
 *
 * @param {{ iata: string, latitude: number, longitude: number }} airport
 * @returns {Promise<object | null>} null when nothing was found or Overpass is not answering right now
 */
export async function fetchAirportLayout(airport) {
    const entry = pending.get(airport.iata);

    if (entry?.promise) {
        return entry.promise;
    }

    if (entry?.retryAfter > Date.now()) {
        return null;
    }

    const promise = fetchLayout(airport)
        .then((layout) => {
            pending.set(airport.iata, { retryAfter: isEmpty(layout) ? Date.now() + EMPTY_RETRY_MS : 0 });

            return isEmpty(layout) ? null : layout;
        })
        .catch((error) => {
            console.error(`Layout lookup failed for ${airport.iata}:`, error.message);
            pending.set(airport.iata, { retryAfter: Date.now() + FAILURE_RETRY_MS });

            return null;
        });

    pending.set(airport.iata, { promise });

    return promise;
}
