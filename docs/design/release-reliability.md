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
