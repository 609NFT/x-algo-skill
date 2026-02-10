/**
 * Static tweet analysis engine.
 * Evaluates draft tweets against X algorithm signals without any API calls.
 *
 * The 19 signals and weighted scoring model come from the X algorithm open-source
 * release (xai-org/x-algorithm). The specific signal weights, pattern heuristics,
 * and media boost values are estimates — X has not disclosed the actual weights.
 */

// --- Signal Scores ---

export interface SignalScores {
  favorite: number;       // P(like)
  reply: number;          // P(reply)
  repost: number;         // P(repost)
  photoExpand: number;    // P(photo expand)
  click: number;          // P(click)
  profileClick: number;   // P(profile click)
  videoView: number;      // P(video quality view)
  share: number;          // P(share)
  shareDm: number;        // P(share via DM)
  shareCopyLink: number;  // P(share via copy link)
  dwell: number;          // P(dwell)
  dwellTime: number;      // Predicted dwell (relative)
  quote: number;          // P(quote tweet)
  quotedClick: number;    // P(click on quoted tweet)
  followAuthor: number;   // P(follow)
  notInterested: number;  // P(not interested) — negative
  block: number;          // P(block) — negative
  mute: number;           // P(mute) — negative
  report: number;         // P(report) — negative
}

export interface MediaOptions {
  image?: boolean;
  video?: boolean;
}

export interface Analysis {
  text: string;
  charCount: number;
  wordCount: number;
  score: number;            // 0-100 composite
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
  const hasMentions = /@\w+/.test(text);
  const hasHashtags = /#\w+/.test(text);
  const hasUrls = /https?:\/\//.test(text);

  // Base scores (0-10 scale)
  let favorite = 4;
  let reply = 3;
  let repost = 3;
  let photoExpand = 1;
  let click = 3;
  let profileClick = 3;
  let videoView = 0; // Cannot detect video from text alone — stays 0 unless media hints present
  let share = 3;
  let shareDm = 2;
  let shareCopyLink = 2;
  let dwell = 3;
  let dwellTime = 3;
  let quote = 2;
  let quotedClick = 1;
  let followAuthor = 2;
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
    click += 1; // "read more" behavior
  }
  if (lines >= 3) {
    dwell += 1; // line breaks create scannability
    dwellTime += 1;
  }

  // --- Questions drive replies ---
  if (hasQuestion) {
    reply += 3;
    quote += 1;
  }

  // --- Bold claims drive engagement ---
  if (hasBoldClaim) {
    reply += 2;
    quote += 2;
    repost += 1;
    favorite += 1;
    // But also some negative
    notInterested += 1;
  }

  // --- Data drives credibility ---
  if (hasData) {
    favorite += 1;
    repost += 2;
    shareCopyLink += 2;
    shareDm += 1;
    share += 1;
  }

  // --- Stories drive dwell ---
  if (hasStory) {
    dwell += 2;
    dwellTime += 2;
    profileClick += 2;
    followAuthor += 1;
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
    photoExpand += 2; // video thumbnails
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
    // Reduce positive signals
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
    reply += 2; // controversy drives replies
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

function computeCompositeScore(signals: SignalScores): number {
  // Weighted composite — mirrors the algorithm's weighted scorer concept.
  // Positive signals contribute positively, negative signals subtract.
  // Weights are heuristic estimates since actual weights are not disclosed.
  const positiveScore =
    signals.favorite * 12 +
    signals.reply * 10 +
    signals.repost * 12 +
    signals.photoExpand * 3 +
    signals.click * 4 +
    signals.profileClick * 5 +
    signals.videoView * 5 +
    signals.share * 10 +
    signals.shareDm * 12 +
    signals.shareCopyLink * 10 +
    signals.dwell * 6 +
    signals.dwellTime * 4 +
    signals.quote * 8 +
    signals.quotedClick * 3 +
    signals.followAuthor * 15;

  const negativeScore =
    signals.notInterested * 40 +
    signals.block * 60 +
    signals.mute * 50 +
    signals.report * 70;

  // Max possible positive ~1160, max negative ~2200
  // Normalize to 0-100 scale
  const raw = positiveScore - negativeScore;
  const maxPositive = 10 * (12 + 10 + 12 + 3 + 4 + 5 + 5 + 10 + 12 + 10 + 6 + 4 + 8 + 3 + 15); // 1190
  const normalized = ((raw + 500) / (maxPositive + 500)) * 100;

  return Math.max(0, Math.min(100, Math.round(normalized)));
}

function generateSuggestions(text: string, signals: SignalScores, hook: HookAnalysis, format: string, media: MediaOptions = {}): string[] {
  const suggestions: string[] = [];

  // Hook
  if (hook.type === "none") {
    suggestions.push("Add a stronger opening hook — start with a question, bold claim, data point, or story");
  } else if (hook.strength < 6) {
    suggestions.push("Strengthen your hook — make the first line shorter and punchier");
  }

  // Dwell time
  if (signals.dwell < 5 && text.length < 100) {
    suggestions.push("Add more substance — longer tweets with real insight increase dwell time signals");
  }

  // Line breaks
  if (text.length > 100 && !text.includes("\n")) {
    suggestions.push("Break into multiple lines — improves scannability and dwell time");
  }

  // Reply triggers
  if (signals.reply < 5) {
    suggestions.push("Add a question or invite opinions to drive replies (a strong algorithm signal)");
  }

  // Shareability
  if (signals.share < 5 && signals.shareDm < 4) {
    suggestions.push("Make it more shareable — tips, frameworks, surprising data, or \"save this\" content drive DM shares and copy-link shares");
  }

  // Media
  if (!media.image && !media.video) {
    if (signals.photoExpand < 3 && MEDIA_SUGGESTION_PATTERNS.some((p) => p.test(text))) {
      suggestions.push("Attach an image or screenshot — your content references something visual, and photo_expand is a ranking signal");
    } else if (signals.photoExpand < 2) {
      suggestions.push("Consider adding an image — photo_expand and video_quality_view are both algorithm signals");
    }
  }

  // Data
  if (signals.repost < 5 && !DATA_PATTERNS.some((p) => p.test(text))) {
    suggestions.push("Include a specific number or data point — tweets with data get more reposts and saves");
  }

  // Excessive hashtags
  const hashtagCount = (text.match(/#\w+/g) || []).length;
  if (hashtagCount > 3) {
    suggestions.push(`Reduce hashtags (${hashtagCount} found) — more than 2-3 increases not_interested and mute signals`);
  }

  return suggestions;
}

function generateWarnings(text: string, signals: SignalScores): string[] {
  const warnings: string[] = [];

  if (ENGAGEMENT_BAIT_PATTERNS.some((p) => p.test(text))) {
    warnings.push("Engagement bait detected — \"like if\"/\"retweet if\" patterns increase not_interested and mute signals");
  }

  if (SPAM_PATTERNS.some((p) => p.test(text))) {
    warnings.push("Spam pattern detected — aggressive CTAs increase block and report signals");
  }

  if (signals.block >= 3) {
    warnings.push("High block risk — tone or content may trigger users to block");
  }

  if (signals.notInterested >= 5) {
    warnings.push("High not_interested risk — the algorithm will down-rank this heavily");
  }

  const capsRatio = (text.match(/[A-Z]/g) || []).length / Math.max(text.length, 1);
  if (capsRatio > 0.5 && text.length > 20) {
    warnings.push("Excessive caps detected — reads as shouting, increases mute/not_interested signals");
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
  const score = computeCompositeScore(signals);
  const suggestions = generateSuggestions(text, signals, hook, format, media);
  const warnings = generateWarnings(text, signals);

  return {
    text,
    charCount: text.length,
    wordCount: text.split(/\s+/).filter(Boolean).length,
    score,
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
    description: "Opens a thread — drives click, dwell, and follow signals",
    signals: ["click", "dwell", "dwellTime", "followAuthor", "repost"],
    template: "[Bold hook or surprising claim]\n\n[Brief context — why this matters]\n\n🧵 Here's what I found:",
    example: "Most developers don't know the X algorithm is open source.\n\nI spent 8 hours reading every line. Here's how it actually ranks your tweets.\n\n🧵",
  },
  {
    name: "Hot Take",
    description: "Polarizing opinion — drives replies, quotes, and engagement",
    signals: ["reply", "quote", "favorite", "repost"],
    template: "[Contrarian statement about common belief]\n\n[1-2 sentences of reasoning]\n\n[Optional: invitation to disagree]",
    example: "Unpopular opinion: You don't need a content strategy.\n\nJust share what you're actually learning and building. Authenticity compounds faster than any posting schedule.",
  },
  {
    name: "Data Drop",
    description: "Specific numbers/stats — drives reposts, saves, and shares",
    signals: ["repost", "shareCopyLink", "shareDm", "favorite"],
    template: "[Specific metric or result]\n\n[Context for why this matters]\n\n[Insight or takeaway]",
    example: "Our open source project went from 0 to 10K GitHub stars in 3 weeks.\n\nWe didn't mass DM anyone. We didn't buy ads.\n\nWe posted one demo video that solved a real problem. That's it.",
  },
  {
    name: "Story / Build Log",
    description: "Personal narrative — drives dwell time, profile clicks, and follows",
    signals: ["dwell", "dwellTime", "profileClick", "followAuthor"],
    template: "[What happened — start in the middle of the action]\n\n[The challenge or turning point]\n\n[What you learned or the result]",
    example: "I almost quit my startup last Tuesday.\n\nOur biggest client called to cancel. Revenue dropped 40% in one email.\n\nThen I shipped the feature I'd been procrastinating on for months. That client came back — and brought three more.",
  },
  {
    name: "Tactical Listicle",
    description: "Actionable tips — drives saves, shares, and reposts",
    signals: ["shareCopyLink", "shareDm", "repost", "favorite"],
    template: "[N] [things/tips/lessons] about [topic]:\n\n1. [Tip]\n2. [Tip]\n3. [Tip]\n...\n\n[Which one resonates? / What would you add?]",
    example: "7 things I learned reading the X algorithm source code:\n\n1. Likes are not the strongest signal — shares are\n2. DM shares are weighted separately (and heavily)\n3. Posting too often penalizes you (author diversity scorer)\n4. Videos need to be long enough to count\n5. The algorithm is fully personalized per user\n6. Original posts beat retweets\n7. Dwell time = how long someone pauses to read\n\nWhich one surprised you?",
  },
  {
    name: "Question / Poll",
    description: "Direct question — drives replies and conversation",
    signals: ["reply", "quote", "click", "dwell"],
    template: "[Thought-provoking question about something your audience cares about]\n\n[Optional: your take or constraints]\n\n[Optional: A or B?]",
    example: "What's the most underrated skill in tech right now?\n\nNot coding. Not AI prompting.\n\nSomething nobody talks about but everyone who's successful seems to have.",
  },
  {
    name: "Contrarian Reframe",
    description: "Flips conventional wisdom — drives quotes, replies, and profile clicks",
    signals: ["quote", "reply", "profileClick", "followAuthor"],
    template: "Everyone says [common belief].\n\nBut [contrarian observation with evidence].\n\n[Reframed conclusion]",
    example: "Everyone says \"post consistently.\"\n\nBut the accounts growing fastest post 3x/week with substance, not 3x/day with filler.\n\nThe algorithm rewards engagement rate, not volume. One great tweet > ten mediocre ones.",
  },
  {
    name: "Before/After",
    description: "Transformation narrative — drives media engagement and saves",
    signals: ["photoExpand", "shareCopyLink", "favorite", "repost"],
    template: "[Time period] ago: [before state]\n\nToday: [after state]\n\n[What changed / what I did differently]\n\n[Attach before/after image]",
    example: "6 months ago: 200 followers, tweets getting 3 likes\n\nToday: 15K followers, posts averaging 500+ likes\n\nThe only thing I changed: I stopped tweeting about what I think and started tweeting about what I've done.",
  },
];
