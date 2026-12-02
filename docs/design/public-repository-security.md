# Public repository security

## Public links

Link to the Contributor Plaza source in the footer in all three languages and link back to the live site from the README. Keep the separate link to the Dify repository used for contribution lookups.

## Browser and Worker

Limit homepage scripts, network requests, module workers, and images to the sources used by the production build. Keep the inline style attributes that drive the picker and its color swatches. Block framing, plugins, and unexpected form destinations. Add content type protection to Worker and static asset responses.

Keep the public roster read-only. Launch telemetry accepts bounded, same-origin JSON and honors Global Privacy Control. A malformed or unsupported request must finish before it reaches D1. Use a Worker rate-limit binding on valid telemetry requests before writing to D1, with an approximate threshold of 120 requests per minute per connecting IP at each Cloudflare location. Use the connecting IP only as the key for that binding.

## GitHub and credentials

Use read-only job permissions and disable checkout credential persistence. Pin third-party actions to immutable commits. Keep those pins and npm dependencies current with Dependabot. Expose the production Cloudflare token only to the remote D1 and Worker deploy steps. Keep local environment files and Meshy receipts out of Git. Follow the repository security policy to report vulnerabilities privately.

Serve the same browser policy on profile pages. Contributor subdomains can load the viewer, styles, images, and models from the configured hub origin. Keep the OAuth callback's referrer policy intact.

## Acceptance

- The public source link appears in English, Simplified Chinese, and Japanese.
- The production policy allows the 3D studio, style swatches, PNG and STL downloads, and public roster. Worker API status codes and cache headers stay intact.
- Profile pages and contributor subdomains keep the 3D viewer and share images usable. OAuth redirects preserve their cookies and referrer policy.
- The build continues to validate pull requests without accessing production Cloudflare credentials.
