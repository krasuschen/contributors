# Version 4 · Share, print, and switch language

## Sharing

Open the X sharing dialog from the studio or a shared figure. Show the localized post text and prepare the 1200 × 630 figure JPEG before enabling image actions. When the device supports sharing files, send the JPEG, text, and link to its share menu. On desktop, let visitors download the JPEG and open X with the text and link filled in. Explain how to attach the downloaded image to a draft post. For a published figure, use the permanent profile link so X can fetch its personalized preview. Visitors confirm and send the post in X.

A compact versioned link carries the chosen parts, colors, language, and optional contributor handle in its fragment. Opening the link restores the exact selection. If it includes a handle, fetch the original contribution record. The 1080 px PNG download places the official Dify wordmark above the figure. For a contributor found in the complete index, it also shows their contributor number in the selected language. That number starts at 1 and follows the date of each person’s first indexed public contribution, with GitHub handles breaking timestamp ties. A figure without a complete index match can still be exported with the wordmark.

When a lookup returns a contribution, add a single line along the lower edge of the PNG. Place the GitHub handle on the left and the contribution type, reference, and date on the right. Use `PR` for a pull request and seven characters for a commit SHA. Keep dates in the selected language and use UTC, as in the lookup result. Reserve 56 px for the line, including its whitespace, and keep both labels on one line within the canvas margins. Show the original contribution title on the web page. Guest exports use the full-height composition.

Version 1 stores the original shapes and the skin, hair, and clothing palettes. Version 2 appends the independent color choices. Existing version 1 links load with the original part colors. A link continues to use version 1 while all independent colors are set to their defaults.

## Printing

Generate a binary STL in the browser from the assembled geometry. Fuse the parts, close interior cavities, and include a short pedestal so the feet have a single build surface. The export should stand 80 mm tall and use the Z axis for print height. Leave the figure uncolored in the STL. Let any visitor export a figure.

## Languages

English is the default. English, Simplified Chinese, and Japanese cover every label, error, option, date, and share message. Translate the interface as a product and leave GitHub titles and handles in their original form.

## Acceptance

- A share link restores the same figure in a fresh browser session.
- The X composer URL carries the visitor's language and figure link.
- The X dialog shows the current figure and its localized post text. It offers native file sharing when available and provides a downloadable JPEG and an X composer link on desktop.
- The PNG includes the Dify wordmark, figure, plinth, and the chronological number for contributors in the complete index.
- A finished lookup adds the handle, contribution reference, and date in a compact footer. The text fits a 39-character handle in all three languages.
- The STL is a single closed mesh.
- Switching language updates the current view without losing the selected parts or contributions.
