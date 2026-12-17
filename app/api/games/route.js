import { NextResponse } from 'next/server';
import { prisma } from '../../lib/prisma';
import { airportDay, awardBadges, createAnonymousUser, findDeviceUser, setDeviceCookie } from '../../lib/device';
import { describeBadge } from '../../lib/badges.mjs';
import { allowCall } from '../../lib/rateLimit';
import { bingoCard, scoreBingo, scoreTrivia, seededRandom, triviaQuestions } from '../../lib/games.mjs';

const LEADERBOARD_SIZE = 10;
const WRONG_ANSWER_POOL_SIZE = 200;

/**
 * @param {number} userId
 * @returns {string} a name that does not say who it is, for the leaderboard
 */
function travellerName(userId) {
    return `Traveller ${(userId * 7919 % 1679616).toString(36).toUpperCase().padStart(4, '0')}`;
}

/**
 * The best travellers at an airport, today or of all time, with the points of every game added up.
 *
 * @param {string} iata
 * @param {string | null} day null for all time
 * @param {number | undefined} currentUserId
 */
async function leaderboard(iata, day, currentUserId) {
    const rows = await prisma.gameScore.groupBy({
        by: ['user_id'],
        where: day ? { iata, day } : { iata },
        _sum: { score: true },
        orderBy: [{ _sum: { score: 'desc' } }, { user_id: 'asc' }],
        take: LEADERBOARD_SIZE,
    });

    return rows.map((row, index) => ({
        rank: index + 1,
        name: travellerName(row.user_id),
        score: row._sum.score ?? 0,
        you: row.user_id === currentUserId,
    }));
}

/**
 * Other airports to take the wrong answers of trivia questions from.
 *
 * @param {string} iata
 * @param {string} day
 */
async function otherAirports(iata, day) {
    const total = await prisma.airport.count();
    const skip = Math.floor(seededRandom(`pool:${iata}:${day}`)() * Math.max(total - WRONG_ANSWER_POOL_SIZE, 1));

    return prisma.airport.findMany({
        where: { iata: { not: iata } },
        orderBy: { id: 'asc' },
        skip,
        take: WRONG_ANSWER_POOL_SIZE,
        select: { iata: true, icao: true, city: true, country: true, timezone: true },
    });
}

/**
 * @param {string} rawIata
 * @returns {Promise<{ airport: object, day: string, known: { user: object } | null } | null>}
 */
async function playingContext(rawIata) {
    if (typeof rawIata !== 'string' || !/^[A-Za-z0-9]{3,4}$/.test(rawIata)) {
        return null;
    }

    const airport = await prisma.airport.findUnique({ where: { iata: rawIata.toUpperCase() } });

    if (!airport) {
        return null;
    }

    const day = airportDay(airport.timezone);
    const known = await findDeviceUser();

    return { airport, day, known };
}

/**
 * Today's games at an airport: the bingo card, the trivia questions (without answers), what the
 * traveller already scored, and the leaderboards. Anybody who selected the airport can play.
 */
export async function GET(request) {
    try {
        const context = await playingContext(new URL(request.url).searchParams.get('iata'));

        if (!context) {
            return NextResponse.json({ error: 'Unknown airport.' }, { status: 404 });
        }

        const { airport, day, known } = context;
        const userId = known?.user.id;
        const response = {
            airport: airport.name,
            day,
            leaderboards: {
                today: await leaderboard(airport.iata, day, userId),
                allTime: await leaderboard(airport.iata, null, userId),
            },
        };

        const own = userId ? await prisma.gameScore.findMany({ where: { user_id: userId, iata: airport.iata, day } }) : [];
        const bingo = own.find((row) => row.game === 'bingo');
        const trivia = own.find((row) => row.game === 'trivia');

        response.bingo = { card: bingoCard(airport.iata, day), best: bingo ? { score: bingo.score, marked: bingo.marked, lines: bingo.lines } : null };
        response.trivia = {
            played: trivia ? { score: trivia.score, correct: trivia.correct } : null,
            questions: trivia ? [] : triviaQuestions(airport, await otherAirports(airport.iata, day), day).map(({ id, question, options }) => ({ id, question, options })),
        };

        return NextResponse.json(response, { status: 200 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}

/**
 * Saves a score. Bingo sends the squares spotted so far and keeps the best of the day, trivia sends the
 * answers and can be played once a day per airport.
 */
export async function POST(request) {
    try {
        if (!allowCall(request, 'game-score', 120, 60 * 60 * 1000)) {
            return NextResponse.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
        }

        const body = await request.json();
        const context = await playingContext(body?.iata);

        if (!context) {
            return NextResponse.json({ error: 'Unknown airport.' }, { status: 404 });
        }

        const { airport, day } = context;
        let known = context.known;
        let newToken = null;

        if (!known) {
            const created = await createAnonymousUser();
            known = { user: created.user };
            newToken = created.token;
        }

        const userId = known.user.id;
        const reply = (payload, status) => {
            const response = NextResponse.json(payload, { status });

            if (newToken) {
                setDeviceCookie(response, newToken);
            }

            return response;
        };
        const where = { user_id_iata_game_day: { user_id: userId, iata: airport.iata, game: body.game, day } };

        if (body.game === 'bingo') {
            const result = scoreBingo(bingoCard(airport.iata, day), body.marked);

            if (!result) {
                return NextResponse.json({ error: 'That card does not match today\'s card.' }, { status: 400 });
            }

            const existing = await prisma.gameScore.findUnique({ where });
            const best = !existing || result.score > existing.score;

            if (best) {
                await prisma.gameScore.upsert({
                    where,
                    create: { user_id: userId, iata: airport.iata, game: 'bingo', day, score: result.score, marked: result.marked, lines: result.lines },
                    update: { score: result.score, marked: result.marked, lines: result.lines },
                });
            }

            const newBadges = best ? await awardBadges(userId) : [];

            return reply({
                score: best ? result.score : existing.score,
                marked: best ? result.marked : existing.marked,
                lines: best ? result.lines : existing.lines,
                newBadges: newBadges.map(describeBadge),
            }, 200);
        }

        if (body.game === 'trivia') {
            const existing = await prisma.gameScore.findUnique({ where });

            if (existing) {
                return NextResponse.json({ error: 'You played today\'s trivia already. Come back tomorrow for new questions.', score: existing.score, correct: existing.correct }, { status: 409 });
            }

            const questions = triviaQuestions(airport, await otherAirports(airport.iata, day), day);
            const result = scoreTrivia(questions, body.answers);

            if (!result) {
                return NextResponse.json({ error: 'Those answers do not match today\'s questions.' }, { status: 400 });
            }

            const created = await prisma.gameScore.createMany({
                data: [{ user_id: userId, iata: airport.iata, game: 'trivia', day, score: result.score, correct: result.correct }],
                skipDuplicates: true,
            });

            if (created.count === 0) {
                return NextResponse.json({ error: 'You played today\'s trivia already. Come back tomorrow for new questions.' }, { status: 409 });
            }

            return reply({
                score: result.score,
                correct: result.correct,
                total: questions.length,
                key: result.key,
                newBadges: (await awardBadges(userId)).map(describeBadge),
            }, 201);
        }

        return NextResponse.json({ error: 'Unknown game.' }, { status: 400 });
    } catch (error) {
        console.error('Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
