# BaseJunkie — Tools Guide

## Script Tools (via bash)

All scripts live in the `scripts/` directory. Run them with `node` from the workspace root.

### Data Fetching

| Script | Purpose | API Key Required |
|--------|---------|------------------|
| `node scripts/fetch-tweets.mjs` | Fetch tweets from monitored accounts + keyword search | `TWITTER_BEARER_TOKEN` |
| `node scripts/fetch-farcaster.mjs` | Fetch Farcaster casts from monitored accounts + search | `NEYNAR_API_KEY` |
| `node scripts/fetch-coingecko.mjs` | Fetch trending coins, news, global market data | None (free tier) |

### Posting

| Script | Purpose | API Keys Required |
|--------|---------|-------------------|
| `node scripts/post-tweet.mjs --text "..."` | Post tweet (≤280 chars) | `TWITTER_API_KEY`, `TWITTER_API_SECRET`, `TWITTER_ACCESS_TOKEN`, `TWITTER_ACCESS_SECRET` |
| `node scripts/post-farcaster.mjs --text "..."` | Post Farcaster cast (≤1024 chars) | `NEYNAR_API_KEY`, `NEYNAR_SIGNER_UUID` |
| `node scripts/post-farcaster.mjs --text "..." --channel <id>` | Post to specific Farcaster channel | Same as above |

### Configuration

- Read config: `cat config.json`
- Modify config: Use the built-in `write` tool to update `config.json`

## Output Format

All scripts output JSON to stdout. Parse the output to extract data.
Errors are indicated by `"error"` fields in the JSON output.

## Environment

All API keys are injected via OpenClaw's skill environment system.
The `.env` file in the workspace root is loaded by `dotenv` in each script.
