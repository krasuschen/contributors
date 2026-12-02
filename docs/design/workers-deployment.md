# Cloudflare Workers deployment

The Three.js application and contribution snapshot ship as one Worker with static assets. The Worker serves the public roster, prepares social preview metadata on the homepage, and receives anonymous launch milestones. D1 stores the indexed crowd, consented figures, and visit-level launch metrics in separate tables. A session figure remains in the browser. Sharing continues to encode the figure in the link.

GitHub Actions validates pull requests without deployment credentials. Main branch, scheduled, and manual production runs build the full GitHub snapshot, apply D1 migrations, replace the indexed crowd in one statement, and deploy the Worker. An older snapshot cannot overwrite a newer one. The deployment waits for GitHub's production environment protections when they are configured. See [contribution lookup availability](contribution-availability.md) for snapshot freshness and rollout checks.

## Runtime contract

- `GET /api/claims` returns a JSON array of `{ login, figure }` records.
- `GET /api/plaza` returns `snapshotAt`, `contributors` with GitHub handles and first contribution references, and `claims` with published figures.
- The plaza and claims endpoints accept only read requests. A roster database error returns HTTP 503 and the UI reports that the roster is unavailable.
- `POST /api/launch-events` accepts same-origin anonymous milestones. The existing migration step creates the metrics table. See the [community launch plan](community-launch.md) for the report and release check.
- Static requests use the Cloudflare assets binding. The Worker writes the absolute preview image URL into the homepage metadata on the request hostname.
- A local D1 database uses the committed migrations. With a complete local contribution snapshot, run `node scripts/prepare-roster.mjs public/data/contributions.json > /tmp/dify-plaza-roster.sql` and `npx wrangler d1 execute dify-contributor-plaza --local --file /tmp/dify-plaza-roster.sql` to populate the crowd. The deploy job fills the DB binding from the production environment variable.

## Acceptance

- The Worker serves the built app and the roster endpoint in local Wrangler.
- The indexed crowd and curated D1 figures appear in the plaza. A session join leaves the D1 roster unchanged.
- A production dry run bundles the Worker and static assets.
- The release checklist names the GitHub environment, Cloudflare account, D1 database, token scopes, and later domain attachment.

## SRE handoff

| Owner | Required for the first release |
| --- | --- |
| Cloudflare SRE | Choose the organization account and provision the Worker and D1 database named `dify-contributor-plaza`. Set the D1 UUID in the production environment variable `CLOUDFLARE_D1_DATABASE_ID`. The UUID is configuration, while the deployment token is a secret. |
| Cloudflare SRE | Issue a CI token scoped to the target account with Workers script deployment and D1 write permissions. The workflow applies migrations directly, so it needs D1 write access. A token for updating an existing Worker can use Workers Editor. Creating the Worker for the first time requires a product-level Workers Admin. |
| GitHub maintainer | Create the `production` environment. Set the `CLOUDFLARE_ACCOUNT_ID` variable and the `CLOUDFLARE_API_TOKEN` secret, then restrict production deployments to `main`. Use the team's usual reviewers if approvals are required. Environment approvals apply to scheduled refreshes as well. |
| Cloudflare SRE | Confirm the account has a `workers.dev` subdomain for the first smoke test. After deployment, check the homepage and `GET /api/claims`, then confirm Workers Logs show no database errors. |

GitHub's built-in token reads public `langgenius/dify` contribution data during indexing. The Worker has no GitHub OAuth secret, Meshy key, or Cloudflare API token at runtime.

When the final hostname is known, SRE confirms an active Cloudflare zone and attaches it as a Worker Custom Domain. The identity changing the route needs Workers Routes Write for that zone. Record the hostname in Wrangler's `routes` with `custom_domain: true`. Cloudflare creates the DNS record and certificate. Smoke-test the hostname before changing any public links.

## Curate the roster

After confirming consent for the selected design, a maintainer can run the **Contributor Plaza** workflow on `main` with the `claim_login` and `claim_url` inputs. The workflow checks that the production share link and the refreshed contribution index both match the GitHub handle, then inserts or updates the figure in D1. For a withdrawal, remove the matching claim from D1 after confirming the request. The `figure` column stores the part and palette selection object from the share link. The login is unique without regard to case.

Platform references cover release permissions, migrations, protected environments, and domain setup. [Workers permissions](https://developers.cloudflare.com/workers/authorization/workers/), [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/), [GitHub environments](https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments), [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/).
