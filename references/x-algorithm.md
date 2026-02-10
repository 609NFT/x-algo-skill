# X Algorithm Reference

Distilled from the [twitter/the-algorithm](https://github.com/twitter/the-algorithm) and [twitter/the-algorithm-ml](https://github.com/twitter/the-algorithm-ml) open source release (April 2023).

## System Overview

The "For You" feed uses a multi-stage funnel:

1. **Candidate Sourcing** — ~50% in-network (Earlybird search index), ~50% out-of-network (UTEG/TweetMixer/FRS)
2. **Light Ranker (Earlybird)** — Logistic regression pre-filter
3. **Heavy Ranker (MaskNet)** — Multi-task deep neural network, predicts engagement probabilities using 2,176 features
4. **Heuristic Rescoring** — Multiplicative adjustments for diversity, freshness, feedback fatigue
5. **Filtering** — Age filters, deduplication, visibility rules

The heavy ranker uses a Parallel MaskNet architecture (4 blocks, 1024-dim) with shared backbone and per-task towers (`[256, 128, 1]`).

## The 19 Engagement Signals

Phoenix predicts 19 action probabilities per candidate tweet per user. The final ranking score is a weighted sum of these predictions.

### Positive Signals (drive ranking up)

| # | Signal | Code Name | What It Means |
|---|--------|-----------|---------------|
| 1 | **Like** | `favorite_score` | User will tap the heart |
| 2 | **Reply** | `reply_score` | User will write a reply |
| 3 | **Repost** | `repost_score` | User will retweet |
| 4 | **Photo Expand** | `photo_expand_score` | User will tap to expand an image |
| 5 | **Click** | `click_score` | User will click on the tweet to read more |
| 6 | **Profile Click** | `profile_click_score` | User will tap the author's profile |
| 7 | **Video Quality View** | `vqv_score` | User will watch a video past the quality threshold (only applies if video exceeds `MIN_VIDEO_DURATION_MS`) |
| 8 | **Share** | `share_score` | User will share the tweet (any method) |
| 9 | **Share via DM** | `share_via_dm_score` | User will send the tweet to someone in DMs |
| 10 | **Share via Copy Link** | `share_via_copy_link_score` | User will copy the tweet link |
| 11 | **Dwell** | `dwell_score` | User will pause and read (binary: did they dwell?) |
| 12 | **Dwell Time** | `dwell_time` | Continuous: predicted seconds spent reading |
| 13 | **Quote Tweet** | `quote_score` | User will quote-tweet it |
| 14 | **Quoted Click** | `quoted_click_score` | User will click on a quoted tweet within it |
| 15 | **Follow Author** | `follow_author_score` | User will follow the author after seeing the tweet |

### Negative Signals (drive ranking down)

| # | Signal | Code Name | What It Means |
|---|--------|-----------|---------------|
| 16 | **Not Interested** | `not_interested_score` | User will tap "Not interested in this post" |
| 17 | **Block Author** | `block_author_score` | User will block the author |
| 18 | **Mute Author** | `mute_author_score` | User will mute the author |
| 19 | **Report** | `report_score` | User will report the tweet |

## Scoring Formula

```
Final Score = SUM(weight_i * P(action_i))
```

Where:
- Each engagement head has a weight (`weight_i`)
- Positive actions have **positive weights**
- Negative actions have **negative weights**
- Probabilities come from the model's prediction heads via `sigmoid(logits)`

### Published Production Weights (twitter/the-algorithm, April 2023)

The actual model uses 10 engagement prediction heads with these published weights:

| Model Head | Weight | Description |
|-----------|--------|-------------|
| `is_favorited` | **0.5** | User likes the tweet |
| `is_retweeted` | **1.0** | User retweets |
| `is_replied` | **13.5** | User writes a reply |
| `is_profile_clicked_and_profile_engaged` | **12.0** | User visits profile AND engages |
| `is_video_playback_50` | **0.005** | User watches 50%+ of video |
| `is_replied_reply_engaged_by_author` | **75.0** | User replies AND author engages back (highest positive) |
| `is_good_clicked_convo_desc_favorited_or_replied` | **11.0** | User clicks into convo and likes/replies |
| `is_good_clicked_convo_desc_v2` | **10.0** | User clicks into convo and stays 2+ minutes |
| `is_negative_feedback_v2` | **-74.0** | User clicks "show less", blocks, or mutes |
| `is_report_tweet_clicked` | **-369.0** | User reports the tweet (heaviest penalty) |

### Negative Score Normalization

From `NaviModelScorer.computeWeightedModelScore`:
```
if combinedScoreSum < 0:
    score = (combinedScoreSum + negativeModelWeightsSum) / modelWeightsSum * Epsilon
else:
    score = combinedScoreSum + Epsilon
```
Where `Epsilon = 0.001`. Negative scores are compressed to `[0, 0.001]` range.

### Key Insight

Conversation is everything. Reply_engaged_by_author (75.0x) is 150x more valuable than a like (0.5x). The algorithm overwhelmingly rewards tweets that spark genuine back-and-forth discussion.

## Post-Scoring Adjustments

### Heuristic Rescoring (Multiplicative)

After the model score, a chain of multipliers is applied:

```
finalScore = modelScore * product(all_rescorer_factors)
```

### Out-of-Network Discount

- **Default factor:** `0.75`
- Applied to ALL tweets from accounts you don't follow
- In-network tweets get `1.0` (no discount)

**Implication:** In-network content has a 33% advantage. Growing followers matters.

### Reply Discount

- **Default factor:** `0.75`
- Applied to ALL reply tweets (any tweet with `InReplyToTweetId`)

**Implication:** Original tweets inherently rank higher than replies.

### Author Diversity Scorer

Prevents feed domination by a single author. Uses exponential decay:

```
multiplier(position) = (1 - floor) * decay^position + floor
```

**Default parameters:** `decay = 0.5`, `floor = 0.25`

| Author's Nth Tweet | Multiplier |
|---|---|
| 1st | 1.0 |
| 2nd | 0.625 |
| 3rd | 0.4375 |
| 4th | 0.34375 |
| 5th+ | ~0.25 (floor) |

**Implication:** Posting too frequently dilutes your own reach. Space posts 2+ hours apart.

### Feedback Fatigue

When a user clicks "See Fewer" on an author:

| Days Since Feedback | Multiplier |
|---|---|
| 0 | 0.2 |
| 35 | 0.4 |
| 70 | 0.6 |
| 105 | 0.8 |
| 140+ | 1.0 (fully recovered) |

### Control AI (Show More / Show Less)

- **"Show Less"** reduces score to `0.05` (5% of original)
- **"Show More"** boosts score by `20.0x`

## Pre-Scoring Filters (12 Stages)

Before scoring, tweets pass through these filters (any can eliminate a tweet):

1. **DropDuplicatesFilter** — Remove duplicate tweets
2. **CoreDataHydrationFilter** — Remove tweets that failed data enrichment
3. **AgeFilter** — Remove tweets older than `MAX_POST_AGE`
4. **SelfTweetFilter** — Remove user's own tweets from their feed
5. **RetweetDeduplicationFilter** — If multiple people retweeted the same thing, keep one
6. **IneligibleSubscriptionFilter** — Filter premium content user can't access
7. **PreviouslySeenPostsFilter** — Remove tweets user already saw
8. **PreviouslyServedPostsFilter** — Remove tweets already served in feed
9. **MutedKeywordFilter** — Remove tweets containing user's muted keywords
10. **AuthorSocialgraphFilter** — Remove tweets from blocked/muted authors
11. **VFFilter** (post-selection) — Remove deleted, spam, or violating content
12. **DedupConversationFilter** (post-selection) — Deduplicate within conversations

**Implications:**
- Freshness matters (AgeFilter)
- Don't use commonly muted keywords
- Content policy violations get filtered (VFFilter)
- Reposted content deduplicates — original posts have an advantage

## Phoenix Transformer Architecture

- **Model:** Grok-based transformer (ported from xAI's Grok-1)
- **Normalization:** RMSNorm (not LayerNorm)
- **Position encoding:** Rotary Position Embeddings (RoPE)
- **Attention:** Grouped Query Attention (GQA) with logit capping at 30.0
- **FFN:** SwiGLU (gelu(W1*x) * Wv(x))
- **Key innovation:** Candidate isolation mask — each candidate tweet attends to user context and engagement history but NOT to other candidate tweets. This makes scores independent and cacheable.

### Input Representation

The model processes:
1. **User embedding** — Hash-based, projected to model dimension
2. **Engagement history** — Recent posts user engaged with, each encoded as: post hash + author hash + action embedding (multi-hot: which actions the user took) + product surface embedding
3. **Candidate tweets** — Each encoded as: post hash + author hash + product surface embedding

### Retrieval Stage (Two-Tower)

Before ranking, a retrieval model narrows millions of candidates to thousands:
- **User Tower:** Transformer that encodes user + history → normalized user embedding
- **Candidate Tower:** 2-layer MLP that encodes post + author → normalized candidate embedding
- **Retrieval:** Dot product similarity, top-K via approximate nearest neighbor search

## Key Takeaways for Viral Tweets

1. **Maximize positive engagement signals** — Especially likes, reposts, replies, shares (via DM and copy-link), quote tweets, and follows
2. **Maximize dwell time** — Write content people pause to read (substance, storytelling, data)
3. **Trigger sharing behavior** — Content people want to send to friends (DM shares) or save (copy link) is heavily rewarded
4. **Include media** — Photos trigger photo_expand signal; videos trigger vqv_score (if long enough)
5. **Minimize negative signals** — Avoid content that makes people block, mute, or report you
6. **Post freshness matters** — AgeFilter removes old content; recency gives you a window
7. **Don't over-post** — Author Diversity Scorer penalizes consecutive posts from the same author
8. **Original content wins** — Retweet deduplication favors original posts over reposts
9. **The algorithm is personalized** — It predicts engagement based on each user's history, not global averages. Content that resonates with your specific audience matters more than generic viral bait.
10. **Follow growth compounds** — In-network content gets a boost over out-of-network. More followers = more in-network reach.
