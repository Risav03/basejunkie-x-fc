#!/usr/bin/env node
/**
 * fetch-farcaster.mjs
 * Fetches recent casts from monitored Farcaster accounts and keyword searches
 * using the Neynar API v2.
 * Reads config.json for accounts and keywords.
 * Outputs JSON to stdout for the OpenClaw agent to consume.
 *
 * Usage: node scripts/fetch-farcaster.mjs
 * Env:   NEYNAR_API_KEY
 */

import axios from "axios";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import "dotenv/config";

const __dirname = dirname(fileURLToPath(import.meta.url));
const configPath = join(__dirname, "..", "config.json");

const NEYNAR_BASE = "https://api.neynar.com/v2/farcaster";
const MOCK_MODE = process.argv.includes("--mock");

// --- Mock data for testing without API credentials ---
function generateMockData(config) {
  const accounts = config.monitoredAccounts?.farcaster || [];
  const now = new Date();

  const mockCasts = [
    { text: "The future of social is onchain. Farcaster just hit 500k daily active users. We're still early.", likes: 320, recasts: 85, replies: 42 },
    { text: "Just deployed an AI agent that monitors governance proposals across 12 DAOs and summarizes key votes. Onchain democracy needs better tooling.", likes: 540, recasts: 120, replies: 78 },
    { text: "Base ecosystem update: 200+ new contracts deployed this week. DeFi TVL up 15%. The builder energy is palpable.", likes: 890, recasts: 210, replies: 95 },
    { text: "Frames are the sleeper hit of 2026. Interactive onchain apps embedded in your social feed. This changes distribution forever.", likes: 1200, recasts: 340, replies: 156 },
    { text: "Ethereum's blob space is 90% utilized. L2s are scaling exactly as planned. The modular thesis is winning.", likes: 670, recasts: 180, replies: 88 },
    { text: "Built a Farcaster channel that auto-curates the best AI x Crypto content using embeddings. Quality > noise.", likes: 430, recasts: 95, replies: 52 },
  ];

  const accountCasts = accounts.map((account, i) => ({
    username: account.username,
    fid: account.fid,
    casts: mockCasts.slice(i * 2, i * 2 + 2).map((c, j) => ({
      hash: `0xmock${account.fid}${j}${Date.now().toString(16)}`,
      text: c.text,
      timestamp: new Date(now - (j + 1) * 3600000).toISOString(),
      reactions: { likes: c.likes, recasts: c.recasts },
      replies: c.replies,
    })),
  }));

  const searchCasts = mockCasts.slice(2, 6).map((c, i) => ({
    hash: `0xmocksearch${i}${Date.now().toString(16)}`,
    text: c.text,
    author: ["alice.eth", "bob.base", "charlie.fc", "defi-dan"][i],
    authorFid: 1000 + i,
    timestamp: new Date(now - (i + 1) * 2400000).toISOString(),
    reactions: { likes: c.likes, recasts: c.recasts },
  }));

  return {
    accountCasts,
    searchCasts,
    fetchedAt: now.toISOString(),
    _mock: true,
  };
}

async function main() {
  const config = JSON.parse(readFileSync(configPath, "utf-8"));

  // --- Mock mode: return realistic fake data ---
  if (MOCK_MODE) {
    const mockResults = generateMockData(config);
    console.log(JSON.stringify(mockResults, null, 2));
    return;
  }

  const apiKey = process.env.NEYNAR_API_KEY;

  if (!apiKey) {
    // Graceful skip — output empty result with warning so pipeline continues
    console.log(JSON.stringify({
      accountCasts: [],
      searchCasts: [],
      fetchedAt: new Date().toISOString(),
      _skipped: true,
      _reason: "NEYNAR_API_KEY not set — Farcaster fetch skipped",
    }, null, 2));
    return;
  }

  const headers = { accept: "application/json", api_key: apiKey };
  const results = { accountCasts: [], searchCasts: [], fetchedAt: new Date().toISOString() };

  // 1. Fetch casts from monitored Farcaster accounts
  const accounts = config.monitoredAccounts?.farcaster || [];
  const maxPerAccount = config.maxCastsPerAccount || 10;

  for (const account of accounts) {
    const fid = account.fid;
    const username = account.username || `fid:${fid}`;
    try {
      const resp = await axios.get(`${NEYNAR_BASE}/feed/user/${fid}/casts`, {
        headers,
        params: { limit: maxPerAccount, include_replies: false },
      });

      const casts = (resp.data?.casts || []).map((cast) => ({
        hash: cast.hash,
        text: cast.text,
        timestamp: cast.timestamp,
        reactions: {
          likes: cast.reactions?.likes_count || 0,
          recasts: cast.reactions?.recasts_count || 0,
        },
        replies: cast.replies?.count || 0,
      }));

      results.accountCasts.push({ username, fid, casts });
    } catch (err) {
      results.accountCasts.push({
        username,
        fid,
        error: err.response?.data?.message || err.message,
      });
    }
  }

  // 2. Search casts by keywords
  const keywords = config.keywords || [];
  const seenHashes = new Set();

  // Search a subset of keywords to avoid rate limiting (pick top 5 most specific)
  const searchKeywords = keywords.slice(0, 8);

  for (const keyword of searchKeywords) {
    try {
      const resp = await axios.get(`${NEYNAR_BASE}/cast/search`, {
        headers,
        params: { q: keyword, limit: 5 },
      });

      for (const cast of resp.data?.result?.casts || []) {
        if (seenHashes.has(cast.hash)) continue;
        seenHashes.add(cast.hash);

        results.searchCasts.push({
          hash: cast.hash,
          text: cast.text,
          author: cast.author?.username || "unknown",
          authorFid: cast.author?.fid,
          timestamp: cast.timestamp,
          reactions: {
            likes: cast.reactions?.likes_count || 0,
            recasts: cast.reactions?.recasts_count || 0,
          },
        });
      }
    } catch (err) {
      results.searchCasts.push({
        keyword,
        error: err.response?.data?.message || err.message,
      });
    }
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exit(1);
});
