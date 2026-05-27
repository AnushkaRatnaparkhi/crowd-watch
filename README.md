# Crowd Watch

Crowd Watch is a Devvit moderation tool that helps moderators quickly review possible coordinated activity, brigading-like behavior, spam bursts, vote/report manipulation language, and dogpiling patterns inside Reddit threads.

It is designed as an evidence-structuring assistant. It does not remove content, ban users, report threads, or make definitive accusations.

## What It Does

Crowd Watch adds a moderator post-menu action called **Crowd Watch**. When a moderator runs it on a post, the tool scans the thread and returns a compact Reddit Form with:

- Primary detected pattern, such as `Coordinated promotion / flooding`, `Possible vote manipulation`, `Repetitive spam burst`, or `Possible reply-chain dogpiling behavior`
- Signal strength: Low, Moderate, or High
- Key evidence bullets for why the thread was flagged
- Activity burst metrics
- Participant concentration signals
- Repeated terms, promotion patterns, domains, and coordination-style phrasing
- Nested reply-chain and dogpiling signals
- Suspicious example comments
- A copy-ready structured report for moderator notes or escalation context

## Signal Categories

Crowd Watch analyzes:

- **Thread activity:** comment velocity, burst windows, short-window spikes
- **Participation:** low-karma participation, new accounts, no recent subreddit activity
- **Concentration:** single-user floods and very small participant sets
- **Coordination patterns:** repeated slogans, promotion phrases, vote/report language, repeated domains
- **Topic drift:** shifts away from the original thread topic toward promotion, hostility, or swarm behavior
- **Reply chains:** nested replies, reply swarms, dogpiling patterns, deeply nested chains, replies targeting a single participant

## Moderation-Safe Design

Crowd Watch uses careful language:

- "possible coordinated activity"
- "possible dogpiling patterns"
- "may warrant moderator review"

It never:

- auto-bans users
- auto-removes content
- auto-reports threads
- claims definitive brigading or misconduct

## Project Structure

```text
src/
  index.ts              Main Hono server entry
  routes/
    menu.ts             Crowd Watch menu route and Reddit Form UI
  core/
    threadScan.ts       Thread analysis and signal computation
devvit.json             Devvit app configuration
```

## Devvit Configuration

The app defines one moderator post menu item:

- Label: `Crowd Watch`
- Endpoint: `/internal/menu/crowd-watch`
- Location: post
- User type: moderator

Permissions:

- Reddit API
- Redis

## Running Locally

Install dependencies:

```bash
npm install
```

Log in to Devvit:

```bash
npm run login
```

Start a playtest session:

```bash
npm run dev
```

Then open a post in the configured development subreddit and choose **Crowd Watch** from the moderator post menu.

## Validation

Run the local checks before submitting:

```bash
npm run type-check
npm run lint
npm run build
```

## Deployment

Upload a new app version:

```bash
npm run deploy
```

Publish when ready:

```bash
npm run launch
```

## Notes

Crowd Watch is intentionally signal-based. Its output is meant to reduce moderator cognitive load and help structure evidence during suspicious thread investigations. Final moderation decisions remain with human moderators.
