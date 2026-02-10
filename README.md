# x-algo-skill

An open-source AI agent skill that helps craft tweets optimized for virality, based on the [X algorithm open-source release](https://github.com/xai-org/x-algorithm).

The X "For You" feed ranks tweets using a Grok-based transformer that predicts 19 engagement signals per tweet. This skill encodes that knowledge into a CLI tool and an agent-readable methodology so AI agents can analyze, score, and optimize tweets against the actual algorithm.

## Setup

**Requirements:** [Bun](https://bun.sh) runtime (or Node.js 18+ with [tsx](https://github.com/privatenumber/tsx))

Zero dependencies. No `package.json`. Just clone and run.

```bash
git clone https://github.com/609NFT/x-algo-skill.git
```

### Without Bun

```bash
npx tsx x-algo.ts analyze "your tweet"
```

## Usage

### Analyze a draft tweet

```bash
bun run x-algo.ts analyze "Unpopular opinion: most content strategies are just procrastination"
```

Returns: composite score (0-100), all 19 signal scores, format detection, hook analysis, suggestions, and warnings.

### Quick score

```bash
bun run x-algo.ts score "7 things I learned reading the X algorithm source code:"
```

Returns: one-line score with format and hook summary.

### Signal breakdown

```bash
bun run x-algo.ts signals "What's the most underrated skill in tech right now?"
```

Returns: detailed breakdown of all 19 algorithm signals (0-10 scale).

### Tweet format templates

```bash
bun run x-algo.ts formats
```

Returns: 8 high-performing tweet formats with templates and examples (thread starter, hot take, data drop, story, listicle, question, contrarian reframe, before/after).

### Algorithm reference

```bash
bun run x-algo.ts reference scoring
bun run x-algo.ts reference signals
bun run x-algo.ts reference filters
```

### Media flags

If your tweet will include an image or video, pass the flag for a more accurate score:

```bash
bun run x-algo.ts analyze "Check out what I built" --image
bun run x-algo.ts analyze "Watch this demo" --video
bun run x-algo.ts score "Before and after" --image --video
```

`--image` boosts photo_expand, dwell, click, and favorite signals. `--video` unlocks the video_quality_view signal (otherwise stuck at 0) and boosts dwell, share, and favorite.

All commands support `--json` for structured output.

## The 19 Algorithm Signals

The X algorithm predicts these engagement probabilities for every tweet. The final ranking score is a weighted sum: positive signals push the score up, negative signals pull it down.

### Positive Signals (15)

| # | Signal | Description |
|---|--------|-------------|
| 1 | Like | Will the user tap the heart? |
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
| 14 | Quoted Click | Will they click on a quoted tweet within it? |
| 15 | Follow Author | Will they follow the author? |

### Negative Signals (4)

| # | Signal | Description |
|---|--------|-------------|
| 16 | Not Interested | Will they mark "not interested"? |
| 17 | Block | Will they block the author? |
| 18 | Mute | Will they mute the author? |
| 19 | Report | Will they report it? |

## For AI Agents

This skill is designed to be used by AI agents via the `SKILL.md` manifest. Clone it into your skills directory and the agent will automatically discover it.

### [Claude Code](https://claude.com/product/claude-code)

Clone into your Claude Code skills directory:

```bash
cd ~/.claude/skills
git clone https://github.com/609NFT/x-algo-skill.git
```

Claude Code reads the `SKILL.md` manifest and can run all CLI commands — including `--image` and `--video` flags — to analyze and iterate on tweets within your conversation.

### [OpenClaw](https://openclaw.ai/)

Clone into your OpenClaw skills directory:

```bash
cd ~/openclaw/skills
git clone https://github.com/609NFT/x-algo-skill.git
```

OpenClaw discovers the skill automatically and can use it across any connected chat interface (Telegram, Discord, Slack, etc.) to optimize tweets on request.

### What the agent gets

The `SKILL.md` provides:
- Complete CLI reference with all flags
- Step-by-step viral tweet methodology
- Signal-by-signal optimization guidance
- Anti-patterns to avoid
- Format templates with examples

## How Accurate Is This?

The 19 signals, weighted scoring model, and ranking architecture come directly from the [X algorithm open-source release](https://github.com/xai-org/x-algorithm). The specific signal weights, pattern-based heuristics, and media boost values are estimates — X has not disclosed the actual model weights. Scores should be treated as directional guidance, not exact predictions.

## Based On

- Algorithm source: [xai-org/x-algorithm](https://github.com/xai-org/x-algorithm)
- Skill pattern: [rohunvora/x-research-skill](https://github.com/rohunvora/x-research-skill)

## License

MIT
