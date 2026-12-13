# Watershed Journey

[Trace rivers downstream](https://coolcode.ca/watershedjourney/) in selected parts of British Columbia, Nova Scotia and New Brunswick. Each region has a searchable list and a distance-based map. Two lines share a route only when they use the same source reaches.

<!-- coolcode:guide -->
In Langley, follow Yorkson Creek and Salmon River to their first common reach on the Fraser. The two routes share about 45.73 km. Try Separate outlets, then compare the two Sackville rivers in Nova Scotia. Search by name or tap a line to start A at a mapped reach. Move the slider to inspect coordinates, swap the two traces, or open the table and download their lengths and source IDs. The dot follows distance, with no estimate of travel time.
<!-- /coolcode:guide -->

## What the map measures

The December 13, 2026 collection contains **5,029 named starts**, including repeated names in different watersheds. It is a reference edition with no scheduled job. It covers selected drainage groups and cannot determine where rain on a particular lot goes.

- **BC** has 3,984 starts across the Fraser basin and selected southern coastal groups. [BC Freshwater Atlas Stream Network](https://catalogue.data.gov.bc.ca/dataset/freshwater-atlas-stream-network), [delivery page](https://nrs.objectstore.gov.bc.ca/itqlyp/FWA_Public/FWA_Delivery.html), ZIP last modified March 18, 2026. Contains information licensed under the [Open Government Licence – British Columbia](https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc).
- **Nova Scotia** has 607 starts in the Shubenacadie, Tidnish, St. Margarets Bay, Sackville and Musquodoboit units. **New Brunswick** has 438 in the lower Saint John, Grand Lake and Kennebecasis units. Adapted from Natural Resources Canada's [Canadian Hydrospatial Network](https://open.canada.ca/data/en/dataset/ae385105-e48c-4b54-bd0f-dfb7303301cb), [files dated November 6, 2026](https://ftp.maps.canada.ca/pub/nrcan_rncan/vector/chn_rhc/workunit_unitetravail/). Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

The BC extraction reverses the atlas lines to descend the route from larger measures toward zero. It joins exact provincial projected endpoints, using main flow edges with matching blue line and watershed keys. A secondary channel can continue the route only where there is no main continuation and the outgoing edge is unique. For instance, the Salmon River enters Bedford Channel. The trace stops at ambiguity, at a gap, or at the last network point. See the [Freshwater Atlas guide](https://www2.gov.bc.ca/assets/gov/data/geographic/topography/fwa/fwa_user_guide.pdf) for edge and route definitions.

The Maritimes follow connected non-isolated primary flowlines with known digitizing direction, joining exact node IDs. Only a terminal hydrolocation flagged as a watershed outlet is labelled as such. The [Canadian Hydrospatial Network data model](https://ftp.maps.canada.ca/pub/nrcan_rncan/vector/chn_rhc/doc/) includes virtual connectors and inferred paths through waterbodies.

For each available channel identifier and name the importer chooses the head of the longest contiguous named run. This can be below the true headwaters. Only these traces and their downstream connections are drawn. Side channels can be missing. Route lengths sum original metre or kilometre fields. Consecutive records are grouped into displayed reaches between junctions, starts and changes of name or source unit. The CSV gives the first source ID and contributing record count for each. The north-up equirectangular map simplifies linework before projecting to the screen. Its scale is approximate. Never use the drawing for navigation, flood modelling or precise surveying.

## Expand or customize

1. Edit `web/regions.json` to add or reorder examples, using IDs from the route table. Each first pair supplies the view for its region. The dropdown and search include every named start regardless of the presets.
2. To change geographic coverage edit the group lists in `scripts/network.json`. Obtain [FWA_STREAM_NETWORKS_SP.zip](https://nrs.objectstore.gov.bc.ca/itqlyp/FWA_Public/FWA_STREAM_NETWORKS_SP.zip) and the CHN files named `chn_rhc_GROUP.zip` at the links above. Unzip into a separate working directory so `FWA_STREAM_NETWORKS_SP.gdb` and the GeoPackages are its direct children. Verify this edition with `sha256sum -c /path/to/repo/scripts/input.sha256` from that directory, retaining the FWA zip under its original name.
3. Rebuilding the geographic reference alone requires GDAL with the OpenFileGDB and GPKG drivers and Python bindings. Run `python3 scripts/network.py /path/to/files` or append one regional key such as `ns`. The checked-in files make ordinary builds independent of GIS software and network availability. Review any changed coverage, source dates, end points, paths and examples before publishing. Preserve older editions in Git and review changing source IDs against existing links.
4. Run `node --test tests/*.test.mjs`, `python3 -m unittest discover -s tests -v`, `python3 scripts/build.py`, then `python3 tests/browser_smoke.py` with Chromium and the Playwright dependency in `tests/browser-requirements.txt`. Preview with `python3 -m http.server -d dist 8000`. Push the reviewed source and reference files to main. The Pages workflow checks and deploys the built site.

## Privacy and navigation

All map and search calculations run locally. Region selection fetches a static file from CoolCode. Shared URL fragments contain region and reach IDs. No external map service or browser storage is used. The CoolCode navigation and aggregate page counter are shared with other tools. Keep the build's final navigation pass after any future page generation.
