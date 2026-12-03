"use client";

import { useState } from "react";
import { CATEGORY_SYMBOLS, getCategory } from "../lib/categories.mjs";

const BRANDS = [
    { name: "Crowded Airport", color: "#6366f1" },
    { name: "Teal", color: "#0f766e" },
    { name: "Red", color: "#be123c" },
];

const WIDTH = 600;
const HEIGHT = 340;
const START = { x: 80, y: 175 };
const METRES_PER_UNIT = 0.4;
const WALKING_METRES_PER_MINUTE = 70;

// A made-up terminal: positions are in the coordinates of the 600×340 drawing below.
const PLACES = [
    { id: 1, name: "Departure coffee bar", category: "coffee", x: 330, y: 130, note: "After security, next to gate A2.", verified: "Verified today" },
    { id: 2, name: "Arrivals café", category: "coffee", x: 150, y: 250, note: "Landside, opposite the arrivals doors.", verified: "Verified 3 days ago" },
    { id: 3, name: "Gate restaurant", category: "food", x: 450, y: 130, note: "After security, between gates A3 and A4.", verified: "Verified 12 days ago" },
    { id: 4, name: "Toilets, departures", category: "toilets", x: 390, y: 180, note: "After security. Includes an accessible toilet.", verified: "Verified today" },
    { id: 5, name: "Toilets, arrivals", category: "toilets", x: 270, y: 260, note: "Next to baggage claim.", verified: "Verified 5 days ago" },
    { id: 6, name: "Travel shop", category: "shops", x: 270, y: 180, note: "Just past the security exit.", verified: "Verified 8 days ago" },
    { id: 7, name: "Quiet lounge", category: "lounges", x: 520, y: 180, note: "End of the departures hall.", verified: "Verified 20 days ago" },
    { id: 8, name: "Information desk", category: "services", x: 140, y: 135, note: "Check-in hall.", verified: "Verified yesterday" },
    { id: 9, name: "Taxi rank", category: "transport", x: 110, y: 312, note: "Outside the arrivals doors.", verified: "Verified 2 days ago" },
];

const FILTERS = ["all", ...new Set(PLACES.map((place) => place.category))];

// The walking route follows the main corridor of each hall; the halls connect on the left.
const routeTo = (place) => place.y <= 210
    ? [START, { x: place.x, y: START.y }, place]
    : [START, { x: 65, y: START.y }, { x: 65, y: 275 }, { x: place.x, y: 275 }, place];

const walkingTime = (route) => {
    const length = route.slice(1).reduce((total, point, index) => total + Math.hypot(point.x - route[index].x, point.y - route[index].y), 0);
    const metres = Math.round((length * METRES_PER_UNIT) / 10) * 10;

    return { metres, minutes: Math.max(1, Math.round(metres / WALKING_METRES_PER_MINUTE)) };
};

const Symbol = ({ category, className }) => (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" className={`${className} shrink-0`}>
        <path d={CATEGORY_SYMBOLS[category]} />
    </svg>
);

export default function Demo() {
    const [filter, setFilter] = useState("all");
    const [selectedId, setSelectedId] = useState(1);
    const [navigating, setNavigating] = useState(false);
    const [votes, setVotes] = useState({});
    const [brand, setBrand] = useState(BRANDS[0]);

    const visible = PLACES.filter((place) => filter === "all" || place.category === filter);
    const selected = visible.find((place) => place.id === selectedId);
    const route = selected && navigating ? routeTo(selected) : null;
    const walk = route ? walkingTime(route) : null;

    const select = (id) => {
        setSelectedId(id);
        setNavigating(false);
    };

    const chooseFilter = (id) => {
        setFilter(id);
        select(null);
    };

    const chooseWithKeyboard = (event, id) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            select(id);
        }
    };

    // From md up the popup floats beside its marker. Shifting it up by the same share of its own height
    // as the marker's position keeps it inside the map. On phones it sits below the map instead.
    const popupPosition = selected ? {
        "--x": `${(selected.x / WIDTH) * 100}%`,
        "--y": `${(selected.y / HEIGHT) * 100}%`,
        "--shift-x": selected.x > WIDTH / 2 ? "calc(-100% - 28px)" : "28px",
        "--shift-y": `-${(selected.y / HEIGHT) * 100}%`,
    } : undefined;

    return (
        <div className="mt-3 overflow-hidden rounded-xl border border-gray-200">
            <div className="flex items-center justify-between gap-2 px-3 py-2 text-white" style={{ background: brand.color }}>
                <span className="text-sm font-semibold">Example Regional Airport (fictional)</span>
                <span className="flex gap-1">
                    {BRANDS.map((option) => (
                        <button
                            key={option.name}
                            type="button"
                            onClick={() => setBrand(option)}
                            aria-label={`Use ${option.name} colours`}
                            aria-pressed={option.name === brand.name}
                            className={`h-5 w-5 rounded-full border-2 ${option.name === brand.name ? "border-white" : "border-white/40"}`}
                            style={{ background: option.color }}
                        />
                    ))}
                </span>
            </div>

            <div className="flex flex-wrap gap-1 p-2">
                {FILTERS.map((id) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => chooseFilter(id)}
                        aria-pressed={filter === id}
                        className="rounded-full border px-3 py-1 text-xs"
                        style={filter === id ? { background: brand.color, borderColor: brand.color, color: "#fff" } : { borderColor: "#d1d5db", color: "#374151" }}
                    >
                        {id === "all" ? "Everything" : getCategory(id).label}
                    </button>
                ))}
            </div>

            <div className="lg:flex lg:border-t lg:border-gray-200">
                <ul className="hidden w-60 shrink-0 divide-y divide-gray-100 border-r border-gray-200 text-sm lg:block">
                    {visible.map((place) => (
                        <li key={place.id}>
                            <button
                                type="button"
                                onClick={() => select(place.id)}
                                aria-pressed={selected?.id === place.id}
                                className={`flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-gray-50 ${selected?.id === place.id ? "bg-gray-100 font-semibold text-gray-900" : ""}`}
                            >
                                <span style={{ color: brand.color }}><Symbol category={place.category} className="h-4 w-4" /></span>
                                {place.name}
                            </button>
                        </li>
                    ))}
                </ul>

                <div className="min-w-0 flex-1 bg-gray-100 lg:flex lg:items-center">
                    <div className="relative w-full">
                        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="group" aria-label="Floor plan of a fictional terminal">
                            <g fill="#fff" stroke="#d1d5db" strokeWidth="2">
                                <rect x="40" y="90" width="520" height="120" rx="10" />
                                <rect x="40" y="220" width="320" height="70" rx="10" />
                            </g>
                            <line x1="215" y1="90" x2="215" y2="210" stroke="#9ca3af" strokeWidth="2" strokeDasharray="6 5" />
                            <g fill="#6b7280" fontSize="12">
                                <text x="55" y="110">Check-in</text>
                                <text x="225" y="110">Departures</text>
                                <text x="300" y="238">Arrivals</text>
                                <text x="210" y="203" textAnchor="end">Security →</text>
                            </g>
                            <g fill="#9ca3af" fontSize="12" textAnchor="middle">
                                {[1, 2, 3, 4].map((gate) => (
                                    <g key={gate}>
                                        <rect x={200 + gate * 75} y="60" width="30" height="30" fill="#e5e7eb" />
                                        <text x={215 + gate * 75} y="52">A{gate}</text>
                                    </g>
                                ))}
                            </g>
                            {route && (
                                <polyline
                                    points={route.map((point) => `${point.x},${point.y}`).join(" ")}
                                    fill="none"
                                    stroke={brand.color}
                                    strokeWidth="5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeDasharray="2 10"
                                    className="demo-route"
                                />
                            )}
                            <g transform={`translate(${START.x} ${START.y})`}>
                                <circle r="12" fill="#2563eb" opacity="0.2" className="motion-safe:animate-pulse" />
                                <circle r="6" fill="#2563eb" stroke="#fff" strokeWidth="2" />
                                <text y="-16" textAnchor="middle" fontSize="11" fill="#2563eb">You are here</text>
                            </g>
                            {visible.map((place) => {
                                const active = selected?.id === place.id;

                                return (
                                    <g
                                        key={place.id}
                                        role="button"
                                        tabIndex={0}
                                        aria-label={place.name}
                                        aria-pressed={active}
                                        onClick={() => select(place.id)}
                                        onKeyDown={(event) => chooseWithKeyboard(event, place.id)}
                                        transform={`translate(${place.x} ${place.y})`}
                                        className="cursor-pointer"
                                    >
                                        <circle r={active ? 19 : 15} fill={brand.color} stroke="#fff" strokeWidth="3" />
                                        <path d={CATEGORY_SYMBOLS[place.category]} fill="#fff" fillRule="evenodd" transform="translate(-9 -9) scale(0.75)" />
                                    </g>
                                );
                            })}
                        </svg>

                        {selected && !navigating && (
                            <div
                                role="dialog"
                                aria-label={selected.name}
                                style={popupPosition}
                                className="m-2 rounded-2xl bg-white p-3 text-sm shadow-xl ring-1 ring-black/5 md:absolute md:left-[var(--x)] md:top-[var(--y)] md:m-0 md:w-64 md:translate-x-[var(--shift-x)] md:translate-y-[var(--shift-y)]"
                            >
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: brand.color }}>{getCategory(selected.category).label}</p>
                                        <p className="text-base font-semibold leading-snug text-gray-900">{selected.name}</p>
                                    </div>
                                    <button type="button" onClick={() => select(null)} aria-label="Close" className="px-1 text-xl leading-none text-gray-400 hover:text-gray-700">&times;</button>
                                </div>
                                <p className="mt-1 text-gray-600">{selected.note}</p>
                                <p className="mt-2 inline-flex items-center rounded-full bg-gray-100 px-2 py-1 text-[11px] text-gray-600">
                                    <span className="mr-1.5 h-2 w-2 rounded-full bg-green-500" />{selected.verified}
                                </p>
                                <button type="button" onClick={() => setNavigating(true)} className="mt-3 w-full rounded-xl px-4 py-2 font-semibold text-white shadow-sm hover:opacity-90" style={{ background: brand.color }}>
                                    Navigate
                                </button>
                                {votes[selected.id] ? (
                                    <p role="status" className="mt-2 rounded-xl bg-green-50 px-3 py-2 text-center text-green-700">{votes[selected.id]}</p>
                                ) : (
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                        <button type="button" onClick={() => setVotes({ ...votes, [selected.id]: "Thanks for confirming it!" })} className="rounded-xl bg-green-50 py-2 font-semibold text-green-700 hover:bg-green-100">It&apos;s here</button>
                                        <button type="button" onClick={() => setVotes({ ...votes, [selected.id]: "Thanks, we will flag it as missing." })} className="rounded-xl bg-red-50 py-2 font-semibold text-red-700 hover:bg-red-100">Not here</button>
                                    </div>
                                )}
                            </div>
                        )}

                        {walk && (
                            <div role="status" className="m-2 flex items-center gap-3 rounded-2xl bg-white p-3 text-sm shadow-xl ring-1 ring-black/5 md:absolute md:right-3 md:top-3 md:m-0">
                                <div>
                                    <p className="text-base font-semibold text-gray-900">{walk.minutes} min walk · {walk.metres} m</p>
                                    <p className="text-gray-600">To {selected.name}</p>
                                </div>
                                <button type="button" onClick={() => setNavigating(false)} className="ml-auto rounded-xl bg-gray-100 px-3 py-2 font-semibold text-gray-700 hover:bg-gray-200">End</button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
