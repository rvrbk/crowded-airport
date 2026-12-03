"use client";

import { useState } from "react";
import Select from "react-select";
import { HandThumbDownIcon, HandThumbUpIcon, MapPinIcon } from "@heroicons/react/24/solid";
import { CATEGORIES, CATEGORY_SYMBOLS, getCategory } from "../lib/categories.mjs";

// This demo only shows what the public map does today (see ThingSearch, Map and PopupContents).
// The colour switch illustrates the pilot, and the page says so.
const BRANDS = [
    { name: "Crowded Airport", color: "#6366f1" },
    { name: "Teal", color: "#0f766e" },
    { name: "Red", color: "#be123c" },
];

const WIDTH = 600;
const HEIGHT = 340;

// A made-up airport: positions are in the coordinates of the 600×340 drawing below.
const PLACES = [
    { id: 1, thing: "Coffee shop", category: "coffee", x: 300, y: 165, verified: "Verified today" },
    { id: 2, thing: "Coffee shop", category: "coffee", x: 215, y: 185, verified: "Verified 3 days ago" },
    { id: 3, thing: "Restaurant", category: "food", x: 365, y: 165, verified: "Verified 12 days ago" },
    { id: 4, thing: "Toilets", category: "toilets", x: 335, y: 190, verified: "Verified today" },
    { id: 5, thing: "Toilets", category: "toilets", x: 250, y: 160, verified: "Verified 5 days ago" },
    { id: 6, thing: "Travel shop", category: "shops", x: 400, y: 188, verified: "Verified 8 days ago" },
    { id: 7, thing: "Lounge", category: "lounges", x: 440, y: 162, verified: "Verified 20 days ago" },
    { id: 8, thing: "Information desk", category: "services", x: 180, y: 162, verified: "Verified yesterday" },
    { id: 9, thing: "Taxi rank", category: "transport", x: 230, y: 258, verified: "Verified 2 days ago" },
];

// One search option per name: choosing it shows every place with that name, as the real map does.
const OPTIONS = PLACES.filter((place, index) => PLACES.findIndex((other) => other.thing === place.thing) === index);
const PRESENT_CATEGORIES = CATEGORIES.filter((category) => PLACES.some((place) => place.category === category.id));

const Symbol = ({ category, className }) => (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" className={`${className} shrink-0`}>
        <path d={CATEGORY_SYMBOLS[category]} />
    </svg>
);

export default function Demo() {
    const [category, setCategory] = useState(null);
    const [search, setSearch] = useState(OPTIONS[0]);
    const [selectedId, setSelectedId] = useState(1);
    const [navigated, setNavigated] = useState(false);
    const [votes, setVotes] = useState({});
    const [brand, setBrand] = useState(BRANDS[0]);

    const options = category ? OPTIONS.filter((option) => option.category === category) : OPTIONS;
    const visible = search ? PLACES.filter((place) => place.thing === search.thing) : [];
    const selected = visible.find((place) => place.id === selectedId);
    const selectedCategory = selected && getCategory(selected.category);

    const select = (id) => {
        setSelectedId(id);
        setNavigated(false);
    };

    const chooseSearch = (option) => {
        setSearch(option);
        select(option.id);
    };

    const chooseWithKeyboard = (event, id) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            select(id);
        }
    };

    // From md up the popup floats beside its pin. Shifting it up by the same share of its own height
    // as the pin's position keeps it inside the map. On phones it sits below the map instead.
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

            <div className="lg:flex">
                <div className="shrink-0 space-y-3 border-gray-200 p-3 lg:w-72 lg:border-r">
                    <div className="grid grid-cols-4 gap-1" role="group" aria-label="Filter by category">
                        {PRESENT_CATEGORIES.map((option) => {
                            const active = category === option.id;

                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setCategory(active ? null : option.id)}
                                    className={`${active ? "bg-gray-100 font-semibold text-gray-900" : "text-gray-600 hover:bg-gray-50"} flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] leading-tight`}
                                >
                                    <span style={{ color: brand.color }}><Symbol category={option.id} className="h-6 w-6" /></span>
                                    {option.label}
                                </button>
                            );
                        })}
                    </div>
                    <Select
                        instanceId="demo-search"
                        aria-label="What are you looking for?"
                        value={search}
                        options={options}
                        onChange={chooseSearch}
                        placeholder="What are you looking for?"
                        getOptionLabel={(option) => `${option.thing} ${getCategory(option.category).label}`}
                        getOptionValue={(option) => option.id}
                        formatOptionLabel={(option) => (
                            <span className="flex items-center gap-2">
                                <span style={{ color: brand.color }}><Symbol category={option.category} className="h-4 w-4" /></span>
                                {option.thing}
                            </span>
                        )}
                    />
                </div>

                <div className="min-w-0 flex-1 bg-gray-100 lg:flex lg:items-center">
                    <div className="relative w-full">
                        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="group" aria-label="Map of a fictional airport">
                            {/* Streets, then the airport drawn over them in the same layers as AirportOverlay on the real map. */}
                            <rect width={WIDTH} height={HEIGHT} fill="#efefef" />
                            <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M-10 305 C120 285 190 290 300 292 S500 270 610 232" strokeWidth="11" />
                                <path d="M105 292 V225 Q105 210 125 210 H430 Q455 210 465 230 L478 277" strokeWidth="7" />
                                <path d="M180 210 V292 M285 210 V292 M285 250 H370 V292 M520 262 L545 350 M60 297 L40 350" strokeWidth="5" />
                            </g>
                            <polygon points="30,30 575,20 590,150 520,225 150,205 40,150" fill={brand.color} fillOpacity="0.07" stroke={brand.color} strokeOpacity="0.35" />
                            <rect x="150" y="105" width="320" height="45" fill={brand.color} fillOpacity="0.18" />
                            <g fill="none" stroke={brand.color} strokeOpacity="0.45" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M70 55 L130 100 H500 L545 55 M220 100 V55 M390 100 V55" />
                            </g>
                            <line x1="55" y1="55" x2="555" y2="55" stroke={brand.color} strokeWidth="14" strokeLinecap="round" />
                            <g fill="#fdba74" fillOpacity="0.35" stroke="#ea580c" strokeWidth="1.5">
                                <path d="M165 150 H385 V172 H420 V200 H165 Z" />
                                <rect x="432" y="150" width="55" height="38" />
                            </g>
                            <g fill="#6b7280" fontSize="10" textAnchor="middle">
                                <text x="305" y="59" fill="#fff">17 / 35</text>
                                <text x="305" y="233">Airport Road</text>
                                <text x="105" y="322">Main Road</text>
                            </g>
                            {visible.map((place) => {
                                const active = selected?.id === place.id;

                                return (
                                    <g
                                        key={place.id}
                                        role="button"
                                        tabIndex={0}
                                        aria-label={place.thing}
                                        aria-pressed={active}
                                        onClick={() => select(place.id)}
                                        onKeyDown={(event) => chooseWithKeyboard(event, place.id)}
                                        transform={`translate(${place.x} ${place.y})`}
                                        className="cursor-pointer"
                                    >
                                        <g transform={`scale(${active ? 1.2 : 1}) translate(0 -22)`}>
                                            <path d="M0 22 L-11 11 A15.5 15.5 0 1 1 11 11 Z" fill={brand.color} stroke="#fff" strokeWidth="2.5" />
                                            <path d={CATEGORY_SYMBOLS[place.category]} fill="#fff" fillRule="evenodd" transform="translate(-9 -9) scale(0.75)" />
                                        </g>
                                    </g>
                                );
                            })}
                        </svg>

                        {selected && (
                            <div
                                role="dialog"
                                aria-label={selected.thing}
                                style={popupPosition}
                                className="m-2 rounded-2xl bg-white p-3 text-sm shadow-xl ring-1 ring-black/5 md:absolute md:left-[var(--x)] md:top-[var(--y)] md:m-0 md:w-64 md:translate-x-[var(--shift-x)] md:translate-y-[var(--shift-y)]"
                            >
                                <div className="flex items-start gap-3">
                                    <div aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl" style={{ backgroundColor: `${selectedCategory.color}1f` }}>{selectedCategory.emoji}</div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: selectedCategory.color }}>{selectedCategory.label}</p>
                                        <p className="text-lg font-semibold leading-snug text-gray-900">{selected.thing}</p>
                                    </div>
                                    <button type="button" onClick={() => select(null)} aria-label="Close" className="px-1 text-xl leading-none text-gray-400 hover:text-gray-700">&times;</button>
                                </div>
                                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-gray-600">
                                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1"><span className="mr-1.5 h-2 w-2 rounded-full bg-green-500" />{selected.verified}</span>
                                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1">Added by travellers</span>
                                </div>
                                <button type="button" onClick={() => setNavigated(true)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 font-semibold text-white shadow-sm hover:opacity-90" style={{ background: brand.color }}>
                                    <MapPinIcon className="h-5 w-5" />Navigate
                                </button>
                                {navigated && (
                                    <p role="status" className="mt-2 rounded-xl bg-gray-100 px-3 py-2 text-center text-gray-700">On a phone this opens Google Maps or Apple Maps with directions to this spot.</p>
                                )}
                                {votes[selected.id] ? (
                                    <p role="status" className="mt-2 rounded-xl bg-green-50 px-3 py-2 text-center text-green-700">{votes[selected.id]}</p>
                                ) : (
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                        <button type="button" onClick={() => setVotes({ ...votes, [selected.id]: "Thanks for confirming it!" })} className="flex items-center justify-center gap-1.5 rounded-xl bg-green-50 py-2 font-semibold text-green-700 hover:bg-green-100"><HandThumbUpIcon className="h-4 w-4" />It&apos;s here</button>
                                        <button type="button" onClick={() => setVotes({ ...votes, [selected.id]: "Thanks, we will flag it as missing." })} className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 py-2 font-semibold text-red-700 hover:bg-red-100"><HandThumbDownIcon className="h-4 w-4" />Not here</button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
