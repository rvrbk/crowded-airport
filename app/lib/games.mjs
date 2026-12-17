/**
 * The mini games played at the airport a traveller checked in at. Everything here is pure, so the
 * server and the browser use the same rules: the card and the questions of a day are derived from the
 * airport and the day, which makes them the same for everybody at that airport and lets the server
 * check a score without storing anything.
 */

export const GAMES = ['bingo', 'trivia'];

export const BINGO_SIZE = 5;
export const BINGO_FREE_INDEX = 12;
export const TRIVIA_QUESTION_COUNT = 10;

const BINGO_POINTS_PER_SQUARE = 2;
const BINGO_POINTS_PER_LINE = 4;
const TRIVIA_POINTS_PER_ANSWER = 10;

const BINGO_PHRASES = [
    'Someone running for a flight',
    'A neck pillow',
    'A crying baby',
    'A "final call" announcement',
    'Someone asleep on the floor',
    'A gate change',
    'A cabin bag that is clearly too big',
    'Someone charging a phone at a wall socket',
    'A very long coffee queue',
    'A family in matching outfits',
    'A flight marked "delayed"',
    'Someone wearing pyjamas',
    'A pilot or cabin crew walking by',
    'A passenger filming a plane',
    'A pile of luggage trolleys',
    'Someone eating a full meal at the gate',
    'A person on a video call',
    'A duty free bag the size of a suitcase',
    'A lost passenger staring at a sign',
    'A tour group following a flag',
    'Someone reading a paper book',
    'A cleaning cart',
    'A "please do not leave baggage unattended" announcement',
    'A sports team in matching jackets',
    'Someone with a travel guitar or other instrument',
    'A queue for the toilets',
    'A person wearing a suit and sneakers',
    'Someone playing a game on a tablet',
    'A baggage tag on a cabin bag from a different airline',
    'A traveller with three coats on',
    'A kid pressing their face against the window',
    'Someone taking a selfie with a plane',
    'A long walk with moving walkways',
    'A runway view with a plane taking off',
    'A person hunting for a free seat',
    'Someone sharing a snack with a stranger',
    'A security tray left behind',
    'A gate agent calling names',
    'An airport trolley rolling away on its own',
    'A passenger in a wheelchair being helped by a friendly agent',
];

/**
 * Facts every question set can draw on, whichever airport it is.
 *
 * @type {{ id: string, question: string, answer: string, wrong: string[] }[]}
 */
const GENERAL_QUESTIONS = [
    { id: 'general-icao', question: 'What does ICAO stand for?', answer: 'International Civil Aviation Organization', wrong: ['International Cargo Airline Office', 'Interstate Civil Airport Operators', 'International Control of Air Operations'] },
    { id: 'general-black-box', question: 'What colour is a flight recorder, the "black box", really?', answer: 'Bright orange', wrong: ['Black', 'Silver', 'Dark blue'] },
    { id: 'general-go-around', question: 'What is it called when a pilot aborts a landing and flies up again?', answer: 'A go-around', wrong: ['A touch-and-go', 'A holding pattern', 'A flare'] },
    { id: 'general-cruise', question: 'About how high does a typical jet airliner cruise?', answer: '35,000 feet', wrong: ['5,000 feet', '15,000 feet', '80,000 feet'] },
    { id: 'general-runway-number', question: 'What do the numbers painted on a runway tell you?', answer: 'The compass heading, in tens of degrees', wrong: ['The length in hundreds of metres', 'The terminal it serves', 'The year it was built'] },
    { id: 'general-runway-09', question: 'A runway marked 09 points roughly which way?', answer: 'East', wrong: ['North', 'South', 'West'] },
    { id: 'general-left-wing', question: 'What colour is the navigation light on the left wingtip?', answer: 'Red', wrong: ['Green', 'White', 'Blue'] },
    { id: 'general-speed-unit', question: 'In which unit do pilots usually measure airspeed?', answer: 'Knots', wrong: ['Kilometres per hour', 'Miles per hour', 'Metres per second'] },
    { id: 'general-wright', question: 'Who made the first powered, controlled aeroplane flight in 1903?', answer: 'The Wright brothers', wrong: ['The Montgolfier brothers', 'Louis Blériot', 'Charles Lindbergh'] },
    { id: 'general-concorde', question: 'Which supersonic airliner carried passengers from 1976 to 2003?', answer: 'Concorde', wrong: ['Boeing 2707', 'Tupolev Tu-144', 'Lockheed SR-71'] },
    { id: 'general-wind', question: 'Which way do planes prefer to take off and land relative to the wind?', answer: 'Into the wind', wrong: ['With the wind behind them', 'Across the wind', 'It makes no difference'] },
    { id: 'general-marshaller', question: 'What is the ground crew member who guides a plane with wands or batons called?', answer: 'A marshaller', wrong: ['A loadmaster', 'A purser', 'A dispatcher'] },
    { id: 'general-jfk', question: 'Which airport has the code JFK?', answer: 'New York John F. Kennedy', wrong: ['Jacksonville', 'Johannesburg', 'Juneau'] },
    { id: 'general-sin', question: 'Which city\'s airport has the code SIN?', answer: 'Singapore', wrong: ['Sinop', 'Sines', 'Sindhudurg'] },
    { id: 'general-eta', question: 'What does ETA stand for on the departures and arrivals board?', answer: 'Estimated time of arrival', wrong: ['Expected terminal access', 'Early takeoff allowed', 'Estimated time of airfare'] },
    { id: 'general-mayday', question: 'What does the radio call "Mayday" signal?', answer: 'Grave and immediate danger', wrong: ['A routine weather report', 'A request for the next gate', 'The end of the flight'] },
];

/**
 * @param {string} text
 * @returns {number} a 32 bit hash of the text
 */
function hashText(text) {
    let hash = 2166136261;

    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
    }

    return hash >>> 0;
}

/**
 * @param {string} seed
 * @returns {() => number} a random number generator, 0 up to 1, that gives the same numbers for the same seed
 */
export function seededRandom(seed) {
    let state = hashText(seed);

    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * @template T
 * @param {T[]} items
 * @param {() => number} random
 * @returns {T[]} a shuffled copy
 */
function shuffled(items, random) {
    const copy = [...items];

    for (let index = copy.length - 1; index > 0; index--) {
        const other = Math.floor(random() * (index + 1));
        [copy[index], copy[other]] = [copy[other], copy[index]];
    }

    return copy;
}

/**
 * The bingo card of the day at an airport: 24 things to spot and a free square in the middle.
 *
 * @param {string} iata
 * @param {string} day YYYY-MM-DD at the airport
 * @returns {{ id: string, text: string }[]} 25 squares, row by row
 */
export function bingoCard(iata, day) {
    const random = seededRandom(`bingo:${iata}:${day}`);
    const picked = shuffled(BINGO_PHRASES.map((text, index) => ({ id: `b${index}`, text })), random).slice(0, BINGO_SIZE * BINGO_SIZE - 1);

    picked.splice(BINGO_FREE_INDEX, 0, { id: 'free', text: 'Free square' });

    return picked;
}

/**
 * @param {{ id: string }[]} card
 * @param {string[]} markedIds
 * @returns {number} the rows, columns and diagonals with every square marked (the free square counts)
 */
export function countBingoLines(card, markedIds) {
    const marked = new Set([...markedIds, 'free']);
    const isMarked = (row, column) => marked.has(card[row * BINGO_SIZE + column].id);
    const range = [...Array(BINGO_SIZE).keys()];
    let lines = 0;

    for (const first of range) {
        if (range.every((second) => isMarked(first, second))) {
            lines++;
        }

        if (range.every((second) => isMarked(second, first))) {
            lines++;
        }
    }

    if (range.every((position) => isMarked(position, position))) {
        lines++;
    }

    if (range.every((position) => isMarked(position, BINGO_SIZE - 1 - position))) {
        lines++;
    }

    return lines;
}

/**
 * Checks the squares a traveller says they spotted against the card of the day and scores them.
 *
 * @param {{ id: string }[]} card
 * @param {unknown} markedIds
 * @returns {{ marked: number, lines: number, score: number } | null} null when a square is not on the card
 */
export function scoreBingo(card, markedIds) {
    if (!Array.isArray(markedIds)) {
        return null;
    }

    const onCard = new Set(card.filter((square) => square.id !== 'free').map((square) => square.id));
    const unique = [...new Set(markedIds)];

    if (unique.some((id) => !onCard.has(id))) {
        return null;
    }

    const lines = countBingoLines(card, unique);

    return { marked: unique.length, lines, score: unique.length * BINGO_POINTS_PER_SQUARE + lines * BINGO_POINTS_PER_LINE };
}

/**
 * @param {string} text
 * @param {string[]} candidates
 * @param {number} count
 * @param {() => number} random
 * @returns {string[]} `count` distinct values from the candidates that differ from `text`
 */
function distractors(text, candidates, count, random) {
    return shuffled([...new Set(candidates.filter((candidate) => candidate && candidate !== text))], random).slice(0, count);
}

/**
 * The questions about one airport that its own data answers, with wrong answers from other airports.
 *
 * @param {{ iata: string, icao: string, name: string, city: string | null, country: string, timezone: string | null }} airport
 * @param {{ iata: string, icao: string, city: string | null, country: string, timezone: string | null }[]} others
 * @param {string} seed
 * @returns {{ id: string, question: string, answer: string, wrong: string[] }[]}
 */
function airportQuestions(airport, others, seed) {
    const candidates = [
        { id: 'airport-iata', question: `Which three-letter code belongs to ${airport.name}?`, answer: airport.iata, pool: others.map((other) => other.iata) },
        { id: 'airport-icao', question: `Which four-letter ICAO code belongs to ${airport.name}?`, answer: airport.icao, pool: others.map((other) => other.icao) },
        { id: 'airport-country', question: `In which country is ${airport.name}?`, answer: airport.country, pool: others.map((other) => other.country) },
        airport.city && { id: 'airport-city', question: `${airport.name} serves which city?`, answer: airport.city, pool: others.map((other) => other.city) },
        airport.timezone && { id: 'airport-timezone', question: `Which time zone is ${airport.name} in?`, answer: airport.timezone, pool: others.map((other) => other.timezone) },
    ];

    return candidates
        .filter(Boolean)
        .map(({ id, question, answer, pool }) => ({ id, question, answer, wrong: distractors(answer, pool, 3, seededRandom(`${seed}:${id}`)) }))
        .filter((question) => question.wrong.length === 3);
}

/**
 * The trivia of the day at an airport: questions about the airport and general aviation, each with
 * four options in a fixed order. `answer` is what the server grades against.
 *
 * @param {Parameters<typeof airportQuestions>[0]} airport
 * @param {Parameters<typeof airportQuestions>[1]} others
 * @param {string} day YYYY-MM-DD at the airport
 * @returns {{ id: string, question: string, options: string[], answer: string }[]}
 */
export function triviaQuestions(airport, others, day) {
    const seed = `trivia:${airport.iata}:${day}`;
    // The choice of questions only depends on the airport and the day. The wrong answers come from
    // other airports and may differ, which is why answers are graded on their text.
    const pick = seededRandom(`${seed}:pick`);
    const aboutAirport = shuffled(airportQuestions(airport, others, seed), pick);
    const general = shuffled(GENERAL_QUESTIONS, pick);
    const chosen = shuffled([...aboutAirport, ...general.slice(0, TRIVIA_QUESTION_COUNT - aboutAirport.length)], pick).slice(0, TRIVIA_QUESTION_COUNT);

    return chosen.map(({ id, question, answer, wrong }) => ({ id, question, answer, options: shuffled([answer, ...wrong], seededRandom(`${seed}:${id}:options`)) }));
}

/**
 * Grades the answers of a traveller, which are the texts of the options they picked, per question id.
 *
 * @param {{ id: string, answer: string }[]} questions the questions of the day
 * @param {unknown} answers
 * @returns {{ correct: number, score: number, key: Record<string, string> } | null} null when the answers are malformed
 */
export function scoreTrivia(questions, answers) {
    if (!Array.isArray(answers) || answers.length > questions.length) {
        return null;
    }

    const given = new Map();

    for (const entry of answers) {
        if (!entry || typeof entry.id !== 'string' || typeof entry.answer !== 'string') {
            return null;
        }

        given.set(entry.id, entry.answer);
    }

    const correct = questions.filter((question) => given.get(question.id) === question.answer).length;

    return {
        correct,
        score: correct * TRIVIA_POINTS_PER_ANSWER,
        key: Object.fromEntries(questions.map((question) => [question.id, question.answer])),
    };
}
