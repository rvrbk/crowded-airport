import { siteUrl } from './siteUrl.mjs';

/**
 * Networks an adoption can be shared on. Each one builds a share link from the page URL and the prefilled text.
 */
export const SHARE_NETWORKS = [
    { id: 'whatsapp', label: 'WhatsApp', link: (url, text) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}` },
    { id: 'x', label: 'X', link: (url, text) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}` },
    { id: 'facebook', label: 'Facebook', link: (url) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}` },
    { id: 'linkedin', label: 'LinkedIn', link: (url) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}` },
];

/**
 * @param {string} thing amenity name
 * @param {string} airportName
 * @returns {string}
 */
export function adoptionShareText(thing, airportName) {
    return `I just adopted ${thing} at ${airportName} on Crowded Airport. Help travellers find their way!`;
}

/**
 * @param {string} airportName
 * @returns {string}
 */
export function checkInShareText(airportName) {
    return `I just checked in at ${airportName} on Crowded Airport. Find your way around the airport too!`;
}

/**
 * @param {string} thing amenity name
 * @param {string} airportName
 * @returns {string}
 */
export function amenityShareText(thing, airportName) {
    return `I just added ${thing} at ${airportName} on Crowded Airport to help other travellers find their way.`;
}

/**
 * The public airport page, tagged so shares can be told apart per network and per kind of share.
 *
 * @param {string} iata
 * @param {string} source network id, or "copy" / "native"
 * @param {'adoption_share'|'checkin_share'|'amenity_share'} campaign
 * @returns {string}
 */
export function shareUrl(iata, source, campaign) {
    const params = new URLSearchParams({ utm_source: source, utm_medium: 'social', utm_campaign: campaign });

    return `${siteUrl}/airport/${encodeURIComponent(iata)}?${params}`;
}

/**
 * Ready-made links for every network, used by the confirmation email.
 *
 * @param {string} thing
 * @param {string} iata
 * @param {string} airportName
 * @returns {{ id: string, label: string, href: string }[]}
 */
export function adoptionShareLinks(thing, iata, airportName) {
    const text = adoptionShareText(thing, airportName);

    return SHARE_NETWORKS.map((network) => ({
        id: network.id,
        label: network.label,
        href: network.link(shareUrl(iata, network.id, 'adoption_share'), text),
    }));
}
