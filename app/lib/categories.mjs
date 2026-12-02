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
