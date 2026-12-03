"use client";

import { useState } from "react";

const input = "mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500";

export default function PilotRequest() {
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState(null);

    const submit = async (event) => {
        event.preventDefault();
        setSending(true);
        setError(null);

        try {
            const response = await fetch("/api/pilot", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(Object.fromEntries(new FormData(event.target))),
            });

            if (response.ok) {
                setSent(true);
            } else {
                setError((await response.json()).error);
            }
        } catch (requestError) {
            setError("We could not send your message.");
        }

        setSending(false);
    };

    if (sent) {
        return <p role="status" className="mt-3">Thank you. Your message has been sent and we will reply by email.</p>;
    }

    return (
        <form onSubmit={submit} className="mt-3 space-y-3 text-sm">
            <label className="block">Name<input name="name" required maxLength={100} autoComplete="name" className={input} /></label>
            <label className="block">Email<input name="email" type="email" required maxLength={200} autoComplete="email" className={input} /></label>
            <label className="block">Airport<input name="airport" required maxLength={150} className={input} /></label>
            <label className="block">Message (optional)<textarea name="message" rows={4} maxLength={3000} className={input} /></label>
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
            <p className="text-xs text-gray-500">Your details are emailed to verbeek.ug and used only to reply to you.</p>

            {error && (
                <p role="alert" className="text-red-700">
                    {error} You can also use the <a href="https://verbeek.ug/contact" className="underline">contact form on verbeek.ug</a>.
                </p>
            )}

            <button type="submit" disabled={sending} className="rounded-md bg-indigo-500 px-4 py-2 text-white shadow hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60">
                {sending ? "Sending…" : "Send message"}
            </button>
        </form>
    );
}
