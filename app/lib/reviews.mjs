/**
 * The rules of airport reviews, shared by the server and the browser.
 */

export const SUB_RATINGS = [
    { id: 'cleanliness', label: 'Cleanliness' },
    { id: 'security', label: 'Security wait' },
    { id: 'food', label: 'Food' },
    { id: 'wifi', label: 'Wi-Fi' },
    { id: 'seating', label: 'Seating' },
    { id: 'signage', label: 'Signage' },
];

export const MAX_REVIEW_LENGTH = 1500;
export const MIN_REVIEW_LENGTH = 10;

/** A traveller can review an airport during this many hours after checking in there. */
export const REVIEW_WINDOW_HOURS = 72;

/** A review disappears from the airport until a moderator looks at it once this many travellers reported it. */
export const REPORTS_TO_HIDE = 3;

const BLOCKED_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'cunt', 'dick', 'slut', 'whore', 'nigger', 'faggot'];
const LINK_PATTERN = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|ru|xyz|info|biz)\b|@[a-z0-9_]{3,})/i;

/**
 * @param {unknown} value
 * @returns {number | null} a whole number from 1 to 5, or null
 */
export function parseStars(value) {
    const stars = Number(value);

    return Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : null;
}

/**
 * Spam and profanity check on the text of a review.
 *
 * @param {string} text
 * @returns {string | null} what is wrong with it, or null when it is fine
 */
export function reviewTextProblem(text) {
    const lower = text.toLowerCase();

    if (LINK_PATTERN.test(lower)) {
        return 'Leave out links and handles, they are not allowed in reviews.';
    }

    const words = lower.match(/[a-z']+/g) || [];

    if (words.some((word) => BLOCKED_WORDS.includes(word))) {
        return 'Please keep the review free of swearing.';
    }

    if (/(.)\1{9,}/.test(lower) || (words.length >= 8 && new Set(words).size / words.length < 0.3)) {
        return 'That looks like spam. Describe what you experienced at the airport.';
    }

    return null;
}

/**
 * Checks what a traveller submitted and cleans it up.
 *
 * @param {{ stars?: unknown, text?: unknown, ratings?: Record<string, unknown> | null }} body
 * @returns {{ error: string } | { stars: number, text: string, ratings: Record<string, number | null> }}
 */
export function validateReview(body) {
    const stars = parseStars(body?.stars);

    if (stars === null) {
        return { error: 'Pick 1 to 5 stars.' };
    }

    const text = typeof body?.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';

    if (text.length < MIN_REVIEW_LENGTH) {
        return { error: `Write at least ${MIN_REVIEW_LENGTH} characters about your visit.` };
    }

    if (text.length > MAX_REVIEW_LENGTH) {
        return { error: `Keep the review under ${MAX_REVIEW_LENGTH} characters.` };
    }

    const problem = reviewTextProblem(text);

    if (problem) {
        return { error: problem };
    }

    const ratings = {};

    for (const { id } of SUB_RATINGS) {
        const given = body?.ratings?.[id];

        ratings[id] = given === null || given === undefined || given === '' ? null : parseStars(given);

        if (given !== null && given !== undefined && given !== '' && ratings[id] === null) {
            return { error: 'Ratings for parts of the airport go from 1 to 5 stars.' };
        }
    }

    return { stars, text, ratings };
}
