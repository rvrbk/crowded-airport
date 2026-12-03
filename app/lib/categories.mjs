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

// Abstract line symbols, one per category, as SVG paths on a 24×24 grid. Used by the filters and map pins.
export const CATEGORY_SYMBOLS = {
    food: 'M8 3v18M5 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-3 8 0 10',
    coffee: 'M5 9h11v5a5.5 5.5 0 0 1-11 0zM16 10h1a2.5 2.5 0 0 1 0 5h-1M9 3v3M12 3v3',
    shops: 'M5 8h14v13H5zM9 8V6a3 3 0 0 1 6 0v2',
    transport: 'M4 12h15M13 6l6 6-6 6',
    toilets: 'M7 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 11v9M17 11l-3 9h6zM12 4v16',
    lounges: 'M3 8v11M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5',
    services: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8v.01',
    other: 'M5 12h.01M12 12h.01M19 12h.01',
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
