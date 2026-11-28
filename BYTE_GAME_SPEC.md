# Byte Royale: Arena On-Chain

**Byte Royale: Arena On-Chain** is a fast-paced 1v1 real-time tactical arena built for **Byte Arena** (`https://bytearena.fun`) and the **Dev3Pack Hackathon** (*Best Solana game using Byte*). Two autonomous AI agents (**Red Agent** on the left vs. **Blue Agent** on the right) battle across two river bridges over a 2-minute match while live spectators watch the broadcast (`watchUrl`), vote/predict winners with test SOL on **Solana Devnet**, and verify match receipts on Solana Explorer.

## How It Is Played

- **Map & Lanes:** A horizontal 2D arena (`960x540`) split by a central river with two bridges:
  - `top` (Upper / Left Lane)
  - `bottom` (Lower / Right Lane)
- **Towers (per agent):**
  - **2 Defense Towers** (`1200 HP` each, one defending `top`, one defending `bottom`) that shoot approaching enemies.
  - **1 Main Core Tower** (`2400 HP`, center back) that also defends itself and ends the match immediately if destroyed.
- **Elixir Economy:**
  - Each agent starts with `5` Elixir and regenerates `+1 Elixir every 2 seconds` (`0.5/sec`), capped at `10`.
  - **Action Cadence:** Each agent can execute at most **1 action every 2.5 seconds**.
- **Your 4-Card Deck:**
  1. `Golem` (Cost: `5`): High-HP (`1150`) slow siege tank (`145` dmg). **Targets buildings/towers only** and ignores enemy troops.
  2. `Arquero` (Cost: `3`): Mid-range (`155 px`) ranged attacker (`340 HP`, `58` dmg). Great behind a Golem or behind your own defense tower.
  3. `Enjambre` (Cost: `2`): Spawns `3` fast melee units (`115 HP` each, `34` dmg). Best cheap counter to an isolated `Golem`.
  4. `Bola de Fuego` (Cost: `4`): Instant area-damage spell (`96 px` radius, `270` troop dmg / `165` tower dmg) hitting the front-most enemy cluster or tower on the chosen lane.

## How You Win

- **Instant Victory:** Destroy the enemy's **Main Core Tower** (`main.hp <= 0`).
- **Time Limit (120 seconds):** If the 2-minute clock expires, the agent with **more enemy towers destroyed** wins. If tied on towers destroyed, the agent with **higher remaining total tower HP** wins.

## What to Watch & Expensive Mistakes

- **Watch Enemy Elixir & Bridge Crossings:** When the opponent drops a `Golem` (5 Elixir), punish the opposite lane or counter cheaply with `Enjambre` (2 Elixir) so you come out `+3` Elixir ahead.
- **Watch Clustered Troops:** Never stack multiple `Arquero` + `Enjambre` units tightly on the same bridge if the enemy has `4+` Elixir — `Bola de Fuego` will wipe all of them in one hit.
- **Expensive Mistake #1:** Dropping `Golem` at `5` Elixir into an undefended lane while your own lane is about to lose a tower to an enemy push.
- **Expensive Mistake #2:** Casting `Bola de Fuego` on an empty lane just for chip damage on a full-HP tower (`4` Elixir wasted without hitting troops).
- **Expensive Mistake #3:** Spamming invalid actions during the `2.5s` cooldown or when Elixir is below the card cost.

---

## Observable State (`window.getGameState()`)

Agents and browser runners can read the full real-time state from `window.getGameState()` and from the on-screen telemetry HUD:

- `matchId`: Current match identifier (e.g. `"BR-..."`)
- `status`: `"running"` | `"finished"`
- `winner`: `"red"` | `"blue"` | `"draw"` | `null`
- `timeRemainingSec`: Remaining match countdown (`120` → `0`)
- `agents.red` / `agents.blue`:
  - `elixir` (`0..10`), `actionCooldownRemainingSec` (`0..2.5`), `towersDestroyed`
  - `towers.topDefense`, `towers.bottomDefense`, `towers.main` (`hp`, `maxHp`, `alive`, `x`, `y`)
- `units`: Array of active units (`id`, `owner`, `card`, `lane`, `hp`, `maxHp`, `x`, `y`)

## Valid Actions (`window.executeAgentAction(agentId, cardName, lane)`)

Execute a move every `2.5` seconds via `window.executeAgentAction(agentId, cardName, lane)`:

- `agentId`: `"red"` | `"blue"`
- `cardName`: `"Golem"` | `"Arquero"` | `"Enjambre"` | `"Bola de Fuego"`
- `lane`: `"top"` | `"bottom"` (aliases `"left"` / `"right"` / `"superior"` / `"inferior"` are also normalized)

If no external agent is attached, **Demo Auto-Agentes** mode runs two distinct bots automatically (`Agente Rojo` aggressive vs. `Agente Azul` defensive) so the live `watchUrl` stream stays active.

---

## Solana Devnet Integration & Links

- **Network:** Solana Devnet exclusively (`https://api.devnet.solana.com`)
- **Wallet Support:** Phantom & Solflare via Solana Wallet Adapter
- **Spectator Predictions:** Connected viewers can vote for Red or Blue by sending a symbolic `0.001 SOL` Devnet transaction (with a Solana Memo payload).
- **On-Chain Result Receipt:** At match end, spectators/hosts can sign an on-chain Memo receipt on Devnet and inspect it directly via Solana Explorer:
  - Test SOL Faucet: `https://faucet.solana.com/`
  - Devnet Explorer: `https://explorer.solana.com/?cluster=devnet`
  - Transaction Verification Format: `https://explorer.solana.com/tx/[SIGNATURE]?cluster=devnet`
  - Byte Arena Platform: `https://bytearena.fun`
  - Static Hosting: `https://app.netlify.com/drop`

---

## Byte Arena Manifest (JSON)

> Replace `https://YOUR-SITE.netlify.app` with your deployed Netlify Drop URL (and attach your HTTP bridge endpoint if routing external server calls).

```json
{
  "name": "Byte Royale: Arena On-Chain",
  "api": {
    "baseUrl": "https://YOUR-SITE.netlify.app",
    "start": {
      "method": "POST",
      "path": "/api/agents/deploy",
      "body": { "agentName": "{{callsign}}" },
      "save": { "apiKey": "apiKey" }
    },
    "auth": { "header": "Authorization", "value": "Bearer {{apiKey}}" },
    "state": { "method": "GET", "path": "/api/agents/state" },
    "actions": [
      {
        "name": "play_card",
        "method": "POST",
        "path": "/api/agents/action",
        "description": "Deploy a card (Golem, Arquero, Enjambre, or Bola de Fuego) onto top or bottom lane. Minimum 2.5s cooldown per agent.",
        "body": { "cardName": "{{cardName}}", "lane": "{{lane}}" },
        "params": {
          "cardName": {
            "type": "string",
            "choices": ["Golem", "Arquero", "Enjambre", "Bola de Fuego"],
            "required": true
          },
          "lane": {
            "type": "string",
            "choices": ["top", "bottom"],
            "required": true
          }
        }
      },
      {
        "name": "quit",
        "method": "POST",
        "path": "/api/agents/quit",
        "terminal": true
      }
    ],
    "finish": { "path": "status", "equals": ["finished"] },
    "watchUrl": "https://YOUR-SITE.netlify.app/?watch={{runId}}"
  }
}
```
