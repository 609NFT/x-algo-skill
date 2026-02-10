# x-algo

Tweet optimization agent for [Claude Code](https://claude.com/product/claude-code) and [OpenClaw](https://openclaw.ai). Score, analyze, and craft tweets against the actual X algorithm.

## What it does

Encodes the [open-source X algorithm](https://github.com/xai-org/x-algorithm) into a CLI so your AI agent (or you) can score tweets against the 19 engagement signals the "For You" feed actually ranks on.

- **Score** any draft tweet 0-100 against all 19 algorithm signals
- **Analyze** with full signal breakdown, hook detection, and suggestions
- **Format templates** — 8 proven tweet formats with examples
- **Media flags** — `--image` and `--video` for accurate media-aware scoring
- **Anti-pattern detection** — warns about reach-killing mistakes
- **Zero dependencies** — just clone and run

## Install

### Claude Code
```bash
# From your project
mkdir -p .claude/skills
cd .claude/skills
git clone https://github.com/609NFT/x-algo-skill.git x-algo
```

### OpenClaw
```bash
# From your workspace
mkdir -p skills
cd skills
git clone https://github.com/609NFT/x-algo-skill.git x-algo
```

## Setup

**Requirements:** [Bun](https://bun.sh) runtime (or Node.js 18+ with [tsx](https://github.com/privatenumber/tsx))

No API keys. No `package.json`. No dependencies. Just clone and run.

```bash
# Without Bun
npx tsx x-algo.ts analyze "your tweet"
```

## Usage

### Natural language (just talk to Claude)
- "Optimize this tweet for virality"
- "Score this draft against the algorithm"
- "What tweet format should I use for a product launch?"
- "Rate this tweet: Unpopular opinion — most content strategies are just procrastination"

### CLI commands
```bash
cd skills/x-algo

# Full analysis — score, signals, hook, suggestions, warnings
bun run x-algo.ts analyze "Unpopular opinion: most content strategies are just procrastination"

# Quick score — one-line 0-100 with format and hook summary
bun run x-algo.ts score "7 things I learned reading the X algorithm source code:"

# Signal breakdown — all 19 signals on a 0-10 scale
bun run x-algo.ts signals "What's the most underrated skill in tech right now?"

# Format templates — 8 high-performing tweet formats with examples
bun run x-algo.ts formats

# Algorithm reference — quick lookup on scoring, signals, filters
bun run x-algo.ts reference scoring
```

### Options
```
--image       Indicate an image will be attached (boosts photo_expand, dwell, click)
--video       Indicate a video will be attached (boosts video_view, dwell, share)
--json        Structured JSON output (works with analyze, signals, formats)
```

## `--image` / `--video` Flags

The X algorithm has dedicated signals for media — `photo_expand` and `video_quality_view` — but text-only analysis can't reach them. These flags tell the engine media is planned.

```bash
# Image attached (screenshot, chart, meme)
bun run x-algo.ts analyze "Check out what I built" --image

# Video attached (demo, walkthrough, clip)
bun run x-algo.ts analyze "Watch how this works" --video

# Both
bun run x-algo.ts score "Before and after" --image --video
```

**What changes:**

| Flag | Signals boosted |
|------|----------------|
| `--image` | photo_expand +5, dwell +1, click +1, favorite +1 |
| `--video` | video_view +7, dwell +2, dwell_time +2, photo_expand +2, share +1, favorite +1 |

## The 19 Algorithm Signals

The X algorithm predicts these engagement probabilities for every tweet. The final ranking score is a weighted sum: positive signals push the score up, negative signals pull it down.

**Positive (15):**

| # | Signal | What it predicts |
|---|--------|-----------------|
| 1 | Like | Will they tap the heart? |
| 2 | Reply | Will they write a reply? |
| 3 | Repost | Will they retweet? |
| 4 | Photo Expand | Will they expand an image? |
| 5 | Click | Will they click to read more? |
| 6 | Profile Click | Will they visit the author's profile? |
| 7 | Video Quality View | Will they watch the video? |
| 8 | Share | Will they share it? |
| 9 | Share (DM) | Will they send it via DM? |
| 10 | Share (Copy Link) | Will they copy the link? |
| 11 | Dwell | Will they pause and read? |
| 12 | Dwell Time | How long will they spend reading? |
| 13 | Quote Tweet | Will they quote-tweet it? |
| 14 | Quoted Click | Will they click a quoted tweet within it? |
| 15 | Follow Author | Will they follow the author? |

**Negative (4):**

| # | Signal | What it predicts |
|---|--------|-----------------|
| 16 | Not Interested | Will they mark "not interested"? |
| 17 | Block | Will they block the author? |
| 18 | Mute | Will they mute the author? |
| 19 | Report | Will they report it? |

## File structure

```
x-algo/
├── SKILL.md              # Agent instructions (Claude reads this)
├── x-algo.ts             # CLI entry point
├── lib/
│   ├── analyze.ts        # Tweet analysis engine — 19 signal scoring
│   └── format.ts         # Telegram + JSON formatters
├── data/
│   └── .gitkeep
└── references/
    └── x-algorithm.md    # Distilled X algorithm reference
```

## How Accurate Is This?

The 19 signals, weighted scoring model, and ranking architecture come directly from the [X algorithm open-source release](https://github.com/xai-org/x-algorithm). The specific signal weights, pattern-based heuristics, and media boost values are estimates — X has not disclosed the actual model weights. Scores should be treated as directional guidance, not exact predictions.

## Limitations

- Text-only analysis — `--image`/`--video` flags indicate media presence but don't analyze the actual media content
- Signal weights are estimated, not from X's actual model weights
- Cannot predict personalization (the real algorithm personalizes per user)
- Does not account for author reputation, follower count, or posting frequency
- Scoring is directional, not a guarantee of reach

## Based On

- Algorithm source: [xai-org/x-algorithm](https://github.com/xai-org/x-algorithm)
- Skill pattern: [rohunvora/x-research-skill](https://github.com/rohunvora/x-research-skill)

## License

MIT
