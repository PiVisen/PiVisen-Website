# How the 3D town, people, icons and service pictures are made

Everything here is made by script with Blender as a Python module (`pip install bpy`, version 5.3, Python 3.13), so it can be changed and built again. The website itself needs none of this: it only uses the finished files in `assets/`.

| Folder | What it makes | Run |
|---|---|---|
| `town/` | `assets/town/v1/town.bin` and the baked day and night light | `uvs.py`, then `bake.py d\|n A\|B\|V <size> <samples>`, `dn.py`, `cull.py`, `export.py`, `squeeze.py`, `enc.py dA dB nA nB` |
| `people/` | `assets/town/v1/people.bin` and `people.webp` | `read_cmu.py`, `anim_cmu.py CMU_007_01 CMU_035_17 out/anim.npz`, `people.py`, `pack.py <folder>` |
| `icons/` | `assets/images/icons3d/*.webp` (13 small turns of each icon side by side) | `icons.py` |
| `services/` | the cloud, learning, backend and software pictures in `assets/images/services/` | `scenes.py <name> <samples>` |

- `town/town_build.py` is the town itself: streets, houses, shops, trees. One unit is about 2.3 metres; x = east, y = north, z = up.
- `assets/js/town.js` draws it. The camera views, the routes of the people and cars, and the three scenes of the home page are in that file.
- The still pictures in `assets/images/town/` are photographs of the running town, so take them again after a big change.
- Body shapes: MakeHuman base mesh and core assets (CC0), downloaded separately. Walking and running: CMU Graphics Lab Motion Capture Database. Both are credited on `/credits`.
