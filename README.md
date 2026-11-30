# UW Simulator

A 3D, explorable University of Washington (Seattle) campus. Walk a 3D character around the real campus layout.

**Play it:** https://soham360.github.io/uw-simulator/

Controls: WASD to move, Shift to run, Space to jump, drag to look around, scroll to zoom. Find the landmarks to fill the counter.

## How it matches the real campus

- **Layout and orientation:** every building footprint, position and rotation comes from OpenStreetMap, measured from Red Square (1 world unit = 2 m). About 100 more campus buildings fill in around the landmarks. Many of the buildings around the Quad sit at 45 degrees to north, as they do on the real map.
- **Elevation:** terrain comes from USGS 3DEP 1 m LiDAR bare-earth data, resampled to an 8 m grid. Red Square and Suzzallo sit on the upper plateau, Rainier Vista and Drumheller Fountain step down below, and Husky Stadium is near lake level. Heights are drawn at 1.3x real scale so slopes are easy to see. Buildings sit on level pads.
- **The Quad:** the lawn is the open rectangle between Savery and Raitt (west) and Gowen, Smith and Miller (east), on the real NE-SW axis. It has the long brick spine (Pierce Lane), the wide cross walk lined up with the gap between Savery and Raitt, an X of diagonal walks in each half, and cherry blossoms at the south end. Other footpaths are the real OpenStreetMap ways.
- **Building looks:** Kane Hall has concrete columns and a glass front, Suzzallo is Collegiate Gothic with arched windows, Denny Hall is red brick with a clock tower and cupola, Odegaard is a brick and concrete cube with deep windows, Meany Hall has a tall stage tower, and Husky Stadium is a horseshoe bowl that opens toward Lake Washington.

Buildings are still stylized, not exact copies. The Quad paths follow the real pattern but are drawn by hand, not traced.

## Screenshots

![Red Square and Suzzallo Library](shots/01-red-square-suzzallo.jpg)
![Kane Hall and Red Square](shots/02-kane-hall-columns.jpg)
![Denny Hall](shots/03-denny-hall-clock-tower.jpg)
![The Quad from above](shots/04-quad-real-paths.jpg)
![Down Pierce Lane in the Quad](shots/05-quad-cherry-trees.jpg)
![Rainier Vista slope and Drumheller Fountain](shots/06-drumheller-fountain.jpg)
![Husky Stadium](shots/07-husky-stadium.jpg)
![Campus elevation overview](shots/08-campus-overview.jpg)

Data: OpenStreetMap contributors (ODbL), USGS 3DEP elevation.
