# Contribution lookup availability

## Visitor behavior

Production lookups use the complete contribution snapshot for the configured repository. A matching username returns its indexed first contribution and contributor number. An absent username gets an index-specific message that explains the wait for the next refresh. A missing, invalid, or incomplete snapshot shows a temporary availability message. Opening a shared figure follows the same rules. Vite development can use GitHub directly when a complete snapshot is unavailable.

## Refresh and deployment

GitHub Actions builds the complete snapshot on production runs and on the existing daily schedule. The snapshot is published with the Cloudflare Worker assets. The fetch and deployment schedule is independent of visitor traffic. If indexing fails, the workflow stops before deploy and the live site continues serving its last deployed snapshot. Production environment approval rules also apply to scheduled deployments.

Verify a launch by checking that `/data/contributions.json` has the configured repository, `complete: true`, a recent `generatedAt`, and a populated `contributors` object. Look up a known contributor and then a username absent from the snapshot. Both requests must complete without the browser contacting `api.github.com`. Simulate the snapshot failing to load and check that the page shows the availability message and keeps the studio usable.

GitHub quotas affect the background indexing job. Check the workflow for failures or pending production approvals if the published snapshot has missed its scheduled refresh. [GitHub API limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) and [Cloudflare Static Assets headers](https://developers.cloudflare.com/workers/static-assets/headers/).
