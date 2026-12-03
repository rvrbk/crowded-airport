import Link from "next/link";
import Logo from "../components/Logo";
import Demo from "./Demo";
import PilotBooking from "./PilotBooking";
import PilotRequest from "./PilotRequest";
import { siteUrl } from "../lib/airports";

const path = "/for-airports";
const url = `${siteUrl}${path}`;
const title = "Interactive airport maps for regional airports";
const description = "A web map of your terminal in your own branding: passengers find toilets, coffee, shops and transport on their phone, without installing an app. Start with a free three-month pilot.";

export const metadata = {
    title,
    description,
    keywords: ["airport wayfinding", "interactive airport map", "regional airport map", "terminal map for website", "airport QR code map", "passenger wayfinding"],
    alternates: { canonical: path },
    openGraph: {
        type: "website",
        url: path,
        siteName: "Crowded Airport",
        title,
        description,
        images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Crowded Airport" }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og.jpg"] },
};

const OFFER = [
    ["Map health check", "We list what is missing, outdated or wrong on the map of your airport, and correct it with you."],
    ["Your own embedded map", "The map on your website, in your branding, with your corrections taking priority."],
    ["QR signs", "Poster designs that open the map on a passenger's phone inside the terminal."],
    ["Usage report", "A monthly overview of what passengers open and navigate to."],
];

const PILOT = [
    ["Weeks 1–2", "Map health check and corrections"],
    ["Weeks 3–5", "Branded, embeddable map on your website"],
    ["Week 6", "QR signs go up"],
    ["Weeks 7–12", "Live use, monthly reports and adjustments"],
    ["End", "Joint review and decision on continuing"],
];

const FAQ = [
    ["Do passengers need to install an app?", "No. The map runs in the web browser of any phone or computer."],
    ["What does it cost?", "The three-month pilot is free. Continuing afterwards is a yearly subscription, with the price agreed per airport. There is no obligation to continue."],
    ["Where does the map data come from?", "From OpenStreetMap (© OpenStreetMap contributors, Open Database License), with additions and votes from travellers and corrections made with your airport."],
    ["Is the branded map already available?", "The public map at crowded-airport.com works today. The branded embed, airport-managed corrections, QR sign designs and monthly report are built for your airport during the pilot."],
    ["What do you need from us?", "One contact person, a current floor plan, your logo and colours, permission to place signs, and feedback during the pilot. Printing and placing the signs is agreed up front."],
    ["Does it replace airport signage?", "No. It is a passenger aid and does not replace official signage or safety and operational information."],
];

const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": `${url}#webpage`,
            url,
            name: title,
            description,
            inLanguage: "en",
            isPartOf: { "@id": `${siteUrl}/#website` },
            about: { "@id": `${url}#service` },
        },
        {
            "@type": "Service",
            "@id": `${url}#service`,
            name: "Crowded Airport for airports",
            serviceType: "Airport wayfinding map",
            description,
            url,
            areaServed: "Worldwide",
            audience: { "@type": "BusinessAudience", audienceType: "Small and regional airports" },
            provider: { "@type": "Organization", name: "Crowded Airport", url: siteUrl, parentOrganization: { "@type": "Organization", name: "verbeek.ug", url: "https://verbeek.ug" } },
            hasOfferCatalog: {
                "@type": "OfferCatalog",
                name: "Pilot scope",
                itemListElement: OFFER.map(([name, text]) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name, description: text } })),
            },
        },
        {
            "@type": "FAQPage",
            "@id": `${url}#faq`,
            mainEntity: FAQ.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
        },
        {
            "@type": "BreadcrumbList",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "Crowded Airport", item: siteUrl },
                { "@type": "ListItem", position: 2, name: "For airports", item: url },
            ],
        },
    ],
};

const heading = "mt-8 text-lg font-semibold text-gray-900";

export default function ForAirportsPage() {
    return (
        <main className="min-h-dvh bg-gray-100 px-4 py-10">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
            <div className="mx-auto max-w-2xl">
                <Link href="/" className="mx-auto mb-6 block w-full max-w-[300px]" aria-label="Crowded Airport">
                    <Logo className="w-full h-auto" />
                </Link>

                <article className="rounded-md bg-white p-6 text-gray-700 shadow-xl">
                    <h1 className="text-2xl font-semibold text-gray-900">Interactive maps for regional airports</h1>
                    <p className="mt-2">
                        Passengers want quick answers: where are the toilets, where can I get coffee, how do I reach the taxi rank?
                        We put a map of your terminal on their phone, in your branding, with nothing to install.
                    </p>

                    <h2 className={heading}>Try it</h2>
                    <p className="mt-1 text-sm">An example with a made-up airport. Filter by category, tap a marker, or change the colours.</p>
                    <Demo />
                    <p className="mt-2 text-sm">
                        For the public map of real airports, <Link href="/" className="text-indigo-600 hover:underline">open Crowded Airport</Link>.
                    </p>

                    <h2 className={heading}>What your airport gets</h2>
                    <dl className="mt-3 space-y-3">
                        {OFFER.map(([name, text]) => (
                            <div key={name}>
                                <dt className="font-medium text-gray-900">{name}</dt>
                                <dd>{text}</dd>
                            </div>
                        ))}
                    </dl>

                    <h2 className={heading}>Free three-month pilot</h2>
                    <dl className="mt-3 divide-y divide-gray-100">
                        {PILOT.map(([when, what]) => (
                            <div key={when} className="grid grid-cols-3 gap-2 py-2">
                                <dt className="font-medium text-gray-900">{when}</dt>
                                <dd className="col-span-2">{what}</dd>
                            </div>
                        ))}
                    </dl>

                    <h2 className={heading}>Questions</h2>
                    {FAQ.map(([question, answer]) => (
                        <div key={question} className="mt-3">
                            <h3 className="font-medium text-gray-900">{question}</h3>
                            <p>{answer}</p>
                        </div>
                    ))}

                    <h2 className={heading}>Talk to us about a pilot</h2>
                    <p className="mt-1 mb-3">Pick a time for a call, or send us a message.</p>
                    <PilotBooking />

                    <h2 className={heading}>Send a message</h2>
                    <PilotRequest />

                    <p className="mt-6 text-sm text-gray-500">
                        Crowded Airport is a{" "}
                        <a href="https://verbeek.ug" className="text-indigo-600 hover:underline">verbeek.ug</a> platform.
                    </p>
                </article>
            </div>
        </main>
    );
}
