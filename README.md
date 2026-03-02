# 🦞 BaseJunkie — OpenClaw Crypto/AI Monitor Agent

An OpenClaw agent that monitors Twitter/X, Farcaster, and CoinGecko for crypto and AI developments, then generates and posts insightful content to your social accounts.

## Features

- **Multi-source monitoring** — Twitter/X, Farcaster (via Neynar), and CoinGecko
- **Dynamic configuration** — change monitored accounts, keywords, and post style by simply telling the agent
- **Dual-platform posting** — posts to both Twitter (≤280 chars) and Farcaster (≤1024 chars)
- **Automated via cron** — runs every 2 hours (configurable)
- **OpenClaw native** — runs as a proper OpenClaw workspace with skills, not a standalone bot

## Prerequisites

- [Node.js](https://nodejs.org/) ≥ 22
- [OpenClaw](https://github.com/openclaw/openclaw) installed globally (`npm install -g openclaw@latest`)
- Twitter/X API v2 credentials (Developer Portal → App with Read+Write)
- Neynar API key + Signer UUID (for Farcaster posting)
- Anthropic API key (for the OpenClaw agent model)

## Setup

### 1. Clone and install dependencies

```bash
cd F:\Codes\basejunkie-x-fc
npm install
```

### 2. Configure API keys

Copy the example env file and fill in your keys:

```bash
cp .env.example .env
```

Edit `.env` with your actual credentials:

```env
ANTHROPIC_API_KEY=sk-ant-...
TWITTER_BEARER_TOKEN=AAAA...
X_USERNAME=YourTwitterHandle
TWITTER_API_KEY=...
TWITTER_API_SECRET=...
TWITTER_ACCESS_TOKEN=...
TWITTER_ACCESS_SECRET=...
NEYNAR_API_KEY=...
NEYNAR_SIGNER_UUID=...
```

### 3. Configure OpenClaw gateway

Edit (or create) `~/.openclaw/openclaw.json`:

```jsonc
{
  "agent": {
    "model": "anthropic/claude-sonnet-4-20250514"
  },
  "agents": {
    "defaults": {
      "workspace": "F:\\Codes\\basejunkie-x-fc"
    }
  },
  "skills": {
    "entries": {
      "crypto-monitor": {
        "enabled": true,
        "env": {
          "TWITTER_BEARER_TOKEN": "your_token_here",
          "NEYNAR_API_KEY": "your_key_here"
        }
      },
      "crypto-poster": {
        "enabled": true,
        "env": {
          "TWITTER_API_KEY": "...",
          "TWITTER_API_SECRET": "...",
          "TWITTER_ACCESS_TOKEN": "...",
          "TWITTER_ACCESS_SECRET": "...",
          "NEYNAR_API_KEY": "...",
          "NEYNAR_SIGNER_UUID": "..."
        }
      },
      "crypto-config": {
        "enabled": true
      }
    }
  }
}
```

> **Tip:** You can also rely on the `.env` file in the workspace instead of duplicating keys in `openclaw.json`. The scripts load `.env` via `dotenv`.

### 4. Start the OpenClaw gateway

```bash
openclaw gateway --port 18789 --verbose
```

### 5. Set up the cron job (every 2 hours)

```bash
openclaw cron add \
  --name "Crypto AI Monitor" \
  --cron "0 */2 * * *" \
  --session isolated \
  --message "Run the full crypto/AI monitoring pipeline: 1) Read config.json for current accounts, keywords, and postStyle. 2) Run fetch-tweets.mjs, fetch-farcaster.mjs, and fetch-coingecko.mjs. 3) Analyze all fetched data — identify the most interesting and trending crypto and AI developments. 4) Compose one insightful post following the postStyle. 5) Post to both Twitter and Farcaster using the posting scripts. Report what you posted with links." \
  --model "anthropic/claude-sonnet-4-20250514"
```

### 6. Verify

```bash
# Check the cron job is registered
openclaw cron list

# Manually trigger a run
openclaw cron run <jobId>

# Interactive test
openclaw agent --message "What's trending in crypto right now?"
```

## Usage

### Automated Posting

Once cron is set up, the agent runs autonomously every 2 hours. It:
1. Fetches tweets, casts, and CoinGecko data
2. Analyzes everything for the most compelling topic
3. Composes platform-optimized posts
4. Publishes to both Twitter and Farcaster

### Interactive Commands

Talk to your agent to change settings on the fly:

| Command Example | What It Does |
|----------------|--------------|
| "Add @elonmusk to monitored accounts" | Adds Twitter handle to config.json |
| "Monitor vitalik.eth on Farcaster (FID 5650)" | Adds Farcaster account |
| "Remove the keyword DeFi" | Removes from search keywords |
| "Make the posts more professional and data-heavy" | Updates postStyle |
| "What's your current config?" | Shows config.json contents |
| "Run a monitoring cycle now" | Triggers the full pipeline on demand |
| "Post about the latest Ethereum update" | Manual post on a specific topic |

## Project Structure

```
basejunkie-x-fc/
├── AGENTS.md                    # Agent identity + behavior instructions
├── SOUL.md                      # Personality definition
├── TOOLS.md                     # Tool reference for the agent
├── config.json                  # Dynamic config (accounts, keywords, style)
├── package.json                 # Node.js dependencies
├── .env.example                 # API key template
├── .env                         # Your actual API keys (gitignored)
├── .gitignore
├── scripts/
│   ├── fetch-tweets.mjs         # Twitter/X data fetcher
│   ├── fetch-farcaster.mjs      # Farcaster data fetcher (Neynar API)
│   ├── fetch-coingecko.mjs      # CoinGecko trending/news fetcher
│   ├── post-tweet.mjs           # Twitter/X poster (OAuth 1.0a)
│   └── post-farcaster.mjs       # Farcaster poster (Neynar)
└── skills/
    ├── crypto-monitor/
    │   └── SKILL.md             # Data fetching skill definition
    ├── crypto-poster/
    │   └── SKILL.md             # Post composition + publishing skill
    └── crypto-config/
        └── SKILL.md             # Configuration management skill
```

## Customizing

### Change Monitored Accounts
Edit `config.json` directly or tell the agent: "Add @handle to monitored accounts"

### Change Keywords
Edit `config.json` directly or tell the agent: "Add 'layer 2' to keywords"

### Change Post Style
Edit the `postStyle` field in `config.json` or tell the agent: "Write in a more technical, analytical style"

### Change Frequency
Edit the cron schedule: `openclaw cron edit <jobId> --cron "0 */4 * * *"` (every 4 hours)

## License

MIT
