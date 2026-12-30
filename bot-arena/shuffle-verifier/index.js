/**
 * MIT License — Copyright (c) 2026 Write Words - Make Magic, LLC
 *
 * NextSuit Arena shuffle verifier. The algorithm is described in ../spec/shuffle.md.
 * Uses only Web Crypto, so it runs in browsers and in Node.js 18+ (see README.md for Node.js 18).
 */

/** A deck before it is shuffled. The order matters. */
export const DECK = Object.freeze(
  '9s 9h 9c 9d Ts Th Tc Td Js Jh Jc Jd Qs Qh Qc Qd Ks Kh Kc Kd As Ah Ac Ad'.split(' ')
);

export const SEATS = Object.freeze(['N', 'E', 'S', 'W']);

/** Whether a run's seed belongs to one of the two shuffles this verifier knows. */
export const isSupportedSeed = (seed) => /^seed(2|ns)_/.test(seed);

/** How many cards each seat gets at once, in two rounds that start left of the dealer. */
const PACKETS = [3, 2, 3, 2, 2, 3, 2, 3];

const encoder = new TextEncoder();

async function sha256(bytes) {
  return new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
}

/** The commitment that belongs to a seed: SHA-256 of its UTF-8 text, in lowercase hex. */
export async function commitmentOf(seed) {
  const hash = await sha256(encoder.encode(seed));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The random numbers of one table. Block n is SHA-256(key + n), read as eight big-endian 32-bit integers. */
class TableRng {
  #input;
  #block = new DataView(new ArrayBuffer(0));
  #offset = 0;
  #counter = 0;

  constructor(key) {
    this.#input = new Uint8Array(key.length + 4);
    this.#input.set(key);
  }

  async #nextUint32() {
    if (this.#offset === this.#block.byteLength) {
      new DataView(this.#input.buffer).setUint32(this.#input.length - 4, this.#counter++);
      this.#block = new DataView((await sha256(this.#input)).buffer);
      this.#offset = 0;
    }
    const n = this.#block.getUint32(this.#offset);
    this.#offset += 4;
    return n;
  }

  /** A whole number from 0 up to, but not including, `max`. Numbers that would favor low results are skipped. */
  async nextInt(max) {
    const limit = 2 ** 32 - (2 ** 32 % max);
    let n = await this.#nextUint32();
    while (n >= limit) n = await this.#nextUint32();
    return n % max;
  }
}

/** Hands out a shuffled deck. Runs with a `seed2_` seed gave every seat five cards at once, from North. */
function handOut(deck, dealer, seed) {
  const hands = { N: [], E: [], S: [], W: [] };
  let next = 0;
  const give = (seat, count) => hands[seat].push(...deck.slice(next, (next += count)));
  if (seed.startsWith('seed2_')) SEATS.forEach((seat) => give(seat, 5));
  else PACKETS.forEach((count, i) => give(SEATS[(dealer + 1 + i) % 4], count));
  return hands;
}

/** Rebuilds the first `handCount` hands of a table, in the order they were dealt. */
export async function dealHands({ seed, table, index, handCount }) {
  if (!isSupportedSeed(seed)) throw new Error('Only seeds that start with "seedns_" or "seed2_" are supported.');
  const rng = new TableRng(await sha256(encoder.encode(`${seed}::${table}::deal::${index}`)));
  const deals = [];
  for (let hand = 1; hand <= handCount; hand++) {
    const deck = [...DECK];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = await rng.nextInt(i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const dealer = (hand - 1) % 4;
    deals.push({
      handNumber: hand,
      dealer: SEATS[dealer],
      hands: handOut(deck, dealer, seed),
      upcard: deck[20],
      kitty: deck.slice(21),
    });
  }
  return deals;
}

/**
 * Finds the table name and deal index of a public game. `matchLabel` comes from the game, `format` and `bracketJson`
 * from its run. Returns null when the label is not recognized.
 */
export function resolveTable(matchLabel, { format, bracketJson } = {}) {
  let match = matchLabel.match(/_r(\d+)_T(\d+)$/);
  if (match) {
    const [round, table] = [Number(match[1]), Number(match[2])];
    return format === 'PROGRESSIVE'
      ? { table: `prog::r${round - 1}::t${table - 1}`, index: table }
      : { table: `dup::${round - 1}`, index: 0 };
  }

  match = matchLabel.match(/_p(\d+)_B(\d+)$/);
  if (match) {
    const [pod, board] = [Number(match[1]), Number(match[2])];
    return { table: `rr::pod${pod - 1}::b${board - 1}`, index: board };
  }

  match = matchLabel.match(/^(.+?)\s*·\s*G(\d+)$/);
  if (match && bracketJson) {
    const game = Number(match[2]);
    const pod = JSON.parse(bracketJson)
      .stages.flatMap((stage) => stage.pods)
      .find(({ label }) => label === match[1]);
    if (pod) return { table: `${pod.podId}::g${game - 1}`, index: game };
  }
  return null;
}

/**
 * Compares rebuilt hands with the deals of a stored game (Euchre Game Notation). Returns the numbers of the hands
 * that differ. The game holds no kitty, but the four hands and the upcard already fix which three cards are left.
 */
export function findMismatches(deals, playedDeals) {
  const sorted = (cards) => [...cards].sort().join(' ');
  const byHand = new Map(deals.map((deal) => [deal.handNumber, deal]));
  return playedDeals
    .filter(({ dealNumber, initialState }) => {
      const deal = byHand.get(dealNumber + 1);
      return !(
        deal &&
        deal.dealer === SEATS[initialState.dealer] &&
        deal.upcard === initialState.upCard &&
        SEATS.every((seat, i) => sorted(deal.hands[seat]) === sorted(initialState.playerCards[i]))
      );
    })
    .map(({ dealNumber }) => dealNumber + 1);
}
