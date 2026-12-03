# Page-by-page design review

## Design direction

Use Dify blue and the original collectible figures. Give each screen a clear focal point, a compact reading order, and enough space for its main action. Bring the earlier exhibition layout and rendering improvements into the current pull request before completing the remaining surfaces.

- Use the visual pacing of [Atelier Meridian](https://dribbble.com/shots/27306724-Museum-Website-Design-Atelier-Meridian) for the Plaza, the release masthead, and contributor detail pages.
- Use the separation of canvas and controls in [Nixtio's Playful 3D Editor](https://dribbble.com/shots/26775364-Playful-3D-Editor-Web-App-Design) for the Studio, 3D profile viewer, and share preview.
- Use the grouping and compact action hierarchy of [Kadir C. Mercan's Share Modal](https://dribbble.com/shots/20103680-Share-Modal-Dark-Light-Mode) for the image and composer handoff.
- Use the clean record hierarchy of [Dribbble activity feed references](https://dribbble.com/search/activity-feed-design) for the contribution cottage and the recovery patterns of [Dribbble missing-page references](https://dribbble.com/search/missing-page) for public error pages.

## Surface checklist

| Surface | Design and interaction |
| --- | --- |
| Home and lookup | Keep the lookup, figure-making action, and artwork in a deliberate reading order. Place empty, loading, error, and result messages near the input. |
| Studio | Keep canvas, part groups, options, and export controls legible and reachable. Distinguish the current visual selection, publish state, and current-tab preview. |
| Plaza | Fit the entire crowd for the viewport. Use a search field for a long roster and a clearly visible spotlight with a way back to the group. |
| Shared draft | Pair the assembled figure with the contribution and the visitor's next action. Preserve the original figure on remix and let the visitor enter their own GitHub handle. |
| Share on X | Give the image and caption clear space. Group the composer, image download, and device share actions. Make missing-image and preparing states readable. |
| Published contributor profile | Give the figure and contributor a shared visual hierarchy. Present the first contribution with its original source, surface the share/export actions, and retain the image-first experience when scripts or WebGL are unavailable. |
| Release | Keep the selected edition, overview, scene tabs, release notes, and searchable contributors separate and clearly labeled. Maintain useful links while data is pending. |
| Contribution cottage | Present verified merged pull requests in a readable activity list. Keep search, source links, and loading, partial, recovery, and empty states usable in a narrow modal. |
| Public recovery pages | Return the correct status with a clear route back to the Plaza. Preserve API and image response contracts and canonical public profile links. |

## Acceptance

- Use a shared visual vocabulary for type, spacing, borders, focus, and action hierarchy across routes and dialogs. Use the icon system and project artwork consistently.
- At desktop and 320 px, verify text and controls fit in English, Simplified Chinese, and Japanese. Check visible focus, dialogs, direct section links, reduced motion, saved figure images, release navigation, and PNG/STL exports.
- Check ready, pending, empty, and unavailable states with deterministic fixtures. Record the reviewed surfaces and attach actual app screenshots to the project documentation.

## Review evidence

The app was exercised in Chromium at 1440, 390, and 320 pixels with English, Simplified Chinese, and Japanese fixtures. Screenshots use project artwork and fixture records.

| Surface | Reviewed behavior | Screenshot |
| --- | --- | --- |
| Home and lookup | Input recovery, indexed result with original record, mobile reading order, and no-script links | [Home](images/plaza.webp) |
| Studio | Parts, colors, deferred loading, PNG and STL, and the 320 px layout | [Studio](images/studio.webp) |
| Plaza | Crowd layout, handle filtering, spotlight focus, empty state, and retry | [Plaza](images/plaza-crowd.webp) |
| Shared draft and X | Contribution context, invalid link, copy, remix, image preparation and retry, and device share handoff | [Draft](images/draft-share.webp), [X dialog](images/share-dialog.webp) |
| Contributor profile | Saved image on first load, 3D toggle and keyboard rotation, original record, and no-script fallback | [Profile](images/profile-exhibition.webp) |
| Release and cottage | Edition switching, pending and empty states, delayed artwork, 2D export, record filtering, and recovery | [Release](images/release-exhibition.webp), [Cottage](images/cottage-dialog.webp) |
| Recovery | Localized 404 and 503, correct status and cache headers, and separate API and asset responses | [Mobile recovery](images/recovery-mobile.webp) |
