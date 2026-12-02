"use client";

import { useState, useEffect } from 'react';
import { HandThumbUpIcon, HandThumbDownIcon, MapPinIcon } from '@heroicons/react/24/solid';
import Cookies from 'js-cookie';
import { getCategory, resolveCategory } from '../lib/categories.mjs';

const PopupContents = ({thing, appleDevice, setLoading, setMessage}) => {
    const [voted, hasVoted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [thanks, setThanks] = useState(null);

    const navigationUrl = `${appleDevice ? 'https://maps.apple.com/?dirflg=d&daddr=' : 'https://www.google.com/maps/dir/?api=1&destination='}${thing.latitude},${thing.longitude}`;

    useEffect(() => {
        const votedCookie = Cookies.get(`voted_${thing.id}`);

        if (votedCookie) {
            hasVoted(true);
        }
    }, [thing]);

    const handleNavigationClick = async (e) => {
        try {
            await fetch('api/navigation_clicks', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    thing_id: thing.id
                }) 
            });
        }
        catch (error) {
            console.error(error);
        }
    };

    const handleThumbClick = async (votes) => {
        setBusy(true);

        let registerEndpoint = 'downvote_clicks';

        if (votes === 'up') {
            registerEndpoint = 'upvote_clicks';
        }

        try {
            await fetch(`api/${registerEndpoint}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    thing_id: thing.id
                }) 
            });
        }
        catch (error) {
            console.error(error);
        }

        try {
            const body = {
                id: thing.id,
                votes
            };

            const response = await fetch('/api/thing', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });

            setBusy(false);

            if (response.ok) {
                setThanks(votes === 'up' ? 'Thanks for confirming it!' : 'Thanks, we will flag it as missing.');
                Cookies.set(`voted_${thing.id}`, 'true', { expires: 3650, path: '/', 'SameSite': 'None', secure: process.env.ENVIRONMENT === 'production' }); // 10 years expiry
                hasVoted(true);
            }
            else if (response.status === 429) {
                hasVoted(true);
                setThanks('You already voted on this one.');
            }
            else {
                setMessage({
                    type: 'error',
                    message: 'Could not save your vote. Check your connection and try again.'
                });
            }
        }
        catch (error) {
            setBusy(false);

            console.error('Error upvoting:', error);
            setMessage({
                type: 'error',
                message: 'Could not reach the server. Check your connection and try again.'
            });
        }
    };
    
    const verifiedAt = thing.lastVerifiedAt || thing.createdAt;
    const verifiedDays = verifiedAt ? Math.floor((Date.now() - new Date(verifiedAt).getTime()) / 86400000) : null;
    const verifiedLabel = verifiedDays === null ? null : verifiedDays < 1 ? 'Verified today' : `Verified ${verifiedDays} day${verifiedDays === 1 ? '' : 's'} ago`;
    const freshness = verifiedDays === null ? 'bg-gray-400' : verifiedDays <= 90 ? 'bg-green-500' : verifiedDays <= 270 ? 'bg-yellow-400' : 'bg-red-500';
    const needsConfirming = verifiedDays !== null && verifiedDays > 180;
    const category = getCategory(resolveCategory(thing));

    const alreadyVoted = voted && !thanks;

    return (
        <div className="w-full">
            <div className="flex items-start gap-3">
                <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl"
                    style={{ backgroundColor: `${category.color}1f` }}
                    aria-hidden="true"
                >{category.emoji}</div>
                <div className="min-w-0 pr-5">
                    <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: category.color }}>{category.label}</div>
                    <h3 className="break-words text-lg font-semibold leading-snug text-gray-900">{thing.thing}</h3>
                </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-gray-600">
                {verifiedLabel && (
                    <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1">
                        <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${freshness}`}></span>{verifiedLabel}
                    </span>
                )}
                <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-1">
                    {thing.source === 'osm' ? 'OpenStreetMap' : 'Added by travellers'}
                </span>
                {needsConfirming && !voted && (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-1 text-amber-700">Still here? Not confirmed lately</span>
                )}
            </div>

            <a
                href={navigationUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleNavigationClick}
                className="popup-button mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 font-semibold text-white shadow-sm transition-colors hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            >
                <MapPinIcon className="h-5 w-5" />
                <span>Navigate</span>
            </a>

            {thanks ? (
                <div role="status" className="mt-2 rounded-xl bg-green-50 px-3 py-2 text-center text-sm text-green-700">{thanks}</div>
            ) : alreadyVoted ? (
                <div className="mt-2 rounded-xl bg-gray-50 px-3 py-2 text-center text-sm text-gray-500">You already gave feedback on this one.</div>
            ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                        onClick={() => handleThumbClick('up')}
                        disabled={busy}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-green-50 px-3 py-2 text-sm font-semibold text-green-700 transition-colors hover:bg-green-100 focus:outline-none focus:ring-2 focus:ring-green-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <HandThumbUpIcon className="h-4 w-4" />
                        <span>{busy ? 'Saving...' : "It's here"}</span>
                    </button>
                    <button
                        onClick={() => handleThumbClick('down')}
                        disabled={busy}
                        className="flex items-center justify-center gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <HandThumbDownIcon className="h-4 w-4" />
                        <span>Not here</span>
                    </button>
                </div>
            )}
        </div>
    );
};

export default PopupContents;
