# Character picker

## Editing flow

Open the studio on Head and Hair. Use three tabs to switch between Head, Outfit, and Accessories. Head contains hair, eyes, nose, mouth, ears, and skin tone. Outfit contains clothes, arms, and shoes. Accessories opens directly to its styles. Each tab remembers the last part visited in it.

The seventh hair style is Long waves. Its locks fall past the shoulders, frame the face, and take all existing hair colors. Keep the six existing hair indices so older links and published figures keep their styles.

Show the actual Meshy style as a thumbnail with a short name. A check mark and a border identify the selected style. Show one color palette for the active part. Hair, eyes, nose, mouth, ears, clothes, sleeves, shoes, and accessories can all be recolored. The skin tone control still sets the exposed skin. Independent palettes start with a swatch that matches the skin, matches the outfit, or uses the style's original color. Show the accessory palette when an accessory is worn and retain its color when the slot is temporarily empty.

Keep the figure directly above the controls on phones so the preview never covers the picker. Update selected swatches and styles in place so the editor keeps keyboard focus and scroll position. Reset restores the whole figure. Shuffle can choose colors for the individual parts. Returning to a shared figure with the browser's Back button restores its shape and colors. Forward returns to the studio.

## Preview sheet

Render the thumbnails from the same assembled Meshy models and material palettes as the studio. Face thumbnails use closer camera angles so small parts are recognizable. The app loads a single WebP sprite sheet. To regenerate it after changing the models, start the Vite dev server and open `/scripts/picker-previews.html`. Save the downloaded sheet as `public/models/part-previews.webp`.

Frame Long waves from the crown through the ends. Check the front, side, and back with other face parts and accessories, then verify a PNG export and a closed 80 mm STL.

## Acceptance

- All 54 style choices can be selected, including the empty accessory slot.
- Each modeled part can be recolored independently. The active color is available by name to screen readers and remains selected when changing styles, tabs, or languages.
- Switching tabs and languages preserves the figure and the last active part in each tab.
- Tab, arrow keys, and Enter can operate the editor. The mobile layout works at 320 px.
- Existing links and saved roster figures use their original color defaults. New links with independent colors restore those colors in the studio, plaza, and Dify-branded PNG. The STL uses the selected geometry for single-color printing.
