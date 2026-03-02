---
name: crypto-poster
description: Compose and publish posts to Twitter/X and Farcaster based on analyzed crypto/AI intelligence. Handles character limits and platform-specific formatting.
metadata: {"openclaw": {"requires": {"env": ["TWITTER_API_KEY", "TWITTER_API_SECRET", "TWITTER_ACCESS_TOKEN", "TWITTER_ACCESS_SECRET", "NEYNAR_API_KEY", "NEYNAR_SIGNER_UUID"]}, "emoji": "📢", "os": ["darwin", "linux", "win32"]}}
user-invocable: true
---

# Crypto & AI Social Poster

You have access to scripts that post content to Twitter/X and Farcaster. Use these after analyzing monitored data to publish insightful posts.

## Available Scripts

All scripts are located at `{baseDir}/../../scripts/` and output JSON to stdout.

### 1. Post Tweet (`post-tweet.mjs`)
Posts a tweet to Twitter/X (max 280 characters).
```bash
cd "{baseDir}/../.." && node scripts/post-tweet.mjs --text "Your tweet text here"
```
- Returns: `{ success: true, tweetId: "...", url: "...", postedAt: "..." }`
- **Hard limit: 280 characters** — the script will reject longer text

### 2. Post Farcaster Cast (`post-farcaster.mjs`)
Posts a cast to Farcaster (max 1024 characters). Optionally targets a channel.
```bash
cd "{baseDir}/../.." && node scripts/post-farcaster.mjs --text "Your cast text here"
cd "{baseDir}/../.." && node scripts/post-farcaster.mjs --text "Your cast text" --channel crypto
```
- Returns: `{ success: true, hash: "...", url: "...", postedAt: "..." }`
- **Hard limit: 1024 characters**

## Post Composition Guidelines

### Before Posting

1. **Read config.json** to get the current `postStyle` directive:
```bash
cd "{baseDir}/../.." && cat config.json
```
2. **Follow the postStyle instructions exactly** — the user can change the tone/style anytime by updating config.json

### Twitter/X Post Rules
- **Max 280 characters** — every character counts
- Be concise and punchy — lead with the most important insight
- Use line breaks sparingly (they count as characters)
- Don't spam hashtags — 0-1 relevant hashtag max
- Include a data point if available (price, %, TVL, etc.)
- No emojis unless the postStyle explicitly calls for them
- Make it quotable / retweetable

### Farcaster Post Rules
- **Max 1024 characters** — you have more room to breathe
- Can be more detailed and nuanced than the tweet
- Include context and your analysis
- Can mention Farcaster-native topics (channels, frames, etc.)
- Feel free to tag relevant users with @ if discussing their projects
- Multiple paragraphs are fine

### Content Principles
- **Never shill** — focus on analysis, not promotion
- **Be accurate** — don't exaggerate numbers or make unverified claims
- **Be original** — don't just reword someone's tweet; add insight
- **Be timely** — prioritize breaking/recent developments
- **Add value** — every post should teach something or offer a unique perspective

## Workflow

When composing and posting:

1. Read `config.json` for the current `postStyle`
2. Based on the analyzed data, identify the single most interesting/impactful story
3. Compose a **Twitter version** (≤280 chars) — tight, punchy, insightful
4. Compose a **Farcaster version** (≤1024 chars) — expanded, with more context
5. Post the tweet using `post-tweet.mjs`
6. Post the cast using `post-farcaster.mjs`
7. Report back with URLs of both posts and a summary of what was posted

## Error Handling
- If Twitter posting fails, still try Farcaster (and vice versa)
- Report any errors in the output
- If both fail, report the errors so the user can troubleshoot
