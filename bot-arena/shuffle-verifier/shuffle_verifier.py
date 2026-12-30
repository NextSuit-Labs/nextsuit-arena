# MIT License — Copyright (c) 2026 Write Words - Make Magic, LLC
"""The NextSuit Arena shuffle in Python 3.8+, standard library only. See ../spec/shuffle.md.

Run this file to check it against vectors.json.
"""

import hashlib
import json
import struct
from pathlib import Path

DECK = "9s 9h 9c 9d Ts Th Tc Td Js Jh Jc Jd Qs Qh Qc Qd Ks Kh Kc Kd As Ah Ac Ad".split()

# How many cards each seat gets at once, in two rounds that start left of the dealer
PACKETS = [3, 2, 3, 2, 2, 3, 2, 3]


def commitment_of(seed):
    return hashlib.sha256(seed.encode()).hexdigest()


def random_uint32s(key):
    counter = 0
    while True:
        yield from struct.unpack(">8I", hashlib.sha256(key + struct.pack(">I", counter)).digest())
        counter += 1


def next_int(numbers, maximum):
    limit = 2**32 - 2**32 % maximum
    return next(n for n in numbers if n < limit) % maximum


def hand_out(deck, dealer, seed):
    if seed.startswith("seed2_"):  # Five cards at once, from North
        return [deck[0:5], deck[5:10], deck[10:15], deck[15:20]]
    hands = [[], [], [], []]
    start = 0
    for i, count in enumerate(PACKETS):
        hands[(dealer + 1 + i) % 4] += deck[start : start + count]
        start += count
    return hands


def deal_hands(seed, table, index, hand_count):
    if not seed.startswith(("seedns_", "seed2_")):
        raise ValueError('Only seeds that start with "seedns_" or "seed2_" are supported.')
    numbers = random_uint32s(hashlib.sha256(f"{seed}::{table}::deal::{index}".encode()).digest())
    deals = []
    for hand in range(hand_count):
        deck = DECK[:]
        for i in range(23, 0, -1):
            j = next_int(numbers, i + 1)
            deck[i], deck[j] = deck[j], deck[i]
        deals.append(
            {
                "handNumber": hand + 1,
                "dealer": "NESW"[hand % 4],
                "hands": dict(zip("NESW", hand_out(deck, hand % 4, seed))),
                "upcard": deck[20],
                "kitty": deck[21:24],
            }
        )
    return deals


if __name__ == "__main__":
    vectors = json.loads(Path(__file__).with_name("vectors.json").read_text(encoding="utf-8"))
    for v in vectors:
        assert commitment_of(v["seed"]) == v["commitment"], v["seed"]
        assert deal_hands(v["seed"], v["table"], v["index"], len(v["deals"])) == v["deals"], v["table"]
    print(f"{len(vectors)} test vectors match.")
