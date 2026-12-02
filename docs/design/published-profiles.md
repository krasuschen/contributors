# Published contributor profiles

## Eligibility and ownership

Sign in with GitHub to publish. The Worker verifies the account using GitHub’s user endpoint and checks its login against the complete Dify contribution snapshot. Typing a GitHub handle in the lookup form never grants publishing rights. The authorization redirect retains the draft. The contributor confirms publication after returning to the studio.

Store the authenticated numeric GitHub ID as the owner in D1. Preserve the username used for the first publication as the permanent profile address. Later updates from the same account retain that address. Use the numeric ID as the address when the username is reserved. Treat preexisting, consented roster entries as public, and provide a profile page when their first contribution is in the index.

## Sharing and revisiting

The permanent path is `/figures/<github-login>`. After Cloudflare is ready, `https://<github-login>.<plaza-host>/` is canonical and the path redirects to it. An opened profile shows the published figure, first contribution and contributor number without requiring sign-in or JavaScript. A link opens the published selection in the 3D studio. Draft links continue to restore the selection encoded in the original URL.

Generate a 1200 by 630 JPEG from the studio’s 3D view with the Dify mark and contribution details. Store the selection, contribution and bounded JPEG together. A public image URL uses the figure revision so social crawlers can refresh the card when the owner publishes an update. The X composer link on a public profile carries a localized caption and the permanent URL. X can fetch that URL to show the figure’s image. The public profile also provides the JPEG so visitors can attach it directly in X. For earlier profiles without a saved JPEG, the X action opens the studio’s share dialog to generate the figure image in the browser.

## Search and discovery

Serve readable profile HTML, concrete titles and descriptions, canonical links, language alternates, a sitemap and ProfilePage structured data. Include the original GitHub source, contribution date and repository name in visible text. Include only published profiles and the plaza homepage in the sitemap. Invalid or unpublished URLs return 404. Search and answer engines decide when to discover and surface pages.

## Deployment

The GitHub organization owner registers a GitHub OAuth app named **Dify Contributor Plaza**. Set its homepage to `https://contributor.langgenius.app/` and its authorization callback to `https://contributor.langgenius.app/api/github/callback`. A Cloudflare maintainer adds `GITHUB_OAUTH_CLIENT_ID` and `GITHUB_OAUTH_CLIENT_SECRET` under **Settings → Variables and Secrets** on the production `dify-contributor-plaza` Worker and deploys the change. Authorization uses no repository scopes. The Worker discards the GitHub access token after identifying the account.

Check `https://contributor.langgenius.app/api/github/session` in a signed-out browser. Publishing is configured when it returns `{"available":true,"member":null}`. An authorized contributor can then sign in, review the restored draft, and publish once. Confirm that their profile and figure appear in the plaza. This check publishes the contributor's chosen figure publicly.

Cloudflare SRE sets up a proxied wildcard DNS record, the `*.contributor.langgenius.app/*` Worker route, and an edge TLS certificate covering `*.contributor.langgenius.app`. Set the GitHub `production` environment variable `PROFILE_SUBDOMAINS` to `true` after checking HTTPS on a profile hostname. Redeploy to make the new URLs canonical. Stable path links work before the wildcard rollout and redirect afterward. D1 migrations run through the existing deploy workflow.

Register the `langgenius.app` domain property with Google Search Console and submit the plaza sitemap after deployment. Search engines need access to profile routes and the versioned image URLs.

## Acceptance

- Signing in as a non-contributor cannot create or overwrite a D1 profile.
- Publishing twice from the same account updates its figure at the same address. Opening an older link still shows the latest figure.
- Public HTML, preview image, sitemap, profile links and the figure page work without a browser session.
- Existing shared links, roster entries and PNG and STL exports continue to work.
