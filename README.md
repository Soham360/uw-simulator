# UW Simulator

A 3D, explorable version of the University of Washington (Seattle) campus that runs in your browser. Walk around as a 3D character, find landmarks, and look toward Mount Rainier.

**Play it:** https://soham360.github.io/uw-simulator/

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrow keys | Move |
| Shift | Run |
| Space | Jump |
| Drag mouse | Rotate camera |
| Scroll | Zoom |
| Esc | Menu |

On phones there is a touch joystick with Run and Jump buttons.

## Real campus layout

Building positions, sizes and orientations come from real building footprints on OpenStreetMap, measured from Red Square (1 world unit = 2 meters). Kane Hall sits north of Red Square, Suzzallo Library on its east side with Allen Library next to it, Drumheller Fountain to the southeast along Rainier Vista, the HUB to the east, Mechanical Engineering and Guggenheim Hall to the southeast, the Quad to the northeast, Denny Hall to the north, and Husky Stadium on the Union Bay shore.

![Real UW footprints (left) vs the simulator minimap (right)](shots/real-vs-sim.jpg)

Before (left) and after (right) the layout fix:

![Minimap before and after](shots/map-before-after.png)

## Things to see

Walk close to a landmark to discover it. The HUD tracks your progress and the minimap shows where you are.

### Red Square and Suzzallo Library
The brick plaza with Suzzallo's Gothic windows on the east side.

![Red Square and Suzzallo Library](shots/red-square-suzzallo.jpg)

### Kane Hall
North edge of Red Square.

![Kane Hall](shots/kane-hall.jpg)

### Drumheller Fountain and Rainier Vista
The fountain, with Mount Rainier in the distance.

![Drumheller Fountain](shots/drumheller-fountain-rainier.jpg)

### Husky Union Building (the HUB)
![HUB](shots/husky-union-building.jpg)

### Mechanical Engineering Building
![Mechanical Engineering Building](shots/mechanical-engineering-building.jpg)

### Denny Hall
The oldest building on campus.

![Denny Hall](shots/denny-hall.jpg)

### The Quad
Cherry blossom trees along the paths.

![The Quad](shots/the-quad.jpg)

### Husky Stadium
Purple and gold stands near Lake Washington.

![Husky Stadium](shots/husky-stadium.jpg)

### Union Bay
![Union Bay](shots/union-bay.jpg)

## Notes

- Single file (`index.html`), built with [Three.js](https://threejs.org/) loaded from a CDN. All geometry is generated in code, no assets.
- Locations and orientation follow real footprints. Building looks are still stylized, not exact reproductions.
- Unofficial fan project, not affiliated with the University of Washington.
