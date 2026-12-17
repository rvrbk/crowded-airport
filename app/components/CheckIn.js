import { useState } from 'react';
import ShareButtons from './ShareButtons';
import { checkInShareText } from '../lib/share.mjs';

const GEOLOCATION_OPTIONS = { enableHighAccuracy: false, timeout: 15000, maximumAge: 60 * 1000 };

/**
 * Check in at the selected airport, see the badges earned, and keep them by email so clearing the
 * browser's cookies does not lose them.
 */
export default function CheckIn({ selectedAirport }) {
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [profile, setProfile] = useState(null);
    const [emailOpen, setEmailOpen] = useState(false);
    const [email, setEmail] = useState('');
    const [emailStatus, setEmailStatus] = useState(null);

    const loadProfile = async () => {
        try {
            const response = await fetch('/api/me');

            if (response.ok) {
                setProfile(await response.json());
            }
        } catch (loadError) {
            console.error('Error getting the profile:', loadError);
        }
    };

    const handleCheckIn = () => {
        setError(null);
        setResult(null);

        if (!navigator.geolocation) {
            setError('Your browser cannot share its location, so checking in is not possible.');
            return;
        }

        setBusy(true);

        navigator.geolocation.getCurrentPosition(async (position) => {
            try {
                const response = await fetch('/api/check-in', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ iata: selectedAirport.iata, lat: position.coords.latitude, lng: position.coords.longitude }),
                });
                const data = await response.json();

                if (response.ok) {
                    setResult(data);
                    loadProfile();
                } else {
                    setError(data.error || 'Could not check in. Try again.');
                }
            } catch (checkInError) {
                console.error('Error checking in:', checkInError);
                setError('Could not check in. Check your connection and try again.');
            }

            setBusy(false);
        }, (geolocationError) => {
            setBusy(false);
            setError(geolocationError.code === 1
                ? 'Location access is blocked. Allow it in your browser settings to check in.'
                : 'Could not find your location. Try again.');
        }, GEOLOCATION_OPTIONS);
    };

    const handleEmail = async (event) => {
        event.preventDefault();
        setEmailStatus({ type: 'info', message: 'Sending…' });

        try {
            const response = await fetch('/api/me', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email }),
            });
            const data = await response.json();

            setEmailStatus(response.ok
                ? { type: 'success', message: 'Check your inbox and open the link to save your progress.' }
                : { type: 'error', message: data.error || 'Could not send the email.' });
        } catch (emailError) {
            console.error('Error sending the email:', emailError);
            setEmailStatus({ type: 'error', message: 'Could not send the email. Try again.' });
        }
    };

    const toggleProfile = () => {
        if (profile) {
            setProfile(null);
        } else {
            loadProfile();
        }
    };

    const showSaveProgress = (result && !result.hasEmail) || (profile && !profile.hasEmail && profile.stats.checkIns > 0);

    return (
        <div className="mb-3">
            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={handleCheckIn}
                    disabled={busy}
                    className="flex-1 shadow-xl px-4 py-2 bg-teal-600 text-white rounded-md hover:bg-teal-700 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                    {busy ? 'Checking in…' : 'Check in here'}
                </button>
                <button
                    type="button"
                    onClick={toggleProfile}
                    aria-expanded={Boolean(profile)}
                    className="shadow-xl px-4 py-2 bg-white text-indigo-700 rounded-md hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                    Badges
                </button>
            </div>
            {error && <p role="alert" className="mt-2 text-center text-sm bg-red-100 text-red-700 border border-red-400 rounded-md p-2">{error}</p>}
            {result && (
                <div role="status" className="mt-2 text-sm bg-green-100 text-green-800 border border-green-400 rounded-md p-2 text-center">
                    <p>{result.alreadyCheckedIn ? `You already checked in at ${result.airport} today.` : `Checked in at ${result.airport}!`}</p>
                    {result.newBadges.map((badge) => (
                        <p key={badge.id} className="mt-1 font-semibold">🏅 New badge: {badge.name} <span className="block text-xs font-normal">{badge.description}</span></p>
                    ))}
                    <p className="mt-1 text-xs">{result.stats.checkIns} check-ins · {result.stats.airports} airports · {result.stats.countries} countries</p>
                    {!result.alreadyCheckedIn && (
                        <div className="mt-2 flex justify-center text-left">
                            <ShareButtons text={checkInShareText(result.airport)} iata={selectedAirport.iata} campaign="checkin_share" showText={false} />
                        </div>
                    )}
                </div>
            )}
            {profile && (
                <div className="mt-2 bg-white/95 rounded-md shadow p-3 text-sm">
                    <ul className="space-y-1">
                        {profile.badges.map((badge) => (
                            <li key={badge.id} className={badge.awardedAt ? 'text-gray-900' : 'text-gray-400'}>
                                <span aria-hidden="true">{badge.awardedAt ? '🏅' : '🔒'}</span> <span className="font-semibold">{badge.name}</span>
                                <span className="block text-xs ml-6">{badge.description}</span>
                            </li>
                        ))}
                    </ul>
                    {profile.checkIns.length > 0 && (
                        <>
                            <h3 className="mt-3 mb-1 font-semibold text-gray-700">Your check-ins</h3>
                            <ul className="max-h-32 overflow-y-auto text-xs text-gray-600">
                                {profile.checkIns.map((checkIn) => <li key={`${checkIn.iata}-${checkIn.day}`}>{checkIn.day} · {checkIn.airport}</li>)}
                            </ul>
                        </>
                    )}
                </div>
            )}
            {(showSaveProgress || emailOpen) && (
                <form onSubmit={handleEmail} className="mt-2 bg-indigo-50 border border-indigo-200 rounded-md p-3 text-sm text-gray-700">
                    <p className="mb-2">
                        {profile && profile.hasEmail
                            ? 'Open the link we email you on another device to bring your progress along.'
                            : 'Your badges live in this browser. Clearing cookies or switching phones loses them. Enter your email and we send a link that saves and restores them. No password.'}
                    </p>
                    <label htmlFor="restoreEmail" className="sr-only">Email address</label>
                    <input
                        id="restoreEmail"
                        type="email"
                        required
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com"
                        className="w-full mb-2 rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button type="submit" className="w-full px-4 py-2 bg-indigo-500 text-white rounded-md hover:bg-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500">Email me a link</button>
                    {emailStatus && <p role="status" className={`mt-2 text-center ${emailStatus.type === 'error' ? 'text-red-700' : 'text-green-700'}`}>{emailStatus.message}</p>}
                </form>
            )}
            {!showSaveProgress && !emailOpen && (
                <button type="button" onClick={() => setEmailOpen(true)} className="mt-2 block mx-auto text-xs text-indigo-600 underline hover:text-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded">
                    Already have badges on another device?
                </button>
            )}
        </div>
    );
}
