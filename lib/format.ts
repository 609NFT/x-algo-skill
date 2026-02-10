/**
 * Output formatters for tweet analysis results.
 */

import type { Analysis, SignalScores, FormatTemplate } from "./analyze";

// --- Helpers ---

function bar(value: number, max: number = 10, width: number = 10): string {
  const filled = Math.round((value / max) * width);
  return "█".repeat(filled) + "░".repeat(width - filled);
}

function signalLabel(value: number): string {
  if (value >= 8) return "very high";
  if (value >= 6) return "high";
  if (value >= 4) return "moderate";
  if (value >= 2) return "low";
  return "very low";
}

function scoreEmoji(score: number): string {
  if (score >= 85) return "🔥";
  if (score >= 65) return "✅";
  if (score >= 40) return "⚡";
  if (score >= 20) return "⚠️";
  return "❌";
}

// --- Telegram-style (compact, monospace-friendly) ---

function mediaLabel(a: Analysis): string {
  const parts: string[] = [];
  if (a.media.image && a.media.video) parts.push("📷 image + 🎬 video");
  else if (a.media.image) parts.push("📷 image");
  else if (a.media.video) parts.push("🎬 video");
  if (a.media.reply) parts.push("↩️ reply (0.75x)");
  return parts.length > 0 ? " | " + parts.join(" | ") : "";
}

export function formatAnalysisTelegram(a: Analysis): string {
  const emoji = scoreEmoji(a.score);
  const replyNote = a.undiscountedScore !== undefined ? ` (raw: ${a.undiscountedScore})` : "";
  let out = `${emoji} Score: ${a.score}/100${replyNote} | ${a.charCount} chars | ${a.wordCount} words${mediaLabel(a)}\n`;
  out += `Format: ${a.format} | Hook: ${a.hook.type} (${a.hook.strength}/10)\n`;
  out += `\n`;

  // Top positive signals
  const positiveSignals: [string, number][] = [
    ["Like", a.signals.favorite],
    ["Reply", a.signals.reply],
    ["Repost", a.signals.repost],
    ["Share", a.signals.share],
    ["Share (DM)", a.signals.shareDm],
    ["Share (Link)", a.signals.shareCopyLink],
    ["Dwell", a.signals.dwell],
    ["Quote", a.signals.quote],
    ["Quoted Click", a.signals.quotedClick],
    ["Click", a.signals.click],
    ["Follow", a.signals.followAuthor],
    ["Profile Click", a.signals.profileClick],
    ["Photo Expand", a.signals.photoExpand],
    ["Video View", a.signals.videoView],
  ];

  out += `📈 Positive Signals:\n`;
  for (const [name, val] of positiveSignals) {
    if (val > 0) {
      out += `  ${name.padEnd(14)} ${bar(val)} ${val}/10\n`;
    }
  }

  // Negative signals
  const negativeSignals: [string, number][] = [
    ["Not Interested", a.signals.notInterested],
    ["Block", a.signals.block],
    ["Mute", a.signals.mute],
    ["Report", a.signals.report],
  ];

  const hasNegative = negativeSignals.some(([, v]) => v > 1);
  if (hasNegative) {
    out += `\n📉 Negative Signals:\n`;
    for (const [name, val] of negativeSignals) {
      if (val > 1) {
        out += `  ${name.padEnd(14)} ${bar(val)} ${val}/10\n`;
      }
    }
  }

  // Suggestions
  if (a.suggestions.length > 0) {
    out += `\n💡 Suggestions:\n`;
    for (const s of a.suggestions) {
      out += `  • ${s}\n`;
    }
  }

  // Warnings
  if (a.warnings.length > 0) {
    out += `\n⚠️ Warnings:\n`;
    for (const w of a.warnings) {
      out += `  • ${w}\n`;
    }
  }

  return out;
}

export function formatScoreTelegram(a: Analysis): string {
  const emoji = scoreEmoji(a.score);
  const replyNote = a.undiscountedScore !== undefined ? ` (raw: ${a.undiscountedScore})` : "";
  return `${emoji} ${a.score}/100${replyNote} | ${a.format} | hook: ${a.hook.type} (${a.hook.strength}/10) | ${a.charCount} chars${mediaLabel(a)}`;
}

export function formatSignalsTelegram(a: Analysis): string {
  const allSignals: [string, number, boolean][] = [
    ["Like", a.signals.favorite, false],
    ["Reply", a.signals.reply, false],
    ["Repost", a.signals.repost, false],
    ["Photo Expand", a.signals.photoExpand, false],
    ["Click", a.signals.click, false],
    ["Profile Click", a.signals.profileClick, false],
    ["Video View", a.signals.videoView, false],
    ["Share", a.signals.share, false],
    ["Share (DM)", a.signals.shareDm, false],
    ["Share (Link)", a.signals.shareCopyLink, false],
    ["Dwell", a.signals.dwell, false],
    ["Dwell Time", a.signals.dwellTime, false],
    ["Quote", a.signals.quote, false],
    ["Quoted Click", a.signals.quotedClick, false],
    ["Follow", a.signals.followAuthor, false],
    ["Not Interested", a.signals.notInterested, true],
    ["Block", a.signals.block, true],
    ["Mute", a.signals.mute, true],
    ["Report", a.signals.report, true],
  ];

  let out = `Signal Breakdown (0-10 scale):\n\n`;
  for (const [name, val, isNeg] of allSignals) {
    const prefix = isNeg ? "⊖" : "⊕";
    out += `${prefix} ${name.padEnd(16)} ${bar(val)} ${val}/10 (${signalLabel(val)})\n`;
  }

  return out;
}

export function formatFormatsTelegram(formats: FormatTemplate[]): string {
  let out = `📋 High-Performing Tweet Formats\n\n`;

  for (const f of formats) {
    out += `━━━ ${f.name} ━━━\n`;
    out += `${f.description}\n`;
    out += `Signals: ${f.signals.join(", ")}\n\n`;
    out += `Template:\n${f.template}\n\n`;
    out += `Example:\n${f.example}\n\n`;
  }

  return out;
}

// --- Compare ---

export function formatCompareTelegram(analyses: Analysis[]): string {
  const sorted = [...analyses].sort((a, b) => b.score - a.score);

  let out = `📊 Comparison (${sorted.length} tweets):\n\n`;
  out += `#  Score  Format          Hook\n`;
  out += `─  ─────  ──────────────  ────\n`;

  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const emoji = scoreEmoji(a.score);
    const rank = String(i + 1).padEnd(2);
    const score = `${emoji} ${String(a.score).padStart(3)}`.padEnd(7);
    const format = a.format.padEnd(16);
    const hook = `${a.hook.type} (${a.hook.strength}/10)`;
    const winner = i === 0 ? "  ← winner" : "";
    const replyNote = a.undiscountedScore !== undefined ? ` [raw: ${a.undiscountedScore}]` : "";
    out += `${rank} ${score} ${format} ${hook}${replyNote}${winner}\n`;
  }

  out += `\n`;

  // Show preview of each tweet (truncated)
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    const preview = a.text.replace(/\n/g, " ").slice(0, 80);
    const ellipsis = a.text.length > 80 ? "..." : "";
    out += `#${i + 1}: "${preview}${ellipsis}"\n`;
  }

  return out;
}

// --- JSON ---

export function formatAnalysisJson(a: Analysis): string {
  return JSON.stringify(a, null, 2);
}

export function formatCompareJson(analyses: Analysis[]): string {
  const sorted = [...analyses].sort((a, b) => b.score - a.score);
  return JSON.stringify({
    count: sorted.length,
    winner: 0,
    results: sorted,
  }, null, 2);
}
