import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { awardBadges, findDeviceUser } from '../../lib/device';
import { describeBadge } from '../../lib/badges.mjs';
import { allowCall } from '../../lib/rateLimit';
import { validateReview } from '../../lib/reviews.mjs';
import { airportReviews, checkedInRecently } from '../../lib/reviewData';

/**
 * @param {unknown} rawIata
 * @returns {Promise<object | null>}
 */
async function findAirport(rawIata) {
    if (typeof rawIata !== 'string' || !/^[A-Za-z0-9]{3,4}$/.test(rawIata)) {
        return null;
    }

    return prisma.airport.findUnique({ where: { iata: rawIata.toUpperCase() } });
}

/**
 * The average rating and newest reviews of an airport, and whether this browser may review it.
 */
export async function GET(request) {
    try {
        const airport = await findAirport(new URL(request.url).searchParams.get('iata'));

        if (!airport) {
            return NextResponse.json({ error: 'Unknown airport.' }, { status: 404 });
        }

        const known = await findDeviceUser();
        const userId = known?.user.id;
        const own = userId ? await prisma.review.findUnique({ where: { user_id_iata: { user_id: userId, iata: airport.iata } } }) : null;

        return NextResponse.json({
            airport: airport.name,
            ...(await airportReviews(airport.iata, userId)),
            canReview: userId ? await checkedInRecently(userId, airport.iata) : false,
            own: own ? { stars: own.stars, text: own.text, hidden: own.hidden, ratings: { cleanliness: own.cleanliness, security: own.security, food: own.food, wifi: own.wifi, seating: own.seating, signage: own.signage } } : null,
        }, { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}

/**
 * Writes or updates the review of the browser's user. Only travellers who checked in at the airport
 * recently can review it, and each has one review per airport.
 */
export async function POST(request) {
    try {
        if (!allowCall(request, 'review', 20, 60 * 60 * 1000)) {
            return NextResponse.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
        }

        const body = await request.json();
        const airport = await findAirport(body?.iata);

        if (!airport) {
            return NextResponse.json({ error: 'Unknown airport.' }, { status: 404 });
        }

        const known = await findDeviceUser();

        if (!known) {
            return NextResponse.json({ error: 'Check in at the airport to review it.' }, { status: 403 });
        }

        const userId = known.user.id;
        const where = { user_id_iata: { user_id: userId, iata: airport.iata } };
        const existing = await prisma.review.findUnique({ where });

        if (!existing && !(await checkedInRecently(userId, airport.iata))) {
            return NextResponse.json({ error: `Check in at ${airport.name} to review it. You can review it for a few days after.` }, { status: 403 });
        }

        const result = validateReview(body);

        if (result.error) {
            return NextResponse.json({ error: result.error }, { status: 400 });
        }

        const data = { stars: result.stars, text: result.text, ...result.ratings };

        await prisma.review.upsert({ where, create: { user_id: userId, iata: airport.iata, ...data }, update: data });

        return NextResponse.json({
            updated: Boolean(existing),
            newBadges: (await awardBadges(userId)).map(describeBadge),
        }, { status: existing ? 200 : 201 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
