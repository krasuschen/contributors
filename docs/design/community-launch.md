# Contributor Plaza community launch

## Share and discover

Give the homepage and figure links one default social preview made with the shipped models and Dify wordmark. Use an absolute image URL on whichever hostname serves the Worker. Keep existing figure links valid. A shared link opens on the figure, with the linked username and original contribution when it is available in the snapshot. The primary action takes the visitor to their own lookup. Editing the shared design is a secondary action. Viewing a shared story does not start a lookup on the visitor's behalf or attach the linked username to a new design.

![Default social link preview with three Dify contributor figures](../../public/brand/share-preview.jpg)

Show the repository scope and how contributor numbers are assigned. Give visitors new to the project a link to Dify's first issues. Offer community help when a contribution is missing or the index is unavailable. Keep lookup on the published snapshot in production.

## Measure the launch

Record distinct browser visits using a fresh random key in memory on each page load. Record a shared figure arrival, the first visitor-submitted lookup, its first successful result, the first successful generation of a PNG or STL or successful copy of a figure link after a successful lookup, and an X composer click. A shared author lookup does not count toward that funnel. X clicks measure intent. Use voluntarily submitted post links to confirm published posts during the pilot.

Store a compact row per observed visit in D1. Collect the random key, UTC date, initial supported language, allowlisted launch source and campaign, and milestone flags. Derive the `figure` source from a valid shared link and recognize `x`, `discord`, and `github` through `utm_source`. Record an arrival for shared figures and tagged visits. Keep `contributor_plaza_launch` as the campaign value. The payload contains no handles, contribution details, URLs, IP addresses, or free text. Honor Global Privacy Control. Keep measurement independent of the user flow, and provide an aggregate SQL report for the launch team.

Measure completion among successful lookup visits and lookup attempts among figure-link visits. These are visit-level measures. Entering a GitHub handle does not verify ownership. Probe known accounts separately and check the published snapshot age and metadata. Use the pilot to establish a baseline before setting targets.

## Launch the first cohort

Invite 10 to 20 contributors with a mix of first-contribution types, ages, and languages. Ask them to send their figure link and one sentence about their first contribution. Confirm the account and ask permission to show the figure and GitHub handle on the public plaza before using the existing curated D1 roster. Keep the person's story in their own words. Use the same contact for corrections or removal.

Use the published roster to seed the launch. Share the visual demo on X and the contributor stories on Discord. Use the registered [X announcement URL](https://dify.ai/?utm_source=x&utm_medium=organic_social&utm_campaign=contributor_plaza_launch&utm_content=launch_post) for the Dify homepage. The plaza footer uses `utm_source=contributor_plaza`, `utm_medium=referral`, and `utm_content=footer` with the same campaign. These tags distinguish the homepage's X traffic from the plaza's referrals. Use the same campaign with `utm_source=x` or `utm_source=discord` when a link goes directly to the Contributor Plaza. Check mobile and desktop link previews and use the first week to review sharing and lookup behavior.

## Acceptance

- A social crawler can fetch the page and image before running JavaScript on the initial Workers hostname and the eventual custom domain.
- Existing shared links open with the same figure. A known author has a visible GitHub source and date. Starting a new figure clears the shared identity.
- All three languages support the shared view, follow-up lookup, newcomer entry, and missing-record help.
- Duplicate milestone requests produce one count per visit. Telemetry or snapshot errors leave the figure editor usable. The report distinguishes an X click from a completed look-up or export.
- The release check detects missing metadata, a stale or incomplete snapshot, and missing known contributor records.

## Launch operations

Run `npm run launch:check -- https://your-worker.workers.dev <known-login> [more-logins]` against the deployed site. Choose checked accounts across contribution kinds and cohorts. The command exits unsuccessfully for an incomplete snapshot or one older than 36 hours. Run the same check again on the final domain.

Once a contributor confirms their handle and permission to show the figure, run `npm run --silent launch:claim -- <login> '<share-url>'` to generate the existing D1 upsert. Review its output before running it in the production D1 console. The helper prints SQL. Publishing uses the existing `public_claims` table. Use the documented roster correction procedure if someone withdraws permission.

Use the Cloudflare D1 console or run `npx wrangler d1 execute dify-contributor-plaza --remote --file docs/design/launch-report.sql` to review the last seven UTC calendar days, including the current day. Read counts alongside percentages and use complete days when comparing periods. Arrival counts cover tagged or shared links. The remaining metrics include direct visitors who performed a measured action. Report only aggregates. Treat browser telemetry as directional and confirm sample posts and lookup results with the pilot group.
