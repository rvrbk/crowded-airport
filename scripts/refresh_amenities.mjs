import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import { isMailConfigured, renderMail, sendMail } from '../app/lib/mail.mjs';
import { pathToFileURL } from 'url';
import { queryOverpass as overpassRequest } from '../app/lib/overpass.mjs';
import { fetchAirportLayout } from '../app/lib/airportMap.mjs';
import { categoryFromOsmTags, categoryFromName } from '../app/lib/categories.mjs';

dotenv.config();

const prisma = new PrismaClient();

/**
 * Amenities come from OpenStreetMap through the Overpass API (data © OpenStreetMap contributors, ODbL).
 * Unlike Google Places data it may be stored and shown on any map, as long as it is credited.
 */
const FALLBACK_RADIUS_METERS = Number(process.env.REFRESH_RADIUS_METERS || 1500);
const HOT_INTERVAL_DAYS = 7;
const COLD_INTERVAL_DAYS = 90;
const HOT_CLICKS_LAST_30_DAYS = 10;
const MISSES_BEFORE_STALE = 2;
const MAX_CONSECUTIVE_FAILURES = 3;
const USER_THING_EXPIRY_DAYS = 365;

const AIRPORTS_PER_RUN = Number(process.env.REFRESH_AIRPORTS_PER_RUN || 200);
const MAX_REQUESTS_PER_RUN = Number(process.env.REFRESH_MAX_REQUESTS || 500);
const LAYOUTS_PER_RUN = Number(process.env.REFRESH_LAYOUTS_PER_RUN || 10);
const PAUSE_BETWEEN_AIRPORTS_MS = Number(process.env.REFRESH_PAUSE_MS || 8000);
const DRY_RUN = process.argv.includes('--dry-run');

const AMENITY_PATTERN = '^(restaurant|cafe|fast_food|food_court|bar|pub|biergarten|ice_cream|toilets|lounge|pharmacy|car_rental|taxi|bus_station|ferry_terminal|atm|bureau_de_change|post_office|charging_station|lost_property|left_luggage)$';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let layoutsStored = 0;
/** Busy airports that are refreshed before everything else on their first pass. */
const PRIORITY_IATA = new Set((process.env.REFRESH_PRIORITY_IATA
    || 'EBB,AMS,LHR,CDG,FRA,MAD,BCN,FCO,MUC,ZRH,VIE,CPH,DUB,IST,DXB,DOH,JFK,LAX,ORD,ATL,DFW,SFO,YYZ,MEX,GRU,SIN,HKG,ICN,NRT,HND,PEK,PVG,BKK,DEL,BOM,SYD,JNB,CPT,NBO,ADD,CAI,KGL')
    .split(',').map((code) => code.trim().toUpperCase()));

const stats = { airports: 0, requests: 0, added: 0, updated: 0, stale: 0, expired: 0, failures: 0, budgetHit: false };
const errors = [];

const SELECTORS = `
  nwr[amenity~"${AMENITY_PATTERN}"]%AREA%;
  nwr[shop]%AREA%;
  nwr[tourism=information]%AREA%;
  nwr[highway=bus_stop]%AREA%;
  nwr[railway~"^(station|subway_entrance)$"]%AREA%;
  nwr[public_transport=station]%AREA%;`;

/**
 * Overpass QL for everything inside the airport's own OpenStreetMap area (found by IATA code), or,
 * with `radius`, everything within that many metres of the airport's coordinates.
 *
 * @param {{ iata: string, latitude: number, longitude: number }} airport
 * @param {number | null} radius
 */
export function buildQuery(airport, radius = null) {
    if (radius) {
        const around = `(around:${radius},${airport.latitude},${airport.longitude})`;

        return `[out:json][timeout:60];(${SELECTORS.replaceAll('%AREA%', around)});out center tags;`;
    }

    return `[out:json][timeout:60];area["aeroway"="aerodrome"]["iata"="${airport.iata.replace(/[^A-Z0-9]/gi, '')}"]->.a;(${SELECTORS.replaceAll('%AREA%', '(area.a)')});out center tags;`;
}

const FALLBACK_NAMES = { toilets: 'Toilets', atm: 'ATM', information: 'Information desk', bureau_de_change: 'Currency exchange', post_office: 'Post office', lost_property: 'Lost property', left_luggage: 'Left luggage', charging_station: 'Charging station', lounge: 'Lounge', pharmacy: 'Pharmacy', taxi: 'Taxis', car_rental: 'Car rental' };

/**
 * Turns Overpass elements into places with a stable id, a name, a position and a category.
 * Elements without a usable name are dropped.
 *
 * @param {{ type: string, id: number, lat?: number, lon?: number, center?: { lat: number, lon: number }, tags?: Record<string, string> }[]} elements
 * @returns {Map<string, { id: string, name: string, latitude: number, longitude: number, category: string | null }>}
 */
export function parseElements(elements) {
    const places = new Map();

    for (const element of elements) {
        const tags = element.tags || {};
        const latitude = element.lat ?? element.center?.lat;
        const longitude = element.lon ?? element.center?.lon;
        const name = (tags.name || tags['name:en'] || FALLBACK_NAMES[tags.amenity] || (tags.tourism === 'information' ? FALLBACK_NAMES.information : '') || '').trim();

        if (!name || latitude === undefined || longitude === undefined) {
            continue;
        }

        const id = `osm:${element.type}/${element.id}`;
        places.set(id, { id, name, latitude, longitude, category: categoryFromOsmTags(tags) || categoryFromName(name) });
    }

    return places;
}

export function queryOverpass(query) {
    return overpassRequest(query, { onRequest: () => stats.requests++ });
}

/**
 * Places for an airport: inside its OSM area when it has one, else around its coordinates.
 * Returns null when the request budget ran out.
 */
async function fetchPlaces(airport) {
    if (stats.requests >= MAX_REQUESTS_PER_RUN) {
        stats.budgetHit = true;
        console.warn('Request budget reached.');
        return null;
    }

    let elements = await queryOverpass(buildQuery(airport));

    if (elements.length === 0 && stats.requests < MAX_REQUESTS_PER_RUN) {
        await delay(PAUSE_BETWEEN_AIRPORTS_MS);
        elements = await queryOverpass(buildQuery(airport, FALLBACK_RADIUS_METERS));
    }

    return parseElements(elements);
}

/**
 * Tell everyone who adopted a thing that it could not be found any more.
 */
async function notifyAdopters(thing) {
    if (DRY_RUN || !isMailConfigured()) {
        return;
    }

    const adopters = await prisma.userThing.findMany({ where: { thing_id: thing.id }, include: { user: true } });

    for (const { user } of adopters) {
        try {
            await sendMail({
                to: user.email,
                subject: `Crowded Airport | ${thing.thing} may be gone`,
                html: renderMail('amenity-gone', { name: user.name, amenity: thing.thing, iata: thing.iata }),
            });
        } catch (error) {
            console.error(`Could not mail ${user.email}:`, error.message);
        }
    }
}

/**
 * Pick the airports that are due, hot ones (recently clicked) first, never-refreshed next, then oldest.
 */
async function pickAirports() {
    const clicks = await prisma.$queryRaw`
        SELECT t."iata", COUNT(*)::int AS clicks
        FROM "MarkerClicks" m
        JOIN "Thing" t ON t."id" = m."thing_id"
        WHERE m."createdAt" > NOW() - INTERVAL '30 days'
        GROUP BY t."iata"`;
    const clicksByIata = new Map(clicks.map((row) => [row.iata, row.clicks]));

    const now = Date.now();
    const day = 86400000;
    const airports = await prisma.airport.findMany();

    return airports
        .map((airport) => {
            const hot = (clicksByIata.get(airport.iata) || 0) >= HOT_CLICKS_LAST_30_DAYS;
            const intervalMs = (hot ? HOT_INTERVAL_DAYS : COLD_INTERVAL_DAYS) * day;
            const age = airport.lastRefreshedAt ? now - airport.lastRefreshedAt.getTime() : Infinity;
            return { airport, hot, overdue: age - intervalMs, never: !airport.lastRefreshedAt };
        })
        .filter((candidate) => candidate.overdue >= 0)
        .sort((a, b) => Number(b.hot) - Number(a.hot)
            || Number(PRIORITY_IATA.has(b.airport.iata)) - Number(PRIORITY_IATA.has(a.airport.iata))
            || Number(b.never) - Number(a.never) || b.overdue - a.overdue)
        .slice(0, AIRPORTS_PER_RUN)
        .map((candidate) => candidate.airport);
}

async function refreshAirport(airport) {
    const places = await fetchPlaces(airport);

    if (!places) {
        return;
    }

    if (places.size === 0) {
        // A successful but empty answer: keep the existing data, but count it as checked so the same
        // empty airports do not take up the nightly slots again and again.
        console.warn(`No amenities found for ${airport.iata}, keeping existing data.`);

        if (!DRY_RUN) {
            await prisma.airport.update({ where: { iata: airport.iata }, data: { lastRefreshedAt: new Date() } });
        }

        return;
    }

    const existing = await prisma.thing.findMany({ where: { iata: airport.iata } });
    const byPlaceId = new Map(existing.filter((t) => t.placeId).map((t) => [t.placeId, t]));
    const now = new Date();

    for (const [placeId, place] of places) {
        const thing = byPlaceId.get(placeId);

        // A thing users voted away stays hidden, otherwise the refresh would bring it straight back.
        const data = {
            thing: place.name,
            category: place.category,
            latitude: place.latitude,
            longitude: place.longitude,
            placeId,
            source: 'osm',
            status: thing?.status === 'disputed' ? 'disputed' : 'active',
            lastVerifiedAt: now,
            missedRefreshes: 0,
        };

        if (DRY_RUN) {
            thing ? stats.updated++ : stats.added++;
            continue;
        }

        if (thing) {
            await prisma.thing.update({ where: { id: thing.id }, data });
            stats.updated++;
        } else {
            await prisma.thing.create({ data: { ...data, iata: airport.iata } });
            stats.added++;
        }
    }

    // OpenStreetMap things that did not show up: stale after repeated misses.
    const missing = existing.filter((t) => t.source === 'osm' && t.placeId && !places.has(t.placeId) && t.status === 'active');

    for (const thing of missing) {
        const misses = thing.missedRefreshes + 1;
        const status = misses >= MISSES_BEFORE_STALE ? 'stale' : 'active';

        if (status === 'stale') {
            stats.stale++;
        }

        if (!DRY_RUN) {
            await prisma.thing.update({ where: { id: thing.id }, data: { missedRefreshes: misses, status } });

            if (status === 'stale') {
                await notifyAdopters(thing);
            }
        }
    }

    if (!DRY_RUN) {
        await prisma.airport.update({ where: { iata: airport.iata }, data: { lastRefreshedAt: now } });
    }
}

/**
 * User-added things nobody confirmed or clicked for a year are hidden.
 */
async function expireUserThings() {
    if (DRY_RUN) {
        return;
    }

    stats.expired = await prisma.$executeRaw`
        UPDATE "Thing" t SET "status" = 'stale'
        WHERE t."source" = 'user' AND t."status" = 'active'
          AND COALESCE(t."lastVerifiedAt", t."createdAt") < NOW() - make_interval(days => ${USER_THING_EXPIRY_DAYS}::int)
          AND NOT EXISTS (
              SELECT 1 FROM "MarkerClicks" m
              WHERE m."thing_id" = t."id" AND m."createdAt" > NOW() - make_interval(days => ${USER_THING_EXPIRY_DAYS}::int)
          )`;
}

/**
 * Stores the runway/terminal layout of the airports with the most amenities that do not have one yet, so a
 * visitor does not have to wait for Overpass. A failed lookup is simply tried again on a later night.
 */
async function fillLayouts() {
    if (DRY_RUN || LAYOUTS_PER_RUN <= 0) {
        return;
    }

    const airports = await prisma.$queryRaw`
        SELECT a."iata", a."latitude", a."longitude"
        FROM "Airport" a
        LEFT JOIN "Thing" t ON t."iata" = a."iata" AND t."status" = 'active'
        WHERE a."layoutFetchedAt" IS NULL
        GROUP BY a."iata", a."latitude", a."longitude"
        ORDER BY COUNT(t."id") DESC, a."iata"
        LIMIT ${LAYOUTS_PER_RUN}`;

    for (const airport of airports) {
        const result = await fetchAirportLayout(airport);

        if (result.status === 'ok') {
            await prisma.airport.update({ where: { iata: airport.iata }, data: { layout: result.layout, layoutFetchedAt: new Date() } });
            layoutsStored++;
        } else if (result.status === 'empty') {
            await prisma.airport.update({ where: { iata: airport.iata }, data: { layoutFetchedAt: new Date() } });
        }

        await delay(PAUSE_BETWEEN_AIRPORTS_MS);
    }
}

export async function refreshAmenities() {
    const run = DRY_RUN ? null : await prisma.refreshRun.create({ data: {} });
    const airports = await pickAirports();
    console.log(`${DRY_RUN ? '[dry run] ' : ''}Refreshing ${airports.length} airports`);

    let consecutiveFailures = 0;

    for (const airport of airports) {
        try {
            await refreshAirport(airport);
            stats.airports++;
            consecutiveFailures = 0;
        } catch (error) {
            stats.failures++;
            consecutiveFailures++;
            errors.push(`${airport.iata}: ${error.message}`);
            console.error(`Failed refreshing ${airport.iata}:`, error);
        }

        if (stats.requests >= MAX_REQUESTS_PER_RUN) {
            stats.budgetHit = true;
            break;
        }

        if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
            errors.push('Stopped early: Overpass kept failing. The remaining airports stay due for the next run.');
            console.warn('Overpass kept failing, stopping early.');
            break;
        }

        await delay(PAUSE_BETWEEN_AIRPORTS_MS);
    }

    await expireUserThings();
    await fillLayouts().catch((error) => errors.push(`layouts: ${error.message}`));
    console.log('Refresh finished', JSON.stringify({ ...stats, layoutsStored }));

    if (run) {
        await prisma.refreshRun.update({
            where: { id: run.id },
            data: { ...stats, finishedAt: new Date(), errors: errors.length ? errors.join('\n').slice(0, 4000) : null },
        });
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    refreshAmenities()
        .catch((e) => {
            console.error(e);
            process.exitCode = 1;
        })
        .finally(async () => {
            await prisma.$disconnect();
        });
}
