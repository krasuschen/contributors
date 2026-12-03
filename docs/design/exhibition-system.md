# Contributor exhibition and performance pass

## Art direction

Treat the Plaza as a small digital exhibition. Use one strong display headline, a roomy figure stage, compact caption text, and clear alignment across the sections. The Studio uses a visible work surface and a grouped tool panel with enough room for touch controls. The Release archive leads with the selected edition and its class photo while keeping the version picker and release notes close at hand.

- The editorial grid and captions take cues from [Atelier Meridian](https://dribbble.com/shots/27306724-Museum-Website-Design-Atelier-Meridian).
- The canvas and tool separation take cues from [Nixtio's Playful 3D Editor](https://dribbble.com/shots/26775364-Playful-3D-Editor-Web-App-Design) and [Creative 3D Builder](https://dribbble.com/shots/26958138-Creative-3D-Builder-Mobile-App-UI).
- Keep the Dify Design Kit wordmark and `#0033FF` as the primary action color. Use the project's own figures and illustrations. Put metadata on clearly legible, quiet surfaces.

## Tokens and layout

- Define the shared page, panel, ink, muted text, border, brand, and interaction colors in a single CSS token file. Define named typography, spacing, radius, control-size, and motion tokens next to them. Consume these in the Plaza, Studio, and Release archive.
- Use a system font stack for English, Simplified Chinese, and Japanese. Reserve tight tracking for Latin display type and keep localized headings readable. Use a monospace style for GitHub handles and release identifiers.
- Use a two-column exhibition or workbench on wide screens and a deliberate single-column reading order on narrow screens. Preserve usable focus, touch targets, anchors, and sharing links. Keep the main actions within reach in each section.
- Place first-contribution lookup before the hero artwork in the reading order. Keep the Studio preview in view on taller desktop screens while editing. When the Plaza roster reaches six entries, offer a search by GitHub handle that filters the names without changing who appears in the scene.

| Role | Tokens | Application |
| --- | --- | --- |
| Brand and actions | `--brand`, `--brand-hover`, `--accent`, `--focus-ring` | Primary actions, selected states, links, and keyboard focus |
| Surfaces and text | `--paper`, `--panel`, `--stage`, `--ink`, `--muted`, `--line`, `--line-strong` | Page, controls, figure stage, titles, secondary text, and divisions |
| Typography | `--font-body`, `--font-display`, `--font-mono`, `--type-label`, `--type-display`, `--type-section` | Localized copy, display hierarchy, and handles |
| Geometry | `--space-*`, `--space-section`, `--content-gap`, `--gutter`, `--radius-control`, `--radius-panel`, `--radius-stage`, `--control-size` | Layout rhythm, shape, and touch targets |
| Motion | `--motion-fast` | Color and border transitions with a reduced-motion override |

## Performance

- Keep the first screen independent of 3D engine initialization and model requests. Fetch only the parts needed for the figure or crowd in use. Reuse in-flight and loaded parts across views, and keep the workbench responsive while optional parts load.
- Keep static artwork sized and discoverable by the browser. Load the picker sprite near its first use. Preserve first-contribution lookup, claim and public profile data, English, Simplified Chinese and Japanese, X sharing, and PNG and STL export through the regular entry points.
- Verify with identical cold-cache desktop and mobile Chromium runs before and after the change. Record critical requests, GLB counts and bytes, and layout stability. Exercise direct Studio and Plaza links, a cold roster, kit changes, and release navigation at 320 px and desktop sizes.

### Measured against the previous redesign

Cold Chromium runs used production bundles, empty caches, and the same local roster and release fixtures. JavaScript sizes are decoded resource bytes rounded to KiB.

| Scenario | Previous JavaScript | New JavaScript | Previous GLBs | New GLBs |
| --- | ---: | ---: | ---: | ---: |
| Homepage with no interaction | 705 KiB | 62 KiB | 53 | 0 |
| Direct Studio link | — | — | 53 | 8 |
| Release awaiting data | 725 KiB | 80 KiB | 53 | 0 |

The homepage and direct Studio checks recorded no layout shift. A ready Release still builds the full set of 48 default figures. Existing fitted parts are reused when the visitor changes releases.
