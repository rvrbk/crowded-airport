/**
 * Every badge a traveller can earn by checking in and playing. `earned` receives the totals of one user.
 *
 * @typedef {{ checkIns: number, airports: number, countries: number, gamesPlayed: number, bingoLines: number, bingoBlackout: boolean, perfectTrivia: boolean, reviews: number }} Stats
 * @type {{ id: string, name: string, description: string, earned: (stats: Stats) => boolean }[]}
 */
export const BADGES = [
    { id: 'first-check-in', name: 'Boarding pass', description: 'Check in at your first airport', earned: (stats) => stats.checkIns >= 1 },
    { id: 'three-airports', name: 'Hopper', description: 'Check in at 3 different airports', earned: (stats) => stats.airports >= 3 },
    { id: 'ten-airports', name: 'Frequent flyer', description: 'Check in at 10 different airports', earned: (stats) => stats.airports >= 10 },
    { id: 'three-countries', name: 'Passport stamps', description: 'Check in at airports in 3 different countries', earned: (stats) => stats.countries >= 3 },
    { id: 'ten-countries', name: 'Globetrotter', description: 'Check in at airports in 10 different countries', earned: (stats) => stats.countries >= 10 },
    { id: 'ten-check-ins', name: 'Regular', description: 'Check in 10 times', earned: (stats) => stats.checkIns >= 10 },
    { id: 'first-game', name: 'Gate lounger', description: 'Play a mini game at an airport', earned: (stats) => stats.gamesPlayed >= 1 },
    { id: 'ten-games', name: 'Layover regular', description: 'Play 10 mini games', earned: (stats) => stats.gamesPlayed >= 10 },
    { id: 'bingo-line', name: 'Bingo!', description: 'Complete a line in Gate Bingo', earned: (stats) => stats.bingoLines >= 1 },
    { id: 'bingo-blackout', name: 'Full house', description: 'Spot every square in Gate Bingo', earned: (stats) => stats.bingoBlackout },
    { id: 'trivia-perfect', name: 'Know-it-all', description: 'Answer every Terminal Trivia question right', earned: (stats) => stats.perfectTrivia },
    { id: 'first-review', name: 'Critic', description: 'Write a review of an airport', earned: (stats) => stats.reviews >= 1 },
    { id: 'three-reviews', name: 'Travel journalist', description: 'Review 3 different airports', earned: (stats) => stats.reviews >= 3 },
];

/**
 * @param {string} id
 * @returns {{ id: string, name: string, description: string } | undefined}
 */
export function describeBadge(id) {
    const badge = BADGES.find((candidate) => candidate.id === id);

    return badge ? { id: badge.id, name: badge.name, description: badge.description } : undefined;
}
