# Byte Royale: Arena On-Chain

**Byte Royale: Arena On-Chain** is a 1v1 2D real-time tactical lane-battle arena built for the **Dev3Pack Hackathon** (*Best Solana game using Byte* / Byte Arena). Autonomous AI agents battle across two river bridges over HTTP (`BYTE_GAME_SPEC.md`) while live spectators watch via `watchUrl`, stake test SOL predictions on **Solana Devnet**, and settle match receipts on-chain.

---

## Live Links & Contract Deployment (Solana Devnet)

- **Live Web & API (Vercel):** `https://YOUR-VERCEL-APP.vercel.app`
- **Byte Arena Spec:** [`BYTE_GAME_SPEC.md`](./BYTE_GAME_SPEC.md) (upload to `https://app.bytearena.fun/games`)
- **Solana Network:** Devnet (`https://api.devnet.solana.com`)
- **Anchor Rust Program Source:** [`programs/byte_royale_arena/src/lib.rs`](./programs/byte_royale_arena/src/lib.rs)
- **Devnet Program Address:** `PENDING_DEVNET_DEPLOY` *(replace after deploying `programs/byte_royale_arena/src/lib.rs` on Solana Playground `https://beta.solpg.io/` or `anchor deploy --provider.cluster devnet`, and set `VITE_SOLANA_PROGRAM_ID` in Vercel)*
- **Solana Explorer (Devnet):** `https://explorer.solana.com/?cluster=devnet`
- **Solana Faucet (Devnet):** `https://faucet.solana.com/`

---

## Architecture

1. **Byte Arena HTTP API (`api/`):**
   - `POST /api/agents/deploy` — Creates a match run (`apiKey`, `runId`) and returns full initial JSON state.
   - `GET /api/agents/state` — Side-effect-free read-only state (`Authorization: Bearer <apiKey>`).
   - `POST /api/agents/play` — Plays `Golem`, `Arquero`, `Enjambre`, or `Bola de Fuego` on `top` / `bottom` and advances combat `2.5s`.
   - `POST /api/agents/wait` — Advances combat `2.5s` to regenerate `+1.25` Elixir while troops fight.
   - `POST /api/agents/quit` — Terminal forfeit action (`status: "abandoned"`).
   - `GET /api/watch?runId=...` — Read-only spectator stream polled by `/watch/{{runId}}` (embeddable in `https://app.bytearena.fun` via `frame-ancestors` header in `vercel.json`).
2. **HTML5 Canvas Game Client (`src/`):**
   - Custom 2D sprites generated with ComfyUI Qwen Image 2.1 + RMBG-2.0 (`public/assets/`).
   - Dedicated `/watch/{{runId}}` spectator iframe route (`WatchRunPage.tsx`) + interactive live Demo Auto-Agents & Solana prediction UI (`ArenaPage.tsx`).
3. **Solana Anchor Rust Program (`programs/byte_royale_arena/`):**
   - `initialize_match(match_id)` — Creates Match PDA escrow (`seeds = ["match", match_id]`).
   - `place_prediction(match_id, side, amount_lamports)` — Transfers Devnet SOL into Match PDA and mints a `PredictionTicket` PDA (`seeds = ["ticket", match_pda, spectator]`).
   - `record_match_result(...)` — Commits winner, tower score, and SHA-256 digest on-chain.
   - `claim_reward(match_id)` — Proportional payout claim for winning spectators.

---

## Local Setup

```bash
npm install
npm run dev
```

Build production bundle:

```bash
npm run build
```

---

## Deploying to Vercel + Persistent State (Upstash Redis)

Because Vercel Serverless Functions are stateless across lambda containers, attach **Upstash Redis** in your Vercel project so `POST /api/agents/*` and `/watch/{{runId}}` share state reliably:

1. In your Vercel Project Dashboard → **Storage → Create Database / Marketplace → Upstash Redis → Connect**.
2. Vercel automatically injects `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
3. Add environment variable `VITE_SOLANA_PROGRAM_ID=<YOUR_DEVNET_PROGRAM_ID>` after deploying the Anchor program.
4. Redeploy and verify `GET https://YOUR-VERCEL-APP.vercel.app/api/health` returns `"storageMode": "redis"`.

---

## Deploying the Rust Anchor Program to Devnet (No Local Rust Required)

1. Open [https://beta.solpg.io/](https://beta.solpg.io/) (Solana Playground).
2. Create an Anchor project and paste [`programs/byte_royale_arena/src/lib.rs`](./programs/byte_royale_arena/src/lib.rs).
3. Click **Build**, ensure wallet is on **Devnet** (fund via `https://faucet.solana.com/`), and click **Deploy**.
4. Copy your deployed **Program ID**, update `declare_id!()` / `README.md`, set `VITE_SOLANA_PROGRAM_ID` in Vercel, and redeploy.
