# Graduation Aquarium Scene (`src/graduation-aquarium`)

Interactive 3D diorama scene (`?scene=aquarium`) for the Release Graduation page. Each contributor in a release enters the tank as a 3D animated figure whose depth, swimming speed, scale, and diving gear reflect their contribution metrics.

Every prop in the scene — the 3-tower stone keep, the reef rock dome and Easter Island Moai, the pineapple, the outflow pipe, the recovery boat, and the banana — is original geometry assembled from Three.js primitives with procedurally generated textures, containing no third-party assets, model files, logos, marks, or character designs.

For local testing without live GitHub release data, append `&demo=N` (e.g. `/graduation.html?lang=en&scene=aquarium&demo=48`) during `npm run dev`.

## Module Map

| File | Responsibility |
| --- | --- |
| `metrics.js` | Tier thresholds, depth bounds, speed/size formulas, banana growth, and boat deck layout |
| `swimmers.js` | Multi-frame 3D figure rigging (`float` / `swim`), dive gear assignment, and sprite-sheet baking |
| `stage.js` | Simulation loop, steering, banana feeding, net-gun boat capture, and hover/click picking |
| `diorama.js` | Three.js tank assembly, depth water shader, lighting, camera, and animated water props |
| `props.js` | Procedural 3D props (3-tower stone keep, reef trio, outflow pipe, recovery boat, banana) |
| `materials.js` | Procedural canvas textures (stone, roof tiles, pineapple, sand, glass water gradients) |
| `geometry.js` | World-space tank dimensions, 3/4 isometric camera framing, and pixel-to-world projection |
| `messages.js` | Trilingual (`en`, `zh-CN`, `ja`) scene copy and hints |
| `index.js` | Public scene entrypoint (`createAquarium`) wired into `graduation-scenes.js` |

## Current Tiering & Depth Rules

Thresholds in `AQUARIUM_TIERS` (`metrics.js`) are calibrated against real Dify releases (where top contributors reach 30–110+ commits). Every tier uses strictly disjoint speed bands so faster swimmers visually correspond to higher tiers:

| Tier | Key | `minCount` | Spawn Y (px) | Roam Y (px) | Speed (px/s) | Water Tint | Mode & Gear (`swimmers.js`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| L0 | `surface` | `0` (0–1) | `208–228` | `208–232` | `12–22` | `0.00` | `float` · Swim ring (surface only) |
| L1 | `snorkel` | `2` (2–4) | `272–340` | `265–345` | `28–42` | `0.05` | `swim` · Snorkel + goggles + flippers |
| L2 | `mid` | `5` (5–11) | `350–432` | `265–438` | `50–68` | `0.10` | `swim` · Scuba tank (or Helmet if Top 10) |
| L3 | `deep` | `12` (12–29) | `442–528` | `265–534` | `78–100` | `0.15` | `swim` · Scuba tank (or Helmet if Top 10) |
| L4 | `floor` | `30` (30+) | `530–606` | `265–612` | `112–142` | `0.20` | `swim` · Scuba tank (or Helmet if Top 10) |

Key invariants:
- **Surface / diver separation**: L0 floats strictly within `208–232px`; L1–L4 divers roam from `265px` down to their earned tier floor (`roamY[1]`). A clean vertical gap prevents swim-ring figures from mixing with submerged divers.
- **Top-ranked helmet cap**: The pressure helmet (`GEAR_HELMET`) is awarded by rank (`topRankedIndexes`, `HELMET_RANKS = 10`, commits descending then login ascending) for L2+ divers rather than a commit threshold, keeping extra baked atlas rows bounded regardless of release size.
- **Interactive bounds**:
  - **Banana feeding**: Click water to drop one banana (`BANANA_LIFETIME = 10s`). Only swimmers whose tier can reach the drop depth (`canReachDepth`, ±10px tolerance) chase it. Each bite grows height by `+10px`, capped at `MAX_BANANA_HEIGHT = 84px`.
  - **Recovery boat**: Click a swimmer to net them onto the open deck (`DECK_VISIBLE_CAPACITY = 12` at constant figure scale); overflow steps into the stern cabin (`+N` badge) while hull draft sinks logarithmically (`boatDraftOffset`). Click the stone keep to release everyone back into the tank.

## Current Metric Formulas (`resolveAquariumMetrics`)

Today, release snapshots only guarantee `contributor.count` (commit count) and `contributor.login`. Both speed and figure size derive from `count` by default:

1. **Speed** (bounded within `[minSpeed, maxSpeed]` of the contributor's tier):
   - Computes normalized intra-tier progress `countProgress` (`0..1`, linear for L0–L3, log-scaled for L4).
   - Fallback factor: `countProgress * 0.55 + hashFraction(login + ':speed') * 0.45`.
   - If `contributor.frequency` (`0..1`) is provided, it replaces the fallback factor directly.
2. **Volume / Size (`baseHeight`)**:
   - Base height adapts gently to crowd size without shrinking large releases into ants:
     `crowdBaseHeight(n) = clamp(sqrt(160000 / n), 40, 56)`
   - Count scale: `countScale = 1 + clamp(log2(count) / 7, 0, 1) * 0.42` (ranges `1.00–1.42`).
   - Optional commit-size bonus: if `contributor.maxCommitSize > 0`, adds
     `clamp(log10(1 + maxCommitSize) / 16, 0, 0.25)`.
   - Final multiplier is clamped to `[1.0, 1.55]`.

## Extensibility: Moving Beyond `count`

`resolveAquariumMetrics(contributor, totalContributors, index)` in `metrics.js` is the single adapter boundary between release snapshot data and scene physics. To enrich the visualization when richer GitHub metadata becomes available in `src/graduation-data.js` (or D1 snapshots), extend the contributor payload rather than scattering logic across `stage.js`:

| Future Signal | Suggested Snapshot Field(s) | Visual Dimension | How to Wire |
| --- | --- | --- | --- |
| **Commit / PR frequency** | `frequency` (`0..1`), `activeDays`, `commitsPerWeek` | Swimming speed & stroke cadence | **Already hooked**: supply normalized `frequency` (`0..1`) to drive intra-tier speed directly; optionally scale stroke frequency in `stage.js`. |
| **Change volume / LOC** | `maxCommitSize`, `linesAdded`, `linesDeleted`, `filesChanged` | Swimmer scale / silhouette weight | **Already hooked** for `maxCommitSize`; can switch to `log10(1 + additions + deletions)` or median PR diff size inside `commitBonus` (keep the `1.55x` cap so figures never overpower props). |
| **Depth / Contribution score** | `mergedPrs`, `reviews`, `issues`, `coreAreaWeight` | Vertical tier (`L0–L4`) | Replace raw `count` in `tierForCount()` with a weighted score (e.g., `prs * 3 + commits + reviews * 2`) while preserving disjoint tier speed bands. |
| **Special achievements** | `isFirstTime`, `topReviewer`, `streakWeeks` | Gear variants / accessories | Add a gear class in `swimmers.js` (`gearClassFor`), **strictly behind a fixed rank cap** (like `HELMET_RANKS`) so baked atlas memory stays constant as crowds grow. |

### Pipeline Touchpoints

1. **Snapshot / Data layer** (`src/graduation-data.js` & `scripts/`): Attach optional numeric fields (`frequency`, `maxCommitSize`, `additions`, etc.) to each contributor record. Missing fields automatically fall back to `count`-based formulas.
2. **Metrics adapter** (`src/graduation-aquarium/metrics.js`): Keep all normalization, clamping, and fallback rules pure and unit-tested in `test/graduation-aquarium.test.js`.
3. **Visual / Atlas layer** (`src/graduation-aquarium/swimmers.js`): Keep `partitionSwimmerVariants()` deduplicating by `(look, gearClass)` and baking `float` only for L0 and `swim` only for L1–L4 so texture memory scales with distinct looks rather than total headcount.

## Performance Notes for Maintainers

- **Atlas budgeting**: Unclaimed contributors share 48 preset looks (`classLooks()`). Avoid per-contributor continuous visual attributes inside baked sprite sheets (use runtime quad scaling/tinting in `stage.js` instead).
- **Static prop batching**: Multi-primitive props in `props.js` (`buildBarracks`, `buildReefTrio`) merge static geometry per material via `mergeStaticMeshes()` to keep draw calls low (~10–15 per prop). Keep animated meshes (such as the keep's `flag`) in the `keep` exclusion set.

## Testing & Local Verification

### Automated tests & build

```sh
# Aquarium unit, rigging, atlas, batching, and navigation tests (works on Node 20+)
node --test test/graduation-aquarium.test.js test/graduation-navigation.test.js test/site-navigation.test.js

# Full repository test suite (requires Node.js 24 for node:sqlite worker tests)
npm test

# Production bundle verification
npm run build
```

`test/graduation-aquarium.test.js` covers:
- Tier thresholds (`L0–L4`), strictly disjoint speed bands, and surface-vs-diver vertical isolation.
- Reserved `frequency` and `maxCommitSize` adapter hooks in `resolveAquariumMetrics()`.
- Articulated figure rigging (`makeFigure(..., { articulated: true })`) and `swim` / `float` posing.
- Banana depth reachability (`canReachDepth`) and growth ceiling (`MAX_BANANA_HEIGHT`).
- Boat open-deck slot stability (`DECK_VISIBLE_CAPACITY = 12`) and cabin overflow accounting.
- Atlas variant deduplication (`partitionSwimmerVariants`) and the fixed `HELMET_RANKS = 10` cap.
- Static geometry batching (`buildBarracks` ≤ 15 meshes with live `flag`, `buildReefTrio` ≤ 10 meshes).

### Interactive browser verification (dev mock)

When local Worker APIs are not running, use the dev-only `?demo=N` query flag (`src/graduation-demo.js`, disabled in production builds):

```sh
npm run dev
```

Open any of these URLs:
- Normal crowd: `http://127.0.0.1:5173/graduation.html?lang=en&scene=aquarium&demo=48`
- Large-release stress test: `http://127.0.0.1:5173/graduation.html?lang=zh-CN&scene=aquarium&demo=300`
- Locale check: switch `lang=en`, `lang=zh-CN`, `lang=ja`

Manual interaction checklist:
1. **Hover & roster sync**: Hover a swimmer for name/count tooltip; click a roster row to focus/capture without breaking passive initial load.
2. **Net-gun capture & release**: Click multiple swimmers to net them onto the boat deck (verify constant size up to 12, then `+N` cabin badge and hull draft); click the 3-tower stone keep to release everyone back into the tank.
3. **Banana feeding**: Click underwater at shallow vs. deep depths to confirm only tiers able to reach that depth chase the banana and stop growing at `MAX_BANANA_HEIGHT`.
4. **Pause / Resume**: Toggle the scene pause button and verify animation halts and resumes cleanly.
