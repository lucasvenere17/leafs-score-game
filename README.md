# Leafs Score Game

Lucas, Connie and Marc's Maple Leafs final-score game. Live scores, schedule and rosters come from the NHL's public API (`api-web.nhle.com`); guesses and PINs are stored in Upstash Redis.

## Rules (as coded in `lib/rules.ts`)

| Guess | When | Points |
| --- | --- | --- |
| Final score | Before puck drop (locks when the game goes live) | 3 for exact |
| Final score again | During the 2nd intermission only | 1 for exact |
| Overtime goal scorer (either team) | Opens when regulation ends tied, locks 1 minute into OT | 1 |

- Score guesses are judged on the official final, so a shootout win after 2-2 counts as 3-2.
- Shootouts never give a scorer point.
- Other players' guesses stay hidden until that window locks (`HIDE_UNTIL_LOCK` in `lib/config.ts`).
- Points are scored automatically when the game goes final.

## Deploy (free, about 5 minutes)

1. Go to [vercel.com/new](https://vercel.com/new), sign in with GitHub, and import the `leafs-score-game` repo. Keep all defaults and click **Deploy**.
2. In the new Vercel project, open **Storage** → **Create Database** → **Upstash for Redis** (free plan) → connect it to this project. This adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` environment variables.
3. Open **Deployments**, click the **⋯** on the latest deployment and choose **Redeploy** so it picks up the database.
4. Open your `*.vercel.app` link, share it with Connie and Marc, and have each person tap their name and pick a PIN.

Optional: set a `SESSION_SECRET` environment variable (any long random string). Without it, one is generated and kept in the database.

## Admin (Lucas)

- On any finished game page, Lucas sees **Enter past guesses** to backfill guesses from the group chat.
- On the sign-in page, Lucas can reset anyone's PIN.

## Local development

```bash
npm install
npm run dev            # uses .data/db.json instead of Redis
npm test               # rules and scoring tests
```

To rehearse a game without a real one, run the mock NHL API and switch phases:

```bash
node scripts/mock-nhl.mjs
NHL_API_BASE=http://localhost:4010/v1 npm run dev
curl localhost:4010/phase/int2   # pre | p1 | int2 | p3 | endreg | ot | otgoal | final | finalso
```
