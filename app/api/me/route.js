import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { findDeviceUser, hashToken, newToken, userStats } from '../../lib/device';
import { BADGES } from '../../lib/badges.mjs';
import { allowCall } from '../../lib/rateLimit';
import { siteUrl } from '../../lib/airports';
import { renderMail, sendMail } from '../../lib/mail.mjs';

const RESTORE_LINK_MINUTES = 60;

/**
 * The badges and check-in history of the browser's user.
 */
export async function GET() {
    try {
        const known = await findDeviceUser();
        const owned = known ? await prisma.userBadge.findMany({ where: { user_id: known.user.id } }) : [];
        const history = known
            ? await prisma.checkIn.findMany({
                where: { user_id: known.user.id },
                orderBy: { createdAt: 'desc' },
                take: 50,
                select: { iata: true, day: true, airport: { select: { name: true, country: true } } },
            })
            : [];

        return NextResponse.json({
            hasEmail: Boolean(known?.user.email),
            stats: known ? await userStats(known.user.id) : { checkIns: 0, airports: 0, countries: 0, gamesPlayed: 0, bingoLines: 0, bingoBlackout: false, perfectTrivia: false, reviews: 0 },
            badges: BADGES.map(({ id, name, description }) => ({
                id,
                name,
                description,
                awardedAt: owned.find((row) => row.badge === id)?.awardedAt ?? null,
            })),
            checkIns: history.map((checkIn) => ({ iata: checkIn.iata, day: checkIn.day, airport: checkIn.airport.name, country: checkIn.airport.country })),
        }, { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}

/**
 * Emails a link that attaches the browser that opens it to the user who owns this address: it saves
 * the progress of this browser, and brings it back on another phone or after the cookies are cleared.
 * The answer is the same whether or not the address is known.
 */
export async function POST(request) {
    try {
        if (!allowCall(request, 'restore-link', 5, 60 * 60 * 1000)) {
            return NextResponse.json({ error: 'Too many requests. Try again in an hour.' }, { status: 429 });
        }

        const { email } = await request.json();
        const address = typeof email === 'string' ? email.trim().toLowerCase() : '';

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) {
            return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
        }

        const token = newToken();

        await prisma.restoreToken.create({
            data: { tokenHash: hashToken(token), email: address, expiresAt: new Date(Date.now() + RESTORE_LINK_MINUTES * 60 * 1000) },
        });

        await sendMail({
            to: address,
            subject: 'Crowded Airport | Save your check-ins and badges',
            html: renderMail('restore-progress', { link: `${siteUrl}/?restore=${token}`, minutes: RESTORE_LINK_MINUTES }),
        });

        return NextResponse.json({ sent: true }, { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Could not send the email. Try again later.' }, { status: 500 });
    }
}
