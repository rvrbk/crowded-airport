"use client";

import { useState } from "react";
import { CATEGORY_SYMBOLS, getCategory } from "../lib/categories.mjs";

const BRANDS = [
    { name: "Crowded Airport", color: "#6366f1" },
    { name: "Teal", color: "#0f766e" },
    { name: "Red", color: "#be123c" },
];

// A made-up terminal: positions are in the coordinates of the 600×340 drawing below.
const PLACES = [
    { id: 1, name: "Departure coffee bar", category: "coffee", x: 330, y: 130, note: "After security, next to gate A2." },
    { id: 2, name: "Arrivals café", category: "coffee", x: 120, y: 250, note: "Landside, opposite the arrivals doors." },
    { id: 3, name: "Gate restaurant", category: "food", x: 450, y: 130, note: "After security, between gates A3 and A4." },
    { id: 4, name: "Toilets, departures", category: "toilets", x: 390, y: 180, note: "After security. Includes an accessible toilet." },
    { id: 5, name: "Toilets, arrivals", category: "toilets", x: 250, y: 260, note: "Next to baggage claim." },
    { id: 6, name: "Travel shop", category: "shops", x: 270, y: 180, note: "Just past the security exit." },
    { id: 7, name: "Quiet lounge", category: "lounges", x: 520, y: 180, note: "End of the departures hall." },
    { id: 8, name: "Information desk", category: "services", x: 140, y: 150, note: "Check-in hall." },
    { id: 9, name: "Taxi rank", category: "transport", x: 90, y: 315, note: "Outside the arrivals doors." },
];

const FILTERS = ["all", ...new Set(PLACES.map((place) => place.category))];

export default function Demo() {
    const [filter, setFilter] = useState("all");
    const [selectedId, setSelectedId] = useState(1);
    const [brand, setBrand] = useState(BRANDS[0]);

    const visible = PLACES.filter((place) => filter === "all" || place.category === filter);
    const selected = visible.find((place) => place.id === selectedId) || visible[0];

    const chooseWithKeyboard = (event, id) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setSelectedId(id);
        }
    };

    return (
        <div className="mt-3 overflow-hidden rounded-md border border-gray-200">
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
                        onClick={() => setFilter(id)}
                        aria-pressed={filter === id}
                        className="rounded-full border px-3 py-1 text-xs"
                        style={filter === id ? { background: brand.color, borderColor: brand.color, color: "#fff" } : { borderColor: "#d1d5db", color: "#374151" }}
                    >
                        {id === "all" ? "Everything" : getCategory(id).label}
                    </button>
                ))}
            </div>

            <svg viewBox="0 0 600 340" className="block w-full bg-gray-100" role="group" aria-label="Floor plan of a fictional terminal">
                <g fill="#fff" stroke="#d1d5db" strokeWidth="2">
                    <rect x="40" y="90" width="520" height="120" rx="10" />
                    <rect x="40" y="220" width="320" height="70" rx="10" />
                </g>
                <line x1="215" y1="90" x2="215" y2="210" stroke="#9ca3af" strokeWidth="2" strokeDasharray="6 5" />
                <g fill="#6b7280" fontSize="12">
                    <text x="55" y="110">Check-in</text>
                    <text x="225" y="110">Departures</text>
                    <text x="55" y="238">Arrivals</text>
                    <text x="190" y="200" textAnchor="end">Security →</text>
                </g>
                <g fill="#9ca3af" fontSize="12" textAnchor="middle">
                    {[1, 2, 3, 4].map((gate) => (
                        <g key={gate}>
                            <rect x={200 + gate * 75} y="60" width="30" height="30" fill="#e5e7eb" />
                            <text x={215 + gate * 75} y="52">A{gate}</text>
                        </g>
                    ))}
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
                            onClick={() => setSelectedId(place.id)}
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

            <div className="p-3 text-sm text-gray-700" aria-live="polite">
                <p className="font-semibold text-gray-900">{selected.name}</p>
                <p>{selected.note}</p>
            </div>
        </div>
    );
}
