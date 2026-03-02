---
name: crypto-config
description: Read and dynamically update the monitoring configuration — add/remove accounts, change keywords, adjust post style, and modify settings on the fly.
metadata: {"openclaw": {"emoji": "⚙️", "os": ["darwin", "linux", "win32"]}}
user-invocable: true
---

# Crypto Monitor Configuration Manager

The agent's behavior is controlled by `config.json` in the workspace root. You can read and modify this file to change monitoring settings without restarting anything.

## Config File Location
```bash
cat "{baseDir}/../../config.json"
```

## Config Structure

```json
{
  "monitoredAccounts": {
    "twitter": ["handle1", "handle2"],
    "farcaster": [
      { "fid": 3, "username": "dwr.eth" }
    ]
  },
  "keywords": ["crypto", "AI", "DeFi", ...],
  "postStyle": "Description of the desired tone and style...",
  "postFrequencyHours": 2,
  "maxTweetsPerAccount": 10,
  "maxCastsPerAccount": 10,
  "maxNewsItems": 15
}
```

## Fields

### `monitoredAccounts.twitter` (string[])
Twitter/X handles to monitor (without the @ symbol).
- Add: append to the array
- Remove: delete from the array
- Example: `["VitalikButerin", "jessepollak", "aaborEnBlk"]`

### `monitoredAccounts.farcaster` (object[])
Farcaster accounts to monitor. Each needs a `fid` (Farcaster ID number) and `username`.
- Add: append `{ "fid": <number>, "username": "<name>" }` to the array
- Common FIDs: dwr.eth=3, v=2, jessepollak=99
- To find a FID: use Neynar API or check the user's Warpcast profile

### `keywords` (string[])
Search terms used to discover relevant posts across platforms.
- Be specific enough to avoid noise but broad enough to catch relevant content
- Examples: "ethereum", "AI agents", "DeFi", "solana", "base", "layer 2"

### `postStyle` (string)
A natural language prompt describing how the agent should write posts. This is injected into the post composition step.
- Change the tone: "professional", "casual CT degen", "news anchor", "thought leader"
- Change the focus: "focus on technical analysis", "focus on fundamentals"
- Change the format: "use bullet points", "ask questions", "make predictions"
- The agent reads this before every post — changes take effect immediately

### `postFrequencyHours` (number)
How often the cron job runs (reference only — actual cron schedule is set separately via `openclaw cron`).

### `maxTweetsPerAccount` / `maxCastsPerAccount` / `maxNewsItems` (number)
Controls how much data each fetch script pulls. Higher = more data but slower/more API calls.

## How to Update

Use the built-in OpenClaw `read` and `write` file tools to modify `config.json`.

### Example: User says "Add @elonmusk to monitored accounts"
1. Read config.json
2. Add "elonmusk" to `monitoredAccounts.twitter`
3. Write updated config.json
4. Confirm the change

### Example: User says "Make the posts more professional"
1. Read config.json
2. Update `postStyle` with a professional tone directive
3. Write updated config.json
4. Confirm the change

### Example: User says "Stop monitoring DeFi keywords"
1. Read config.json
2. Remove DeFi-related keywords from the `keywords` array
3. Write updated config.json
4. Confirm the change

## Important
- Always preserve valid JSON formatting when editing
- Don't remove required fields — only modify their values
- When adding Farcaster accounts, the user must provide the FID (or you should look it up)
- Changes take effect on the next monitoring run (no restart needed)
