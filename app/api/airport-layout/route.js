import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { fetchAirportLayout, isLayoutLookupRunning } from '../../lib/airportMap.mjs';

export const dynamic = 'force-dynamic';

const REFETCH_MS = 180 * 24 * 60 * 60 * 1000;
const QUICK_WAIT_MS = 4000;

export async function GET(request) {
    const iata = (new URL(request.url).searchParams.get('iata') || '').toUpperCase();

    if (!/^[A-Z0-9]{3}$/.test(iata)) {
        return NextResponse.json({ error: 'iata is required' }, { status: 400 });
    }

    const airport = await prisma.airport.findUnique({ where: { iata }, select: { iata: true, latitude: true, longitude: true, layout: true, layoutFetchedAt: true } });

    if (!airport) {
        return NextResponse.json({ error: 'Unknown airport' }, { status: 404 });
    }

    const fresh = airport.layoutFetchedAt && Date.now() - airport.layoutFetchedAt.getTime() < REFETCH_MS;

    if (fresh) {
        return airport.layout ? respond(airport.layout) : respondNothing(false);
    }

    // Overpass can take a minute or more, so the lookup keeps running (and stores its result) after this
    // request has answered. The page asks again while it is pending.
    const lookup = fetchAirportLayout(airport).then(async (result) => {
        if (result.status === 'ok') {
            await prisma.airport.update({ where: { iata }, data: { layout: result.layout, layoutFetchedAt: new Date() } });
        } else if (result.status === 'empty') {
            await prisma.airport.update({ where: { iata }, data: { layoutFetchedAt: new Date() } });
        }

        return result;
    });
    const quick = await Promise.race([lookup, new Promise((resolve) => setTimeout(() => resolve(null), QUICK_WAIT_MS))]);

    if (quick?.status === 'ok') {
        return respond(quick.layout);
    }

    return respondNothing(quick === null && isLayoutLookupRunning(iata));
}

function respond(layout) {
    return NextResponse.json({ available: true, ...layout }, { headers: { 'Cache-Control': 'public, max-age=86400' } });
}

function respondNothing(pending) {
    return NextResponse.json({ available: false, pending }, { headers: { 'Cache-Control': 'no-store' } });
}
