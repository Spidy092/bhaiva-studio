# Bhaiva Studio
A local-first architectural concept workspace. The same metric scene powers the editable floor plan, the 3D model, elevations, materials, schedule and visual exports. No image generator or external recognition provider is called.

## Run the application
Use Node.js 22.12+ (developed/tested on Node 24).
```sh
npm ci
npm test
npm run build
npm start
```
Open http://127.0.0.1:3000. The production build is in `dist/`. It requires an HTTP(S) origin; opening `dist/index.html` as a file does not work. Run `npm run dev` for development only. Do not expose a Vite development server to the public.

The sample house, vector PDF and ASCII DXF are synthetic. Open Projects to try any of them without using a customer file.

## Workflow
1. Start a project or import PDF, PNG/JPG/WebP, ASCII DXF or a Bhaiva backup. Choose the PDF page if needed.
2. Use the locked source as a tracing reference. DXF and vector PDF expose guide lines; images/scans suggest long axis-aligned ink candidates. Convert only verified wall centre lines. Confirm scale using a written dimension; record an independent check when available.
3. Draw or correct walls, edit openings and identify rooms, levels, slab depths and stairs. Enter real dimensions explicitly. Browser editing uses metres; the display can also show feet. Use **Find rooms** where walls close properly; manual room polygons are supported. Review or redraw room outlines after changing walls.
4. Preview in 3D, change materials, edit a front/rear/left/right exterior and place furniture. Suggested layouts check modeled walls, doors, stairs and other items. Set a camera path in 2D and preview it in 3D. The app uses WebGL 2 when available and a depth-buffered software renderer otherwise.
5. Review and approve the exact revision. Changes invalidate approval. Export GLB, four-view vector PDF, selected elevation SVG, CSV schedule, PNG exterior, a 360° equirectangular PNG and a walkthrough. Where MP4 MediaRecorder is unavailable, the browser exports WebM. To obtain an H.264 MP4 from WebM:
```sh
ffmpeg -i walkthrough.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart walkthrough.mp4
```
6. Download the editable project JSON to move devices or back up work. Generated exports live in the current browser session; download them when created. Browser storage is not a team backup.

## Self-hosted server workspace (optional)
The hosted static build stores drawings in IndexedDB on the device. For explicit server save, per-account storage, immutable approved snapshots and expiring model download links, run the included Node server with a private JSON account file outside the repo. Each property maps an account name to a high-entropy access key (generate your own securely, e.g. `openssl rand -hex 32`). Set the file mode to 600, and set `BHAIVA_ACCOUNTS_FILE` to the file path. Do not include real keys in shell history or Git.

Optional environment: `BHAIVA_DATA` (private data directory), `PORT` (default 3000), `BHAIVA_ORIGIN` (the actual external URL for requests and download links), `BHAIVA_BIND` (default loopback). Deploy behind HTTPS on a controlled server; use a dedicated service account, a separate data volume, rate limits at the reverse proxy, logging without secrets or share URLs, and scheduled encrypted backups/restore tests. Sessions are memory-only and expire after eight hours. The implementation is for a single server instance, not a horizontally scaled managed SaaS. Shares contain only the approved scene (no original source, history or reviewer note). Treat share URLs as bearer credentials. Browser sign-in alone does not upload projects. Static Sites does not execute this backend.

## Local Blender finishing
Install Blender and use only GLB exported by this workspace, not untrusted third-party models:
```sh
blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/render-blender.py -- approved-r3-house.glb exterior.png \
  --front South --samples 32 --width 1200
```
This uses the approved GLB geometry and materials, with controlled lighting and a front-bearing camera. It is an offline finishing pass, not a deployed Blender job queue. Blender 4.3.2 was used for the synthetic render smoke test. Python script intentionally does not require a Blender build with a denoiser.

## What this release does not claim
- Automatic recognition of arbitrary floor plans, doors/windows, labels or vertical dimensions. File guides still require human review; scans do not get perfectly interpreted.
- Native DWG parsing, IFC, permit drawings, structural analysis, professional Vastu checks, guaranteed dimensional tolerances, or purchase-ready quantities. Use DXF/PDF export for DWG source drawings.
- General BIM-quality topology: walls are straight segments, rooms use polygons, and pitched roofs/parapets use the shell envelope. Room finishes follow modeled polygons, possibly to wall centers. Stair and balcony forms are conceptual. Quantities are indicative; do not use them for quotes.
- Hosted team workspaces, native billing, distributed render jobs, offline scanner recognition or privacy terms for a commercial recognition vendor.
- Performance or recognition accuracy on BhaivaTech client plans. Limited drawing checks have not established real-world accuracy. The deliverable remains concept-only until customer-fixture acceptance.

## Engineering notes
- `src/model.js`: canonical dimensions, room graph, wall openings, placement, QA, quantity schedule.
- `src/ingest.js` and `dxf.worker.js`: file normalization, source guides and privacy-local processing.
- `src/scene.js` and `software3d.js`: runtime mesh building, projection, render and capture.
- `src/app.js`: editor, history, storage/approval controls, and delivery.
- `server.mjs`: optional authorization/scoped storage/signed-share API. Portal API tests use isolated synthetic workspaces.
- Optional skills used during development: [floorplan-to-3d](https://github.com/avinoamaj/floorplan-to-3d/tree/d3ab6c108e9b8c4c5860fae8af10bf02a2e4bf2c/codex/floorplan-to-3d), [security-best-practices and Playwright](https://github.com/openai/skills/tree/49f948faa9258a0c61caceaf225e179651397431/skills/.curated), and [frontend-app-builder](https://github.com/openai/plugins/tree/981b02c0c44058b595f3b4180002c3ae3c806d40/plugins/build-web-apps/skills/frontend-app-builder). These skills are not bundled with the public source or required to run the application. No image-generated assets were needed.

## Civil review
- **Checks:** attach a written dimension to an identified wall centerline. Provide an explicit unit, source/page reference, and your project's allowable tolerance. Text in vector PDFs with explicit units appears as unassigned candidates. Checks recalculate after edits and block modeled-geometry approval when missing or out of tolerance. This does not test every dimension on the source.
- **Takeoff:** each wall shows gross single-face area, opening deductions and net modeled area. Each room shows modeled polygon area. Invalid opening or stale room records have missing quantities, not zeros. Download an attributed CSV or a review PDF. An approved quantity remains a modeled quantity, not an audited BOQ or estimate.
- **Changes:** compare an older approved model to the current revision by stable IDs; inspect wall/opening overlays and export quantity deltas. Exact drawing appearance is compared separately in **Sheet overlay**.
- **Sheet overlay:** load original and revised drawings. Pick two unchanged points on each in the same order, then an off-axis third point and record reference length and tolerance. The transform handles rotation, scale and translation only, not stretching or perspective. The residual measures the third point only. The downloaded overlay can embed both source drawings; do not share it outside the authorized audience.
- **CAD wall face pairing:** choose a calibrated source and one known face layer. Provide min/max thickness, endpoint difference and angle tolerance. The app proposes only mutually unique matching face segments; it leaves ambiguous or unmatched segments as guides. It does not guess doors, windows or irregular wall junctions.
- **IFC handoff:** install the pinned IfcOpenShell dependency in a dedicated environment. Export an approved browser JSON backup, then run:
```sh
python -m pip install -r tools/requirements-ifc.txt
python tools/export-ifc.py approved.bhaiva.json project.ifc
```
The offline exporter writes IFC4 levels, straight walls, doors/windows, wall voids and modeled room slabs, and validates the IFC schema before saving. Stable IFC IDs preserve identity for unchanged model objects. This is not a fully coordinated BIM model: furniture, roof, structural members, assembly/layer data, local BOQ rules and MEP are outside this export. Revit import was not tested on customer drawings.

## Build from plan
The first workspace tab follows the original BhaivaTech job: a source drawing to one editable model for 3D, elevations, interiors and quantity schedules.
1. Import an ASCII DXF with separate architectural layers, or open the synthetic layered house. For PDF, JPG or PNG, use the calibrated plan tracing tools instead.
2. Confirm the reference dimension and units. Record the measured wall height and slab depth. The synthetic sample already has documented fixture dimensions; real files do not inherit these.
3. Map wall centerlines (enter their thickness) or paired wall faces (enter pairing limits). Optionally map explicit straight spans for doors and windows and enter their schedule heights/sills. Review and apply the proposed objects. Unmatched and overlapping spans are withheld, not made up. The importer cannot add a draft to an existing occupied level.
4. Compare the draft to the source plan and close the review gate. Enter room uses and optionally review furniture suggestions. 3D, elevations and quantities use these same model objects. Approve the correct revision before exporting.
CAD layer mapping here does not recognize arbitrary door symbols, blocks, floor sets, scans or drawing conventions. Door swing is not inferred. The app has no native DWG support.
