import { useCallback, useEffect, useState } from 'react';
import { MAX_REVIEW_LENGTH, SUB_RATINGS } from '../lib/reviews.mjs';

/**
 * @param {{ value: number | null, onChange: (value: number | null) => void, label: string, clearable?: boolean }} props
 */
function Stars({ value, onChange, label, clearable = false }) {
    return (
        <div role="radiogroup" aria-label={label} className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((star) => (
                <button
                    key={star}
                    type="button"
                    role="radio"
                    aria-checked={value === star}
                    aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                    onClick={() => onChange(clearable && value === star ? null : star)}
                    className={`text-xl leading-none focus:outline-none focus:ring-2 focus:ring-amber-500 rounded ${value >= star ? 'text-amber-500' : 'text-gray-300'}`}
                >
                    ★
                </button>
            ))}
        </div>
    );
}

/**
 * @param {{ value: number | null, label: string }} props
 */
function StaticStars({ value, label }) {
    return <span role="img" aria-label={`${label}: ${value} out of 5`} className="text-amber-500">{'★'.repeat(Math.round(value))}<span className="text-gray-300">{'★'.repeat(5 - Math.round(value))}</span></span>;
}

/**
 * The reviews of the selected airport: the average, the newest reviews, and a form for travellers who
 * checked in there recently. A review can be reported, and the writer can update their own.
 */
export default function Reviews({ selectedAirport }) {
    const [open, setOpen] = useState(false);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [editing, setEditing] = useState(false);
    const [stars, setStars] = useState(null);
    const [text, setText] = useState('');
    const [ratings, setRatings] = useState({});
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);
    const [newBadges, setNewBadges] = useState([]);
    const [reported, setReported] = useState([]);

    const load = useCallback(async () => {
        setError(null);

        try {
            const response = await fetch(`/api/reviews?iata=${encodeURIComponent(selectedAirport.iata)}`);
            const body = await response.json();

            if (response.ok) {
                setData(body);
            } else {
                setError(body.error || 'Could not load the reviews.');
            }
        } catch (loadError) {
            console.error('Error loading the reviews:', loadError);
            setError('Could not load the reviews. Check your connection and try again.');
        }
    }, [selectedAirport.iata]);

    useEffect(() => {
        if (open) {
            load();
        }
    }, [open, load]);

    const startEditing = () => {
        setStars(data?.own?.stars ?? null);
        setText(data?.own?.text ?? '');
        setRatings(data?.own?.ratings ?? {});
        setNotice(null);
        setEditing(true);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setNotice(null);

        try {
            const response = await fetch('/api/reviews', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ iata: selectedAirport.iata, stars, text, ratings }),
            });
            const body = await response.json();

            if (response.ok) {
                setEditing(false);
                setNotice({ type: 'success', message: body.updated ? 'Your review is updated.' : 'Thanks for your review!' });
                setNewBadges(body.newBadges || []);
                load();
            } else {
                setNotice({ type: 'error', message: body.error || 'Could not save your review.' });
            }
        } catch (saveError) {
            console.error('Error saving the review:', saveError);
            setNotice({ type: 'error', message: 'Could not save your review. Check your connection and try again.' });
        }

        setSaving(false);
    };

    const handleReport = async (reviewId) => {
        try {
            const response = await fetch('/api/reviews/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ reviewId }),
            });
            const body = await response.json();

            if (response.ok) {
                setReported((current) => [...current, reviewId]);
            } else {
                setNotice({ type: 'error', message: body.error || 'Could not report the review.' });
            }
        } catch (reportError) {
            console.error('Error reporting the review:', reportError);
            setNotice({ type: 'error', message: 'Could not report the review. Try again.' });
        }
    };

    return (
        <div className="mb-3">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                className="w-full shadow-xl px-4 py-2 bg-rose-500 text-white rounded-md hover:bg-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
                {open ? 'Hide reviews' : 'Airport reviews'}
            </button>
            {open && (
                <div className="mt-2 bg-white/95 rounded-md shadow p-3 text-sm">
                    {error && <p role="alert" className="mb-2 text-center bg-red-100 text-red-700 border border-red-400 rounded-md p-2">{error}</p>}
                    {!data && !error && <p className="text-center text-gray-500">Loading…</p>}
                    {notice && <p role="status" className={`mb-2 text-center rounded-md p-2 border ${notice.type === 'error' ? 'bg-red-100 text-red-700 border-red-400' : 'bg-green-100 text-green-800 border-green-400'}`}>{notice.message}</p>}
                    {newBadges.map((badge) => (
                        <p key={badge.id} role="status" className="mb-2 text-center bg-green-100 text-green-800 border border-green-400 rounded-md p-2 font-semibold">
                            🏅 New badge: {badge.name} <span className="block text-xs font-normal">{badge.description}</span>
                        </p>
                    ))}
                    {data && (
                        <>
                            <p className="text-center">
                                {data.count > 0
                                    ? <><span className="text-2xl font-semibold text-gray-900">{data.average}</span> <StaticStars value={data.average} label="Average rating" /> <span className="block text-xs text-gray-500">{data.count} {data.count === 1 ? 'review' : 'reviews'} of {data.airport}</span></>
                                    : <span className="text-gray-600">No reviews of {data.airport} yet.</span>}
                            </p>
                            {data.count > 0 && SUB_RATINGS.some(({ id }) => data.subAverages[id] !== null) && (
                                <dl className="mt-2 grid grid-cols-2 gap-x-3 text-xs text-gray-700">
                                    {SUB_RATINGS.filter(({ id }) => data.subAverages[id] !== null).map(({ id, label }) => (
                                        <div key={id} className="flex justify-between"><dt>{label}</dt><dd>{data.subAverages[id]}</dd></div>
                                    ))}
                                </dl>
                            )}
                            {!editing && (data.canReview || data.own) && (
                                <button type="button" onClick={startEditing} className="mt-3 w-full px-4 py-2 bg-rose-500 text-white rounded-md hover:bg-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-500">
                                    {data.own ? 'Update your review' : 'Write a review'}
                                </button>
                            )}
                            {!editing && !data.canReview && !data.own && (
                                <p className="mt-3 text-xs text-center text-gray-600">Check in at this airport to write a review. You can review it for a few days after you checked in.</p>
                            )}
                            {data.own?.hidden && <p className="mt-2 text-xs text-center text-amber-700">Your review is hidden while it is checked, after reports by other travellers.</p>}
                            {editing && (
                                <form onSubmit={handleSubmit} className="mt-3 border border-gray-200 rounded-md p-3">
                                    <p className="font-semibold text-gray-700 mb-1">Your rating</p>
                                    <Stars value={stars} onChange={setStars} label="Overall rating" />
                                    <label htmlFor="reviewText" className="block mt-3 font-semibold text-gray-700">Your review</label>
                                    <textarea
                                        id="reviewText"
                                        required
                                        rows={4}
                                        maxLength={MAX_REVIEW_LENGTH}
                                        value={text}
                                        onChange={(event) => setText(event.target.value)}
                                        placeholder="What was it like? Queues, food, seating, getting around…"
                                        className="w-full mt-1 rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-rose-500"
                                    />
                                    <p className="mt-2 mb-1 text-xs text-gray-600">Optionally rate parts of the airport. Tap a selected star again to clear it.</p>
                                    <div className="space-y-1">
                                        {SUB_RATINGS.map(({ id, label }) => (
                                            <div key={id} className="flex items-center justify-between">
                                                <span className="text-xs text-gray-700">{label}</span>
                                                <Stars value={ratings[id] ?? null} onChange={(value) => setRatings((current) => ({ ...current, [id]: value }))} label={label} clearable />
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-3 flex gap-2">
                                        <button type="submit" disabled={saving || !stars} className="flex-1 px-4 py-2 bg-rose-500 text-white rounded-md hover:bg-rose-600 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-rose-500">{saving ? 'Saving…' : 'Save review'}</button>
                                        <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-400">Cancel</button>
                                    </div>
                                </form>
                            )}
                            <ul className="mt-3 divide-y divide-gray-100">
                                {data.reviews.map((review) => (
                                    <li key={review.id} className="py-2">
                                        <div className="flex justify-between items-center">
                                            <span><StaticStars value={review.stars} label="Rating" /> <span className="text-xs text-gray-500">{review.yours ? 'You' : review.name}</span></span>
                                            <span className="text-xs text-gray-400">{review.createdAt.slice(0, 10)}</span>
                                        </div>
                                        <p className="mt-1 text-gray-800 whitespace-pre-line break-words">{review.text}</p>
                                        {!review.yours && (
                                            reported.includes(review.id)
                                                ? <span className="text-xs text-gray-500">Reported, thanks.</span>
                                                : <button type="button" onClick={() => handleReport(review.id)} className="text-xs text-gray-500 underline hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-400 rounded">Report</button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
