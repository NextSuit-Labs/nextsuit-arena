/*
 * MIT License — Copyright (c) 2026 Write Words - Make Magic, LLC
 */

export type Seat = 'N' | 'E' | 'S' | 'W';

export interface Deal {
  /** 1 for the first hand. */
  handNumber: number;
  dealer: Seat;
  hands: Record<Seat, string[]>;
  upcard: string;
  kitty: string[];
}

export interface TableRef {
  table: string;
  index: number;
}

/** One entry of `deals` in a Euchre Game Notation file, as far as the shuffle decides it. */
export interface PlayedDeal {
  /** 0 for the first hand. */
  dealNumber: number;
  initialState: {
    /** 0 to 3 for N, E, S, W. */
    dealer: number;
    upCard: string;
    /** The hands of N, E, S, W, in any card order. */
    playerCards: string[][];
  };
}

export const DECK: readonly string[];
export const SEATS: readonly Seat[];

export function isSupportedSeed(seed: string): boolean;
export function commitmentOf(seed: string): Promise<string>;
export function dealHands(options: { seed: string; table: string; index: number; handCount: number }): Promise<Deal[]>;
export function resolveTable(
  matchLabel: string,
  run?: { format?: string | null; bracketJson?: string | null }
): TableRef | null;
export function findMismatches(deals: Deal[], playedDeals: PlayedDeal[]): number[];
