#!/usr/bin/env bun
/**
 * x-algo - CLI for tweet optimization based on the X algorithm.
 *
 * Commands:
 *   analyze "<tweet>"           Full analysis against algorithm signals
 *   score "<tweet>"             Quick composite score (0-100)
 *   signals "<tweet>"           Detailed signal breakdown
 *   compare "A|||B|||C"         Score multiple drafts, rank them
 *   formats                     List high-performing tweet format templates
 *   reference [topic]           Quick algorithm reference lookup
 */

import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { analyze, FORMATS, type MediaOptions } from "./lib/analyze";
import * as fmt from "./lib/format";

const SKILL_DIR = typeof import.meta.dir === "string"
  ? import.meta.dir
  : dirname(fileURLToPath(import.meta.url));
const REFERENCE_PATH = join(SKILL_DIR, "references", "x-algorithm.md");

// --- Arg parsing ---

const args = process.argv.slice(2);
const command = args[0];

function getFlag(name: string): boolean {
  const idx = args.indexOf(`--${name}`);
  if (idx >= 0) {
    args.splice(idx, 1);
    return true;
  }
  return false;
}

// --- Commands ---

function getMediaFlags(): MediaOptions {
  const media: MediaOptions = {};
  if (getFlag("image")) media.image = true;
  if (getFlag("video")) media.video = true;
  if (getFlag("reply")) media.reply = true;
  return media;
}

function cmdAnalyze() {
  const asJson = getFlag("json");
  const media = getMediaFlags();
  const text = args.slice(1).join(" ");

  if (!text) {
    console.error("Usage: x-algo.ts analyze <tweet text> [--image] [--video]");
    process.exit(1);
  }

  const result = analyze(text, media);

  if (asJson) {
    console.log(fmt.formatAnalysisJson(result));
  } else {
    console.log(fmt.formatAnalysisTelegram(result));
  }
}

function cmdScore() {
  const media = getMediaFlags();
  const text = args.slice(1).join(" ");

  if (!text) {
    console.error("Usage: x-algo.ts score <tweet text> [--image] [--video]");
    process.exit(1);
  }

  const result = analyze(text, media);
  console.log(fmt.formatScoreTelegram(result));
}

function cmdSignals() {
  const asJson = getFlag("json");
  const media = getMediaFlags();
  const text = args.slice(1).join(" ");

  if (!text) {
    console.error("Usage: x-algo.ts signals <tweet text> [--image] [--video]");
    process.exit(1);
  }

  const result = analyze(text, media);

  if (asJson) {
    console.log(JSON.stringify(result.signals, null, 2));
  } else {
    console.log(fmt.formatSignalsTelegram(result));
  }
}

function cmdCompare() {
  const asJson = getFlag("json");
  const media = getMediaFlags();
  const text = args.slice(1).join(" ");

  if (!text) {
    console.error("Usage: x-algo.ts compare \"tweet A|||tweet B|||tweet C\" [--image] [--video] [--reply]");
    process.exit(1);
  }

  const tweets = text.split("|||").map((t) => t.trim()).filter(Boolean);

  if (tweets.length < 2) {
    console.error("Provide at least 2 tweets separated by |||");
    process.exit(1);
  }

  const results = tweets.map((t) => analyze(t, media));

  if (asJson) {
    console.log(fmt.formatCompareJson(results));
  } else {
    console.log(fmt.formatCompareTelegram(results));
  }
}

function cmdFormats() {
  const asJson = getFlag("json");

  if (asJson) {
    console.log(JSON.stringify(FORMATS, null, 2));
  } else {
    console.log(fmt.formatFormatsTelegram(FORMATS));
  }
}

function cmdReference() {
  const topic = args.slice(1).join(" ").toLowerCase();

  let content: string;
  try {
    content = readFileSync(REFERENCE_PATH, "utf-8");
  } catch {
    console.error("Reference file not found at", REFERENCE_PATH);
    process.exit(1);
  }

  if (!topic) {
    console.log(content);
    return;
  }

  // Extract relevant sections based on topic keyword
  const sections = content.split(/^## /m).slice(1);
  const matches = sections.filter((s) => s.toLowerCase().includes(topic));

  if (matches.length === 0) {
    console.log(`No reference sections matching "${topic}". Available topics:`);
    for (const s of sections) {
      const title = s.split("\n")[0].trim();
      console.log(`  • ${title}`);
    }
    return;
  }

  for (const m of matches) {
    console.log(`## ${m}`);
  }
}

function usage() {
  console.log(`x-algo - Tweet optimization based on the X algorithm

Commands:
  analyze "<tweet>"           Full analysis against all 19 algorithm signals
  score "<tweet>"             Quick composite score (0-100)
  signals "<tweet>"           Detailed signal breakdown (positive + negative)
  compare "A|||B|||C"         Score multiple drafts, rank by score
  formats                     High-performing tweet format templates
  reference [topic]           X algorithm reference (topics: signals, scoring, filters, etc.)

Options:
  --image                     Indicate an image will be attached (boosts photo_expand, dwell, click)
  --video                     Indicate a video will be attached (boosts video_view, dwell, share)
  --reply                     Apply the algorithm's 0.75x reply discount (for reply tweets)
  --json                      JSON output (works with analyze, signals, compare, formats)

Examples:
  bun run x-algo.ts analyze "Unpopular opinion: most content strategies are just procrastination"
  bun run x-algo.ts analyze "Check out this demo" --image
  bun run x-algo.ts analyze "Watch how this works" --video
  bun run x-algo.ts score "Great point! Here's what I'd add..." --reply
  bun run x-algo.ts compare "version A|||version B|||version C"
  bun run x-algo.ts compare "reply A|||reply B" --reply
  bun run x-algo.ts signals "What's the most underrated skill in tech?"
  bun run x-algo.ts formats
  bun run x-algo.ts reference scoring

Based on: https://github.com/xai-org/x-algorithm`);
}

// --- Main ---

function main() {
  switch (command) {
    case undefined:
    case "help":
    case "-h":
    case "--help":
      usage();
      break;
    case "analyze":
    case "a":
      cmdAnalyze();
      break;
    case "score":
    case "s":
      cmdScore();
      break;
    case "signals":
    case "sig":
      cmdSignals();
      break;
    case "compare":
    case "c":
      cmdCompare();
      break;
    case "formats":
    case "f":
      cmdFormats();
      break;
    case "reference":
    case "ref":
    case "r":
      cmdReference();
      break;
    default:
      console.error(`Unknown command "${command}".`);
      usage();
      process.exit(1);
  }
}

main();
