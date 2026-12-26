# NextSuit Arena

Official specifications, competition rules, and baseline tools for **[NextSuit Arena](https://nextsuit.org/arena/bots)** (**Protocol v1.1**, release `v1.1.0`).

## Repository Layout

| Directory | Description |
|---|---|
| [`bot-arena/`](./bot-arena/) | **NextSuit Bot Arena** — Wire Protocol Specification (v1.0 & v1.1), competition rules & governance, migration guides, zero-dependency WSS Client Tunnel bridge (`nextsuit-bridge.cjs` v3), and MIT-licensed Node.js starter bot (`baseline-bot/`). |

## Quick Links

- **Minimum Viable Bot Quickstart:** [`bot-arena/docs/quickstart-mvb.md`](./bot-arena/docs/quickstart-mvb.md) — copyable Python (FastAPI), TypeScript (Express), and Rust (Axum) starters that pass Compliance out of the box.
- **Developer Handbook:** Start at [`bot-arena/README.md`](./bot-arena/README.md) for the onboarding checklist, transport comparison, and performance guide.
- **Wire Protocol Specification:** [`bot-arena/spec/protocol-v1.md`](./bot-arena/spec/protocol-v1.md) (JSON, Compact JSON, Binary `EB`/`ER`, HTTP HMAC, and WebSocket `/ws/bot`).
- **Reference Baseline Bot:** [`bot-arena/baseline-bot/`](./bot-arena/baseline-bot/) — zero-dependency Node.js 18+ starter implementing Protocol v1.0 & v1.1.
- **Changelog:** [`bot-arena/CHANGELOG.md`](./bot-arena/CHANGELOG.md)
- **Euchre Game Notation (EGN / EMN):** Game/match file formats, JSON schemas, Protobuf binary codecs, rules engines (TypeScript & Python), and browser Replayer/Workbench live in **[NextSuit-Labs/euchre-game-notation](https://github.com/NextSuit-Labs/euchre-game-notation)**.

## License

MIT — see [LICENSE](./LICENSE).
