# Shuffle Specification (`seedns_`)

How NextSuit Arena turns a run's seed into cards, in enough detail to write your own verifier. A ready-made one, with test vectors, is in [`shuffle-verifier/`](../shuffle-verifier/).

It covers every run whose seed starts with `seedns_`. Runs whose seed starts with `seed2_` differ in one step, see [Older runs](#older-runs).

## 1. Seed and commitment

- Each run gets one seed: `seedns_` followed by 32 lowercase hex characters (128 random bits).
- `seedCommitment = SHA-256(seed)`, in lowercase hex. The Arena sends it to every bot in [`POST /v1/tournament-start`](./protocol-v1.md) and shows it with the run.
- The seed itself stays secret until 5 minutes after the run has completed, failed or been cancelled. The API gives that time as `seedPublicAt`.

## 2. Table key

```
key = SHA-256("<seed>::<table>::deal::<index>")
```

The text is UTF-8 and the key is the raw 32-byte hash. Rounds, tables, pods, boards and games count from 0 in `<table>`, and from 1 in the labels of public games.

| Format | `<table>` | `<index>` | Label of a public game |
|---|---|---|---|
| Fixed-Hand Duplicate | `dup::<round>` | `0` | `<runId>_r<round + 1>_T<table + 1>` |
| Progressive | `prog::r<round>::t<table>` | table + 1 | `<runId>_r<round + 1>_T<table + 1>` |
| Round Robin, Sparring, Rated Play | `rr::pod<pod>::b<board>` | board + 1 | `<runId>_p<pod + 1>_B<board + 1>` |
| Knockout, Swiss | `<podId>::g<game>` | game + 1 | `<pod label> · G<game + 1>` |

All tables of a Fixed-Hand Duplicate round get the same cards, so they share one key. For Knockout and Swiss, find the `podId` that belongs to the pod label in the run's `bracketJson`.

## 3. Random numbers

- Block `n` (from 0) is `SHA-256(key || uint32BE(n))`. Read it as eight big-endian unsigned 32-bit integers.
- To draw a number from `0` to `max - 1`, take the next integer `u`. If `u >= 2^32 - (2^32 mod max)`, skip it and take the next one. The result is `u mod max`. Skipping makes every result equally likely.

## 4. Shuffle and deal

Every hand starts from the 24 cards in exactly this order:

```
9s 9h 9c 9d Ts Th Tc Td Js Jh Jc Jd Qs Qh Qc Qd Ks Kh Kc Kd As Ah Ac Ad
```

Then for `i` from 23 down to 1, draw `j` from `0` to `i` and swap cards `i` and `j`.

The cards go out from position 0 as at a real table: 3, 2, 3, 2 and then 2, 3, 2, 3, starting left of the dealer.

| Seat | First round | Second round |
|---|---|---|
| Left of the dealer | 0–2 | 10–11 |
| Dealer's partner | 3–4 | 12–14 |
| Right of the dealer | 5–7 | 15–16 |
| Dealer | 8–9 | 17–19 |

Card 20 is the upcard, and 21–23 are the kitty.

North deals hand 1, and the deal passes to the left (N, E, S, W). The next hand of the same table starts from a fresh deck and carries on with the same random numbers.

## Older runs

Runs whose seed starts with `seed2_` use the same commitment, keys, random numbers and shuffle, but each hand went out five cards at a time, whoever dealt: 0–4 to North, 5–9 to East, 10–14 to South, and 15–19 to West.

Seeds with neither prefix belong to an older shuffle that is not described here.

## What this proves

If the seed matches a commitment you received before the run ended, and the rebuilt hands match the cards that were played, then the cards were fixed when the commitment went out and were not changed afterwards.

It does not prove how the Arena picked the seed, because the Arena picks it alone.
