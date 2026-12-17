/**
 * Every badge a traveller can earn by checking in. `earned` receives the totals of one user.
 *
 * @type {{ id: string, name: string, description: string, earned: (stats: { checkIns: number, airports: number, countries: number }) => boolean }[]}
 */
export const BADGES = [
    { id: 'first-check-in', name: 'Boarding pass', description: 'Check in at your first airport', earned: (stats) => stats.checkIns >= 1 },
    { id: 'three-airports', name: 'Hopper', description: 'Check in at 3 different airports', earned: (stats) => stats.airports >= 3 },
    { id: 'ten-airports', name: 'Frequent flyer', description: 'Check in at 10 different airports', earned: (stats) => stats.airports >= 10 },
    { id: 'three-countries', name: 'Passport stamps', description: 'Check in at airports in 3 different countries', earned: (stats) => stats.countries >= 3 },
    { id: 'ten-countries', name: 'Globetrotter', description: 'Check in at airports in 10 different countries', earned: (stats) => stats.countries >= 10 },
    { id: 'ten-check-ins', name: 'Regular', description: 'Check in 10 times', earned: (stats) => stats.checkIns >= 10 },
];

/**
 * @param {string} id
 * @returns {{ id: string, name: string, description: string } | undefined}
 */
export function describeBadge(id) {
    const badge = BADGES.find((candidate) => candidate.id === id);

    return badge ? { id: badge.id, name: badge.name, description: badge.description } : undefined;
}
