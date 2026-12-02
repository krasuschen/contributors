# Version 5 · A plaza ready to share

## Visual refinement

Make the studio easy to discover from the opening screen. Polish the opening, preview, section rhythm, and small-screen layout. Link claims in the roster to the figure in the crowd and make the focused figure identifiable. Give the README screenshots of the real desktop plaza and studio, plus the mobile view.

## Shipping

Keep `langgenius/dify` in the GitHub Actions workflow. Production publishes the contribution snapshot with the Worker assets. The [deployment specification](workers-deployment.md) covers the D1 roster, GitHub environment, and later custom domain. Keep every specification and illustration under `docs/design/`.

## Verification

Verify GitHub links and contribution ordering against real repository data. Test the built site under a project subpath in a browser. Exercise the nine categories, locale switches, share URL restoration, X composer URL, both downloads, and the session roster. Verify that the layout fits a small phone viewport. Record the result and identify hosting or asset work that still requires external access.

## Acceptance

- A roster selection brings the corresponding figure into view even when the list exceeds the initial scene capacity.
- A new visitor can reach the studio from the opening screen without a GitHub lookup.
- The README describes rollout settings, asset status, and the five iterations.
- The final changes are committed and pushed to the project repository.
