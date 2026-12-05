# UW Simulator

A 3D, explorable University of Washington (Seattle) campus. Walk a 3D character around the campus, find 15 landmarks, and use the minimap to get around.

**Play it:** https://soham360.github.io/uw-simulator/

Canada geese graze on the Quad lawns, honk softly when startled, and fly off if you get close (they glide back in after a while). Honks get quieter with distance and play after you press Start, so they follow browser audio rules.

Multiplayer: you join the public lobby automatically, with live chat (press Enter to type). Open the Multiplayer pill under the minimap and tap "New private lobby + copy link" to get an invite link (it ends in `#lobby=CODE`) for just your friends. Up to 8 players per lobby; a full public lobby rolls over to the next one. It is peer-to-peer (WebRTC) through the free public PeerJS signalling server (0.peerjs.com) and the jsDelivr CDN, with no server of mine. If either is down, or your network blocks WebRTC (some school, corporate or mobile networks), multiplayer will not connect but single-player still works. Anyone with a lobby code can join, and chat is not stored or moderated.

Controls: WASD to move, Shift to run, Space to jump, drag to look around, scroll to zoom. On mobile, use the joystick.

## Credits

- **Campus 3D model: [sd800/uw-3d-arch](https://github.com/sd800/uw-3d-arch)** by sd800 (live viewer: https://uw.arch.songming.org/). The buildings, terrain, roads, paths, trees and the Quad in this game come from that model. I did not make it. That repo has no license file, so it is not formally open source; it is used here with credit, and I will remove or replace it if the author asks. Per that project, its geometry is built from UW Facilities public GIS, OpenStreetMap contributors (ODbL) and USGS 3DEP elevation data.
- **Inspiration: [Stanford Simulator](https://stanfordsimulator.com/) and [UIUC Simulator](https://uiucsimulator.com/)**. Stanford documents how it pairs GIS data with procedural buildings and hand-modeled landmarks. UIUC’s map data also includes paths, benches, trees, crossings and other details visible on foot. [Stanford campus toolkit](https://stanfordsimulator.com/world/) · [UIUC map data](https://uiucsimulator.com/assets/campus-BSCT9jpD.json)
- **Fidelity reference.** Dawg Daze documents the use of USGS-derived elevation, photo references and individual landmark models. The terrain data and landmark geometry in this project come from independent sources. [Dawg Daze build notes](https://github.com/Phytonking/dawg-daze#how-it-is-built)
- Rendered with [three.js](https://threejs.org/) (MIT).

## What I changed in the model

- Used the UW campus layers for the detailed model, with a separate layer for the surrounding U District.
- Merged everything by material, simplified the meshes and compressed them (meshopt) so the page loads fast: about 3.7 MB for the model instead of the 70+ MB original.
- Dropped some tiny details (window frames, road markings, water foam) for performance.
- Draped mapped pavement, brick, and lawn outlines onto the same elevation surface used for walking and camera collision. Bridges, stair treads, and the stadium turf use their own surfaces.

## Measured terrain and buildings

The campus ground uses the 2021 USGS King County bare-earth LiDAR survey. The native roughly 46 cm raster is sampled on a 2 m grid in the simulator's local UTM coordinates, with elevation in NAVD88 meters. The terrain mesh and walking sampler share the same triangle interpolation. Broad grades use measured data. Narrow steps, covered entrances, and retaining edges are modeled from local elevation samples and where possible photographs. The source tiles, checksums, and packing command are recorded in the terrain metadata. [USGS survey metadata](https://www.fisheries.noaa.gov/inport/item/78465) · [Terrain metadata](assets/terrain-lidar.json) · [Packing script](scripts/pack-terrain-lidar.py)

Roof elevations for 22 matched buildings use the 2021 LiDAR surface raster, UW footprints, and Seattle building outlines and stereo apex data where available. Suzzallo's west front and the selected Mary Gates and Guggenheim elevations use separately modeled rooflines, entrances, and windows. Exterior details on many other buildings use the simplified base model. [UW Facilities GIS](https://facilities.uw.edu/catalog/gis-maps) · [Seattle 2023 outlines](https://catalog.data.gov/dataset/building-outlines-2023) · [Seattle 2015 stereo data](https://catalog.data.gov/dataset/building-outlines-2015)

## Campus art and reference checks

The [full campus model](https://uw.arch.songming.org/) and its [aerial, Suzzallo and Kane Hall reference views](https://github.com/sd800/uw-3d-arch/tree/main/docs/previews) show a stronger distinction between brick, stone, glazing, woodland and paving than the compressed game asset. The [official UW 3D campus map](https://map.uw.edu/) and [UW campus highlights](https://www.washington.edu/visit/campus-highlights-guide/) provide independent context for how those spaces connect.

| Area | In the simulator |
| --- | --- |
| Red Square and Suzzallo | The Kane loggia piers meet the entrance landing. The terrace steps and both Suzzallo stair flights connect directly to their approaches. Suzzallo's west front has the steep green roof, sandstone pinnacles, 35 ft Reading Room windows, carved tracery, and three entrance gables seen from the square. |
| The Quad | The two Pierce Lane flights each have three shallow risers and keep the adjacent ramp open. The 29 mapped Yoshino trees have spreading branches and clustered spring blossoms around the brick walks. |
| Rainier Vista | Drumheller’s basin sits at measured ground level with segmented coping and four jet groups. The photo-referenced Mary Gates and Guggenheim façades have distinct roof profiles and entrances. |
| Denny Hall | Sandstone bands, a clock face, window surrounds and porch arch trim follow the modeled façade. |
| Husky Stadium | The field and lower bowl are set to the measured sunken field level of about 9.9 m NAVD88. The mapped field position, north and south cantilever roofs, and upper stands frame the bowl. |
| Campus paths | Mapped benches, bollards and pedestrian lamps sit at terrain height along the walks. |
| Campus edges | 3DEP terrain closes gaps under the U District and the Union Bay wetlands. Streets, sidewalks, street trees, building outlines and a continuous shoreline extend beyond the detailed campus mesh. |
| Minimap | Roads, paths, lawns, courts, plaza and water come from the scene geometry. Building silhouettes come from the collision grid, and tree crowns mark the wooded areas and the Quad. |

The [Apple Maps satellite view of UW](https://maps.apple.com/?ll=47.6553,-122.3077&t=k&z=17) was also checked in 3D. Red Square reads as an open brick plaza west of Suzzallo, the Quad has tree rows around its diagonal walks, and Drumheller is a dark circular basin with a light rim. The minimap uses the simulator’s own geometry and mapped trees to preserve those landmarks and sightlines. The [UW ground-level Red Square panorama](https://tour.concept3d.com/share/T_MRB88GI/stop/5) was used to check the brick, concrete treads, and Kane Hall façade.

Additional geographic sources include the UW Facilities inventory for campus trees and furniture, Seattle’s street-tree inventory, USGS 3DEP for terrain, and OpenStreetMap for streets, neighborhood buildings, lamps, gardens and the shoreline. Fixtures, the Rainier skyline, exterior heights and fine architectural details are modeled approximations. [UW Facilities GIS](https://facilities.uw.edu/catalog/gis-maps) · [Seattle street trees](https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/SDOT_Trees_CDL/FeatureServer/0) · [USGS 3DEP](https://www.usgs.gov/3d-elevation-program) · [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

Landmark references include UW’s flowering cherry map, the Society of Architectural Historians’ account of the Drumheller fountain, UW’s Denny Hall entrance photo, and UW Facilities’ historic assessment of Husky Stadium. [Cherry tree map](https://www.washington.edu/cherryblossoms/campus-map-of-cherry-trees/) · [Drumheller Fountain](https://sah-archipedia.org/buildings/WA-01-033-0085-06) · [Denny Hall](https://www.washington.edu/admin/ada/denny.htm) · [Husky Stadium assessment](https://facilities.uw.edu/files/media/husky-stadium-hra.pdf#page=11)

The remodeled elevations were checked against UW's Suzzallo restoration photos, the Mary Gates Hall renovation architect's exterior photographs, and UW Aeronautics & Astronautics’ Guggenheim Hall exterior. Board dimensions come from UW Athletics. [Suzzallo](https://magazine.washington.edu/feature/iconic-suzzallo-library-undergoes-21-5-million-seismic-improvement-and-restoration-project/) · [Mary Gates Hall](https://www.hartmancox.com/mary-gates-hall-university-of-washington) · [Guggenheim Hall](https://www.aa.washington.edu/files/news/Highflight/Highflight_08A.pdf#page=1) · [Husky Stadium video board](https://gohuskies.com/sports/2016/5/23/retake-montlake-day-05)

Red Square and Quad approach stairs share one profile for their drawn treads, approach surfaces, and walking heights. LiDAR provides the landing elevations. Photos and mapped paths inform widths, flight splits, and riser counts. [Kane Hall entrance](https://www.washington.edu/admin/ada/227-l.jpg) · [Kane Hall accessibility](https://eventservices.uw.edu/resources/kane-hall-accessibility/) · [Memorial Way stair photograph](https://facilities.uw.edu/files/media/clf-final_complete-document-compressed.pdf#page=319) · [Suzzallo entrance photograph](https://www.gly.com/uw-seismic-improvements) · [Lower Pierce Lane steps](https://www.openstreetmap.org/way/445396671) · [Upper Pierce Lane steps](https://www.openstreetmap.org/way/343612259)

Visible exterior geometry supplies collision for walls, trunks, benches, bollards, lamp posts, and railings. Authored stair treads and steps in the bundled campus model provide walking surfaces. Odegaard’s façade is seated into the measured grade, and the Pierce Lane stairs and bypass follow mapped routes. [UW Odegaard exterior photograph](https://artsci.washington.edu/news/2021-08/hello-campus-weve-missed-you) · [UW library access notes](https://lib.uw.edu/location/odegaard-undergraduate-library/) · [Quad northeast approach](https://www.openstreetmap.org/way/1465231925) · [Quad northeast upper flight](https://www.openstreetmap.org/way/56008697)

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
