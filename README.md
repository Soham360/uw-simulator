# UW Simulator

A 3D, explorable University of Washington (Seattle) campus. Walk a 3D character around the real campus layout.

**Play it:** https://soham360.github.io/uw-simulator/

Controls: WASD to move, Shift to run, Space to jump, drag to look around, scroll to zoom. Find the landmarks to fill the counter.

## How it matches the real campus

- **Layout and orientation:** every building footprint, position and rotation comes from OpenStreetMap, measured from Red Square (1 world unit = 2 m). About 100 more campus buildings fill in around the landmarks.
- **Elevation:** terrain heights come from a public 90 m elevation model (Open-Meteo). The campus plateau drops toward Rainier Vista, Drumheller Fountain and Union Bay, and buildings sit on level pads.
- **Paths:** footpaths, plazas and service roads (including the X of paths across the Quad) are the real OpenStreetMap ways, draped over the terrain.
- **Building looks:** Kane Hall has concrete columns and a glass front, Suzzallo is Collegiate Gothic with arched windows, Denny Hall is red brick with a clock tower and cupola, Odegaard is a brick and concrete cube with deep windows, Meany Hall has a tall stage tower, and Husky Stadium is a horseshoe bowl that opens toward Lake Washington.

Buildings are still stylized, not exact copies. Heights are approximate.

## Screenshots

![Red Square and Suzzallo Library](shots/01-red-square-suzzallo.jpg)
![Kane Hall](shots/02-kane-hall-columns.jpg)
![Denny Hall](shots/03-denny-hall-clock-tower.jpg)
![Real Quad paths, seen from above](shots/04-quad-real-paths.jpg)
![The Quad](shots/05-quad-cherry-trees.jpg)
![Drumheller Fountain](shots/06-drumheller-fountain.jpg)
![Husky Stadium](shots/07-husky-stadium.jpg)
![Campus overview](shots/08-campus-overview.jpg)

Data: OpenStreetMap contributors (ODbL), Open-Meteo elevation API.
