#!/usr/bin/env node
/**
 * post-tweet.mjs
 * Posts a tweet to Twitter/X using OAuth 1.0a (HMAC-SHA1 signature).
 * No external OAuth library required — uses Node's built-in crypto module.
 *
 * Usage: node scripts/post-tweet.mjs "Your tweet text here"
 *    or: node scripts/post-tweet.mjs --text "Your tweet text here"
 *
 * Env: TWITTER_API_KEY, TWITTER_API_SECRET,
 *      TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET, X_USERNAME
 */

import crypto from "crypto";
import "dotenv/config";

// ── OAuth 1.0a helpers ──────────────────────────────────────────────

function percentEncode(str) {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function generateOAuthSignature(method, url, oauthParams, consumerSecret, tokenSecret) {
  const paramString = Object.keys(oauthParams)
    .sort()
    .map((k) => `${percentEncode(k)}=${percentEncode(oauthParams[k])}`)
    .join("&");

  const baseString = [method.toUpperCase(), percentEncode(url), percentEncode(paramString)].join("&");
  const signingKey = `${percentEncode(consumerSecret)}&${percentEncode(tokenSecret)}`;

  return crypto.createHmac("sha1", signingKey).update(baseString).digest("base64");
}

function generateOAuthHeader(method, url, config) {
  const oauthParams = {
    oauth_consumer_key: config.consumerKey,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: config.accessToken,
    oauth_version: "1.0",
  };

  oauthParams.oauth_signature = generateOAuthSignature(
    method,
    url,
    oauthParams,
    config.consumerSecret,
    config.accessTokenSecret
  );

  return (
    "OAuth " +
    Object.keys(oauthParams)
      .sort()
      .map((key) => `${percentEncode(key)}="${percentEncode(oauthParams[key])}"`)
      .join(", ")
  );
}

// ── CLI ─────────────────────────────────────────────────────────────

function parseArgs() {
  const args = process.argv.slice(2);

  const textIdx = args.indexOf("--text");
  if (textIdx !== -1 && args[textIdx + 1]) {
    return args[textIdx + 1];
  }

  return args.join(" ");
}

// ── Main ────────────────────────────────────────────────────────────

async function main() {
  const text = parseArgs();

  if (!text) {
    console.error(JSON.stringify({ error: "No tweet text provided. Usage: node post-tweet.mjs \"Your tweet\"" }));
    process.exit(1);
  }

  if (text.length > 280) {
    console.error(
      JSON.stringify({
        error: `Tweet exceeds 280 characters (${text.length} chars). Please shorten it.`,
      })
    );
    process.exit(1);
  }

  const consumerKey = process.env.TWITTER_CONSUMER_KEY;
  const consumerSecret = process.env.TWITTER_CONSUMER_SECRET;
  const accessToken = process.env.TWITTER_ACCESS_TOKEN;
  const accessTokenSecret = process.env.TWITTER_ACCESS_SECRET;
  const username = process.env.X_USERNAME;

  if (!consumerKey || !consumerSecret || !accessToken || !accessTokenSecret) {
    console.error(
      JSON.stringify({
        error:
          "Missing Twitter OAuth 1.0a credentials. Need: TWITTER_CONSUMER_KEY, TWITTER_CONSUMER_SECRET, TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET",
      })
    );
    process.exit(1);
  }

  const config = { consumerKey, consumerSecret, accessToken, accessTokenSecret };
  const url = "https://api.x.com/2/tweets";

  try {
    const authHeader = generateOAuthHeader("POST", url, config);

    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error(
        JSON.stringify({
          error: data.detail || data.title || "Failed to post tweet",
          status: response.status,
          data,
        })
      );
      process.exit(1);
    }

    const tweetId = data.data?.id;
    const handle = username || "i";

    console.log(
      JSON.stringify({
        success: true,
        tweetId,
        text: data.data?.text,
        url: `https://x.com/${handle}/status/${tweetId}`,
        postedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Unknown error",
      })
    );
    process.exit(1);
  }
}

main();
