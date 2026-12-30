# Art style

The battlefield should look like a painted tabletop miniature: bright, warm and solid, with shapes that read at a glance from far away. Reference: tinyrj.com (an isometric pixel-art map of Rio). We take its colour, light and shapes, not its fixed projection, tiles or pixelation, because the camera is free like Total War's.

## Light

- A warm, fairly low sun (`LIGHTING`) casts long shadows from soldiers, trees and rocks, so height and position read clearly. Shadows are sharp as far as the camera looks (`LIGHTING.sharpShadows`) and coarse beyond, where small ones fade out.
- A blue sky light fills the shadows, so they look cool rather than grey.
- Ambient occlusion darkens the places where objects meet the ground or each other: under canopies, around rocks, at soldiers' feet. It is what makes the scene look solid instead of floating.
- Light falls off in `CEL_SHADING` flat bands instead of a smooth gradient, on the ground, props and soldiers alike. This is the painted, pixel-art shading of the reference, while each surface keeps its own colour.

- Cloud shadows drift over the field (`ATMOSPHERE`) and distant land fades into the planet's haze, which gives the map depth when the camera is low.

## Glow

- Lava, crystals, glyphs, lamps, screens and some swamp plants shine by themselves (`PROP_GLOW`, `GLOW`), untouched by shadow, with a soft halo. Glow marks energy or heat and nothing else, so laser bolts and explosions stay easy to spot. Soldiers don't glow.

## Colour

- The whole image is graded (`COLOR_GRADING`) toward richer midtones, with a slight contrast boost.
- Each planet has its own palette (`PLANETS`), built on one strong pairing so it is recognised at a glance: ochre and rust, white and ice blue, basalt and magma, deep green and bark, murky green and pink caps, teal and coral, white and blood red. Soldiers' white armor has to stand out on all of them. Earth tones are mixed greyer than they should look, because the warm sun and the grading add the warmth back.
- The ground tells what is there: valleys and paler high ground, darker litter in forests, soil then bare rock on steep slopes, paving slabs under buildings, scorched earth around wrecks, a road with a dashed line, and sandy river banks. Dunes carry ripples; salt and cooled lava crack into plates. Broad light and dark patches keep it looking painted rather than flat.
- The ground is pixel art: a few distinct colour steps with narrow dithered (checkered) edges between them, drawn as crisp square pixels up close. The pixels are fixed to the ground rather than to the screen, so they don't shimmer when the camera moves; far away they blend smoothly.

## Shapes

- Props are low-poly and flat-shaded, with simple, exaggerated forms in place of fine detail.
- Faces that point up take a lighter, sunlit colour and the rest a darker one, so each rock, canopy and roof reads as two tones. On the ice planet the lighter colour is snow.
- All props share one small set of paints (`PROP_COLORS`), so buildings, trees and rocks look like one set of miniatures.
- Buildings and machines are worn, practical sci-fi: domes, vaults and sloped armor in one pale hull color with dark frames and an orange stripe, recognisable from the highest zoom. The hull takes on the planet's dust, so an outpost looks as if it belongs there.
- Bridges are low stone arches paved like the planet's roads and built of its rock (`propMeshes.ts`), so they belong to the land around them instead of standing out as machinery.
- Designs are our own. Films and games are a reference for mood, not for ships or buildings to copy.
- The river is flat colour in the ground's pixel size, with drifting light streaks on water and a net of cracks on ice and lava. A ford is still the same river: its colour pales gradually and in ragged steps, with more ripples and stones, or fewer cracks. It never looks cut in two. It and the turning radar dishes stop while the battle is paused.
- Moons are pixel art too, lit from one side, with the dark side lost in the sky.
- Broadleaf trees have round canopies built from a few overlapping blobs; one in three is a drier, yellower green so woods don't look uniform.
- Every soldier has a thin dark outline (`SOLDIER_OUTLINE`), so units read against the ground at any zoom. Trees and hills in front of a soldier hide its outline too.

## Soldiers

Every soldier belongs to the same army: a futuristic Roman legion of disciplined, heavily armored, battle-worn professionals. Three references set the direction, each for one quality, and none is copied part by part:

- **Star Wars Episode II clone troopers:** the uniformity of a mass army in clean, pale, practical armor.
- **Warhammer 40k Space Marines:** weight and bulk, with exaggerated proportions and oversized weapons.
- **Roman Praetorians:** ceremony and pride, with classical shapes translated into sci-fi armor.

What to aim for:

- **Outline first.** A unit type is recognised by its silhouette from the game camera, before any color or detail. Exaggerate the few shapes that set it apart and keep the rest calm.
- **One army.** Types share their proportions, materials and shape language, and differ in role, bulk and equipment. Side by side they look made by the same armorer.
- **Heavy but human.** Armor looks thick and protective, on a body that can clearly run and fight in it.
- **Hard over soft.** Large, angular, pale plates over a dark suit give strong contrast. Softer materials are a rare accent that adds movement.
- **Functional, with a touch of ceremony.** Everything looks usable in battle. Decoration is sparse and shows rank and pride.
- **Weapons with presence.** Oversized, solid and simple, so the role is obvious at a glance.
- **Restrained color.** Pale armor and dark metal dominate; the [team color](units.md#team-color) is the only strong color.
- **Worn, not ruined.** Soldiers have seen many battles but look after their gear. Show it with a few large marks, as fine scratches vanish at game distance.

### Walkers

Walkers come from the same armory as the soldiers and follow the same rules, with these on top:

- **A soldier in sight.** The crew sits or stands in the open, in the Trooper's own armor. It shows how big the machine is and that it belongs to the legion.
- **Legs carry the character.** Thick armored plates over dark joints and pistons, planted firmly: a machine that has weight, never a toy on stilts.
- **Echoes of the armor.** Shapes from the soldiers return at a larger scale, such as the Outrider's control unit and the Colossus's prow with the helmet's brow and dark T-shaped slit, or the overlapping bands of a legionary's cuirass along the Colossus's hull.
- **Weight in the walk.** The bigger the machine, the more feet stay on the ground: the Outrider strides, while the Colossus moves its legs one after another and barely sways.
- **No glow**, like the soldiers.

## Explosions

Explosions are made of the same solid, faceted lumps as rocks and tree canopies, so they belong on the tabletop. Nothing in them is see-through: fire and smoke swell and then shrink away instead of fading.

## Camera

- Zoomed in, the top and bottom of the screen blur (`TILT_SHIFT`), the tilt-shift effect that makes real photos look like miniatures. The blur fades out as the camera zooms out and is gone by `TILT_SHIFT.fadeDistance`, so it never hides the battlefield when commanding the whole army.
