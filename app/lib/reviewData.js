import { prisma } from './prisma';
import { SUB_RATINGS, REVIEW_WINDOW_HOURS } from './reviews.mjs';

const PUBLIC_REVIEW_COUNT = 10;

/**
 * @param {number} userId
 * @returns {string} a name that does not say who it is
 */
export function reviewerName(userId) {
    return `Traveller ${(userId * 7919 % 1679616).toString(36).toUpperCase().padStart(4, '0')}`;
}

/**
 * The average rating and the newest reviews of an airport. Reviews hidden by reports are left out.
 *
 * @param {string} iata
 * @param {number | undefined} currentUserId marks the review of this user as theirs
 */
export async function airportReviews(iata, currentUserId) {
    const where = { iata, hidden: false };
    const [aggregate, rows] = await Promise.all([
        prisma.review.aggregate({
            where,
            _avg: { stars: true, cleanliness: true, security: true, food: true, wifi: true, seating: true, signage: true },
            _count: { _all: true },
        }),
        prisma.review.findMany({ where, orderBy: { createdAt: 'desc' }, take: PUBLIC_REVIEW_COUNT }),
    ]);

    const round = (value) => (value === null ? null : Math.round(value * 10) / 10);

    return {
        count: aggregate._count._all,
        average: round(aggregate._avg.stars),
        subAverages: Object.fromEntries(SUB_RATINGS.map(({ id }) => [id, round(aggregate._avg[id])])),
        reviews: rows.map((review) => ({
            id: review.id,
            name: reviewerName(review.user_id),
            stars: review.stars,
            text: review.text,
            ratings: Object.fromEntries(SUB_RATINGS.map(({ id }) => [id, review[id]])),
            createdAt: review.createdAt.toISOString(),
            updatedAt: review.updatedAt.toISOString(),
            yours: review.user_id === currentUserId,
        })),
    };
}

/**
 * Whether the user checked in at the airport recently enough to review it.
 *
 * @param {number} userId
 * @param {string} iata
 * @returns {Promise<boolean>}
 */
export async function checkedInRecently(userId, iata) {
    const since = new Date(Date.now() - REVIEW_WINDOW_HOURS * 60 * 60 * 1000);

    return (await prisma.checkIn.count({ where: { user_id: userId, iata, createdAt: { gte: since } } })) > 0;
}
