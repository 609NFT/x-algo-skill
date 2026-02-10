/**
 * Static tweet analysis engine.
 * Evaluates draft tweets against X algorithm signals without any API calls.
 *
 * Scoring weights are derived from the published X algorithm source code
 * (twitter/the-algorithm, April 2023). The actual model uses 10 engagement
 * prediction heads with these published production weights:
 *
 *   is_favorited:                          0.5
 *   is_retweeted:                          1.0
 *   is_replied:                           13.5
 *   is_profile_clicked_and_engaged:       12.0
 *   is_video_playback_50:                  0.005
 *   is_replied_reply_engaged_by_author:   75.0   (highest positive weight)
 *   is_good_clicked_v1 (convo+fav/reply): 11.0
 *   is_good_clicked_v2 (convo+2min dwell):10.0
 *   is_negative_feedback_v2:             -74.0
 *   is_report_tweet_clicked:            -369.0   (heaviest penalty)
 *
 * Our 19 display signals map to these heads. Pattern-based heuristics and
 * media boost values are estimates since we can only analyze text, not
 * predict personalized engagement probabilities.
 */

// --- Signal Scores ---

export interface SignalScores {
  favorite: number;       // P(like) — model weight: 0.5
  reply: number;          // P(reply) — model weight: 13.5
  repost: number;         // P(repost) — model weight: 1.0
  photoExpand: number;    // P(photo expand) — not in published weights
  click: number;          // P(good click into convo) — model weight: 11.0
  profileClick: number;   // P(profile click + engage) — model weight: 12.0
  videoView: number;      // P(video 50% playback) — model weight: 0.005
  share: number;          // P(share) — not in published weights
  shareDm: number;        // P(share via DM) — not in published weights
  shareCopyLink: number;  // P(share via copy link) — not in published weights
  dwell: number;          // P(dwell) — contributes to good_clicked_v2: 10.0
  dwellTime: number;      // Predicted dwell (relative) — contributes to good_clicked_v2
  quote: number;          // P(quote tweet) — form of reply engagement
  quotedClick: number;    // P(click on quoted tweet)
  followAuthor: number;   // P(follow) — not in published weights
  notInterested: number;  // P(not interested) — part of negative_feedback: -74.0
  block: number;          // P(block) — part of negative_feedback: -74.0
  mute: number;           // P(mute) — part of negative_feedback: -74.0
  report: number;         // P(report) — model weight: -369.0
}

export interface MediaOptions {
  image?: boolean;
  video?: boolean;
  reply?: boolean;
}

export interface Analysis {
  text: string;
  charCount: number;
  wordCount: number;
  score: number;            // 0-100 composite (with reply discount if applicable)
  undiscountedScore?: number; // score before reply discount (only present with --reply)
  signals: SignalScores;
  format: string;           // detected format
  hook: HookAnalysis;
  media: MediaOptions;
  suggestions: string[];
  warnings: string[];
}

export interface HookAnalysis {
  type: string;        // "question", "bold_claim", "data_point", "story", "list", "none"
  strength: number;    // 0-10
  firstLine: string;
}

// --- Patterns ---

const QUESTION_PATTERNS = [
  /^(what|why|how|when|where|who|which|do you|have you|can you|is it|are you|would you|should|did|does|will|could|isn't|aren't|wasn't|don't|hasn't|won't|wouldn't|couldn't)/i,
  /\?$/,
];

const BOLD_CLAIM_PATTERNS = [
  /^(unpopular opinion|hot take|controversial|truth is|the reality|here'?s the thing|nobody talks about|most people|the biggest|the worst|the best|stop |you're wrong|everyone is wrong)/i,
  /^(i think|i believe|i'm convinced|my prediction|mark my words|calling it now)/i,
];

const DATA_PATTERNS = [
  /\d+%/,
  /\$[\d,.]+[kmbt]?/i,
  /\d+x\b/,
  /\d+[kmbt]\+?\s+(people|users|downloads|installs|views|impressions|followers)/i,
  /^(data|stat|fact|number|metric|result)/i,
];

const STORY_PATTERNS = [
  /^(i just|i recently|yesterday|last week|last month|last year|today i|this morning|a few days ago|story time|thread|let me tell you)/i,
  /^(i was |i had |i got |i went |i tried |i built |i made |i shipped |i launched )/i,
];

const LIST_PATTERNS = [
  /^(\d+)\s+(things|ways|reasons|tips|lessons|mistakes|tools|steps|rules|habits|signs|facts)/i,
  /^(here are|here's)\s+\d+/i,
];

const THREAD_PATTERNS = [
  /🧵/,
  /\bthread\b/i,
  /^(\d+)\./,
  /\(1\/\d+\)/,
  /↓$/,
  /👇/,
];

const ENGAGEMENT_BAIT_PATTERNS = [
  /^(like if|retweet if|rt if|share if|comment if)/i,
  /follow me|follow for follow|f4f/i,
  /\bgiveaway\b/i,
  /\bairdrop\b/i,
  /\bwhitelist\b/i,
  /dm me .*(link|access|free)/i,
];

const SPAM_PATTERNS = [
  /\b(buy now|limited time|act now|click here|sign up now|don't miss)\b/i,
  /(🚀){3,}/,
  /(.)\1{5,}/, // repeated chars
];

const CONTROVERSIAL_PATTERNS = [
  /\b(idiot|stupid|dumb|trash|garbage|worst|terrible|awful|pathetic)\b/i,
];

const SHAREWORTHY_PATTERNS = [
  /\b(tip|trick|hack|secret|shortcut|cheatsheet|cheat sheet|bookmark|save this|here'?s how)\b/i,
  /\b(step[\s-]by[\s-]step|tutorial|guide|framework|template|playbook|roadmap)\b/i,
  /\b(surprising|mind[\s-]?blowing|insane|incredible|game[\s-]?changer|underrated)\b/i,
];

const MEDIA_SUGGESTION_PATTERNS = [
  /\b(look at|check out|see|visual|chart|graph|screenshot|demo|before.+after|comparison)\b/i,
  /\b(built|shipped|launched|designed|created|made)\b/i,
];

// NEW: Conversation patterns — drive the highest-weight signal (reply_engaged_by_author: 75.0x)
const CONVERSATION_PATTERNS = [
  /\b(what do you think|thoughts\??|agree or disagree|am i wrong|what's your take|tell me|curious|change my mind|prove me wrong|who else|your turn|debate me|weigh in)\b/i,
  /\b(what would you|how would you|where do you|who do you|which do you)\b/i,
  /\b(honest question|genuine question|real talk|real question|let me know|sound off)\b/i,
];

// NEW: Unique value/expertise — drives profile_click_and_engaged (12.0x weight)
const UNIQUE_VALUE_PATTERNS = [
  /\b(i built|i shipped|i made|i created|i launched|i discovered|i realized|i learned|my experience|my framework|my approach|my process|my strategy|behind the scenes)\b/i,
  /\b(after \d+ years?|after \d+ months?|after \d+ weeks?|in \d+ years?)\b/i,
  /\b(case study|deep dive|breakdown|analysis|research|findings)\b/i,
];

// NEW: Actionable content — drives share/save behavior
const ACTIONABLE_PATTERNS = [
  /\b(here's how|here is how|step \d|tip \d|rule \d|lesson \d)\b/i,
  /\b(do this|try this|use this|start with|begin by|the key is|the trick is|the secret is|pro tip|quick tip)\b/i,
  /\b(template|checklist|swipe file|resource list|toolkit)\b/i,
];

// --- Analysis Functions ---

function analyzeHook(text: string): HookAnalysis {
  const firstLine = text.split("\n")[0].trim();
  let type = "none";
  let strength = 3;

  if (QUESTION_PATTERNS.some((p) => p.test(firstLine))) {
    type = "question";
    strength = 7;
    if (firstLine.length < 80) strength += 1; // concise questions are stronger
  }

  if (BOLD_CLAIM_PATTERNS.some((p) => p.test(firstLine))) {
    type = "bold_claim";
    strength = 8;
  }

  if (DATA_PATTERNS.some((p) => p.test(firstLine))) {
    type = type === "none" ? "data_point" : type;
    strength = Math.max(strength, 7);
  }

  if (STORY_PATTERNS.some((p) => p.test(firstLine))) {
    type = "story";
    strength = 7;
  }

  if (LIST_PATTERNS.some((p) => p.test(firstLine))) {
    type = "list";
    strength = 8;
  }

  // Short, punchy first lines are stronger hooks
  if (firstLine.length < 50 && type !== "none") strength = Math.min(strength + 1, 10);
  // Very long first lines are weaker hooks
  if (firstLine.length > 200) strength = Math.max(strength - 2, 1);

  return { type, strength, firstLine };
}

function detectFormat(text: string): string {
  if (THREAD_PATTERNS.some((p) => p.test(text))) return "thread_starter";
  if (LIST_PATTERNS.some((p) => p.test(text))) return "listicle";
  if (STORY_PATTERNS.some((p) => p.test(text))) return "story";
  if (BOLD_CLAIM_PATTERNS.some((p) => p.test(text))) return "hot_take";
  if (DATA_PATTERNS.some((p) => p.test(text))) return "data_drop";
  if (QUESTION_PATTERNS.some((p) => p.test(text))) return "question";
  if (text.split("\n").length >= 4) return "multi_line";
  return "standard";
}

function computeSignals(text: string, hook: HookAnalysis, media: MediaOptions = {}): SignalScores {
  const len = text.length;
  const words = text.split(/\s+/).length;
  const lines = text.split("\n").length;
  const hasQuestion = /\?/.test(text);
  const hasData = DATA_PATTERNS.some((p) => p.test(text));
  const isShareworthy = SHAREWORTHY_PATTERNS.some((p) => p.test(text));
  const isControversial = CONTROVERSIAL_PATTERNS.some((p) => p.test(text));
  const isEngagementBait = ENGAGEMENT_BAIT_PATTERNS.some((p) => p.test(text));
  const isSpammy = SPAM_PATTERNS.some((p) => p.test(text));
  const hasBoldClaim = BOLD_CLAIM_PATTERNS.some((p) => p.test(text));
  const hasStory = STORY_PATTERNS.some((p) => p.test(text));
  const hasMediaHint = MEDIA_SUGGESTION_PATTERNS.some((p) => p.test(text));
  const hasConversation = CONVERSATION_PATTERNS.some((p) => p.test(text));
  const hasUniqueValue = UNIQUE_VALUE_PATTERNS.some((p) => p.test(text));
  const hasActionable = ACTIONABLE_PATTERNS.some((p) => p.test(text));
  const hasMentions = /@\w+/.test(text);
  const hasHashtags = /#\w+/.test(text);
  const hasUrls = /https?:\/\//.test(text);

  // Base scores (0-10 scale)
  let favorite = 4;
  let reply = 3;
  let repost = 3;
  let photoExpand = 1;
  let click = 3;
  let profileClick = 2;
  let videoView = 0;
  let share = 3;
  let shareDm = 2;
  let shareCopyLink = 2;
  let dwell = 3;
  let dwellTime = 3;
  let quote = 2;
  let quotedClick = 1;
  let followAuthor = 1;
  let notInterested = 2;
  let block = 1;
  let mute = 1;
  let report = 0;

  // --- Hook strength impacts ---
  if (hook.strength >= 7) {
    favorite += 1;
    click += 1;
    dwell += 1;
  }
  if (hook.strength >= 9) {
    favorite += 1;
    repost += 1;
  }

  // --- Content length / dwell ---
  if (len > 100 && len <= 280) {
    dwell += 1;
    dwellTime += 1;
  }
  if (len > 200) {
    dwell += 2;
    dwellTime += 2;
    click += 1;
  }
  if (lines >= 3) {
    dwell += 1;
    dwellTime += 1;
  }

  // --- Questions drive replies (reply is 13.5x weight — critical signal) ---
  if (hasQuestion) {
    reply += 3;
    quote += 1;
  }

  // --- Bold claims drive conversation ---
  if (hasBoldClaim) {
    reply += 2;
    quote += 2;
    repost += 1;
    favorite += 1;
    notInterested += 1;
  }

  // --- Conversation patterns — drives reply_engaged_by_author (75.0x) ---
  if (hasConversation) {
    reply += 2;
    quote += 1;
  }

  // --- Data drives credibility ---
  if (hasData) {
    favorite += 1;
    repost += 2;
    shareCopyLink += 2;
    shareDm += 1;
    share += 1;
  }

  // --- Stories drive dwell and profile engagement ---
  if (hasStory) {
    dwell += 2;
    dwellTime += 2;
    profileClick += 2;
    followAuthor += 2;
  }

  // --- Unique value / expertise — drives profile_click_and_engaged (12.0x) ---
  if (hasUniqueValue) {
    profileClick += 3;
    followAuthor += 2;
    shareCopyLink += 1;
  }

  // --- Actionable content — drives share/save behavior ---
  if (hasActionable) {
    share += 2;
    shareDm += 2;
    shareCopyLink += 2;
    favorite += 1;
  }

  // --- Shareworthy content ---
  if (isShareworthy) {
    share += 2;
    shareDm += 2;
    shareCopyLink += 2;
    repost += 1;
    favorite += 1;
  }

  // --- Media hints ---
  if (hasMediaHint) {
    photoExpand += 2;
    click += 1;
  }

  // --- Attached media (--image / --video flags) ---
  if (media.image) {
    photoExpand += 5;
    dwell += 1;
    click += 1;
    favorite += 1;
  }
  if (media.video) {
    videoView += 7;
    dwell += 2;
    dwellTime += 2;
    photoExpand += 2;
    share += 1;
    favorite += 1;
  }

  // --- URLs ---
  if (hasUrls) {
    click += 2;
  }

  // --- Mentions drive conversation ---
  if (hasMentions) {
    reply += 1;
  }

  // --- Negative signals ---
  if (isEngagementBait) {
    notInterested += 3;
    mute += 2;
    block += 1;
    favorite = Math.max(favorite - 2, 1);
    repost = Math.max(repost - 2, 1);
  }

  if (isSpammy) {
    report += 3;
    block += 2;
    mute += 2;
    notInterested += 2;
    favorite = Math.max(favorite - 3, 1);
  }

  if (isControversial) {
    reply += 2;
    notInterested += 2;
    block += 1;
    mute += 1;
  }

  // --- Excessive hashtags are spammy ---
  const hashtagCount = (text.match(/#\w+/g) || []).length;
  if (hashtagCount > 3) {
    notInterested += 1;
    mute += 1;
  }
  if (hashtagCount > 5) {
    notInterested += 2;
    block += 1;
  }

  // --- ALL CAPS sections ---
  const capsRatio = (text.match(/[A-Z]/g) || []).length / Math.max(len, 1);
  if (capsRatio > 0.5 && len > 20) {
    notInterested += 1;
    mute += 1;
  }

  // Clamp all values 0-10
  const clamp = (n: number) => Math.max(0, Math.min(10, n));

  return {
    favorite: clamp(favorite),
    reply: clamp(reply),
    repost: clamp(repost),
    photoExpand: clamp(photoExpand),
    click: clamp(click),
    profileClick: clamp(profileClick),
    videoView: clamp(videoView),
    share: clamp(share),
    shareDm: clamp(shareDm),
    shareCopyLink: clamp(shareCopyLink),
    dwell: clamp(dwell),
    dwellTime: clamp(dwellTime),
    quote: clamp(quote),
    quotedClick: clamp(quotedClick),
    followAuthor: clamp(followAuthor),
    notInterested: clamp(notInterested),
    block: clamp(block),
    mute: clamp(mute),
    report: clamp(report),
  };
}

function computeCompositeScore(signals: SignalScores, options?: { replyDiscount?: boolean }): number {
  // Weights derived from the published X algorithm (twitter/the-algorithm, April 2023).
  //
  // The actual model predicts 10 engagement probabilities and scores each tweet as:
  //   Score = SUM(weight_i * P(engagement_i))
  //
  // Our 19 display signals map to these engagement heads:
  //
  //   Model Head                             Weight   → Our Signal(s)
  //   ─────────────────────────────────────────────────────────────────
  //   is_favorited                            0.5     → favorite
  //   is_retweeted                            1.0     → repost
  //   is_replied                             13.5     → reply
  //   is_profile_clicked_and_engaged         12.0     → profileClick
  //   is_video_playback_50                    0.005   → videoView
  //   is_replied_reply_engaged_by_author     75.0     → derived from reply + quote
  //   is_good_clicked_v1 (convo+fav/reply)   11.0     → click
  //   is_good_clicked_v2 (convo+2min dwell)  10.0     → max(dwell, dwellTime)
  //   is_negative_feedback_v2               -74.0     → max(notInterested, block, mute)
  //   is_report_tweet_clicked              -369.0     → report
  //
  // Signals not in published weights (share, shareDm, shareCopyLink, photoExpand,
  // quote, quotedClick, followAuthor) are given conservative estimates.

  // Conversation potential: the single most impactful factor (75.0x weight).
  // Estimates P(someone replies AND the author engages with that reply).
  // Higher reply probability → more replies → more chances for conversation.
  const conversationPotential = Math.min(10, signals.reply * 0.6 + signals.quote * 0.2);

  const positiveScore =
    signals.favorite * 0.5 +            // is_favorited
    signals.repost * 1.0 +              // is_retweeted
    signals.reply * 13.5 +              // is_replied
    signals.profileClick * 12.0 +       // is_profile_clicked_and_engaged
    signals.videoView * 0.005 +         // is_video_playback_50
    conversationPotential * 75.0 +      // is_replied_reply_engaged_by_author
    signals.click * 11.0 +              // is_good_clicked_v1
    Math.max(signals.dwell, signals.dwellTime) * 10.0 + // is_good_clicked_v2
    // Not in published weights — conservative estimates
    signals.quote * 6.75 +              // quote as engagement (half reply weight)
    signals.share * 1.5 +
    signals.shareDm * 1.5 +
    signals.shareCopyLink * 1.5 +
    signals.photoExpand * 0.5 +
    signals.quotedClick * 1.0 +
    signals.followAuthor * 4.0;

  // Negative feedback: the actual model combines block/mute/notInterested into one
  // prediction head (is_negative_feedback_v2) with weight -74.0.
  // Report is a separate head with the heaviest penalty at -369.0.
  const negativeFeedback = Math.max(signals.notInterested, signals.block, signals.mute);
  const negativeScore =
    negativeFeedback * 74.0 +           // is_negative_feedback_v2
    signals.report * 369.0;             // is_report_tweet_clicked

  let raw = positiveScore - negativeScore;

  // Reply discount: 0.75x multiplier applied to ALL reply tweets.
  // From the algorithm's heuristic rescoring (ReplyDownRankerParams.replyDownRankFactor).
  if (options?.replyDiscount) raw *= 0.75;

  // Normalize to 0-100 using sqrt scaling.
  // maxRaw is calibrated to the practical ceiling of text+media analysis (~830 raw),
  // so a fully optimized tweet with image+video scores ~96 and 100 represents
  // the theoretical max (all 19 signals at 10/10 simultaneously).
  //   ~45 = weak, ~57 = decent, ~70 = good, ~87 = great, ~95+ = exceptional
  if (raw <= 0) return 0;
  const maxRaw = 900;
  const score = Math.round(Math.sqrt(Math.min(raw, maxRaw) / maxRaw) * 100);
  return Math.min(100, score);
}

function generateSuggestions(text: string, signals: SignalScores, hook: HookAnalysis, format: string, media: MediaOptions = {}): string[] {
  const suggestions: string[] = [];

  // Reply-specific suggestions
  if (media.reply) {
    suggestions.push("Reply tweets get a 0.75x algorithm discount — make the content strong enough to overcome it");
    if (signals.reply < 7) {
      suggestions.push("Ask a follow-up question to spark conversation (75.0x) — this is how replies beat the discount");
    }
    if (!UNIQUE_VALUE_PATTERNS.some((p) => p.test(text))) {
      suggestions.push("Add your own insight or experience rather than just agreeing — drive profile clicks (12.0x)");
    }
  }

  // Hook
  if (hook.type === "none") {
    suggestions.push("Add a stronger opening hook — start with a question, bold claim, data point, or story");
  } else if (hook.strength < 6) {
    suggestions.push("Strengthen your hook — make the first line shorter and punchier");
  }

  // Reply / conversation — by far the highest-impact signal (13.5x + 75.0x conversation)
  if (signals.reply < 6) {
    suggestions.push("Add a question or invite opinions — replies are the strongest positive signal (13.5x weight) and drive conversation engagement (75.0x weight)");
  } else if (signals.reply < 8 && !CONVERSATION_PATTERNS.some((p) => p.test(text))) {
    suggestions.push("Add a conversation starter (\"what do you think?\", \"agree or disagree?\") — reply_engaged_by_author is the single highest-weight signal at 75.0x");
  }

  // Profile click — second highest weight (12.0x)
  if (signals.profileClick < 4 && !UNIQUE_VALUE_PATTERNS.some((p) => p.test(text))) {
    suggestions.push("Show unique expertise or personal experience — profile_click_and_engaged has 12.0x weight in the algorithm");
  }

  // Click / dwell — high weights (11.0x and 10.0x)
  if (signals.dwell < 5 && text.length < 100) {
    suggestions.push("Add more substance — longer tweets increase dwell signals (10.0x weight in the algorithm)");
  }
  if (text.length > 100 && !text.includes("\n")) {
    suggestions.push("Break into multiple lines — improves scannability and dwell time");
  }

  // Shareability
  if (signals.share < 5 && signals.shareDm < 4) {
    suggestions.push("Make it more shareable — tips, frameworks, or \"save this\" content drive sharing behavior");
  }

  // Media
  if (!media.image && !media.video) {
    if (signals.photoExpand < 3 && MEDIA_SUGGESTION_PATTERNS.some((p) => p.test(text))) {
      suggestions.push("Attach an image or screenshot — your content references something visual");
    } else if (signals.photoExpand < 2) {
      suggestions.push("Consider adding an image — visual content increases dwell and engagement");
    }
  }

  // Data
  if (signals.repost < 5 && !DATA_PATTERNS.some((p) => p.test(text))) {
    suggestions.push("Include a specific number or data point — tweets with data get more reposts and saves");
  }

  // Excessive hashtags
  const hashtagCount = (text.match(/#\w+/g) || []).length;
  if (hashtagCount > 3) {
    suggestions.push(`Reduce hashtags (${hashtagCount} found) — more than 2-3 increases negative feedback signals`);
  }

  return suggestions;
}

function generateWarnings(text: string, signals: SignalScores): string[] {
  const warnings: string[] = [];

  if (ENGAGEMENT_BAIT_PATTERNS.some((p) => p.test(text))) {
    warnings.push("Engagement bait detected — these patterns heavily trigger negative_feedback (-74.0x penalty)");
  }

  if (SPAM_PATTERNS.some((p) => p.test(text))) {
    warnings.push("Spam pattern detected — risks report signal (-369.0x penalty, the heaviest in the algorithm)");
  }

  if (signals.block >= 3) {
    warnings.push("High block risk — tone or content may trigger users to block");
  }

  if (signals.notInterested >= 5) {
    warnings.push("High negative_feedback risk — the algorithm penalizes this at -74.0x weight");
  }

  const capsRatio = (text.match(/[A-Z]/g) || []).length / Math.max(text.length, 1);
  if (capsRatio > 0.5 && text.length > 20) {
    warnings.push("Excessive caps detected — reads as shouting, increases negative feedback signals");
  }

  if (text.length > 280) {
    warnings.push(`Over free-tier character limit (${text.length}/280) — X Premium allows up to 25,000 chars`);
  }

  return warnings;
}

// --- Main Export ---

export function analyze(text: string, media: MediaOptions = {}): Analysis {
  if (!text.trim()) {
    throw new Error("Cannot analyze empty tweet");
  }

  const hook = analyzeHook(text);
  const format = detectFormat(text);
  const signals = computeSignals(text, hook, media);
  const score = computeCompositeScore(signals, { replyDiscount: !!media.reply });
  const undiscountedScore = media.reply ? computeCompositeScore(signals) : undefined;
  const suggestions = generateSuggestions(text, signals, hook, format, media);
  const warnings = generateWarnings(text, signals);

  return {
    text,
    charCount: text.length,
    wordCount: text.split(/\s+/).filter(Boolean).length,
    score,
    ...(undiscountedScore !== undefined && { undiscountedScore }),
    signals,
    format,
    hook,
    media,
    suggestions,
    warnings,
  };
}

// --- Format Templates ---

export interface FormatTemplate {
  name: string;
  description: string;
  signals: string[];
  template: string;
  example: string;
}

export const FORMATS: FormatTemplate[] = [
  {
    name: "Thread Starter",
    description: "Opens a thread — drives click (11.0x), dwell (10.0x), and conversation (75.0x)",
    signals: ["click", "dwell", "dwellTime", "reply", "followAuthor"],
    template: "[Bold hook or surprising claim]\n\n[Brief context — why this matters]\n\n🧵 Here's what I found:",
    example: "Most developers don't know the X algorithm is open source.\n\nI spent 8 hours reading every line. Here's how it actually ranks your tweets.\n\n🧵",
  },
  {
    name: "Hot Take",
    description: "Polarizing opinion — drives replies (13.5x) and conversation (75.0x)",
    signals: ["reply", "quote", "favorite", "profileClick"],
    template: "[Contrarian statement about common belief]\n\n[1-2 sentences of reasoning]\n\n[Invitation to discuss — \"agree or disagree?\"]",
    example: "Unpopular opinion: You don't need a content strategy.\n\nJust share what you're actually learning and building. Authenticity compounds faster than any posting schedule.\n\nAgree or disagree?",
  },
  {
    name: "Data Drop",
    description: "Specific numbers/stats — drives reposts, saves, and credibility",
    signals: ["repost", "shareCopyLink", "shareDm", "favorite"],
    template: "[Specific metric or result]\n\n[Context for why this matters]\n\n[Insight or takeaway]",
    example: "Our open source project went from 0 to 10K GitHub stars in 3 weeks.\n\nWe didn't mass DM anyone. We didn't buy ads.\n\nWe posted one demo video that solved a real problem. That's it.",
  },
  {
    name: "Story / Build Log",
    description: "Personal narrative — drives profile engagement (12.0x) and dwell (10.0x)",
    signals: ["dwell", "dwellTime", "profileClick", "followAuthor", "reply"],
    template: "[What happened — start in the middle of the action]\n\n[The challenge or turning point]\n\n[What you learned — invite discussion]",
    example: "I almost quit my startup last Tuesday.\n\nOur biggest client called to cancel. Revenue dropped 40% in one email.\n\nThen I shipped the feature I'd been procrastinating on for months. That client came back — and brought three more.\n\nWhat's your \"almost quit\" moment?",
  },
  {
    name: "Tactical Listicle",
    description: "Actionable tips — drives saves, shares, and conversation",
    signals: ["shareCopyLink", "shareDm", "reply", "favorite"],
    template: "[N] [things/tips/lessons] about [topic]:\n\n1. [Tip]\n2. [Tip]\n3. [Tip]\n...\n\n[Which one resonates? / What would you add?]",
    example: "7 things I learned reading the X algorithm source code:\n\n1. Replies are weighted 27x more than likes\n2. Conversation engagement is the #1 ranking factor\n3. Posting too often penalizes you (author diversity scorer)\n4. Profile clicks + engagement is 24x more valuable than likes\n5. Video watch time barely matters (0.005x weight)\n6. Negative feedback penalty is brutal (-74x)\n7. Getting reported is algorithmic death (-369x)\n\nWhich one surprised you?",
  },
  {
    name: "Question / Poll",
    description: "Direct question — drives replies (13.5x) and conversation (75.0x)",
    signals: ["reply", "quote", "click", "dwell"],
    template: "[Thought-provoking question about something your audience cares about]\n\n[Optional: your take or constraints]\n\n[Optional: A or B?]",
    example: "What's the most underrated skill in tech right now?\n\nNot coding. Not AI prompting.\n\nSomething nobody talks about but everyone who's successful seems to have.",
  },
  {
    name: "Contrarian Reframe",
    description: "Flips conventional wisdom — drives conversation (75.0x) and profile clicks (12.0x)",
    signals: ["reply", "quote", "profileClick", "followAuthor"],
    template: "Everyone says [common belief].\n\nBut [contrarian observation with evidence].\n\n[Reframed conclusion]\n\n[What do you think?]",
    example: "Everyone says \"post consistently.\"\n\nBut the accounts growing fastest post 3x/week with substance, not 3x/day with filler.\n\nThe algorithm rewards engagement rate, not volume. One great tweet > ten mediocre ones.\n\nWhat's your experience?",
  },
  {
    name: "Before/After",
    description: "Transformation narrative — drives dwell (10.0x) and profile engagement (12.0x)",
    signals: ["dwell", "profileClick", "shareCopyLink", "favorite"],
    template: "[Time period] ago: [before state]\n\nToday: [after state]\n\n[What changed / what I did differently]\n\n[Attach before/after image]",
    example: "6 months ago: 200 followers, tweets getting 3 likes\n\nToday: 15K followers, posts averaging 500+ likes\n\nThe only thing I changed: I stopped tweeting about what I think and started tweeting about what I've done.",
  },
];
