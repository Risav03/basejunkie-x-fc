#!/usr/bin/env node
/**
 * fetch-coingecko.mjs
 * Fetches trending coins and crypto news from CoinGecko's free API.
 * Outputs JSON to stdout for the OpenClaw agent to consume.
 *
 * Usage: node scripts/fetch-coingecko.mjs
 * No API key required for free tier endpoints.
 */

import axios from "axios";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import "dotenv/config";

const __dirname = dirname(fileURLToPath(import.meta.url));
const configPath = join(__dirname, "..", "config.json");

const CG_BASE = "https://api.coingecko.com/api/v3";

async function main() {
  const config = JSON.parse(readFileSync(configPath, "utf-8"));
  const maxNewsItems = config.maxNewsItems || 15;
  const results = { trending: [], news: [], globalData: null, fetchedAt: new Date().toISOString() };

  // 1. Fetch trending coins
  try {
    const resp = await axios.get(`${CG_BASE}/search/trending`, {
      headers: { accept: "application/json" },
      timeout: 15000,
    });

    results.trending = (resp.data?.coins || []).map((item) => ({
      name: item.item?.name,
      symbol: item.item?.symbol,
      marketCapRank: item.item?.market_cap_rank,
      priceChange24h: item.item?.data?.price_change_percentage_24h?.usd,
      priceBtc: item.item?.price_btc,
      score: item.item?.score,
      thumb: item.item?.thumb || null,
      large: item.item?.large || null,
    }));
  } catch (err) {
    results.trending = [{ error: err.message }];
  }

  // 2. Fetch crypto news (CoinGecko status updates / news)
  try {
    // CoinGecko /news endpoint (available on free tier with rate limits)
    const resp = await axios.get(`${CG_BASE}/news`, {
      headers: { accept: "application/json" },
      params: { per_page: maxNewsItems },
      timeout: 15000,
    });

    results.news = (resp.data?.data || resp.data || []).slice(0, maxNewsItems).map((item) => ({
      title: item.title,
      description: item.description?.substring(0, 300),
      url: item.url,
      source: item.news_site || item.author,
      publishedAt: item.updated_at || item.created_at,
      thumbnail: item.thumb_2x || item.thumb || item.image?.url || item.image?.thumb || null,
    }));
  } catch (err) {
    // Fallback: if /news fails, try status updates from a popular coin
    try {
      const fallback = await axios.get(`${CG_BASE}/coins/bitcoin`, {
        headers: { accept: "application/json" },
        params: {
          localization: false,
          tickers: false,
          market_data: true,
          community_data: false,
          developer_data: false,
        },
        timeout: 15000,
      });

      const btc = fallback.data;
      results.news = [
        {
          title: "Bitcoin Market Data",
          description: `BTC: $${btc.market_data?.current_price?.usd?.toLocaleString()} | 24h: ${btc.market_data?.price_change_percentage_24h?.toFixed(2)}% | 7d: ${btc.market_data?.price_change_percentage_7d?.toFixed(2)}% | MCap: $${(btc.market_data?.market_cap?.usd / 1e9)?.toFixed(1)}B`,
          source: "CoinGecko",
          publishedAt: new Date().toISOString(),
        },
      ];
    } catch (fallbackErr) {
      results.news = [{ error: `News: ${err.message}; Fallback: ${fallbackErr.message}` }];
    }
  }

  // 3. Fetch global crypto market data
  try {
    const resp = await axios.get(`${CG_BASE}/global`, {
      headers: { accept: "application/json" },
      timeout: 15000,
    });

    const g = resp.data?.data;
    results.globalData = {
      totalMarketCap: g?.total_market_cap?.usd,
      totalVolume24h: g?.total_volume?.usd,
      marketCapChangePercentage24h: g?.market_cap_change_percentage_24h_usd,
      btcDominance: g?.market_cap_percentage?.btc,
      ethDominance: g?.market_cap_percentage?.eth,
      activeCryptocurrencies: g?.active_cryptocurrencies,
    };
  } catch (err) {
    results.globalData = { error: err.message };
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exit(1);
});
