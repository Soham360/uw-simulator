#!/usr/bin/env python3
"""Pack the four USGS King County 2021 bare-earth DEM tiles for UW Simulator.

Requires GDAL command-line tools. Pass a directory containing the original
GeoTIFFs (download URLs are recorded in assets/terrain-lidar.json).
"""
import argparse
import gzip
import hashlib
import json
import math
from array import array
from pathlib import Path
import subprocess
import sys
import tempfile

SOURCE = (
    "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/OPR/Projects/"
    "WA_KingCounty_2021_B21/WA_KingCo_1_2021/TIFF/"
)
TILE_NAMES = tuple(
    f"USGS_OPR_WA_KingCounty_2021_B21_be_King_{tile}.tif"
    for tile in (2579, 2580, 2654, 2655)
)
ORIGIN_WGS84 = (-122.3093, 47.6558)
SOURCE_HORIZONTAL = "EPSG:6597"
LOCAL_HORIZONTAL = "EPSG:32610"
SOURCE_VERTICAL = "EPSG:6360"  # NAVD88 US survey feet.
SOURCE_NO_DATA = -999999
US_SURVEY_FOOT_METERS = 1200 / 3937
NO_DATA = -32768
X0, Z0, X1, Z1, STEP = -480, -560, 980, 840, 2
WIDTH = (X1 - X0) // STEP + 1
HEIGHT = (Z1 - Z0) // STEP + 1


def run(*argv, **kwargs):
    return subprocess.run(argv, check=True, **kwargs)


def origin():
    lon, lat = ORIGIN_WGS84
    projected = run(
        "gdaltransform", "-s_srs", "EPSG:4326", "-t_srs", LOCAL_HORIZONTAL,
        input=f"{lon} {lat}\n", text=True, capture_output=True
    ).stdout
    east, north, _ = map(float, projected.split())
    return east, north


def rasterize(tiles, work, east, north):
    half = STEP / 2
    bounds = (
        east + X0 - half, north - Z1 - half,
        east + X1 + half, north - Z0 + half
    )
    mosaic = work / "mosaic.vrt"
    pixels = work / "ground.bin"
    run("gdalbuildvrt", "-q", str(mosaic), *(str(tile) for tile in tiles))
    run(
        "gdalwarp", "-q", "-of", "ENVI", "-ot", "Float32", "-novshift",
        "-s_srs", SOURCE_HORIZONTAL, "-t_srs", LOCAL_HORIZONTAL,
        "-r", "bilinear", "-et", "0", "-te", *(str(value) for value in bounds),
        "-ts", str(WIDTH), str(HEIGHT), "-dstnodata", str(SOURCE_NO_DATA),
        str(mosaic), str(pixels)
    )
    heights = array("f")
    heights.frombytes(pixels.read_bytes())
    header = pixels.with_suffix(".hdr").read_text()
    if "byte order = 0" not in header:
        raise ValueError("Expected little-endian GDAL output")
    if sys.byteorder != "little":
        heights.byteswap()
    if len(heights) != WIDTH * HEIGHT:
        raise ValueError("Unexpected DEM dimensions")
    return heights


def source_record(tile):
    with tile.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    return {"url": SOURCE + tile.name, "sha256": digest}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tiles", type=Path, help="Directory containing the source GeoTIFFs")
    parser.add_argument("--output", type=Path, default=Path(__file__).parent.parent / "assets")
    args = parser.parse_args()

    tiles = [args.tiles / name for name in TILE_NAMES]
    for tile in tiles:
        if not tile.is_file():
            raise SystemExit(f"Missing input tile {tile}. Download it from {SOURCE}{tile.name}")

    east, north = origin()
    with tempfile.TemporaryDirectory() as work:
        heights = rasterize(tiles, Path(work), east, north)
    samples = array("h")
    for feet in heights:
        if not math.isfinite(feet) or feet == SOURCE_NO_DATA:
            samples.append(NO_DATA)
            continue
        cm = round(feet * US_SURVEY_FOOT_METERS * 100)
        if not NO_DATA < cm <= 32767:
            raise ValueError(f"Elevation {cm} cm exceeds encoding range")
        samples.append(cm)
    if sys.byteorder != "little":
        samples.byteswap()

    info = {
        "x0": X0, "z0": Z0, "step": STEP, "width": WIDTH, "height": HEIGHT,
        "noData": NO_DATA, "encoding": "Little-endian signed int16 centimeters; x increases within each row",
        "source": {
            "title": "2021 USGS Lidar DEM: King County, WA",
            "metadata": "https://www.fisheries.noaa.gov/inport/item/78465",
            "nativeResolutionMeters": 1.5 * US_SURVEY_FOOT_METERS,
            "horizontalCrs": SOURCE_HORIZONTAL,
            "verticalCrs": SOURCE_VERTICAL,
            "localHorizontalCrs": LOCAL_HORIZONTAL,
            "localOriginWgs84": list(ORIGIN_WGS84),
            "localOriginUtm": [east, north],
            "elevationDatum": "NAVD88 meters (US survey feet converted, datum retained)",
            "files": [source_record(tile) for tile in tiles]
        }
    }
    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / "terrain-lidar.bin.gz").open("wb") as file:
        with gzip.GzipFile(filename="", mode="wb", fileobj=file, mtime=0) as archive:
            archive.write(samples.tobytes())
    (args.output / "terrain-lidar.json").write_text(json.dumps(info, indent=2) + "\n")


if __name__ == "__main__":
    main()
