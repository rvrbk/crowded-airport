import { NextResponse } from 'next/server';
import haversine from 'haversine-distance';
import { prisma } from '../../lib/prisma';

const NEARBY_LIMIT = 40;

/**
 * Only what the map and the search need. The outline (`layout`) is large and is served by /api/airport-layout.
 */
const select = {
    id: true,
    name: true,
    city: true,
    country: true,
    iata: true,
    icao: true,
    latitude: true,
    longitude: true,
    altitude: true,
    timezone: true,
};

export async function GET(request) {
    try {
        const params = new URL(request.url).searchParams;
        const latitude = parseFloat(params.get('lat'));
        const longitude = parseFloat(params.get('lng'));

        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
            const airports = await prisma.airport.findMany({ select });
            const nearest = airports
                .map((airport) => ({ airport, distance: haversine({ lat: latitude, lng: longitude }, { lat: airport.latitude, lng: airport.longitude }) }))
                .sort((a, b) => a.distance - b.distance)
                .slice(0, NEARBY_LIMIT)
                .map(({ airport }) => airport);

            return NextResponse.json(nearest, { status: 200 });
        }

        const airports = await prisma.airport.findMany({
            select,
            orderBy: {
                name: 'asc'
            }
        });

        return NextResponse.json(airports, { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
