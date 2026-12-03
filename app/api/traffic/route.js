import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { getTraffic, withPositionAges } from '../../lib/traffic';

export const dynamic = 'force-dynamic';

export async function GET(request) {
    const iata = (new URL(request.url).searchParams.get('iata') || '').toUpperCase();

    if (!/^[A-Z0-9]{3}$/.test(iata)) {
        return NextResponse.json({ error: 'iata is required' }, { status: 400 });
    }

    const airport = await prisma.airport.findUnique({ where: { iata }, select: { iata: true, latitude: true, longitude: true } });

    if (!airport) {
        return NextResponse.json({ error: 'Unknown airport' }, { status: 404 });
    }

    const traffic = await getTraffic(airport);

    return NextResponse.json(traffic ? { available: true, ...withPositionAges(traffic) } : { available: false });
}
