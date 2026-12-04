# Verification record — 2026-12-04

## Restored palette and external strain axes

- Restored the original teal interface, warm diffraction intensity colors, blue/red strain map and matching colorbar. Kept the compact controls, disclosures and compression/tension labels.
- Added a release query to the changed CSS and app module URLs after live verification found cached purple assets alongside the new HTML.
- Moved the sample x/y marker into a footer below the strain map and colorbar. Browser geometry confirmed it starts 51.5 CSS pixels below the map, so it does not cover data. Sample x points right and y up; reciprocal-axis labels remain unchanged.
- Browser inspected at the default 1,265 CSS-pixel viewport: restored canvas colors, English/Chinese labels and map keyboard navigation. No horizontal overflow or console errors. HTML IDs/control references and JavaScript syntax checked; all 25 existing JavaScript tests pass. No scientific engine or export changes.


## Purple interface and coordinate markers

- Removed the workbench intro/banner, repeated mask/source/sampling notes and redundant scan/optics prose. Crystal metadata is folded under Crystal details; the previously requested aperture definition remains in the keyboard-accessible information disclosure. Necessary validation, calibration, undersampling and export notices remain available.
- Updated CSS and canvas display palettes to purple; the signed strain scale and compression/tension labels remain explicit. Added DOM/SVG corner markers for sample x/y and reciprocal qx/qy, including English/Chinese accessible definitions. Markers do not intercept map clicks or alter numeric exports. No engine or export schema change.
- Browser checked at the default desktop viewport: both coordinate markers, map keyboard navigation, C2 20 µm / 1 mrad → 40 µm / 2 mrad, under-resolved four-ring warning, export warning, aperture definition disclosure, Chinese labels and eight case cards. No console errors. HTML IDs/control references checked; existing 25 JavaScript tests pass.

## v2.3 local CIF upload

- Twenty-five JavaScript tests pass, including CIF syntax/ESDs, fcc systematic absences, mixed species, partial occupancy, symmetry closure/metric checks, periodic site deduplication, invalid/ambiguous input, custom-zone law and evaluator/AI separation. Imported Al reflections agree with the curated reference to 1e-10; older v2.0 frame hashes and v2.1/v2.2 compatibility remain intact.
- Independent Gemmi 0.7.5 comparisons pass for seven synthetic structures: fcc Al, NaCl, bcc Fe, hcp Ti, diamond Si, monoclinic P21/c and mixed-occupancy triclinic P1. Full expanded site sets, direct-cell matrices and nonzero d-spacings agree.
- Three eight-frame HDF5 fixtures pass (manual, C2 calibration and uploaded NaCl [110]), including reopened datasets, scattered-frame parity and package separation. Custom structure data reach candidates.json without the source filename, orientation basis, selected zone or reflection list.
- Browser UI verified: local NaCl CIF loads 8 expanded sites, [001] displays 32 observable disks, changing to [110] displays 44. Invalid [000] keeps the prior zone; overlapping disks clear the preview and recover after reducing convergence. Switching built-in/uploaded crystals, all eight matrix cards, English/Chinese labels, invalid file extension and Remove all work. No console errors were observed. Desktop layout inspected visually. Native full-folder 2 GiB export was not repeated; streaming tests and three HDF5 regression cases cover this change.

## v2.2 C2 aperture calibration

- Nineteen JavaScript tests pass. Calibrated 20 µm → 1 mrad predicts 40 µm → 2 mrad and 50 µm → 2.5 mrad. Disk radius and ring/support sampling scale accordingly; analytical reciprocal centers stay fixed. A calibrated 2 mrad frame is bitwise identical to a manual 2 mrad frame. v2.0 hashes and v2.1 manual-angle compatibility still pass.
- Both manual and calibrated eight-frame HDF5 regressions pass. Reference diameter, measured semiangle, calibration beam energy and derived sampling remain in evaluator-only outputs; public AI calibration omits these fields.
- Browser checked English/Chinese controls, decimal measurement entry, no prefilled measurements, custom selected diameters, switching back to manual, locked beam energy and cleared references after an energy change. Missing measurements and a calculated 10 mrad angle block generation/export. A 74 µm selected aperture with a 20 µm / 1 mrad reference gives 3.7 mrad and clears the four-ring sampling warning. All eight case cards render with linked settings. No console errors; no horizontal overflow at the 338 CSS-pixel viewport.
- Downloaded v2.2 settings record the reference and resolved 2 mrad angle; the browser four-ring frame at (x=64,y=95) matches the Node exporter bitwise. The earlier full-directory browser verification limitation remains applicable.

## v2.1 convergence and scan controls

- Fifteen JavaScript tests and the eight-frame HDF5 regression pass. Tests cover convergence units, beam-energy and detector-sampling scaling, all eight default aperture/stopper cases, selected-aperture sampling warnings, real-space strain selection and private/public export separation.
- Default convergence semiangle is 1 mrad: radius 4.9841783804 pixels at 200 kV and 0.008 Å⁻¹/pixel, compared with the v2.0 default of 18 pixels. Legacy v2.0 circular and four-ring frames match their pre-change SHA-256 hashes bit for bit.
- Local browser verified numeric and slider convergence edits, x/y inputs and sliders, map click and upward arrow navigation, synchronized pattern coordinates and strain/profile readouts, English/Chinese visible controls, and all eight matrix sampling labels. Four-ring sampling warns at 1 mrad (ring 0.62 px, support 0.65 px) and clears at 3.7 mrad (ring 2.31 px, support 2.40 px). Export dialog repeats the warning. No browser errors were logged.
- Narrow (338 CSS px) and wide (950 CSS px) layouts have no document horizontal overflow; controls remain usable. Browser-downloaded v2.1 settings retain the convergence value and derived radius. The downloaded four-ring frame at (x=64,y=63) matches the Node exporter bitwise.
- The full-cube and native folder-picker limits recorded below remain applicable; this update uses the same streaming/export paths. New convergence settings and sampling diagnostics are recorded only in design settings/private answers, not in the blind AI input metadata.

## Initial v2.0 release

- Both authoritative strain hashes verified. Shape (128,128), float64, min −0.01, max +0.01, mean 4.07e−20. Asymmetric checkpoints and bottom-up map orientation verified.
- All three original CIFs read without writes. Gemmi expansion gives Al 4 / Fe 2 / Ti 2 sites. ASE independently agrees on site positions and reciprocal-cell metrics; generated d-spacings agree with Gemmi and ASE. FCC/BCC/hcp extinctions and analytic detector centers checked.
- Twelve JavaScript regression tests pass: eight science/package tests plus four browser streaming contract tests. Eight-frame HDF5 regression passes. Both push and pull-request CI runs passed on GitHub (runs 47386353132 and 47386397445).
- Full local export completed for Al [001], 4-ring, stopper on, noise 1×, seed 42. HDF5 shape (128,128,256,256), uint16, chunks (1,1,256,256), logical 2,147,483,648 bytes; LZF disk size approximately 1.2 GiB. Reopened and bitwise checked six scattered frames: (0,0), (0,127), (32,64), (95,64), (127,0), (127,127). All matched the shared Node/worker engine. Full truth epsilon_xx equals the authoritative array exactly; other tensor components and rotation zero; valid coverage 100% in this case. Temporary full cube removed after verification.
- Browser checked at `/test/diffraction-studio/`: English and Chinese, aperture/stopper/overlay controls, eight matrix cards, same-case selection, asymmetric y=95 readout (−0.1902%), method and export dialogs. Settings JSON, one-frame NPY and portable exporter ZIP downloaded successfully. Downloaded frame at (95,64) matched the Node engine bitwise. ZIP integrity, settings and required runtime files checked.
- Browser incremental directory API is present, but the native folder chooser could not be completed through this automation surface. Full browser-to-folder writes are therefore **not end-to-end verified**. Streaming size (2 GiB plus NPY header), input/truth separation, writer cancellation and pending-picker cancellation are covered by bounded-memory directory-adapter tests. The documented local HDF5 fallback was fully exercised.
- Existing root index.html preserved. The remote is public and its default branch is gh-pages. Public deployment records indicate branch-based Pages. GitHub authentication is available; gh-pages is unprotected and there are no repository rulesets. Publication/build verification is recorded separately after deployment.
