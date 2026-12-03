# Release availability and plaza framing

## Release availability

- Deploy a complete release directory and verified class photos for the current and featured releases with the Worker assets. Generate them with the repository-scoped GitHub Actions token. Keep a previous verified snapshot when a refresh is temporarily unavailable.
- Serve ready photos for the selected release from D1 or the deployed snapshots. A cold historical release can be prepared in bounded batches. Its release notes and the GitHub archive remain accessible while preparation is in progress.
- Use a shared cooldown when GitHub limits requests. Honor the upstream retry time and retain completed results and saved progress during an outage. Return a preparation state for transient failures that leave the selected release without a photo.
- Show the release directory and notes independently of the class photo. Retain the last completed photo for the selected release. The interface can report preparation without exposing the upstream retry countdown.

## Plaza framing

- Arrange the main plaza and release stage in multiple staggered rows once the crowd outgrows a short row. Fit the camera to the crowd and viewport so figures at both edges remain visible.
- Keep the published figures, spotlight, keyboard controls, and roster selection available on desktop and narrow screens. Frame the release class photo as a group as its roster grows.

## Verification

- Load a prepared release with GitHub unavailable. Check the complete directory, selected release notes, and class photo.
- Check that an uncached release stays open while the Worker receives a GitHub limit or timeout. A later retry can resume preparation.
- Check small and large crowds on desktop and narrow viewports. Select a figure beyond the front row and return to the group view.

## Release iterations

1. Keep the scene frame and version controls available during catalog and photo preparation.
2. Add newer and older release controls alongside the full version picker.
3. Reuse roster rows during search and announce match counts in each locale.
4. Preload the versioned WebP sheet for default figures. Load the personalized renderer, merge timeline, photo comparison, and PR roundtable on demand.
5. Reuse recently verified photos across the version picker and comparison. A catalog revision change invalidates the client lookup key.
6. Render merged PRs in groups of 36. Search still covers every verified record, including those further down the list.
7. Cache complete, fresh release JSON for up to 60 seconds in the Worker location. Expose `Server-Timing` and an ETag. Pending, stale and error responses bypass this cache.
8. Send a small progress response when a pending merge list has not changed. The browser keeps the verified rows it has already received.
9. Check completed PR memberships by a D1 primary key and validate review pagination in one query. Releases written before the migration can still use the original JSON records.
10. Verify the final photo batch without writing temporary SHA rows, and continue the merge association scan in bounded batches without duplicating work under an active lease.

To verify a deployed change, inspect the public API's `Server-Timing` on repeated requests from the same Cloudflare location. Send the returned ETag on a repeat request and check for a bodyless `304`. During a pending merge build, send the received `X-Release-Progress` value as `If-Release-Progress` and check that unchanged data returns a small `202` with its retry interval.

If the default figure presets or rendering change, open `/scripts/release-atlas.html` in the Vite dev server and replace `src/assets/release-class-atlas.webp` with the exported sheet. The build fingerprints the asset for immutable caching.
