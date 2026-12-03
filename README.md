# Dify Contributor Plaza

Look up your first public contribution, then make a 3D figure to mark it. [Open the Contributor Plaza](https://contributor.langgenius.app/) · [Dify on GitHub](https://github.com/langgenius/dify)

Use the [security policy](SECURITY.md) to report a vulnerability privately.

![The Contributor Plaza homepage with a trio of 3D figures and the first-contribution lookup](docs/design/images/plaza.webp)

## Make a figure

Enter a GitHub username to see their earliest public issue, pull request, or default-branch commit in Dify. The result links to the original GitHub record. The idea comes from [OpenDAL’s contributor pages](https://opendal.apache.org/community/contributors/laipz8200/).

Build a figure in the Head, Outfit, and Accessories tabs. Each part has its own color palette. Take the figure for a spin, join the current visit’s crowd, or share a link that opens with the same parts and colors. The studio is available in English, Simplified Chinese, and Japanese.

![The Figure Studio with the live preview, share controls, and hairstyle picker](docs/design/images/studio.webp)

Choose **Share on X** to preview the post and figure image. Send both through your device’s share menu if it supports files, or download the JPEG and attach it in the prefilled X composer. Published profiles also provide a personalized link preview when they have a saved figure image. A shared link opens the figure alongside the original GitHub contribution when indexed and gives visitors a way to find their own first contribution. The PNG export includes the Dify logo. A contribution lookup adds the GitHub handle, first contribution reference, and date to the export. The chronological contributor number appears when the complete index has a match. The 80 mm STL includes a pedestal and opens in a 3D slicer as a single-color model.

<details>
<summary>See the mobile layouts</summary>

<img src="docs/design/images/mobile.webp" width="365" alt="The mobile homepage with first-contribution lookup before the figure illustration"> <img src="docs/design/images/mobile-studio.webp" width="365" alt="The mobile Figure Studio with its preview, share controls, and picker tabs">

</details>

<details>
<summary>See the Release archive</summary>

![Release archive showing the version picker, Dify class photo, and searchable contributor roster](docs/design/images/release-exhibition.webp)

</details>

## Run locally

Use Node.js 24.

```sh
npm ci
npm run dev
npm test
npm run build
```

Vite development uses GitHub’s public endpoints if a complete static index is unavailable. To build the index locally, set `GITHUB_TOKEN` in the environment and run `npm run index`.

## Deploy to Cloudflare Workers

[GitHub Actions](.github/workflows/workers.yml) builds the site and contribution snapshot. Production runs apply D1 migrations and deploy the Worker with its static assets. See the [SRE handoff](docs/design/workers-deployment.md#sre-handoff) for the account, token, database, and domain setup.

Production contribution lookups use the published snapshot. Recent contributions appear after the next successful scheduled deployment. See [contribution lookup availability](docs/design/contribution-availability.md) for the launch checks.

The Release page ships with the full GitHub release directory and prepared class photos for the three most recent stable releases and the featured releases. Older photos are saved in D1 as they are prepared. Release notes stay available while a photo is being prepared. See [Release availability and plaza framing](docs/design/release-reliability.md).

The [community launch plan](docs/design/community-launch.md) covers social previews, launch metrics, and how to prepare the first curated figures. Use the [tracked Dify homepage link for the X announcement](https://dify.ai/?utm_source=x&utm_medium=organic_social&utm_campaign=contributor_plaza_launch&utm_content=launch_post).

To test the complete app locally, run:

```sh
npm run build
npx wrangler d1 migrations apply dify-contributor-plaza --local
npm run dev:worker
```

The plaza shows figures published with permission from D1. Verified Dify contributors can publish a permanent profile with a share image and their first contribution. The studio also supports private previews and draft links. See [published contributor profiles](docs/design/published-profiles.md) for the publishing, search and domain setup.

## Design and assets

Read the [page-by-page design review and screenshots](docs/design/page-by-page-review.md), the [exhibition layouts, design tokens, and performance goals](docs/design/exhibition-system.md), and the [character picker specification](docs/design/character-picker.md).

| Version | Specification |
| --- | --- |
| 1 | [Contributor lookup and Dify palette](docs/design/01-foundation.md) |
| 2 | [3D plaza and public roster](docs/design/02-plaza.md) |
| 3 | [Modular figurine studio](docs/design/03-studio.md) |
| 4 | [Sharing, printing, and languages](docs/design/04-share-print.md) |
| 5 | [Crowd spotlight, responsive finish, and release](docs/design/05-release.md) |

The studio has 53 Meshy T2 models and one empty accessory option. The [outfit art pass](docs/design/outfit-art-pass.md) adds an Expedition vest, revises the six original garments, and preserves independent clothing and sleeve colors. The [asset plan](docs/design/mesh-parts.md) records the prompts, fitting rules, and import process.

![Four fitted figures wearing a hoodie, bomber jacket, striped tee, and Expedition vest](docs/design/images/outfit-lineup.webp)

![Four assembled figures wearing spacesuits and moon boots, with star eyes and UFO hair clips](docs/design/images/space-outfits.webp)

The Dify wordmark and `#0033FF` come from the supplied Dify Design Kit.
