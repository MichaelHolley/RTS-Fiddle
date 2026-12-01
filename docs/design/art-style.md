# Art style

The battlefield should look like a painted tabletop miniature: bright, warm and solid, with shapes that read at a glance from far away. Reference: tinyrj.com (an isometric pixel-art map of Rio). We take its colour, light and shapes, not its fixed projection, tiles or pixelation, because the camera is free like Total War's.

## Light

- A warm, fairly low sun (`LIGHTING`) casts long shadows from soldiers, trees and rocks, so height and position read clearly.
- A blue sky light fills the shadows, so they look cool rather than grey.
- Ambient occlusion darkens the places where objects meet the ground or each other: under canopies, around rocks, at soldiers' feet. It is what makes the scene look solid instead of floating.

## Colour

- The whole image is graded (`COLOR_GRADING`) toward richer midtones, with a slight contrast boost.
- The ground is vivid green in valleys, lighter yellow-green on high ground and warm ochre dirt on steep slopes, with strong colour patches so it looks painted rather than flat.

## Shapes

- Props are low-poly and flat-shaded, with simple, exaggerated forms in place of fine detail.
- Faces that point up take a lighter, sunlit colour and the rest a darker one, so each rock and canopy reads as two tones.
- Broadleaf trees have round canopies built from a few overlapping blobs; one in three is a drier, yellower green so woods don't look uniform.
