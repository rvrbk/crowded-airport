/**
 * Amenity categories shared by the app (markers, filters, forms) and the refresh script.
 */
export const CATEGORIES = [
    { id: 'food', label: 'Food & drink', emoji: '🍽️', color: '#ea580c' },
    { id: 'coffee', label: 'Coffee', emoji: '☕', color: '#92400e' },
    { id: 'shops', label: 'Shops', emoji: '🛍️', color: '#db2777' },
    { id: 'transport', label: 'Transport', emoji: '🚆', color: '#2563eb' },
    { id: 'toilets', label: 'Toilets', emoji: '🚻', color: '#0d9488' },
    { id: 'lounges', label: 'Lounges & rest', emoji: '🛋️', color: '#7c3aed' },
    { id: 'services', label: 'Services', emoji: 'ℹ️', color: '#475569' },
    { id: 'other', label: 'Other', emoji: '📍', color: '#6366f1' },
];

// Solid pictograms, one per category: SVG paths on a 24×24 grid, filled with the even-odd rule so that
// shapes drawn inside another become holes. Used by the filters and map pins.
export const CATEGORY_SYMBOLS = {
    food: 'M6 2h1.5v6H9V2h1.5v6H12V2h1v7a3 3 0 0 1-2.5 3v10h-3V12A3 3 0 0 1 5 9V2zM19 2v20h-3v-8h-2V8c0-3 2-6 5-6z',
    coffee: 'M4 8h13v7a6.5 6.5 0 0 1-13 0zM17 10h1a3.5 3.5 0 0 1 0 7h-1.4l.4-2h1a1.5 1.5 0 0 0 0-3h-1zM3 22h16v1.8H3zM8 2h2v4H8zM12 2h2v4h-2z',
    shops: 'M8 7V6a4 4 0 0 1 8 0v1h3l1 15H4L5 7zm2 0h4V6a2 2 0 0 0-4 0z',
    transport: 'M8 3h8a3 3 0 0 1 3 3v12H5V6a3 3 0 0 1 3-3zM7 6v5h10V6zM7.2 14.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM14.2 14.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM6 18h3v3H6zM15 18h3v3h-3z',
    toilets: 'M3.5 4a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0zM3.5 10a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v6h-1v6h-3v-6h-1zM11.5 2h1v20h-1zM15.5 4a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0zM18 8l4 10h-2.5v4h-3v-4H14z',
    lounges: 'M2 6h3v8h17v7h-3v-3H5v3H2zM6 11a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0zM12 9h6a4 4 0 0 1 4 4v1H12z',
    services: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0zM10.2 7a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0zM10.5 11.5a1.5 1.5 0 0 1 3 0v5a1.5 1.5 0 0 1-3 0z',
    other: 'M2.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0zM9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0zM16.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0z',
};

const BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));

const NAME_PATTERNS = [
    ['toilets', /\b(toilets?|restrooms?|bathrooms?|washrooms?|wc|lavatory)\b/i],
    ['lounges', /\b(lounge|nap|sleep|prayer|quiet|rest area|seating)\b/i],
    ['coffee', /\b(coffee|caf[eé]|espresso|starbucks|barista)\b/i],
    ['transport', /\b(taxi|bus|train|metro|subway|tram|rental|shuttle|rideshare|uber)\b/i],
    ['food', /\b(restaurant|bar|pub|food|burger|pizza|bakery|kitchen|sushi|grill|deli)\b/i],
    ['shops', /\b(shop|store|duty.?free|kiosk|market|pharmacy|bookstore)\b/i],
    ['services', /\b(gate|security|check-?in|info|lost|baggage|customs|immigration|atm|charging|wi-?fi|lockers?|currency|exchange)\b/i],
];

const AMENITY_CATEGORY = {
    cafe: 'coffee',
    restaurant: 'food',
    fast_food: 'food',
    food_court: 'food',
    bar: 'food',
    pub: 'food',
    biergarten: 'food',
    ice_cream: 'food',
    toilets: 'toilets',
    lounge: 'lounges',
    pharmacy: 'shops',
    car_rental: 'transport',
    taxi: 'transport',
    bus_station: 'transport',
    ferry_terminal: 'transport',
    atm: 'services',
    bureau_de_change: 'services',
    post_office: 'services',
    charging_station: 'services',
    lost_property: 'services',
    left_luggage: 'services',
};

/**
 * Category for an OpenStreetMap element, from its tags.
 *
 * @param {Record<string, string> | undefined} tags
 * @returns {string | null}
 */
export function categoryFromOsmTags(tags) {
    if (!tags) {
        return null;
    }

    if (tags.amenity && AMENITY_CATEGORY[tags.amenity]) {
        return AMENITY_CATEGORY[tags.amenity];
    }

    if (tags.shop) {
        return tags.shop === 'coffee' ? 'coffee' : 'shops';
    }

    if (tags.tourism === 'information') {
        return 'services';
    }

    if (tags.highway === 'bus_stop' || tags.railway === 'station' || tags.railway === 'subway_entrance' || tags.public_transport === 'station') {
        return 'transport';
    }

    return null;
}

/**
 * @param {string} name
 * @returns {string | null}
 */
export function categoryFromName(name) {
    const match = NAME_PATTERNS.find(([, pattern]) => pattern.test(name || ''));

    return match ? match[0] : null;
}

/**
 * The stored category, or a best guess from the name for things added before categories existed.
 *
 * @param {{ category?: string | null, thing?: string }} thing
 * @returns {string}
 */
export function resolveCategory(thing) {
    if (thing.category && BY_ID.has(thing.category)) {
        return thing.category;
    }

    return categoryFromName(thing.thing) || 'other';
}

export function getCategory(id) {
    return BY_ID.get(id) || BY_ID.get('other');
}
