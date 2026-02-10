---
name: x-algo
description: >
  Tweet optimization agent powered by the open-source X algorithm. Analyzes, scores,
  and helps craft tweets optimized for virality based on the 19 engagement signals
  the X "For You" feed actually ranks on. Use when: (1) user says "optimize tweet",
  "make this viral", "tweet score", "algorithm check", "rate this tweet",
  "x algo", "/x-algo", (2) user is drafting a tweet and wants feedback on how
  it will perform, (3) user wants to understand what makes tweets go viral,
  (4) user wants tweet format templates or engagement strategies.
  NOT for: posting tweets, reading tweets, or account management.
---

# X Algorithm Tweet Optimization

Analyze and optimize tweets based on the open-source X ranking algorithm ([xai-org/x-algorithm](https://github.com/xai-org/x-algorithm)). This skill encodes how the "For You" feed actually works — the 19 engagement signals, weighted scoring, and ranking factors — into actionable guidance for crafting tweets that perform.

For full algorithm details: read `references/x-algorithm.md`.

## CLI Tool

All commands run from this skill directory:

```bash
cd <skill-directory>
```

### Analyze

```bash
bun run x-algo.ts analyze "<tweet text>"
```

Full analysis: composite score, signal breakdown, format detection, hook analysis, suggestions, and warnings. Use this for comprehensive feedback on a draft tweet.

### Score

```bash
bun run x-algo.ts score "<tweet text>"
```

Quick one-line score (0-100) with format and hook summary. Use for fast iteration on multiple drafts.

### Signals

```bash
bun run x-algo.ts signals "<tweet text>"
```

Detailed breakdown of all 19 algorithm signals (0-10 scale each). Shows which positive signals the tweet triggers and any negative signal risks.

### Formats

```bash
bun run x-algo.ts formats
```

Lists high-performing tweet format templates with examples: thread starter, hot take, data drop, story, listicle, question, contrarian reframe, before/after.

### Reference

```bash
bun run x-algo.ts reference [topic]
```

Quick lookup on algorithm topics: `signals`, `scoring`, `filters`, `diversity`, `retrieval`, etc.

### Media Flags

All analysis commands (`analyze`, `score`, `signals`) support media flags:

```bash
bun run x-algo.ts analyze "<tweet text>" --image
bun run x-algo.ts analyze "<tweet text>" --video
bun run x-algo.ts analyze "<tweet text>" --image --video
```

Use `--image` when the tweet will include an attached image (screenshot, chart, meme, etc.). Boosts photo_expand, dwell, click, and favorite signals.

Use `--video` when the tweet will include an attached video (demo, walkthrough, clip, etc.). Unlocks the video_quality_view signal (otherwise stuck at 0) and boosts dwell, share, and favorite signals.

When crafting tweets, always consider whether media should be part of the post — then pass the appropriate flag to get an accurate score.

All commands also support `--json` for structured output.

## How the X Algorithm Works (Summary)

The "For You" feed is ranked by **Phoenix**, a Grok-based transformer model. For every tweet shown to a user, Phoenix predicts 19 engagement probabilities. The final score is:

```
Score = SUM(positive_weight_i * P(positive_action_i))
      - SUM(negative_weight_i * P(negative_action_i))
```

### The 19 Signals

**Positive (higher = better ranking):**
1. **Like** — Will they tap the heart?
2. **Reply** — Will they write a reply?
3. **Repost** — Will they retweet?
4. **Photo Expand** — Will they tap to expand an image?
5. **Click** — Will they click to read more?
6. **Profile Click** — Will they visit the author's profile?
7. **Video Quality View** — Will they watch the video? (only for videos above a minimum duration)
8. **Share** — Will they share it?
9. **Share via DM** — Will they send it to someone in DMs?
10. **Share via Copy Link** — Will they copy the link?
11. **Dwell** — Will they pause and read?
12. **Dwell Time** — How long will they spend reading?
13. **Quote Tweet** — Will they quote it?
14. **Quoted Click** — Will they click a quoted tweet within it?
15. **Follow Author** — Will they follow the author?

**Negative (trigger down-ranking):**
16. **Not Interested** — Will they tap "not interested"?
17. **Block** — Will they block the author?
18. **Mute** — Will they mute the author?
19. **Report** — Will they report the tweet?

### Other Ranking Factors

- **Author Diversity:** Exponential decay penalty for multiple posts from the same author in one feed. Posting too often = each post gets less reach.
- **Out-of-Network Discount:** Tweets from accounts the user doesn't follow get a score penalty. More followers = more in-network advantage.
- **Freshness:** AgeFilter removes tweets past a maximum age. Recency matters.
- **Original Content:** Retweet deduplication means original posts beat reposts.

## Viral Tweet Methodology

When the user asks you to craft or optimize a tweet, follow this process:

### 1. Understand the Goal

Before writing, clarify:
- What's the core message or insight?
- Who is the target audience?
- What action do you want from readers? (engagement, shares, follows)

### 2. Choose the Right Format

Select a format that matches the content. Run `bun run x-algo.ts formats` for templates.

| Content Type | Best Format | Primary Signals |
|-------------|-------------|-----------------|
| Knowledge/insight | Data drop, listicle | repost, share, copy_link |
| Opinion | Hot take, contrarian reframe | reply, quote, favorite |
| Experience | Story, before/after | dwell, profile_click, follow |
| Question | Question/poll | reply, quote, click |
| Announcement | Thread starter | click, dwell, follow |

### 3. Craft the Hook

The first line determines whether someone stops scrolling. Strong hooks:
- **Question**: "What's the most underrated skill in tech?"
- **Bold claim**: "Unpopular opinion: consistency is overrated."
- **Data point**: "Our product went from 0 to $1M ARR in 6 months."
- **Story opener**: "I almost got fired last week."
- **Listicle**: "7 things nobody tells you about fundraising:"

Weak hooks: generic statements, "I think...", "Just wanted to share...", starting with a link.

### 4. Maximize Positive Signals

For each positive signal, what drives it:

**Likes** — Clear, quotable insight. Something people agree with and want to endorse.

**Replies** — Ask a genuine question. Present something debatable. Leave room for people to add their take.

**Reposts** — Content that makes the sharer look smart/informed. Data, frameworks, curated knowledge.

**Shares (DM + Copy Link)** — "Save this" content. Tactical tips, step-by-step guides, reference material. Content people want to send to a specific person ("you need to see this").

**Dwell / Dwell Time** — Substance. Multi-line formatting. Storytelling. Content that rewards reading carefully.

**Quote Tweets** — Debatable takes. Content that invites "yes, and..." or "actually...". Frameworks people want to apply to their own context.

**Photo Expand** — Attach an image. Screenshots, charts, before/after comparisons, memes. Even text-as-image for long-form content.

**Video Quality View** — Attach a video longer than the minimum threshold. Demos, walkthroughs, results.

**Click** — Tease information. Thread starters. "Here's what I found:". Content that creates curiosity.

**Profile Click** — Demonstrate expertise or personality. Make people think "who is this person?"

**Follow Author** — Deliver unexpected value. Be the person they didn't know they needed to follow.

### 5. Minimize Negative Signals

What triggers each negative signal:

**Not Interested** — Generic content, engagement bait ("like if you agree"), excessive hashtags, content outside the user's interests, low-quality takes.

**Block** — Aggressive tone, personal attacks, unsolicited DM-style language, being abrasive.

**Mute** — Posting too frequently about the same thing, excessive self-promotion, excessive caps, repetitive content patterns.

**Report** — Spam, misleading content, harassment, policy violations.

### 6. Analyze and Iterate

Run the draft through the CLI:

```bash
bun run x-algo.ts analyze "your draft tweet"
bun run x-algo.ts analyze "your draft tweet" --image   # if attaching an image
bun run x-algo.ts analyze "your draft tweet" --video   # if attaching a video
```

Review the score, signal breakdown, and suggestions. Iterate on the draft. Target:
- Score: 60+ is good, 75+ is excellent
- No negative signal above 3/10
- At least 2-3 positive signals at 6+/10

Compare multiple versions:
```bash
bun run x-algo.ts score "version A"
bun run x-algo.ts score "version B" --image
```

### 7. Final Checklist

Before posting, verify:
- [ ] Strong hook (first line grabs attention)
- [ ] Under 280 characters (or intentionally long with line breaks)
- [ ] At least one engagement trigger (question, data, opinion, story)
- [ ] No engagement bait patterns
- [ ] No excessive hashtags (max 2-3)
- [ ] No spam-like CTAs
- [ ] Consider adding media (image, video, screenshot) — use `--image` or `--video` flag when scoring

## Anti-Patterns to Avoid

These patterns hurt your algorithm ranking:

1. **Engagement bait** — "Like if you agree", "RT for reach", "Follow for follow". Drives not_interested and mute signals.

2. **Excessive hashtags** — More than 3 hashtags reads as spam. The algorithm doesn't use hashtags for ranking; it uses content understanding.

3. **Thread padding** — Starting a 1-tweet thought as a "thread" just for engagement. Only thread when you have multiple substantive points.

4. **All caps** — Reads as shouting. Increases mute signals.

5. **Over-posting** — Author Diversity Scorer applies exponential decay. Space posts 2+ hours apart for maximum individual reach.

6. **Generic takes** — "AI is changing the world" with no specific insight. Low engagement = low ranking.

7. **Link-only tweets** — A URL with no context. Low dwell time, low engagement signals.

8. **Crypto spam patterns** — Airdrop, whitelist, giveaway language triggers spam filters and user mutes.

## File Structure

```
x-algo-skill/
├── SKILL.md           (this file)
├── x-algo.ts          (CLI entry point)
├── lib/
│   ├── analyze.ts     (tweet analysis engine — 19 signal scoring)
│   └── format.ts      (output formatters)
├── data/
│   └── .gitkeep
└── references/
    └── x-algorithm.md (distilled X algorithm reference)
```
