/*
 * MIT License — Copyright (c) 2026 Write Words - Make Magic, LLC
 */

import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { commitmentOf, dealHands, findMismatches, resolveTable, SEATS } from '../index.js';

globalThis.crypto ??= webcrypto; // Node.js 18

const vectors = JSON.parse(readFileSync(new URL('../vectors.json', import.meta.url), 'utf8'));

for (const { seed, commitment, table, index, deals } of vectors) {
  assert.equal(await commitmentOf(seed), commitment);
  assert.deepEqual(await dealHands({ seed, table, index, handCount: deals.length }), deals);
}

await assert.rejects(dealHands({ seed: 'seed_old', table: 'dup::0', index: 0, handCount: 1 }), /are supported/);

const knockout = {
  format: 'SINGLE_ELIMINATION_PODS',
  bracketJson: JSON.stringify({ stages: [{ pods: [{ podId: 's1_p0', label: 'Final Table' }] }] }),
};
assert.deepEqual(resolveTable('run_a_r3_T2', { format: 'FIXED_HAND_DUPLICATE_PODS' }), { table: 'dup::2', index: 0 });
assert.deepEqual(resolveTable('run_a_r3_T2', { format: 'PROGRESSIVE' }), { table: 'prog::r2::t1', index: 2 });
assert.deepEqual(resolveTable('run_a_p3_B2', { format: 'ROUND_ROBIN_10' }), { table: 'rr::pod2::b1', index: 2 });
assert.deepEqual(resolveTable('Final Table · G1', knockout), { table: 's1_p0::g0', index: 1 });
assert.equal(resolveTable('Semifinal · G1', knockout), null);
assert.equal(resolveTable('something else'), null);

// A stored game keeps the same cards in another order.
const { deals } = vectors[0];
const played = deals.map((deal, i) => ({
  dealNumber: i,
  initialState: {
    dealer: i % 4,
    upCard: deal.upcard,
    playerCards: SEATS.map((seat) => [...deal.hands[seat]].reverse()),
  },
}));
assert.deepEqual(findMismatches(deals, played), []);
const [north, east] = played[1].initialState.playerCards;
[north[0], east[0]] = [east[0], north[0]];
played[4].initialState.upCard = deals[4].kitty[0];
assert.deepEqual(findMismatches(deals, played), [2, 5]);
assert.deepEqual(findMismatches(deals.slice(0, 7), played), [2, 5, 8]);

console.log(`All checks passed, including ${vectors.length} test vectors.`);
