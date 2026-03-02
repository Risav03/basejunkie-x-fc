#!/usr/bin/env node
/**
 * post-farcaster.mjs
 * Posts a cast to Farcaster using the Neynar API v2.
 * Accepts cast text as a CLI argument or via --text flag.
 * Optional: --channel <channel_id> to post to a specific channel.
 *
 * Usage: node scripts/post-farcaster.mjs "Your cast text here"
 *    or: node scripts/post-farcaster.mjs --text "Your cast text" --channel crypto
 *
 * Env: NEYNAR_API_KEY, NEYNAR_SIGNER_UUID
 */

import axios from "axios";
import "dotenv/config";

function parseArgs() {
  const args = process.argv.slice(2);
  let text = "";
  let channel = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--text" && args[i + 1]) {
      text = args[++i];
    } else if (args[i] === "--channel" && args[i + 1]) {
      channel = args[++i];
    } else if (!text) {
      // Collect positional args as text
      const positional = [];
      while (i < args.length && !args[i].startsWith("--")) {
        positional.push(args[i]);
        i++;
      }
      i--; // Back up so the loop increment works
      text = positional.join(" ");
    }
  }

  return { text, channel };
}

async function main() {
  const { text, channel } = parseArgs();

  if (!text) {
    console.error(
      JSON.stringify({ error: 'No cast text provided. Usage: node post-farcaster.mjs "Your cast"' })
    );
    process.exit(1);
  }

  if (text.length > 1024) {
    console.error(
      JSON.stringify({
        error: `Cast exceeds 1024 characters (${text.length} chars). Please shorten it.`,
      })
    );
    process.exit(1);
  }

  const apiKey = process.env.NEYNAR_API_KEY;
  const signerUuid = process.env.NEYNAR_SIGNER_UUID;

  if (!apiKey || !signerUuid) {
    console.error(
      JSON.stringify({
        error: "Missing Neynar credentials. Need: NEYNAR_API_KEY, NEYNAR_SIGNER_UUID",
      })
    );
    process.exit(1);
  }

  try {
    const payload = {
      signer_uuid: signerUuid,
      text,
    };

    if (channel) {
      payload.channel_id = channel;
    }

    const resp = await axios.post("https://api.neynar.com/v2/farcaster/cast", payload, {
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        api_key: apiKey,
      },
    });

    const cast = resp.data?.cast;
    console.log(
      JSON.stringify({
        success: true,
        hash: cast?.hash,
        text: cast?.text,
        author: cast?.author?.username,
        channel: channel || null,
        url: `https://warpcast.com/${cast?.author?.username}/${cast?.hash?.substring(0, 10)}`,
        postedAt: new Date().toISOString(),
      })
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        error: err.response?.data?.message || err.message,
        status: err.response?.status,
        data: err.response?.data,
      })
    );
    process.exit(1);
  }
}

main();
