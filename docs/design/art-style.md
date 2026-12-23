# Art style

The battlefield should look like a painted tabletop miniature: bright, warm and solid, with shapes that read at a glance from far away. Reference: tinyrj.com (an isometric pixel-art map of Rio). We take its colour, light and shapes, not its fixed projection, tiles or pixelation, because the camera is free like Total War's.

## Light

- A warm, fairly low sun (`LIGHTING`) casts long shadows from soldiers, trees and rocks, so height and position read clearly.
- A blue sky light fills the shadows, so they look cool rather than grey.
- Ambient occlusion darkens the places where objects meet the ground or each other: under canopies, around rocks, at soldiers' feet. It is what makes the scene look solid instead of floating.
- Light falls off in `CEL_SHADING` flat bands instead of a smooth gradient, on the ground, props and soldiers alike. This is the painted, pixel-art shading of the reference, while each surface keeps its own colour.

- Cloud shadows drift over the field (`ATMOSPHERE`) and distant land fades into the biome's haze, which gives the map depth when the camera is low.

## Colour

- The whole image is graded (`COLOR_GRADING`) toward richer midtones, with a slight contrast boost.
- Each biome has its own paint (`BIOMES`): green meadow, russet autumn, straw-coloured steppe, blue-white winter. Earth tones are mixed greyer than they should look, because the warm sun and the grading add the warmth back.
- The ground tells what is there: lush valleys, drier high ground, leaf litter under trees, dirt then bare rock on steep slopes, trodden earth around buildings, furrows on fields, a rutted road and sandy river banks. Broad light and dark patches keep it looking painted rather than flat.
- The ground is pixel art: a few distinct colour steps with narrow dithered (checkered) edges between them, drawn as crisp square pixels up close. The pixels are fixed to the ground rather than to the screen, so they don't shimmer when the camera moves; far away they blend smoothly.

## Shapes

- Props are low-poly and flat-shaded, with simple, exaggerated forms in place of fine detail.
- Faces that point up take a lighter, sunlit colour and the rest a darker one, so each rock, canopy and roof reads as two tones. In winter the lighter colour is snow.
- All props share one small set of paints (`PROP_COLORS`), so buildings, trees and rocks look like one set of miniatures.
- Buildings are simple timber and plaster shapes with oversized roofs, recognisable from the highest zoom.
- The river is flat colour with drifting light streaks in the ground's pixel size. It and the turning windmill sails stop while the battle is paused.
- Broadleaf trees have round canopies built from a few overlapping blobs; one in three is a drier, yellower green so woods don't look uniform.
- Every soldier has a thin dark outline (`SOLDIER_OUTLINE`), so units read against the ground at any zoom. Trees and hills in front of a soldier hide its outline too.

## Camera

- Zoomed in, the top and bottom of the screen blur (`TILT_SHIFT`), the tilt-shift effect that makes real photos look like miniatures. The blur fades out as the camera zooms out and is gone by `TILT_SHIFT.fadeDistance`, so it never hides the battlefield when commanding the whole army.
