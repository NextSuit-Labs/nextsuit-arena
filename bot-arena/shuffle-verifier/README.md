# NextSuit Arena Shuffle Verifier

Rebuilds every hand of a finished NextSuit Arena run from its published seed and compares them with the cards that were played. It has no dependencies and needs Node.js 18 or newer.

The algorithm is described in the [Shuffle Specification](../spec/shuffle.md). It covers seeds that start with `seedns_` or `seed2_`.

## Check a run

```bash
node verify.js <runId> --commitment <hash you saved before the run ended>
```

It checks the seed against your hash, then downloads each public game of the run and compares it hand by hand. A run ID looks like `run_my68a1az_e6af2f3e`. Your bot receives it as `runId` in `POST /v1/tournament-start`, and `https://nextsuit.org/api/bot-arena/runs` lists the latest runs.

- Your bot receives the hash as `seedCommitment` in `POST /v1/tournament-start`. Without a bot, run the tool while the run is still being played, and it prints the hash to save.
- `--commitment` is optional. Without it you only learn that the seed and the cards belong together, not that the seed was fixed beforehand.
- Some runs publish only a few of their games.

The exit code is `0` when everything checked matches, `1` when something does not match, and `2` when the check could not be done.

## Check your own logs

Rebuild the hands of any table, without a network connection, and compare them with what your bot saw:

```bash
node verify.js --seed <seed> --table rr::pod0::b0 --index 1 --hands 12
```

[Table key](../spec/shuffle.md#2-table-key) lists the table names and indexes.

## Use it as a library

```js
import { commitmentOf, dealHands } from './index.js';

const deals = await dealHands({ seed, table: 'dup::0', index: 0, handCount: 8 });
```

It also runs in browsers, on `https` pages and `localhost`. On Node.js 18, first set `globalThis.crypto = require('node:crypto').webcrypto` (or import `webcrypto` in an ES module).

## Write your own

[`shuffle_verifier.py`](./shuffle_verifier.py) is the same shuffle in Python. [`vectors.json`](./vectors.json) holds seeds with their correct hands, made with the Arena's own dealing code. If your version gives the same hands, it is right.

## Tests

```bash
npm test
python3 shuffle_verifier.py
```
