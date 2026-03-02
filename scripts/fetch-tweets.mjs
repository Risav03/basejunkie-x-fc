#!/usr/bin/env node
/**
 * fetch-tweets.mjs
 * Fetches recent tweets (with media/images) from monitored accounts and keyword searches.
 * Reads config.json for accounts and keywords.
 * Outputs JSON to stdout for the agent to consume.
 *
 * Usage: node scripts/fetch-tweets.mjs
 * Env:   TWITTER_BEARER_TOKEN
 */

import { TwitterApi } from "twitter-api-v2";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import "dotenv/config";

const __dirname = dirname(fileURLToPath(import.meta.url));
const configPath = join(__dirname, "..", "config.json");

// Common tweet fields and expansions to request media
const TWEET_FIELDS = ["created_at", "public_metrics", "text", "author_id", "attachments"];
const MEDIA_FIELDS = ["url", "preview_image_url", "type", "width", "height", "alt_text"];
const EXPANSIONS_TIMELINE = ["attachments.media_keys"];
const EXPANSIONS_SEARCH = ["author_id", "attachments.media_keys"];

/** Build a media lookup map from includes.media */
function buildMediaMap(includes) {
  const map = {};
  for (const m of includes?.media || []) {
    map[m.media_key] = {
      type: m.type,
      url: m.url || m.preview_image_url || null,
      width: m.width,
      height: m.height,
      altText: m.alt_text || null,
    };
  }
  return map;
}

/** Extract image URLs from a tweet using its media keys */
function extractImages(tweet, mediaMap) {
  const keys = tweet.attachments?.media_keys || [];
  const images = [];
  for (const key of keys) {
    const m = mediaMap[key];
    if (m && (m.type === "photo" || m.type === "animated_gif") && m.url) {
      images.push(m);
    }
  }
  return images;
}

async function main() {
  const config = JSON.parse(readFileSync(configPath, "utf-8"));
  const bearerToken = process.env.TWITTER_BEARER_TOKEN;

  if (!bearerToken) {
    console.error(JSON.stringify({ error: "TWITTER_BEARER_TOKEN not set" }));
    process.exit(1);
  }

  const client = new TwitterApi(bearerToken);
  const readOnly = client.readOnly;
  const results = { accountTweets: [], searchTweets: [], fetchedAt: new Date().toISOString() };

  // 1. Fetch tweets from monitored accounts
  const accounts = config.monitoredAccounts?.twitter || [];
  const maxPerAccount = config.maxTweetsPerAccount || 10;

  for (const handle of accounts) {
    try {
      // Resolve username to user ID
      const user = await readOnly.v2.userByUsername(handle);
      if (!user?.data?.id) {
        results.accountTweets.push({ handle, error: "User not found" });
        continue;
      }

      const timeline = await readOnly.v2.userTimeline(user.data.id, {
        max_results: maxPerAccount,
        "tweet.fields": TWEET_FIELDS,
        "media.fields": MEDIA_FIELDS,
        expansions: EXPANSIONS_TIMELINE,
        exclude: ["retweets", "replies"],
      });

      const mediaMap = buildMediaMap(timeline.data?.includes);
      const tweets = [];
      for (const tweet of timeline.data?.data || []) {
        const images = extractImages(tweet, mediaMap);
        tweets.push({
          id: tweet.id,
          text: tweet.text,
          createdAt: tweet.created_at,
          metrics: tweet.public_metrics,
          images,
        });
      }

      results.accountTweets.push({ handle, tweets });
    } catch (err) {
      results.accountTweets.push({ handle, error: err.message });
    }
  }

  // 2. Search tweets by keywords
  const keywords = config.keywords || [];
  // Build a combined search query (OR-joined keywords, limit query length)
  const keywordChunks = [];
  let currentChunk = [];
  let currentLen = 0;

  for (const kw of keywords) {
    const term = `"${kw}"`;
    if (currentLen + term.length + 4 > 500) {
      // Twitter search query limit considerations
      keywordChunks.push(currentChunk);
      currentChunk = [];
      currentLen = 0;
    }
    currentChunk.push(term);
    currentLen += term.length + 4; // " OR " separator
  }
  if (currentChunk.length > 0) keywordChunks.push(currentChunk);

  for (const chunk of keywordChunks) {
    const query = chunk.join(" OR ") + " -is:retweet lang:en";
    try {
      const search = await readOnly.v2.search(query, {
        max_results: 10,
        "tweet.fields": TWEET_FIELDS,
        "media.fields": MEDIA_FIELDS,
        "user.fields": ["username", "profile_image_url"],
        expansions: EXPANSIONS_SEARCH,
      });

      const users = {};
      for (const u of search.data?.includes?.users || []) {
        users[u.id] = { username: u.username, profileImage: u.profile_image_url };
      }

      const mediaMap = buildMediaMap(search.data?.includes);

      for (const tweet of search.data?.data || []) {
        const images = extractImages(tweet, mediaMap);
        const userInfo = users[tweet.author_id];
        results.searchTweets.push({
          id: tweet.id,
          text: tweet.text,
          author: userInfo?.username || tweet.author_id,
          authorProfileImage: userInfo?.profileImage || null,
          createdAt: tweet.created_at,
          metrics: tweet.public_metrics,
          images,
        });
      }
    } catch (err) {
      results.searchTweets.push({ query: chunk.join(" OR "), error: err.message });
    }
  }

  // Deduplicate search results by tweet id
  const seen = new Set();
  results.searchTweets = results.searchTweets.filter((t) => {
    if (!t.id || seen.has(t.id)) return false;
    seen.add(t.id);
    return true;
  });

  console.log(JSON.stringify(results, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exit(1);
});
