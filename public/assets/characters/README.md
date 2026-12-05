# Character sprite sheets

Save one PNG per character in this folder: `red.png`, `green.png`, `blue.png`,
and `yellow.png`. Each must be a single horizontal strip, 195 pixels wide and
60 pixels high, with five adjacent frames. Each frame is exactly 39 pixels
wide and 60 pixels high.

| Frame | Horizontal pixels | Pose |
| --- | --- | --- |
| 0 | 0-38 | Standing / idle |
| 1 | 39-77 | Running, first pose |
| 2 | 78-116 | Running, second pose |
| 3 | 117-155 | Jumping and falling |
| 4 | 156-194 | Wall slide, wall on the right |

Use a transparent background and export the strip as PNG with transparency.
Do not add spacing, borders, or grid lines between frames. Face the character
right; the game flips the sprite when it faces left. For the wall-slide pose,
draw the character pressed against a wall on its right, without drawing the
wall itself.

Keep the character centered horizontally in each frame and its feet at the
bottom edge, in the same position in every pose. The gameplay hitbox is 28 by
60 pixels, so artwork roughly that size will align best. Transparent padding
to the sides is fine. If you have only one pose, copy it into all five frames
first; replace the copies with other poses later.

The game uses frames 1 and 2 for running, and frame 3 for both jumping and
falling. If a character's PNG is missing, its generated character is used
instead; the browser may report a missing asset until the file is added.