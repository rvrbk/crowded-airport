"use client";

import { useEffect, useRef, useState } from "react";

// Pointy (Lore) booking. Uses the general introduction meeting until a "crowded-airport-pilot" booking type exists;
// the styling comes from the Pointy site "crowded-airport".
const BOOKING_URL = "https://lore.verbeek.ug/pointy/introduction?site=crowded-airport";

export default function PilotBooking() {
    const dialog = useRef(null);
    const [open, setOpen] = useState(false);

    // The native dialog handles focus trapping and closing with Escape.
    useEffect(() => {
        if (open) {
            dialog.current.showModal();
        }
    }, [open]);

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="rounded-md bg-indigo-500 px-4 py-2 text-white shadow hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
                Book a pilot call
            </button>

            {open && (
                <dialog ref={dialog} onClose={() => setOpen(false)} aria-label="Crowded Airport Pilot" className="h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-hidden rounded-md bg-white shadow-lg backdrop:bg-black/50">
                    <div className="flex h-full flex-col">
                        <button type="button" onClick={() => dialog.current.close()} aria-label="Close" className="self-end px-3 py-1 text-2xl leading-none text-gray-500 hover:text-indigo-600">&times;</button>
                        <iframe src={BOOKING_URL} title="Crowded Airport Pilot" className="w-full flex-1 border-0" />
                    </div>
                </dialog>
            )}
        </>
    );
}
