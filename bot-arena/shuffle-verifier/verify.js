#!/usr/bin/env node
/*
 * MIT License — Copyright (c) 2026 Write Words - Make Magic, LLC
 */
import { webcrypto } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { commitmentOf, dealHands, findMismatches, isSupportedSeed, resolveTable } from './index.js';

globalThis.crypto ??= webcrypto; // Node.js 18

const USAGE = `Check a finished run:
  node verify.js <runId> [--commitment <hash you saved before the run ended>]

Show the hands of one table, without a network connection:
  node verify.js --seed <seed> --table <table> --index <index> [--hands <count>]

Exit code: 0 everything checked matches, 1 something does not match, 2 the check could not be done.`;

const API = 'https://nextsuit.org/api/bot-arena';

async function get(path) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}${path}`);
    if (res.status === 429 && attempt < 5) {
      await sleep((Number(res.headers.get('retry-after')) || 15) * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`${path} answered ${res.status}.`);
    return res.json();
  }
}

async function checkGame(run, log) {
  const ref = resolveTable(log.matchLabel, run);
  if (!ref) return { error: 'could not work out its table' };
  let played;
  try {
    played = (await get(`/games/${encodeURIComponent(log.id)}/egn`)).egnFile.deals;
  } catch (err) {
    return { error: err.message };
  }
  if (played.length === 0) return { error: 'has no hands' };
  const deals = await dealHands({ seed: run.seed, ...ref, handCount: played.length });
  return { hands: played.length, mismatches: findMismatches(deals, played) };
}

async function checkRun(runId, savedCommitment) {
  const { run, sampleLogs } = await get(`/runs/${encodeURIComponent(runId)}`);
  console.log(`${run.name} (${run.id})`);
  if (!run.seed) {
    const when = run.seedPublicAt ? `at ${new Date(run.seedPublicAt).toLocaleTimeString()}` : '5 minutes after the run ends';
    console.log(`The seed is not public yet (status: ${run.status}). It becomes public ${when}.`);
    console.log(`Save this commitment and check it then: ${run.seedCommitment}`);
    return 2;
  }
  if (!isSupportedSeed(run.seed)) {
    console.log('This run was dealt with an older shuffle, which this tool does not cover.');
    return 2;
  }

  let failed = false;
  let skipped = 0;
  console.log(`Seed: ${run.seed}`);
  if (savedCommitment) {
    const matches = (await commitmentOf(run.seed)) === savedCommitment.trim().toLowerCase();
    failed = !matches;
    console.log(`Commitment: ${matches ? 'matches the one you saved' : 'DOES NOT MATCH the one you saved'}`);
  } else {
    console.log('Commitment: not checked. Pass --commitment with a hash you saved before the run ended.');
  }

  for (const log of sampleLogs) {
    const { error, hands, mismatches } = await checkGame(run, log);
    if (error) {
      skipped++;
      console.log(`SKIPPED   ${log.matchLabel}: ${error}`);
    } else if (mismatches.length > 0) {
      failed = true;
      console.log(`MISMATCH  ${log.matchLabel}: hands ${mismatches.join(', ')} of ${hands} differ`);
    } else {
      console.log(`OK        ${log.matchLabel}: ${hands} hands match`);
    }
  }
  if (sampleLogs.length === 0) console.log('This run has no public games to compare.');
  if (failed) return 1;
  return skipped > 0 || sampleLogs.length === 0 ? 2 : 0;
}

async function showTable({ seed, table, index, hands }) {
  const [dealIndex, handCount] = [Number(index), Number(hands)];
  if (!table || !Number.isInteger(dealIndex) || dealIndex < 0 || !Number.isInteger(handCount) || handCount < 1) {
    throw new Error(`--table, --index and a whole number of --hands are needed.\n\n${USAGE}`);
  }
  console.log(`Commitment: ${await commitmentOf(seed)}`);
  for (const deal of await dealHands({ seed, table, index: dealIndex, handCount })) {
    const seats = Object.entries(deal.hands).map(([seat, cards]) => `${seat} ${cards.join(' ')}`);
    console.log(
      `Hand ${deal.handNumber} (dealer ${deal.dealer}): ${seats.join(' | ')} | upcard ${deal.upcard} | kitty ${deal.kitty.join(' ')}`
    );
  }
  return 0;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      commitment: { type: 'string' },
      seed: { type: 'string' },
      table: { type: 'string' },
      index: { type: 'string' },
      hands: { type: 'string', default: '10' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (values.seed) return showTable(values);
  if (positionals.length !== 1) throw new Error(USAGE);
  return checkRun(positionals[0], values.commitment);
}

try {
  process.exitCode = await main();
} catch (err) {
  console.error(err.message);
  process.exitCode = 2;
}
