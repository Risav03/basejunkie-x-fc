---
name: crypto-monitor
description: Fetch and analyze crypto/AI social media posts from Twitter, Farcaster, and CoinGecko news. Run the fetch scripts and return structured data for analysis.
metadata: {"openclaw": {"requires": {"env": ["TWITTER_BEARER_TOKEN", "NEYNAR_API_KEY"]}, "emoji": "📡", "os": ["darwin", "linux", "win32"]}}
user-invocable: true
---

# Crypto & AI Social Monitor

You have access to scripts that fetch social media data from multiple sources. Use these to gather intelligence on trending crypto and AI topics.

## Available Scripts

All scripts are located at `{baseDir}/../../scripts/` and output JSON to stdout.

### 1. Fetch Tweets (`fetch-tweets.mjs`)
Fetches recent tweets from monitored Twitter accounts and performs keyword searches.
```bash
cd "{baseDir}/../.." && node scripts/fetch-tweets.mjs
```
- Reads `config.json` for monitored accounts and keywords
- Returns: `{ accountTweets: [...], searchTweets: [...], fetchedAt: "..." }`

### 2. Fetch Farcaster Casts (`fetch-farcaster.mjs`)
Fetches recent casts from monitored Farcaster accounts and keyword searches.
```bash
cd "{baseDir}/../.." && node scripts/fetch-farcaster.mjs
```
- Reads `config.json` for monitored Farcaster FIDs and keywords
- Returns: `{ accountCasts: [...], searchCasts: [...], fetchedAt: "..." }`

### 3. Fetch CoinGecko Data (`fetch-coingecko.mjs`)
Fetches trending coins, crypto news, and global market data.
```bash
cd "{baseDir}/../.." && node scripts/fetch-coingecko.mjs
```
- No API key required (free tier)
- Returns: `{ trending: [...], news: [...], globalData: {...}, fetchedAt: "..." }`

## Workflow

When asked to monitor or when triggered by cron:

1. **Run all three fetch scripts** to gather fresh data
2. **Parse the JSON output** from each script
3. **Cross-reference** findings across sources to identify the most significant/trending topics
4. **Prioritize** posts with high engagement (likes, retweets, recasts) and breaking developments
5. **Synthesize** the data into key insights — look for:
   - Major protocol launches or updates
   - Significant price movements or market shifts
   - New AI/crypto integration announcements
   - Regulatory developments
   - Trending narratives across both Twitter and Farcaster
6. **Return a structured summary** of findings for post generation

## Important Notes

- Always check for errors in the script output (look for `"error"` fields)
- If a script fails, continue with the others — partial data is better than none
- Focus on *novel* information, not repetitive/old news
- Pay attention to engagement metrics to gauge significance
- The config.json file controls which accounts and keywords are monitored — read it first to understand the current scope
