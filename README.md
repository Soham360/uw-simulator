# UW Simulator

A 3D, explorable University of Washington (Seattle) campus. Walk a 3D character around the campus, find 15 landmarks, and use the minimap to get around.

**Play it:** https://soham360.github.io/uw-simulator/

Canada geese graze on the Quad lawns, honk softly when startled, and fly off if you get close (they glide back in after a while). Honks get quieter with distance and play after you press Start, so they follow browser audio rules.

Multiplayer: you join the public lobby automatically, with live chat (press Enter to type). Open the Multiplayer pill under the minimap and tap "New private lobby + copy link" to get an invite link (it ends in `#lobby=CODE`) for just your friends. Up to 8 players per lobby; a full public lobby rolls over to the next one. It is peer-to-peer (WebRTC) through the free public PeerJS signalling server (0.peerjs.com) and the jsDelivr CDN, with no server of mine. If either is down, or your network blocks WebRTC (some school, corporate or mobile networks), multiplayer will not connect but single-player still works. Anyone with a lobby code can join, and chat is not stored or moderated.

Controls: WASD to move, Shift to run, Space to jump, drag to look around, scroll to zoom. On mobile, use the joystick.

## Credits

- **Campus 3D model: [sd800/uw-3d-arch](https://github.com/sd800/uw-3d-arch)** by sd800 (live viewer: https://uw.arch.songming.org/). The buildings, terrain, roads, paths, trees and the Quad in this game come from that model. I did not make it. That repo has no license file, so it is not formally open source; it is used here with credit, and I will remove or replace it if the author asks. Per that project, its geometry is built from UW Facilities public GIS, OpenStreetMap contributors (ODbL) and USGS 3DEP elevation data.
- **Inspiration: the Stanford Simulator** (https://stanfordsimulator.com/), a 3D campus you explore as a character. UW Simulator follows the same idea for UW.
- Rendered with [three.js](https://threejs.org/) (MIT).

## What I changed in the model

- Used only the UW campus layers (the surrounding U District buildings are left out).
- Merged everything by material, simplified the meshes and compressed them (meshopt) so the page loads fast: about 3.7 MB for the model instead of the 70+ MB original.
- Dropped some tiny details (window frames, road markings, water foam) for performance.
- Laid the paving, brick and lawn layers flat on the terrain and gave them a brick texture, so Red Square is no longer faceted.
- Built a ground height map and a collision map from the model, so the character walks up and down the real terrain and cannot walk through buildings or into the lake.

The model is an approximate exterior study, not an official or surveyed one. Heights and fine details are approximate.

## Campus art and reference checks

The [full campus model](https://uw.arch.songming.org/) and its [aerial, Suzzallo and Kane Hall reference views](https://github.com/sd800/uw-3d-arch/tree/main/docs/previews) show a stronger distinction between brick, stone, glazing, woodland and paving than the compressed game asset. The [official UW 3D campus map](https://map.uw.edu/) and [UW campus highlights](https://www.washington.edu/visit/campus-highlights-guide/) provide independent context for how those spaces connect.

| Area | In the simulator |
| --- | --- |
| Red Square and Suzzallo | The plaza has muted brick, narrow stone bands, and continuous shallow steps in front of Kane Hall’s recessed bays. The library has a distinct entry flight and tracery across all thirteen Reading Room windows. |
| The Quad | The mapped Yoshino locations drive 29 individually branched, faceted trees around the campus paths. |
| Rainier Vista | Drumheller's basin has segmented coping, concentric ripples, a central plume and arcing jets. |
| Husky Stadium | Turf, yard lines, hash marks and end zones follow the mapped playing-field center and orientation. |
| Campus edges | Simplified U District building footprints and terrain provide context beyond the walkable boundaries. |
| Minimap | Roads, paths, lawns, courts, plaza and water come from the scene geometry. Building silhouettes come from the collision grid, and tree crowns mark the wooded areas and the Quad. |

The [Apple Maps satellite view of UW](https://maps.apple.com/?ll=47.6553,-122.3077&t=k&z=17) was also checked in 3D. Red Square reads as an open brick plaza west of Suzzallo, the Quad has tree rows around its diagonal walks, and Drumheller is a dark circular basin with a light rim. The minimap uses the simulator’s own geometry and mapped trees to preserve those landmarks and sightlines. The [UW ground-level Red Square panorama](https://tour.concept3d.com/share/T_MRB88GI/stop/5) was used to check the brick, concrete treads, and Kane Hall façade.

Additional geographic sources are the [UW Facilities public GIS inventory](https://facilities.uw.edu/catalog/gis-maps) for Quad trees, [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) for the [Red Square boundary](https://www.openstreetmap.org/relation/7779519), [stadium field](https://www.openstreetmap.org/way/235758229) and neighborhood outlines, and [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) for background terrain. The neighborhood footprints and elevation raster were obtained through the source model's published geographic inputs. Building heights outside campus and small architectural details are approximate.

## Screenshots from earlier versions

![Red Square brick, ground level](shots/3-09-red-square-brick.jpg)
![Geese in the Quad](shots/4-10-quad-geese.jpg)
![Geese taking off](shots/5-11-geese-takeoff.jpg)

![Red Square from above](shots/4-01-red-square-aerial.jpg)
![Red Square at ground level](shots/11-02-red-square-ground.jpg)
![Suzzallo Library](shots/12-03-suzzallo.jpg)
![Kane Hall](shots/7-04-kane-hall.jpg)
![The Quad](shots/8-05-quad.jpg)
![Drumheller Fountain](shots/9-06-drumheller-fountain.jpg)
![Denny Hall](shots/10-07-denny-hall.jpg)

Unofficial fan-made project, not affiliated with the University of Washington.
