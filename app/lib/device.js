import crypto from 'crypto';
import { cookies } from 'next/headers';
import { prisma } from './prisma';
import { BADGES } from './badges.mjs';
import { BINGO_SIZE, TRIVIA_QUESTION_COUNT } from './games.mjs';

export const DEVICE_COOKIE = 'ca_device';
const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

/**
 * @param {string} value
 * @returns {string}
 */
export function hashToken(value) {
    return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * @returns {string} a new random secret, safe to put in a cookie or a link
 */
export function newToken() {
    return crypto.randomBytes(32).toString('hex');
}

/**
 * @param {import('next/server').NextResponse} response
 * @param {string} token
 */
export function setDeviceCookie(response, token) {
    response.cookies.set(DEVICE_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: DEVICE_COOKIE_MAX_AGE,
    });
}

/**
 * The user of the browser that made this request, or null when it has no known device yet.
 *
 * @returns {Promise<{ user: object, device: object } | null>}
 */
export async function findDeviceUser() {
    const token = cookies().get(DEVICE_COOKIE)?.value;

    if (!token) {
        return null;
    }

    const device = await prisma.device.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });

    return device ? { user: device.user, device } : null;
}

/**
 * Creates an anonymous user with a device. Returns the secret to set as the cookie.
 *
 * @returns {Promise<{ user: object, token: string }>}
 */
export async function createAnonymousUser() {
    const token = newToken();
    const user = await prisma.user.create({ data: { devices: { create: { tokenHash: hashToken(token) } } } });

    return { user, token };
}

/**
 * Totals the badges are earned on.
 *
 * @param {number} userId
 * @returns {Promise<import('./badges.mjs').Stats>}
 */
export async function userStats(userId) {
    const checkIns = await prisma.checkIn.findMany({ where: { user_id: userId }, select: { iata: true, airport: { select: { country: true } } } });
    const games = await prisma.gameScore.findMany({ where: { user_id: userId }, select: { game: true, lines: true, marked: true, correct: true } });
    const reviews = await prisma.review.count({ where: { user_id: userId } });
    const bingo = games.filter((game) => game.game === 'bingo');

    return {
        checkIns: checkIns.length,
        airports: new Set(checkIns.map((checkIn) => checkIn.iata)).size,
        countries: new Set(checkIns.map((checkIn) => checkIn.airport.country)).size,
        gamesPlayed: games.length,
        bingoLines: Math.max(0, ...bingo.map((game) => game.lines)),
        bingoBlackout: bingo.some((game) => game.marked >= BINGO_SIZE * BINGO_SIZE - 1),
        perfectTrivia: games.some((game) => game.game === 'trivia' && game.correct >= TRIVIA_QUESTION_COUNT),
        reviews,
    };
}

/**
 * Awards every badge the user qualifies for and does not have yet.
 *
 * @param {number} userId
 * @returns {Promise<string[]>} ids of the badges awarded now
 */
export async function awardBadges(userId) {
    const stats = await userStats(userId);
    const owned = new Set((await prisma.userBadge.findMany({ where: { user_id: userId }, select: { badge: true } })).map((row) => row.badge));
    const newBadges = BADGES.filter((badge) => !owned.has(badge.id) && badge.earned(stats)).map((badge) => badge.id);

    if (newBadges.length > 0) {
        await prisma.userBadge.createMany({ data: newBadges.map((badge) => ({ user_id: userId, badge })), skipDuplicates: true });
    }

    return newBadges;
}

/**
 * Moves everything of one user to another and removes the first. Used when a browser that already has
 * check-ins is attached to the user that owns the email address.
 *
 * @param {number} fromId
 * @param {number} toId
 */
export async function mergeUsers(fromId, toId) {
    if (fromId === toId) {
        return;
    }

    await prisma.$transaction(async (tx) => {
        await tx.device.updateMany({ where: { user_id: fromId }, data: { user_id: toId } });
        await tx.userThing.updateMany({ where: { user_id: fromId }, data: { user_id: toId } });

        const existing = await tx.checkIn.findMany({ where: { user_id: toId }, select: { iata: true, day: true } });
        const taken = new Set(existing.map((checkIn) => `${checkIn.iata}:${checkIn.day}`));
        const moving = await tx.checkIn.findMany({ where: { user_id: fromId } });

        for (const checkIn of moving) {
            if (!taken.has(`${checkIn.iata}:${checkIn.day}`)) {
                await tx.checkIn.update({ where: { id: checkIn.id }, data: { user_id: toId } });
            }
        }

        const kept = await tx.gameScore.findMany({ where: { user_id: toId } });
        const movingScores = await tx.gameScore.findMany({ where: { user_id: fromId } });

        for (const score of movingScores) {
            const same = kept.find((other) => other.iata === score.iata && other.game === score.game && other.day === score.day);

            if (!same) {
                await tx.gameScore.update({ where: { id: score.id }, data: { user_id: toId } });
            } else if (score.score > same.score) {
                await tx.gameScore.delete({ where: { id: same.id } });
                await tx.gameScore.update({ where: { id: score.id }, data: { user_id: toId } });
            }
        }

        const keptReviews = await tx.review.findMany({ where: { user_id: toId }, select: { iata: true } });
        const reviewed = new Set(keptReviews.map((review) => review.iata));

        for (const review of await tx.review.findMany({ where: { user_id: fromId } })) {
            if (!reviewed.has(review.iata)) {
                await tx.review.update({ where: { id: review.id }, data: { user_id: toId } });
            }
        }

        // Check-ins and scores left behind and the badges go with the old user, the badges are recalculated below.
        await tx.user.delete({ where: { id: fromId } });
    });

    await awardBadges(toId);
}

/**
 * The calendar day at the airport, so a check-in after midnight local time counts for the new day.
 *
 * @param {string | null} timezone IANA name
 * @param {Date} [now]
 * @returns {string} YYYY-MM-DD
 */
export function airportDay(timezone, now = new Date()) {
    try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    } catch (error) {
        return now.toISOString().slice(0, 10);
    }
}
