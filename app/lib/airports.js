import { prisma } from './prisma';
import { siteUrl } from './siteUrl.mjs';

export { siteUrl };

/**
 * Things that are currently valid, same rule as the /api/thing endpoint:
 * either inside their from/till window or without a window.
 */
function activeThingsFilter() {
    const now = new Date();

    return {
        status: 'active',
        OR: [
            { fromDate: { lte: now }, tillDate: { gte: now } },
            { fromDate: null, tillDate: null },
        ],
    };
}

/**
 * Finds an airport by IATA code together with its currently valid things.
 *
 * @param {string} iata
 */
export async function getAirportWithThings(iata) {
    return prisma.airport.findUnique({
        where: { iata: iata.toUpperCase() },
        include: {
            things: {
                where: activeThingsFilter(),
                orderBy: { thing: 'asc' },
            },
        },
    });
}

/**
 * IATA codes of every airport that has at least one currently valid thing.
 * Airports without things are left out of the sitemap because they would be thin pages.
 *
 * @returns {Promise<string[]>}
 */
export async function getIndexableIatas() {
    const airports = await prisma.airport.findMany({
        where: { things: { some: activeThingsFilter() } },
        select: { iata: true },
        orderBy: { iata: 'asc' },
    });

    return airports.map((airport) => airport.iata);
}

/**
 * Other airports in the same country that have currently valid things, used for internal links.
 * Busiest airports first, so the links point at the pages with the most content.
 *
 * @param {{ iata: string, country: string }} airport
 * @param {number} limit
 * @returns {Promise<{ iata: string, name: string, city: string | null }[]>}
 */
export async function getRelatedAirports(airport, limit = 12) {
    const airports = await prisma.airport.findMany({
        where: {
            country: airport.country,
            iata: { not: airport.iata },
            things: { some: activeThingsFilter() },
        },
        select: { iata: true, name: true, city: true, _count: { select: { things: true } } },
        orderBy: { things: { _count: 'desc' } },
        take: limit,
    });

    return airports.map(({ iata, name, city }) => ({ iata, name, city }));
}

/**
 * Groups things by their (case-insensitive) name and counts them.
 *
 * @param {{ thing: string }[]} things
 * @returns {{ name: string, count: number }[]}
 */
export function groupThings(things) {
    const groups = new Map();

    for (const { thing } of things) {
        const key = thing.trim().toLowerCase();
        const existing = groups.get(key);

        if (existing) {
            existing.count += 1;
        } else {
            groups.set(key, { name: thing.trim(), count: 1 });
        }
    }

    return [...groups.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
