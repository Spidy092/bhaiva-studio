# Bhaiva Studio validation and launch gates

## Checks performed
- Production build from the pinned npm lockfile and 11 automated tests passed, including room graph, wall openings, matching elevations, PDF pages, binary GLB contents, quantity/rate handling, source validation, and authorization/isolation checks for the optional server.
- Build and dependency audit completed. The audit returned zero known vulnerabilities at the time of the check; this is not a penetration test.
- Production-bundle Chrome session: imported the synthetic ASCII DXF, verified guide layer and metre conversion, converted ten verified centre lines, confirmed dimensions, detected closed rooms, approved the revision and rendered it in 3D. Imported the synthetic vector PDF and verified extracted segments plus the image overlay.
- Chrome session: tested GLB, vector PDF, CSV, PNG still, 1200 × 600 equirectangular PNG, and a 3.98 s H.264 MP4 from a collision-checked sample path. Edits disabled exports until reapproval, and prior exports displayed an older-revision label. The test browser did not provide WebGL, so the software renderer was used.
- Independently rendered the synthetic GLB offline with Blender 4.3.2. The installed Blender build lacked its optional denoiser; the local script renders without that dependency.
- InstaBox clean-room smoke test: official free agent-browser template, Node 22.23.3, Vite 8.4.1, Three.js geometry, jsPDF, and DXF parser. The remote test used only public packages and synthetic primitives, not this repository, customer files, or application credentials. The test machine was paused afterwards.
- The live private publication returned success and its owner sign-in gate was verified. Interactive production-bundle checks used the same built files on the local preview, not an impersonated owner account.

## Remaining acceptance gaps
- Approve representative, redacted client drawings: clean DXF, vector PDFs from different CAD sources, low-quality scans, nonorthogonal/multilevel plans and missing vertical data. Agree tolerances and have a building professional check scale, openings, layouts, and annotated drawings.
- Native DWG, generalized hands-off recognition, full arbitrary roof/stair geometry and BIM/IFC are not implemented. Existing imports support manual review rather than treating inferred geometry as measured.
- Client team infrastructure is not hosted by the private Site. The included optional server is tested on isolated fixtures; review its HTTPS deployment, retention, monitoring, backups and revocation strategy before client use. The Blender finishing tool runs locally, not as a deployed render queue.
- Mobile touch UX, WebGL hardware variation, long real building walkthroughs and broad browser/device coverage still need device-level acceptance. Browser fallback to WebM depends on available codecs.

## Civil Review edition checks
- 21 automated tests passed. Added dimension parsing and tolerances, same-model revision deltas, gross and net element quantities, rejection of invalid openings, aligned two-sheet transforms and residual checks, privacy stripping in share responses, and CAD face pairing that rejects ambiguous cases.
- Production-bundle Chrome: loaded a civil fixture; a 50 mm discrepancy blocked approval. A 300 mm widening on a 1.25 m high window reduced one modeled wall face by 0.375 m² against the earlier approved revision. Verified modeled overlay, change CSV and review PDF downloads. The synthetic drawing pair rescaled correctly and passed its off-axis checkpoint. The interface does not claim it validated the entire sheet.
- Production-bundle Chrome: imported a synthetic wall-face DXF. After correcting the input control to accept millimetre precision, one unique pair yielded a 5 m centerline with 210 mm thickness; three ambiguous segments were not added. The IFC handoff refused draft geometry.
- Offline IfcOpenShell 0.9.0.post1 smoke: synthetic model exported IFC4 with 10 wall objects, 5 doors, 4 windows, 9 void/fill relationships and 4 room slabs. Reopened the IFC and recomputed a wall's volume independently after opening subtraction. The package includes that synthetic IFC example.
- Real client-plan acceptance remains unverified. No claim that this product meets local measurement standards or outperforms its competitors without an office pilot. Browser UI tests use synthetic files.

## Guided floor-plan build
- 24 automated tests passed, including layered DXF import, explicit dimensions and source mapping, unresolved or overlapping opening handling, and the protected approval gate.
- Browser production-bundle acceptance: the actual synthetic DXF produced 6 walls, 3 doors, 4 windows, 4 enclosed rooms and 52 m² of modeled room polygon area. Approval was blocked until source review. Room-use choices produced sofa/bed suggestions; furniture appeared in the schedule; 3D and elevations rendered. Approved geometry exported as GLB.
- The source is synthetic; not tested with BhaivaTech client files. PDF/image tracing, native DWG gaps and real-plan acceptance remain as described above.

### JSCAD public floorplan (source-scale conflict)
Test source: https://github.com/jscad/sample-files/blob/master/dxf/dxf-parser/floorplan.dxf.
The file advertises millimetre insert units but explicit architectural labels such as 58 ft and 47 ft support inch coordinates. The conservative detector proposes the alternate scale based on 55 independent parsed spans on this file. It requires acceptance and does not alter existing models or claim verified opening or height data. With an approved concept scale and the same conservative wall-pairing settings, 23 wall pieces remained; no enclosed rooms or verified openings were generated.

### DXF worker startup resilience
The published-site failure reported as “Could not start DXF processing” is a worker startup/load error; the precise cause in the reporter's session was not observable. Tested a production bundle with the browser's worker policy set to deny all workers: the original JSCAD file (1.1 MB) loaded with 55 supporting dimensions; the built-in DXF preview still produced 6 walls, 3 doors, 4 windows and 4 rooms. Emergency parsing is browser-local, capped at 2 MB and 150,000 lines with DXF record validation. Worker-reported parse errors and worker timeouts do not retry on the page.

### PDF area focus (multi-page project drawings)
Tested the browser workflow against a user-supplied multi-page drawing in a local preview. Page selection loaded the floor plan. Two corner selections reduced the visible guide lines from 1,297 to 87 in the test area. Showing the whole page restored all 1,297 lines and the original extent. Focus is a viewing aid: it leaves the source, calibration, modeled geometry, and approval state unchanged. No private test inputs or output images are included in this repository or hosted build.

### PDF wall suggestions, marked doorway, and Compare view
On a user-supplied project PDF in local browser preview, the focused plan area produced three review candidates; save remained locked without verified scale and dimensions. This was not an accuracy or speed benchmark, and those building measurements were not guessed. The bundled synthetic PDF was calibrated from its labeled reference in Chrome. After review the app added the expected wall (0.221 m sampled versus 0.220 m in the fixture) and a doorway (0.900 m), with an explicit height and unspecified swing. Compare showed the source overlay and live 3D model simultaneously. No private project data is bundled.
