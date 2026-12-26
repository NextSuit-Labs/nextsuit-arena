# Minimum Viable Bot (MVB) Quickstart

To pass the NextSuit Bot Arena Compliance Suite and enter ranked play, you do **not** need Binary `EB`/`ER`, Compact JSON, gzip, or custom legal-move generation.

A Minimum Viable Bot only needs:
- **`GET /v1/health`** advertising plain JSON (`encodings: ["json"]`, `compression: ["none"]`, `omitLegalActions: false`).
- **`POST /v1/decide`** (and **`POST /v1/decide-batch`** if `batch: true`) verifying the HMAC-SHA256 signature over the raw request bytes and returning one action from `legalActions`.

Everything else (Compact JSON, Binary `EB`/`ER`, `gzip`, `omitLegalActions: true`, `/v1/tournament-start`, `/v1/game-end`, and `lastHand` reads) is an **optional upgrade** you can add once your bot is live.

## Table of Contents

- [Before You Start](#before-you-start)
- [Python (FastAPI)](#python-fastapi)
- [TypeScript (Express)](#typescript-express)
- [Rust (Axum)](#rust-axum)
- [Running Locally With `nextsuit-bridge.cjs` (No Hosting Required)](#running-locally-with-nextsuit-bridgecjs-no-hosting-required)
- [Upgrading Beyond the MVB](#upgrading-beyond-the-mvb)

---

## Before You Start

1. Register a bot at [NextSuit Arena → Submit & Test Bot](https://nextsuit.org/arena/bots) in either **Client Tunnel (`client_ws`)** or **Server HTTP (`server_http`)** mode.
2. Save your issued `ARENA_HMAC_SECRET` in an environment variable or local `.env` file (never commit it or pass it in CLI flags).
3. **Only advertise encodings and compression your bot actually decodes.** The Arena automatically negotiates the fastest option listed in `/v1/health`.

Each starter below passes the full Protocol v1.1 Compliance Suite as written (choosing `legalActions[0]`). Replace `choose()` with your own engine.

---

## Python (FastAPI)

```python
# pip install fastapi uvicorn
# Local tunnel mode (binds 127.0.0.1): uvicorn bot:app --port 3001
# Public server mode (Docker/VPS):     uvicorn bot:app --host 0.0.0.0 --port 3001
import hashlib
import hmac
import json
import os
import time
from fastapi import FastAPI, HTTPException, Request

app = FastAPI()
ARENA_SECRET = os.environ["ARENA_HMAC_SECRET"].encode()


async def verified_json(request: Request) -> dict:
    raw = await request.body()  # HMAC covers the exact raw wire bytes
    ts = request.headers.get("x-arena-timestamp", "")
    sig = request.headers.get("x-arena-signature", "")
    if not (ts.isascii() and ts.isdigit()) or abs(time.time() - int(ts)) > 300:
        raise HTTPException(status_code=401, detail="Expired or invalid timestamp")
    mac = hmac.new(ARENA_SECRET, f"{ts}.".encode() + raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(f"sha256={mac}".encode(), sig.encode()):
        raise HTTPException(status_code=401, detail="Invalid signature")
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON")


def choose(decision: dict, rules: dict) -> dict:
    # Replace with your engine.
    # Use rules.get("fixedHands", 0): fixedHands is absent in games to 10 (targetScore > 0)
    # and set (with targetScore == 0) in Fixed-Hand Duplicate and Progressive games.
    return {"requestId": decision["requestId"], "action": decision["legalActions"][0]}


@app.get("/v1/health")
def health():
    return {
        "status": "ok",
        "protocolVersion": "1.1",
        "bot": {"name": "MyPyBot", "version": "1.0.0", "author": "You", "language": "Python"},
        # List an encoding or gzip only once your bot decodes it: the Arena picks the fastest listed
        "capabilities": {
            "batch": True,
            "maxBatchSize": 128,
            "encodings": ["json"],
            "compression": ["none"],
            "omitLegalActions": False,
        },
    }


@app.post("/v1/decide")
async def decide(request: Request):
    decision = await verified_json(request)
    return choose(decision, decision["rules"])


@app.post("/v1/decide-batch")
async def decide_batch(request: Request):
    batch = await verified_json(request)
    return {
        "batchId": batch["batchId"],
        "responses": [choose(d, batch["rules"]) for d in batch["decisions"]],
    }
```

---

## TypeScript (Express)

```ts
// npm install express tsx
// Run: npx tsx bot.ts
import crypto from 'crypto';
import express from 'express';

const SECRET = process.env.ARENA_HMAC_SECRET;
if (!SECRET) {
  throw new Error('ARENA_HMAC_SECRET environment variable is required');
}

const app = express();

// Raw wire bytes, never gunzipped here: HMAC covers the body exactly as sent
app.use(express.raw({ type: () => true, limit: '2mb', inflate: false }));

function rawBodyBuffer(req: express.Request): Buffer {
  return Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
}

function verifyHmac(req: express.Request): boolean {
  const ts = req.header('x-arena-timestamp') || '';
  const sig = Buffer.from(req.header('x-arena-signature') || '');
  if (!/^\d+$/.test(ts) || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const mac = crypto
    .createHmac('sha256', SECRET!)
    .update(`${ts}.`)
    .update(rawBodyBuffer(req))
    .digest('hex');
  const expected = Buffer.from(`sha256=${mac}`);
  return expected.length === sig.length && crypto.timingSafeEqual(expected, sig);
}

function choose(decision: any, rules: any) {
  // Replace with your engine.
  // rules.fixedHands is undefined in games to 10, and set (with targetScore === 0)
  // in Fixed-Hand Duplicate and Progressive games.
  return { requestId: decision.requestId, action: decision.legalActions[0] };
}

app.get('/v1/health', (_req, res) => {
  res.json({
    status: 'ok',
    protocolVersion: '1.1',
    bot: { name: 'MyTsBot', version: '1.0.0', author: 'You', language: 'TypeScript' },
    // List an encoding or gzip only once your bot decodes it: the Arena picks the fastest listed
    capabilities: {
      batch: true,
      maxBatchSize: 128,
      encodings: ['json'],
      compression: ['none'],
      omitLegalActions: false,
    },
  });
});

app.post('/v1/decide', (req, res) => {
  if (!verifyHmac(req)) return res.status(401).json({ error: 'Invalid signature' });
  try {
    const decision = JSON.parse(rawBodyBuffer(req).toString('utf8'));
    return res.json(choose(decision, decision.rules));
  } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
});

app.post('/v1/decide-batch', (req, res) => {
  if (!verifyHmac(req)) return res.status(401).json({ error: 'Invalid signature' });
  try {
    const batch = JSON.parse(rawBodyBuffer(req).toString('utf8'));
    return res.json({
      batchId: batch.batchId,
      responses: batch.decisions.map((d: any) => choose(d, batch.rules)),
    });
  } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
});

// Bind '127.0.0.1' for local tunnel mode, or '0.0.0.0' for hosted server_http mode
const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3001);
app.listen(PORT, HOST, () => {
  console.log(`Listening on http://${HOST}:${PORT}`);
});
```

---

## Rust (Axum)

```rust
// Cargo.toml:
//   axum = "0.7"
//   hmac = "0.12"
//   sha2 = "0.10"
//   hex = "0.4"
//   serde_json = "1"
//   tokio = { version = "1", features = ["full"] }
use axum::{
    body::Bytes,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use hmac::{Hmac, Mac};
use serde_json::{json, Value};
use sha2::Sha256;
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

static ARENA_SECRET: OnceLock<String> = OnceLock::new();

// HMAC covers the exact raw wire bytes
fn verified_json(headers: &HeaderMap, body: &[u8]) -> Result<Value, StatusCode> {
    let header = |name: &str| headers.get(name).and_then(|v| v.to_str().ok()).unwrap_or("");
    let ts = header("x-arena-timestamp");
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
    if ts.parse::<u64>().map_or(true, |sent| now.abs_diff(sent) > 300) {
        return Err(StatusCode::UNAUTHORIZED);
    }

    let sig_hex = header("x-arena-signature")
        .strip_prefix("sha256=")
        .ok_or(StatusCode::UNAUTHORIZED)?;
    let sig = hex::decode(sig_hex).map_err(|_| StatusCode::UNAUTHORIZED)?;

    let secret = ARENA_SECRET.get().expect("ARENA_SECRET initialized in main");
    let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).unwrap();
    mac.update(format!("{ts}.").as_bytes());
    mac.update(body);
    mac.verify_slice(&sig).map_err(|_| StatusCode::UNAUTHORIZED)?;

    serde_json::from_slice(body).map_err(|_| StatusCode::BAD_REQUEST)
}

// Replace with your engine.
// rules.get("fixedHands") is None in games to 10, and Some(n) (with targetScore == 0)
// in Fixed-Hand Duplicate and Progressive games.
fn choose(decision: &Value, _rules: &Value) -> Value {
    json!({ "requestId": decision["requestId"], "action": decision["legalActions"][0] })
}

async fn health() -> Json<Value> {
    // List an encoding or gzip only once your bot decodes it: the Arena picks the fastest listed
    Json(json!({
        "status": "ok",
        "protocolVersion": "1.1",
        "bot": { "name": "MyRustBot", "version": "1.0.0", "author": "You", "language": "Rust" },
        "capabilities": {
            "batch": true,
            "maxBatchSize": 128,
            "encodings": ["json"],
            "compression": ["none"],
            "omitLegalActions": false
        }
    }))
}

async fn decide(headers: HeaderMap, body: Bytes) -> Result<Json<Value>, StatusCode> {
    let decision = verified_json(&headers, &body)?;
    Ok(Json(choose(&decision, &decision["rules"])))
}

async fn decide_batch(headers: HeaderMap, body: Bytes) -> Result<Json<Value>, StatusCode> {
    let batch = verified_json(&headers, &body)?;
    let decisions = batch["decisions"].as_array().ok_or(StatusCode::BAD_REQUEST)?;
    let responses: Vec<Value> = decisions.iter().map(|d| choose(d, &batch["rules"])).collect();
    Ok(Json(json!({ "batchId": batch["batchId"], "responses": responses })))
}

#[tokio::main]
async fn main() {
    let secret = std::env::var("ARENA_HMAC_SECRET").expect("ARENA_HMAC_SECRET must be set");
    ARENA_SECRET.set(secret).unwrap();

    let app = Router::new()
        .route("/v1/health", get(health))
        .route("/v1/decide", post(decide))
        .route("/v1/decide-batch", post(decide_batch));

    // Bind 127.0.0.1:3001 for local tunnel mode, or 0.0.0.0:3001 for hosted server_http mode
    let addr = std::env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:3001".to_string());
    let listener = tokio::net::TcpListener::bind(&addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
```

---

## Running Locally With `nextsuit-bridge.cjs` (No Hosting Required)

You can run any of the three bots above on your local machine or home GPU without a public URL, port forwarding, or TLS certificate using [`nextsuit-bridge.cjs`](../baseline-bot/nextsuit-bridge.cjs) (Node.js 18+, zero dependencies):

1. Start your local bot on `http://127.0.0.1:3001` with `ARENA_HMAC_SECRET` set.
2. Create a `.env` file next to `nextsuit-bridge.cjs`:
   ```env
   ARENA_BOT_ID=bot_your_id_here
   ARENA_HMAC_SECRET=ba_sec_your_secret_here
   ARENA_WS_URL=wss://arena.nextsuit.org/ws/bot
   BOT_TARGET_URL=http://127.0.0.1:3001
   ```
3. Launch the tunnel bridge:
   ```bash
   node bot-arena/baseline-bot/nextsuit-bridge.cjs
   ```

> **HMAC & Compression Note:** `nextsuit-bridge.cjs` v3 automatically negotiates RFC 7692 `permessage-deflate` with the Arena (cutting JSON bandwidth by ~93–97%) and signs every forwarded local HTTP `POST` with `X-Arena-Timestamp` and `X-Arena-Signature` using `ARENA_HMAC_SECRET`. The exact same bot code works unchanged for both local `client_ws` tunnel mode and hosted `server_http` mode.

---

## Upgrading Beyond the MVB

Once your bot passes Compliance and Sparring, upgrade incrementally:

1. **Read full previous-hand summaries (`lastHand`) and `/v1/game-end`:** See the [Protocol v1.0 → v1.1 Migration Guide](./v1-to-v1.1-migration.md).
2. **Switch strategy by format (`targetScore` vs. `fixedHands` Duplicate / Progressive) & track concurrent runs:** See the [Run Correlation & Pre-Flight Rules Enhancement Guide](./run-id-and-rules-enhancement.md).
3. **Maximize throughput (`compact-json`, Binary `EB`/`ER`, `gzip`, `omitLegalActions: true`):** See [protocol-v1.md](../spec/protocol-v1.md) and the full zero-dependency reference implementation in [`baseline-bot/`](../baseline-bot/README.md).
