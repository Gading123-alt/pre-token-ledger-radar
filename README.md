# PRE-TOKEN RADAR — value before the ticker exists

[![make.fun competition](https://make.fun/badge/token-radar-01.svg)](https://make.fun/c/token-radar-01)
[![make.fun rank](https://make.fun/badge/token-radar-01.svg?type=rank)](https://make.fun/c/token-radar-01)
[![make.fun reward](https://make.fun/badge/token-radar-01.svg?type=reward)](https://make.fun/c/token-radar-01)

A token-launch radar over the sealed DefiLlama snapshot: 240 protocols ranked
by implied value, every watchlist protocol covered, pre-token candidates
separated from tokens that already trade, and a concrete farm plan — with
cost and time — on every row.

## Value model (`lib/model.ts`)

Implied value = TVL × category peer multiple (median mcap/TVL of tokenised
peers in the same snapshot, winsorised to 0.35–4.5×) × 7-day growth tilt
(clamped ±35%) × pre-token age premium (log curve, +60% cap) × chain breadth.
Protocols whose token already trades are discounted 98% and labelled
calibration. No hardcoded names: every figure derives from the snapshot.

## Dashboard (`dashboard/`)

Sortable, filterable board (search, category, token status, watchlist-only),
confidence grades, implied-value bars, and a detail panel per protocol with
the model inputs and its farm steps. No network: data ships in `data.js`.

## Run

`MAKEFUN_OUTPUT_DIR=out node main.ts` reads `/input/snapshot.json` and writes
`board.json`, `dashboard/`, `screenshots/` and `dossier.json`. Deterministic:
same snapshot in, same bytes out, from any working directory.

Built for the make.fun token launch radar bounty. MIT licensed.
