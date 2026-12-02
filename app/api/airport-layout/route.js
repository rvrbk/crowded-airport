import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { fetchAirportLayout } from '../../lib/airportMap.mjs';

export const dynamic = 'force-dynamic';

const REFETCH_MS = 180 * 24 * 60 * 60 * 1000;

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
    let layout = airport.layout;

    if (!layout || !fresh) {
        const fetched = await fetchAirportLayout(airport);

        if (fetched) {
            layout = fetched;
            await prisma.airport.update({ where: { iata }, data: { layout: fetched, layoutFetchedAt: new Date() } });
        }
    }

    return NextResponse.json(layout ? { available: true, ...layout } : { available: false }, {
        headers: { 'Cache-Control': layout ? 'public, max-age=86400' : 'no-store' },
    });
}
