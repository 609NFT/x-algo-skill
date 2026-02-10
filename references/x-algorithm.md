# X Algorithm Reference

Distilled from the [xai-org/x-algorithm](https://github.com/xai-org/x-algorithm) open source release.

## System Overview

The "For You" feed is powered by **Phoenix**, a Grok-based transformer that predicts engagement probabilities for every tweet-user pair. Tweets are scored, ranked, and filtered through a multi-stage pipeline.

**Two sources feed the pipeline:**
1. **In-Network (Thunder)** — Posts from accounts you follow
2. **Out-of-Network (Phoenix Retrieval)** — Posts discovered from a global corpus via a two-tower retrieval model

Both sources are ranked together by Phoenix.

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
- Each of the 19 signals has a weight (`weight_i`)
- Positive actions (like, reply, repost, share, etc.) have **positive weights**
- Negative actions (block, mute, report, not_interested) have **negative weights**
- Probabilities come from Phoenix transformer predictions via `sigmoid(logits)`

The actual weight values are **not disclosed** in the open source release (excluded for security). The weight parameters are:

```
FAVORITE_WEIGHT, REPLY_WEIGHT, RETWEET_WEIGHT, PHOTO_EXPAND_WEIGHT,
CLICK_WEIGHT, PROFILE_CLICK_WEIGHT, VQV_WEIGHT, SHARE_WEIGHT,
SHARE_VIA_DM_WEIGHT, SHARE_VIA_COPY_LINK_WEIGHT, DWELL_WEIGHT,
QUOTE_WEIGHT, QUOTED_CLICK_WEIGHT, CONT_DWELL_TIME_WEIGHT,
FOLLOW_AUTHOR_WEIGHT, NOT_INTERESTED_WEIGHT, BLOCK_AUTHOR_WEIGHT,
MUTE_AUTHOR_WEIGHT, REPORT_WEIGHT
```

Negative scores are normalized:
```
if score < 0:
    score = (score + NEGATIVE_WEIGHTS_SUM) / WEIGHTS_SUM * NEGATIVE_SCORES_OFFSET
else:
    score = score + NEGATIVE_SCORES_OFFSET
```

## Post-Scoring Adjustments

### Author Diversity Scorer

Prevents feed domination by a single author. Uses exponential decay:

```
multiplier(position) = (1 - floor) * decay^position + floor
```

- 1st post by an author: multiplier = 1.0
- 2nd post: multiplier = decay + floor (significantly reduced)
- 3rd post: multiplier = decay^2 + floor (further reduced)

**Implication:** Posting too frequently dilutes your own reach. Space out posts.

### Out-of-Network Scorer

Posts from accounts the user does NOT follow receive a discount:

```
out_of_network_score = score * OON_WEIGHT_FACTOR
```

**Implication:** In-network content has an inherent advantage. Growing followers matters. But viral out-of-network content can still break through if engagement signals are strong enough.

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
