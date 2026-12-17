import { NextResponse } from 'next/server';
import haversine from 'haversine-distance';
import { prisma } from '../../lib/prisma';
import { airportDay, awardBadges, createAnonymousUser, findDeviceUser, setDeviceCookie, userStats } from '../../lib/device';
import { describeBadge } from '../../lib/badges.mjs';
import { allowCall } from '../../lib/rateLimit';

/** Atlanta airport, one of the biggest, is about 8 miles across, same as the "Where am I" button. */
const MAX_DISTANCE_METERS = 8 * 1609.34;

export async function POST(request) {
    try {
        if (!allowCall(request, 'check-in', 30, 60 * 60 * 1000)) {
            return NextResponse.json({ error: 'Too many check-ins. Try again later.' }, { status: 429 });
        }

        const { iata, lat, lng } = await request.json();
        const latitude = Number(lat);
        const longitude = Number(lng);

        if (typeof iata !== 'string' || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
            return NextResponse.json({ error: 'Share your location to check in.' }, { status: 400 });
        }

        const airport = await prisma.airport.findUnique({ where: { iata: iata.toUpperCase() } });

        if (!airport) {
            return NextResponse.json({ error: 'Unknown airport.' }, { status: 404 });
        }

        const distance = haversine({ lat: latitude, lng: longitude }, { lat: airport.latitude, lng: airport.longitude });

        if (process.env.NEXT_PUBLIC_ENVIRONMENT === 'production' && distance > MAX_DISTANCE_METERS) {
            return NextResponse.json({ error: `You need to be at ${airport.name} to check in.` }, { status: 403 });
        }

        let known = await findDeviceUser();
        let newToken = null;

        if (!known) {
            const created = await createAnonymousUser();
            known = { user: created.user };
            newToken = created.token;
        }

        const userId = known.user.id;
        const day = airportDay(airport.timezone);
        const existing = await prisma.checkIn.findUnique({ where: { user_id_iata_day: { user_id: userId, iata: airport.iata, day } } });

        if (!existing) {
            await prisma.checkIn.create({ data: { user_id: userId, iata: airport.iata, day } });
        }

        const newBadges = existing ? [] : await awardBadges(userId);
        const response = NextResponse.json({
            alreadyCheckedIn: Boolean(existing),
            airport: airport.name,
            newBadges: newBadges.map(describeBadge),
            stats: await userStats(userId),
            hasEmail: Boolean(known.user.email),
        }, { status: existing ? 200 : 201 });

        if (newToken) {
            setDeviceCookie(response, newToken);
        }

        return response;
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
