#!/usr/bin/env node
/**
 * generate-summary.mjs
 * Analyzes fetched data from tweets, farcaster, and coingecko.
 * Picks the most compelling topic, composes a post, and downloads
 * the relevant image from the source tweet or news article.
 *
 * Usage:
 *   node scripts/generate-summary.mjs --tweets output/tweets.json --coingecko output/coingecko.json
 *   node scripts/generate-summary.mjs --data output/merged-data.json
 *
 * Output: JSON to stdout with:
 *   - summary (analysis of all data)
 *   - topPick (the selected topic with source image)
 *   - image.path (downloaded image file path, if available)
 */

import axios from "axios";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, extname } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..");
const outputDir = join(rootDir, "output");

// ───────── CLI Parsing ─────────

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--tweets" && args[i + 1]) opts.tweetsFile = args[++i];
    else if (args[i] === "--farcaster" && args[i + 1]) opts.farcasterFile = args[++i];
    else if (args[i] === "--coingecko" && args[i + 1]) opts.coingeckoFile = args[++i];
    else if (args[i] === "--data" && args[i + 1]) opts.dataFile = args[++i];
  }
  return opts;
}

// ───────── Data Loading ─────────

function loadData(opts) {
  if (opts.dataFile) {
    return JSON.parse(readFileSync(opts.dataFile, "utf-8"));
  }
  const data = {};
  if (opts.tweetsFile) data.tweets = JSON.parse(readFileSync(opts.tweetsFile, "utf-8"));
  if (opts.farcasterFile) data.farcaster = JSON.parse(readFileSync(opts.farcasterFile, "utf-8"));
  if (opts.coingeckoFile) data.coingecko = JSON.parse(readFileSync(opts.coingeckoFile, "utf-8"));
  return data;
}

// ───────── Analysis ─────────

function analyzeFetchedData(data) {
  const summary = {
    topTweets: [],
    topCasts: [],
    trendingCoins: [],
    topNews: [],
    marketOverview: null,
    narratives: [],
    generatedAt: new Date().toISOString(),
  };

  // ── Collect & rank tweets by engagement ──
  const allTweets = [];
  if (data.tweets) {
    for (const acct of data.tweets.accountTweets || []) {
      for (const t of acct.tweets || []) {
        allTweets.push({ ...t, source: `@${acct.handle}`, sourceType: "twitter-account" });
      }
    }
    for (const t of data.tweets.searchTweets || []) {
      allTweets.push({ ...t, source: `@${t.author}`, sourceType: "twitter-search" });
    }
  }

  allTweets.sort((a, b) => {
    const scoreA = (a.metrics?.like_count || 0) + (a.metrics?.retweet_count || 0) * 2;
    const scoreB = (b.metrics?.like_count || 0) + (b.metrics?.retweet_count || 0) * 2;
    return scoreB - scoreA;
  });
  summary.topTweets = allTweets.slice(0, 10);

  // ── Collect & rank Farcaster casts ──
  const allCasts = [];
  if (data.farcaster && !data.farcaster._skipped) {
    for (const acct of data.farcaster.accountCasts || []) {
      for (const c of acct.casts || []) {
        allCasts.push({ ...c, source: acct.username, sourceType: "farcaster-account" });
      }
    }
    for (const c of data.farcaster.searchCasts || []) {
      allCasts.push({ ...c, source: c.author, sourceType: "farcaster-search" });
    }
  }
  allCasts.sort((a, b) => {
    const scoreA = (a.reactions?.likes || 0) + (a.reactions?.recasts || 0) * 2;
    const scoreB = (b.reactions?.likes || 0) + (b.reactions?.recasts || 0) * 2;
    return scoreB - scoreA;
  });
  summary.topCasts = allCasts.slice(0, 5);

  // ── Trending coins ──
  if (data.coingecko?.trending) {
    summary.trendingCoins = data.coingecko.trending.slice(0, 7);
  }

  // ── Top news ──
  if (data.coingecko?.news) {
    summary.topNews = data.coingecko.news.filter((n) => !n.error).slice(0, 5);
  }

  // ── Market overview ──
  if (data.coingecko?.globalData && !data.coingecko.globalData.error) {
    summary.marketOverview = data.coingecko.globalData;
  }

  // ── Detect narratives ──
  const narrativeKeywords = {
    "AI x Crypto": ["AI", "artificial intelligence", "LLM", "agent", "machine learning", "GPT", "autonomous"],
    "L2 / Scaling": ["L2", "layer 2", "rollup", "base", "scaling", "blob", "modular"],
    "DeFi": ["DeFi", "TVL", "yield", "liquidity", "DEX", "lending", "swap"],
    "Airdrops & Tokens": ["airdrop", "token launch", "distribution", "claim"],
    "Institutional": ["ETF", "institutional", "AUM", "BlackRock", "Fidelity"],
    "Social / Farcaster": ["Farcaster", "Frames", "social", "Warpcast", "onchain social"],
    "NFTs / Culture": ["NFT", "PFP", "mint", "collection", "art"],
    "Bitcoin": ["Bitcoin", "BTC", "halving", "mining", "ordinals", "inscription"],
  };

  const allText = [...allTweets, ...allCasts].map((t) => t.text).join(" ");
  for (const [narrative, keywords] of Object.entries(narrativeKeywords)) {
    const matches = keywords.filter((kw) => allText.toLowerCase().includes(kw.toLowerCase()));
    if (matches.length >= 1) {
      summary.narratives.push({ narrative, strength: matches.length, matchedKeywords: matches });
    }
  }
  summary.narratives.sort((a, b) => b.strength - a.strength);

  return summary;
}

// ───────── Pick Best Topic + Image ─────────

/**
 * Selects the single best piece of content to base a post around.
 * Priority: tweet with image > tweet with most engagement > news with thumbnail > trending coin.
 * Returns { text, source, sourceType, sourceUrl, imageUrl, engagement }
 */
function pickTopContent(summary) {
  const candidates = [];

  // Tweets — prefer ones with images attached
  for (const t of summary.topTweets) {
    const engagement = (t.metrics?.like_count || 0) + (t.metrics?.retweet_count || 0) * 2;
    const hasImage = t.images?.length > 0;
    const imageUrl = hasImage ? t.images[0].url : null;
    const sourceUrl = t.id ? `https://x.com/i/status/${t.id}` : null;

    candidates.push({
      type: "tweet",
      text: t.text,
      source: t.source,
      sourceType: t.sourceType,
      sourceUrl,
      imageUrl,
      engagement,
      // Boost score for tweets that have images
      score: engagement * (hasImage ? 1.5 : 1),
    });
  }

  // Farcaster casts
  for (const c of summary.topCasts) {
    const engagement = (c.reactions?.likes || 0) + (c.reactions?.recasts || 0) * 2;
    candidates.push({
      type: "cast",
      text: c.text,
      source: c.source,
      sourceType: c.sourceType,
      sourceUrl: c.hash ? `https://warpcast.com/${c.source}/${c.hash.substring(0, 10)}` : null,
      imageUrl: null,
      engagement,
      score: engagement,
    });
  }

  // News articles — use thumbnail
  for (const n of summary.topNews) {
    candidates.push({
      type: "news",
      text: `${n.title}${n.description ? ` — ${n.description}` : ""}`,
      source: n.source || "CoinGecko News",
      sourceType: "news",
      sourceUrl: n.url || null,
      imageUrl: n.thumbnail || null,
      engagement: 0,
      // News with thumbnails get a baseline score
      score: n.thumbnail ? 500 : 100,
    });
  }

  // Sort by score descending
  candidates.sort((a, b) => b.score - a.score);

  return candidates[0] || null;
}

// ───────── Image Download ─────────

async function downloadImage(url, filename) {
  if (!url) return null;
  try {
    const resp = await axios.get(url, {
      responseType: "arraybuffer",
      timeout: 15000,
      headers: { "User-Agent": "BaseJunkie/1.0" },
    });

    const contentType = resp.headers["content-type"] || "";
    let ext = ".jpg";
    if (contentType.includes("png")) ext = ".png";
    else if (contentType.includes("gif")) ext = ".gif";
    else if (contentType.includes("webp")) ext = ".webp";
    else {
      // Try from URL
      const urlExt = extname(new URL(url).pathname).toLowerCase();
      if ([".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(urlExt)) ext = urlExt;
    }

    if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });

    const filePath = join(outputDir, `${filename}${ext}`);
    writeFileSync(filePath, Buffer.from(resp.data));

    return {
      path: filePath,
      size: resp.data.byteLength,
      contentType,
      originalUrl: url,
    };
  } catch (err) {
    return { error: err.message, originalUrl: url };
  }
}

// ───────── Main ─────────

async function main() {
  const opts = parseArgs();
  const data = loadData(opts);

  if (!data || (!data.tweets && !data.farcaster && !data.coingecko)) {
    console.error(JSON.stringify({
      error: "No data provided. Pass --tweets/--coingecko/--farcaster with JSON files, or --data with merged JSON.",
    }));
    process.exit(1);
  }

  // Analyze all sources
  const summary = analyzeFetchedData(data);

  // Pick the best content
  const topPick = pickTopContent(summary);

  // Download the image if available
  let image = null;
  if (topPick?.imageUrl) {
    image = await downloadImage(topPick.imageUrl, "post-image");
  }

  if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });

  const result = {
    summary: {
      tweetCount: summary.topTweets.length,
      castCount: summary.topCasts.length,
      trendingCoins: summary.trendingCoins.map((c) => `${c.symbol} ${c.priceChange24h != null ? (c.priceChange24h >= 0 ? "+" : "") + c.priceChange24h.toFixed(1) + "%" : ""}`),
      narratives: summary.narratives.slice(0, 4).map((n) => n.narrative),
      marketOverview: summary.marketOverview,
    },
    topPick: topPick
      ? {
          type: topPick.type,
          text: topPick.text,
          source: topPick.source,
          sourceUrl: topPick.sourceUrl,
          engagement: topPick.engagement,
          hasImage: !!topPick.imageUrl,
          imageUrl: topPick.imageUrl,
        }
      : null,
    image: image && !image.error ? image : null,
    imageError: image?.error || null,
    allTopTweets: summary.topTweets.slice(0, 5).map((t) => ({
      source: t.source,
      text: t.text?.substring(0, 120),
      engagement: (t.metrics?.like_count || 0) + (t.metrics?.retweet_count || 0) * 2,
      hasImage: (t.images?.length || 0) > 0,
      imageUrl: t.images?.[0]?.url || null,
    })),
    topNews: summary.topNews.slice(0, 3).map((n) => ({
      title: n.title,
      url: n.url,
      thumbnail: n.thumbnail || null,
    })),
    generatedAt: new Date().toISOString(),
  };

  // Save full analysis to a file for reference
  writeFileSync(join(outputDir, "analysis.json"), JSON.stringify({ summary, topPick, image }, null, 2));

  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message, stack: err.stack }));
  process.exit(1);
});
