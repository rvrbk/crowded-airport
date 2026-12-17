import { useCallback, useEffect, useRef, useState } from 'react';
import { BINGO_SIZE, countBingoLines } from '../lib/games.mjs';

const TABS = [
    { id: 'bingo', label: 'Gate Bingo' },
    { id: 'trivia', label: 'Trivia' },
    { id: 'leaderboard', label: 'Leaderboard' },
];

const SYNC_DELAY_MS = 700;

/**
 * @param {string} iata
 * @param {string} day
 * @returns {string}
 */
const bingoStorageKey = (iata, day) => `ca-bingo:${iata}:${day}`;

/**
 * @param {string} key
 * @returns {string[]}
 */
function readMarked(key) {
    try {
        const stored = JSON.parse(localStorage.getItem(key));

        return Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : [];
    } catch (error) {
        return [];
    }
}

/**
 * @param {string} key
 * @param {string[]} marked
 */
function writeMarked(key, marked) {
    try {
        localStorage.setItem(key, JSON.stringify(marked));
    } catch (error) {
        // The card still works without storage, it is only not kept when the page reloads.
    }
}

/**
 * Mini games for the airport the traveller is checked in at: a bingo card of things to spot at the gate,
 * a daily trivia round about the airport and aviation, and a leaderboard per airport.
 */
export default function Games({ selectedAirport }) {
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState('bingo');
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [newBadges, setNewBadges] = useState([]);

    const load = useCallback(async () => {
        setError(null);

        try {
            const response = await fetch(`/api/games?iata=${encodeURIComponent(selectedAirport.iata)}`);
            const body = await response.json();

            if (response.ok) {
                setData(body);
            } else {
                setError(body.error || 'Could not load the games.');
            }
        } catch (loadError) {
            console.error('Error loading the games:', loadError);
            setError('Could not load the games. Check your connection and try again.');
        }
    }, [selectedAirport.iata]);

    useEffect(() => {
        if (open) {
            load();
        }
    }, [open, load]);

    const rememberBadges = useCallback((badges) => {
        if (badges?.length) {
            setNewBadges((current) => [...current, ...badges.filter((badge) => !current.some((known) => known.id === badge.id))]);
        }
    }, []);

    return (
        <div className="mb-3">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                className="w-full shadow-xl px-4 py-2 bg-amber-500 text-white rounded-md hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
                {open ? 'Hide mini games' : 'Play mini games'}
            </button>
            {open && (
                <div className="mt-2 bg-white/95 rounded-md shadow p-3 text-sm">
                    <div role="tablist" className="flex gap-1 mb-3">
                        {TABS.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                role="tab"
                                aria-selected={tab === item.id}
                                onClick={() => setTab(item.id)}
                                className={`flex-1 px-2 py-1 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 ${tab === item.id ? 'bg-amber-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                    {error && <p role="alert" className="mb-2 text-center bg-red-100 text-red-700 border border-red-400 rounded-md p-2">{error}</p>}
                    {newBadges.map((badge) => (
                        <p key={badge.id} role="status" className="mb-2 text-center bg-green-100 text-green-800 border border-green-400 rounded-md p-2 font-semibold">
                            🏅 New badge: {badge.name} <span className="block text-xs font-normal">{badge.description}</span>
                        </p>
                    ))}
                    {!data && !error && <p className="text-center text-gray-500">Loading…</p>}
                    {data && tab === 'bingo' && <Bingo key={data.day} iata={selectedAirport.iata} data={data} onBadges={rememberBadges} onSaved={load} />}
                    {data && tab === 'trivia' && <Trivia iata={selectedAirport.iata} data={data} onBadges={rememberBadges} onSaved={load} />}
                    {data && tab === 'leaderboard' && <Leaderboard airport={data.airport} boards={data.leaderboards} />}
                </div>
            )}
        </div>
    );
}

/**
 * Today's bingo card. The squares are kept on the phone and sent to the server a moment after each tap,
 * so the card keeps working on weak airport Wi-Fi and syncs when the connection is back.
 */
function Bingo({ iata, data, onBadges, onSaved }) {
    const storageKey = bingoStorageKey(iata, data.day);
    const card = data.bingo.card;
    const [marked, setMarked] = useState(() => readMarked(storageKey).filter((id) => card.some((square) => square.id === id && id !== 'free')));
    const [syncState, setSyncState] = useState('saved');
    const [best, setBest] = useState(data.bingo.best);
    const pending = useRef(null);
    const markedRef = useRef(marked);
    const lines = countBingoLines(card, marked);

    const sync = useCallback(async () => {
        setSyncState('syncing');

        try {
            const response = await fetch('/api/games', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ iata, game: 'bingo', marked: markedRef.current }),
            });
            const body = await response.json();

            if (response.ok) {
                setBest({ score: body.score, marked: body.marked, lines: body.lines });
                setSyncState('saved');
                onBadges(body.newBadges);
                onSaved();
            } else {
                setSyncState('error');
            }
        } catch (syncError) {
            setSyncState('offline');
        }
    }, [iata, onBadges, onSaved]);

    useEffect(() => {
        const retry = () => {
            if (markedRef.current.length > 0) {
                sync();
            }
        };

        window.addEventListener('online', retry);

        return () => window.removeEventListener('online', retry);
    }, [sync]);

    useEffect(() => {
        // Squares marked earlier on this phone, for example while offline, that the server does not have yet.
        if (markedRef.current.length > (data.bingo.best?.marked ?? 0)) {
            sync();
        }

        return () => clearTimeout(pending.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const toggle = (id) => {
        if (id === 'free') {
            return;
        }

        const next = marked.includes(id) ? marked.filter((other) => other !== id) : [...marked, id];

        markedRef.current = next;
        setMarked(next);
        writeMarked(storageKey, next);
        setSyncState('pending');
        clearTimeout(pending.current);
        pending.current = setTimeout(sync, SYNC_DELAY_MS);
    };

    const statusText = {
        saved: best ? `Best today: ${best.score} points` : 'Tap what you spot',
        pending: 'Saving…',
        syncing: 'Saving…',
        offline: 'Saved on this phone, it syncs when you are back online',
        error: 'Could not save your score. Tap a square again to retry.',
    }[syncState];

    return (
        <div>
            <p className="mb-2 text-gray-700">Tap the things you spot around {data.airport} today. A line of five scores extra.</p>
            <div className="grid grid-cols-5 gap-1" role="group" aria-label="Gate Bingo card">
                {card.map((square) => {
                    const isFree = square.id === 'free';
                    const isMarked = isFree || marked.includes(square.id);

                    return (
                        <button
                            key={square.id}
                            type="button"
                            aria-pressed={isMarked}
                            disabled={isFree}
                            onClick={() => toggle(square.id)}
                            className={`aspect-square p-0.5 rounded text-[9px] leading-tight sm:text-[10px] flex items-center justify-center text-center focus:outline-none focus:ring-2 focus:ring-amber-500 ${isMarked ? 'bg-amber-500 text-white font-semibold' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'}`}
                        >
                            {isFree ? '✈️' : square.text}
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-center text-xs text-gray-600" role="status">
                {marked.length} of {BINGO_SIZE * BINGO_SIZE - 1} spotted · {lines} {lines === 1 ? 'line' : 'lines'} · {statusText}
            </p>
        </div>
    );
}

/**
 * Today's trivia: ten questions, answered one by one and graded by the server, once a day per airport.
 */
function Trivia({ iata, data, onBadges, onSaved }) {
    const [answers, setAnswers] = useState([]);
    const [started, setStarted] = useState(false);
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const questions = data.trivia.questions;
    const current = answers.length;

    const submit = async (finalAnswers) => {
        setBusy(true);
        setError(null);

        try {
            const response = await fetch('/api/games', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ iata, game: 'trivia', answers: finalAnswers }),
            });
            const body = await response.json();

            if (response.ok) {
                setResult({ ...body, answers: finalAnswers, questions });
                onBadges(body.newBadges);
                onSaved();
            } else {
                setError(body.error || 'Could not save your score.');
            }
        } catch (submitError) {
            console.error('Error saving trivia:', submitError);
            setError('Could not save your score. Check your connection and try again.');
        }

        setBusy(false);
    };

    const choose = (option) => {
        const next = [...answers, { id: questions[current].id, answer: option }];

        setAnswers(next);

        if (next.length === questions.length) {
            submit(next);
        }
    };

    if (data.trivia.played && !result) {
        return (
            <p className="text-center text-gray-700">
                You scored {data.trivia.played.correct} of 10 in today&apos;s trivia ({data.trivia.played.score} points). New questions tomorrow.
            </p>
        );
    }

    if (result) {
        return (
            <div>
                <p className="mb-2 text-center font-semibold text-gray-800">You got {result.correct} of {result.total} right: {result.score} points.</p>
                <ul className="space-y-2">
                    {result.questions.map((question) => {
                        const given = result.answers.find((entry) => entry.id === question.id)?.answer;
                        const right = given === result.key[question.id];

                        return (
                            <li key={question.id} className="text-xs text-gray-700">
                                <span aria-hidden="true">{right ? '✅' : '❌'}</span> {question.question}
                                <span className="block ml-6 font-semibold">{result.key[question.id]}</span>
                            </li>
                        );
                    })}
                </ul>
            </div>
        );
    }

    if (!started) {
        return (
            <div className="text-center">
                <p className="mb-2 text-gray-700">Ten questions about {data.airport} and aviation. One round a day, new questions every day.</p>
                <button type="button" onClick={() => setStarted(true)} className="px-4 py-2 bg-amber-500 text-white rounded-md hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500">Start</button>
            </div>
        );
    }

    if (current >= questions.length) {
        return (
            <div className="text-center">
                <p className="text-gray-700">{busy ? 'Checking your answers…' : 'Done!'}</p>
                {error && (
                    <>
                        <p role="alert" className="mt-2 bg-red-100 text-red-700 border border-red-400 rounded-md p-2">{error}</p>
                        <button type="button" onClick={() => submit(answers)} disabled={busy} className="mt-2 px-4 py-2 bg-amber-500 text-white rounded-md hover:bg-amber-600 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-amber-500">Try again</button>
                    </>
                )}
            </div>
        );
    }

    const question = questions[current];

    return (
        <div>
            <p className="mb-1 text-xs text-gray-500">Question {current + 1} of {questions.length}</p>
            <p className="mb-2 font-semibold text-gray-800">{question.question}</p>
            <div className="space-y-1">
                {question.options.map((option) => (
                    <button
                        key={option}
                        type="button"
                        onClick={() => choose(option)}
                        className="w-full text-left px-3 py-2 bg-gray-100 text-gray-800 rounded-md hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                        {option}
                    </button>
                ))}
            </div>
        </div>
    );
}

/**
 * The best travellers at this airport, today and of all time.
 */
function Leaderboard({ airport, boards }) {
    const [scope, setScope] = useState('today');
    const rows = boards[scope];

    return (
        <div>
            <div className="flex gap-1 mb-2">
                {[['today', 'Today'], ['allTime', 'All time']].map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={scope === id}
                        onClick={() => setScope(id)}
                        className={`flex-1 px-2 py-1 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 ${scope === id ? 'bg-indigo-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {rows.length === 0
                ? <p className="text-center text-gray-600">No scores at {airport} {scope === 'today' ? 'today' : 'yet'}. Be the first!</p>
                : (
                    <ol className="space-y-1">
                        {rows.map((row) => (
                            <li key={row.rank} className={`flex justify-between px-2 py-1 rounded ${row.you ? 'bg-amber-100 font-semibold' : ''}`}>
                                <span>{row.rank}. {row.name}{row.you ? ' (you)' : ''}</span>
                                <span>{row.score}</span>
                            </li>
                        ))}
                    </ol>
                )}
        </div>
    );
}
