import { queryOverpass } from './overpass.mjs';

/**
 * The physical layout of an airport (boundary, runways, taxiways, aprons, terminals) from OpenStreetMap
 * (data © OpenStreetMap contributors, ODbL). It rarely changes, so callers store it in the database; this
 * module only fetches it, and remembers recent failures so a struggling Overpass is not hammered.
 */
const FAILURE_RETRY_MS = 2 * 60 * 1000;
const FALLBACK_RADIUS_DEGREES = 0.025;
const FEATURES = '^(runway|taxiway|apron|terminal)$';

const pending = new Map();

const BOUNDARY_SEARCH_METERS = 8000;
const BBOX_PADDING_DEGREES = 0.003;

/**
 * Step 1: the airport's own boundary, looked up by its IATA code near its coordinates (a cheap, local search).
 */
export function buildBoundaryQuery(airport) {
    const iata = airport.iata.replace(/[^A-Z0-9]/gi, '');

    return `[out:json][timeout:25];nwr["aeroway"="aerodrome"]["iata"="${iata}"](around:${BOUNDARY_SEARCH_METERS},${airport.latitude},${airport.longitude});out geom;`;
}

/**
 * Step 2: runways, taxiways, aprons and terminals inside a bounding box [south, west, north, east].
 */
export function buildFeaturesQuery([south, west, north, east]) {
    const box = `(${south},${west},${north},${east})`;

    return `[out:json][timeout:40];(way["aeroway"~"${FEATURES}"]${box};way["building"="terminal"]${box};);out geom;`;
}

/**
 * Bounding box of everything in a layout, a little larger, or null when there is nothing.
 */
export function layoutBounds(layout) {
    const points = layout.boundary.flat();

    if (points.length === 0) {
        return null;
    }

    const lats = points.map((point) => point[0]);
    const lons = points.map((point) => point[1]);

    return [
        Math.min(...lats) - BBOX_PADDING_DEGREES,
        Math.min(...lons) - BBOX_PADDING_DEGREES,
        Math.max(...lats) + BBOX_PADDING_DEGREES,
        Math.max(...lons) + BBOX_PADDING_DEGREES,
    ].map((value) => Math.round(value * 100000) / 100000);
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
    const options = { retryWaitsMs: [3000, 8000], timeoutMs: 40000 };
    const layout = parseLayout(await queryOverpass(buildBoundaryQuery(airport), options));

    // Without a boundary in OpenStreetMap, look around the airport's coordinates instead.
    const bounds = layoutBounds(layout) || [
        airport.latitude - FALLBACK_RADIUS_DEGREES,
        airport.longitude - FALLBACK_RADIUS_DEGREES * 1.6,
        airport.latitude + FALLBACK_RADIUS_DEGREES,
        airport.longitude + FALLBACK_RADIUS_DEGREES * 1.6,
    ];
    const features = parseLayout(await queryOverpass(buildFeaturesQuery(bounds), options));

    return { ...features, boundary: layout.boundary };
}

/**
 * Fetches the layout of an airport from Overpass. Concurrent calls for the same airport share one request.
 *
 * @param {{ iata: string, latitude: number, longitude: number }} airport
 * @returns {Promise<{ status: 'ok', layout: object } | { status: 'empty' } | { status: 'failed' }>}
 *   'empty' means Overpass answered but OpenStreetMap has nothing for this airport; 'failed' means it could not
 *   be reached (or a recent attempt failed), so the caller should try again later.
 */
export async function fetchAirportLayout(airport) {
    const entry = pending.get(airport.iata);

    if (entry?.promise) {
        return entry.promise;
    }

    if (entry?.retryAfter > Date.now()) {
        return { status: 'failed' };
    }

    const promise = fetchLayout(airport)
        .then((layout) => {
            pending.set(airport.iata, { retryAfter: 0 });

            return isEmpty(layout) ? { status: 'empty' } : { status: 'ok', layout };
        })
        .catch((error) => {
            console.error(`Layout lookup failed for ${airport.iata}:`, error.message);
            pending.set(airport.iata, { retryAfter: Date.now() + FAILURE_RETRY_MS });

            return { status: 'failed' };
        });

    pending.set(airport.iata, { promise });

    return promise;
}

/**
 * True while a lookup for this airport is running.
 */
export function isLayoutLookupRunning(iata) {
    return Boolean(pending.get(iata)?.promise);
}
