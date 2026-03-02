#!/usr/bin/env node
/**
 * test-pipeline.mjs
 * Runs the full BaseJunkie pipeline: fetch tweets (live) → fetch CoinGecko (live)
 * → skip Farcaster (no key) → analyze → pick best topic → download source image.
 *
 * No Twitter posting keys or Neynar keys required.
 * Only needs: TWITTER_BEARER_TOKEN (for live tweets)
 *
 * Usage: node scripts/test-pipeline.mjs
 */

import { execSync } from "child_process";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, "..");
const outputDir = join(rootDir, "output");

function log(icon, msg) {
  console.log(`\n${icon}  ${msg}`);
  console.log("─".repeat(60));
}

function runScript(script, args = []) {
  const cmd = `node "${join(__dirname, script)}" ${args.join(" ")}`;
  try {
    const output = execSync(cmd, { encoding: "utf-8", cwd: rootDir, timeout: 60000 });
    return JSON.parse(output);
  } catch (err) {
    const stderr = err.stderr?.toString() || "";
    const stdout = err.stdout?.toString() || "";
    console.error(`  ❌ Error running ${script}:`);
    if (stderr) console.error(`  ${stderr.substring(0, 500)}`);
    try {
      return JSON.parse(stdout || stderr);
    } catch {
      return { error: stderr || err.message };
    }
  }
}

function formatNum(n) {
  if (n == null) return "N/A";
  if (n >= 1e12) return `$${(n / 1e12).toFixed(1)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  return `$${n}`;
}

async function main() {
  console.log("\n" + "═".repeat(60));
  console.log("  ⚡ BaseJunkie — Test Pipeline (Live Tweets + CoinGecko)");
  console.log("═".repeat(60));

  if (!existsSync(outputDir)) mkdirSync(outputDir, { recursive: true });

  // Step 1: Fetch tweets (live — needs TWITTER_BEARER_TOKEN)
  log("🐦", "Step 1/4 — Fetching tweets (live)...");
  const tweets = runScript("fetch-tweets.mjs");
  if (tweets.error) {
    console.error(`  ❌ ${tweets.error}`);
    console.error("  Make sure TWITTER_BEARER_TOKEN is set in .env");
    process.exit(1);
  }
  const totalTweets = (tweets.accountTweets || []).reduce((sum, a) => sum + (a.tweets?.length || 0), 0);
  const tweetsWithImages = (tweets.accountTweets || []).reduce((sum, a) =>
    sum + (a.tweets || []).filter((t) => t.images?.length > 0).length, 0);
  const searchWithImages = (tweets.searchTweets || []).filter((t) => t.images?.length > 0).length;

  console.log(`  ✅ Fetched ${tweets.accountTweets?.length || 0} accounts (${totalTweets} tweets, ${tweetsWithImages} with images)`);
  console.log(`  ✅ Fetched ${tweets.searchTweets?.length || 0} keyword search results (${searchWithImages} with images)`);
  writeFileSync(join(outputDir, "tweets.json"), JSON.stringify(tweets, null, 2));

  // Step 2: Fetch Farcaster (will gracefully skip — no NEYNAR_API_KEY)
  log("🟣", "Step 2/4 — Fetching Farcaster casts...");
  const farcaster = runScript("fetch-farcaster.mjs");
  if (farcaster._skipped) {
    console.log(`  ⏭️  Skipped: ${farcaster._reason}`);
  } else if (farcaster.error) {
    console.log(`  ⚠️  Error: ${farcaster.error} (continuing without FC data)`);
  } else {
    console.log(`  ✅ Fetched ${farcaster.accountCasts?.length || 0} accounts, ${farcaster.searchCasts?.length || 0} search results`);
  }
  writeFileSync(join(outputDir, "farcaster.json"), JSON.stringify(farcaster, null, 2));

  // Step 3: Fetch CoinGecko (live — free, no key needed)
  log("📊", "Step 3/4 — Fetching CoinGecko data (live)...");
  const coingecko = runScript("fetch-coingecko.mjs");
  if (coingecko.error) {
    console.log(`  ⚠️  Error: ${coingecko.error} (continuing)`);
  } else {
    console.log(`  ✅ Trending: ${coingecko.trending?.length || 0} coins`);
    console.log(`  ✅ News: ${coingecko.news?.length || 0} articles`);
    if (coingecko.globalData && !coingecko.globalData.error) {
      const g = coingecko.globalData;
      console.log(`  📈 Market: MCap ${formatNum(g.totalMarketCap)} | BTC ${g.btcDominance?.toFixed(1)}%`);
    }
  }
  writeFileSync(join(outputDir, "coingecko.json"), JSON.stringify(coingecko, null, 2));

  // Step 4: Analyze + pick best topic + download image
  log("🧠", "Step 4/4 — Analyzing data + picking best topic...");
  const mergedData = { tweets, farcaster, coingecko };
  const mergedPath = join(outputDir, "merged-data.json");
  writeFileSync(mergedPath, JSON.stringify(mergedData, null, 2));

  const result = runScript("generate-summary.mjs", ["--data", mergedPath]);

  if (result.error) {
    console.error(`  ❌ Analysis failed: ${result.error}`);
    process.exit(1);
  }

  // Print results
  console.log(`  ✅ Analysis complete`);
  console.log(`\n  📊 Data overview:`);
  console.log(`     Tweets analyzed: ${result.summary?.tweetCount || 0}`);
  console.log(`     Casts analyzed:  ${result.summary?.castCount || 0}`);
  console.log(`     Narratives:      ${(result.summary?.narratives || []).join(", ")}`);
  if (result.summary?.trendingCoins?.length) {
    console.log(`     Trending:        ${result.summary.trendingCoins.slice(0, 5).join("  ")}`);
  }

  log("🎯", "Top Pick (best content to post about)");
  if (result.topPick) {
    const tp = result.topPick;
    console.log(`  Type:       ${tp.type}`);
    console.log(`  Source:     ${tp.source}`);
    console.log(`  Engagement: ${tp.engagement}`);
    console.log(`  Has Image:  ${tp.hasImage ? "✅ Yes" : "❌ No"}`);
    if (tp.sourceUrl) console.log(`  URL:        ${tp.sourceUrl}`);
    console.log(`  Text:\n    "${tp.text?.substring(0, 200)}${tp.text?.length > 200 ? "..." : ""}"`);
  } else {
    console.log("  ⚠️  No content found to pick from");
  }

  if (result.image) {
    log("🖼️ ", "Downloaded Image");
    console.log(`  Path:     ${result.image.path}`);
    console.log(`  Size:     ${(result.image.size / 1024).toFixed(1)} KB`);
    console.log(`  Type:     ${result.image.contentType}`);
    console.log(`  Original: ${result.image.originalUrl}`);
  } else if (result.imageError) {
    console.log(`\n  ⚠️ Image download failed: ${result.imageError}`);
  } else {
    console.log("\n  ℹ️  No image found in the top content");
  }

  log("📝", "Top 5 Tweet Candidates");
  for (const t of result.allTopTweets || []) {
    const imgTag = t.hasImage ? " 📷" : "";
    console.log(`  ${t.source} [eng:${t.engagement}]${imgTag}`);
    console.log(`    "${t.text}"`);
  }

  if (result.topNews?.length) {
    log("📰", "Top News");
    for (const n of result.topNews) {
      const imgTag = n.thumbnail ? " 📷" : "";
      console.log(`  ${n.title}${imgTag}`);
      if (n.url) console.log(`    ${n.url}`);
    }
  }

  console.log("\n" + "═".repeat(60));
  console.log("  ✅ Pipeline test complete!");
  console.log(`  📁 All outputs saved to: ${outputDir}`);
  console.log("═".repeat(60) + "\n");
}

main().catch((err) => {
  console.error(`\n❌ Pipeline failed: ${err.message}`);
  console.error(err.stack);
  process.exit(1);
});
