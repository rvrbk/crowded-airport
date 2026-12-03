const siteUrl = "https://crowded-airport.com";

export default function robots() {
    return {
        rules: [
            {
                userAgent: "*",
                allow: ["/", "/api/airport$"],
                disallow: ["/api/", "/admin"],
            },
            {
                userAgent: ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-User", "Claude-SearchBot", "PerplexityBot", "Google-Extended", "Applebot-Extended"],
                allow: ["/", "/llms.txt", "/api/airport$"],
                disallow: ["/api/", "/admin"],
            },
        ],
        sitemap: `${siteUrl}/sitemap.xml`,
        host: siteUrl,
    };
}
