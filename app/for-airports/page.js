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
    ["QR codes", "QR codes you print and hang up in the terminal. Scanning one opens the map on a passenger's phone."],
    ["Usage report", "A monthly overview of what passengers open and navigate to."],
];

const PILOT = [
    ["Weeks 1–2", "Map health check and corrections"],
    ["Weeks 3–5", "Branded, embeddable map on your website"],
    ["Week 6", "You hang up the QR codes"],
    ["Weeks 7–12", "Live use, monthly reports and adjustments"],
    ["End", "Joint review and decision on continuing"],
];

const FAQ = [
    ["Do passengers need to install an app?", "No. The map runs in the web browser of any phone or computer."],
    ["What does it cost?", "The three-month pilot is free. Continuing afterwards is a yearly subscription, with the price agreed per airport. There is no obligation to continue."],
    ["Where does the map data come from?", "From OpenStreetMap (© OpenStreetMap contributors, Open Database License), with additions and votes from travellers and corrections made with your airport."],
    ["Is the branded map already available?", "The public map at crowded-airport.com works today. The branded embed, airport-managed corrections, QR codes and monthly report are built for your airport during the pilot."],
    ["What do you need from us?", "One contact person, a current floor plan so we can check where things are, your logo and colours, permission to hang up QR codes, and feedback during the pilot. Who prints and hangs them is agreed up front."],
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

const heading = "text-lg font-semibold text-gray-900";
const card = "rounded-md bg-white p-6 shadow-xl";

export default function ForAirportsPage() {
    return (
        <main className="min-h-dvh bg-gray-100 px-4 py-10">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
            <div className="mx-auto max-w-2xl space-y-6 text-gray-700 lg:max-w-6xl">
                <header className="text-center">
                    <Link href="/" className="mx-auto mb-6 block w-full max-w-[300px]" aria-label="Crowded Airport">
                        <Logo className="w-full h-auto" />
                    </Link>
                    <h1 className="text-2xl font-semibold text-gray-900 lg:text-4xl">Interactive maps for regional airports</h1>
                    <p className="mx-auto mt-2 max-w-2xl lg:text-lg">
                        Passengers want quick answers: where are the toilets, where can I get coffee, how do I reach the taxi rank?
                        We put a map of your terminal on their phone, in your branding, with nothing to install.
                    </p>
                </header>

                <section className={card}>
                    <h2 className={heading}>Try it</h2>
                    <p className="mt-1 text-sm">Search, filters and popups work as on our public map today, shown here with a made-up airport. The colour switch illustrates the branding built for your airport during the pilot.</p>
                    <Demo />
                    <p className="mt-2 text-sm">
                        For the public map of real airports, <Link href="/" className="text-indigo-600 hover:underline">open Crowded Airport</Link>.
                    </p>
                </section>

                <div className="grid gap-6 lg:grid-cols-2">
                    <section className={card}>
                        <h2 className={heading}>What your airport gets</h2>
                        <dl className="mt-3 space-y-3">
                            {OFFER.map(([name, text]) => (
                                <div key={name}>
                                    <dt className="font-medium text-gray-900">{name}</dt>
                                    <dd>{text}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>

                    <section className={card}>
                        <h2 className={heading}>Free three-month pilot</h2>
                        <dl className="mt-3 divide-y divide-gray-100">
                            {PILOT.map(([when, what]) => (
                                <div key={when} className="grid grid-cols-3 gap-2 py-2">
                                    <dt className="font-medium text-gray-900">{when}</dt>
                                    <dd className="col-span-2">{what}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                </div>

                <section className={card}>
                    <h2 className={heading}>Questions</h2>
                    <div className="grid gap-x-8 md:grid-cols-2">
                        {FAQ.map(([question, answer]) => (
                            <div key={question} className="mt-3">
                                <h3 className="font-medium text-gray-900">{question}</h3>
                                <p>{answer}</p>
                            </div>
                        ))}
                    </div>
                </section>

                <section className={`${card} grid gap-8 lg:grid-cols-2`}>
                    <div>
                        <h2 className={heading}>Talk to us about a pilot</h2>
                        <p className="mt-1 mb-3">Pick a time for a call, or send us a message.</p>
                        <PilotBooking />
                    </div>
                    <div>
                        <h2 className={heading}>Send a message</h2>
                        <PilotRequest />
                    </div>
                </section>

                <p className="text-center text-sm text-gray-500">
                    Crowded Airport is a{" "}
                    <a href="https://verbeek.ug" className="text-indigo-600 hover:underline">verbeek.ug</a> platform.
                </p>
            </div>
        </main>
    );
}
