# Diffraction Studio

A buildless English/Chinese 4D-STEM benchmark designer. The existing repository root page is preserved; the app lives in `diffraction-studio/` for the GitHub Pages project subpath `/test/diffraction-studio/`.

Run locally with `python3 scripts/serve.py`, then open **http://127.0.0.1:8766/test/diffraction-studio/**. No npm install or build is required. The browser uses a module worker for on-demand 256² frames from the exact 128² float64 flower. The eight cases combine circular / fabricated 2-, 3-, 4-ring masks with two stopper states. Scientific assumptions, axes, dose normalization and mask reconstruction uncertainties are visible in both languages.

## Interface

The workbench uses its original teal palette with compact controls. Crystal metadata and the C2 aperture definition are available on demand; sampling warnings and export instructions stay visible when relevant. Direction arrows below the strain map show sample/scan +x right and +y up without covering data; the diffraction panel shows aligned reciprocal +qₓ right and +qᵧ up. The strain map uses blue for compression and red for tension, with a neutral zero; display colors and overlays do not change exported numeric data.

## Convergence and real-space position

The default convergence semiangle is **1 mrad** (about **4.98 px radius** at 200 kV and 0.008 Å⁻¹/px). Change the semiangle with the number box or slider. Radius derives from the chosen angle, energy and detector sampling; it is no longer an independent setting. Under-resolved bullseye rings/supports produce a warning below 2 pixels in the controls, matrix and export dialog. Their sampling diagnostics are saved only with private truth. Very small disks can clip the fixed dose at uint16; the preview reports clipping. Overlapping disks are rejected because the model assumes isolated disks.

Use **Real-space scan position** x/y inputs or sliders (0–127), click the strain map, or use its arrow keys to update diffraction at that location. Coordinates are scan indices; x increases rightward and y upward. The scan position changes the selected local frame, not the full-cube configuration. Rapid slider edits coalesce to the newest position.

Select **Calibrated C2 aperture** under **Convergence control** to enter a reference aperture diameter (µm) and its measured convergence semiangle (mrad). No measured value is prefilled. The selected diameter supports custom sizes and drives `α = αref × D / Dref`; the angle readout, disk radius and bullseye sampling warnings update together. For example, a measured 20 µm → 1 mrad reference predicts 40 µm → 2 mrad. This is a single-point estimate for unchanged optics, full aperture illumination and no other limiting aperture. Beam energy is locked while linked; switch to Manual mode to change it and re-enter the measurement. Returning to Manual keeps the last valid angle and makes diameter metadata only again.

New settings use version 2.3 with `convergenceMode` and private `c2Calibration` reference data (diameter, measured semiangle and beam energy). The shared engine computes the linked angle for both preview and exports, and the settings JSON records the resolved angle. Missing/invalid references, results outside 0.2–5 mrad, excessive radius and overlapping disks are rejected without silently clamping. Calibration data stay out of the blind AI input. Version-2.0 radius, version-2.1 manual-angle and version-2.2 calibrated settings remain supported. Existing evaluator settings are not silently rewritten.

## Upload your own CIF

Choose **Upload CIF** under Specimen. One user structure is available alongside Al, Fe and Ti; uploading another replaces it. Files are processed locally in a worker and never posted to a server. **Remove** forgets the structure; reload also clears it. Save settings before leaving if you need to reproduce/export the case later.

The reader accepts CIF 1.x (up to 2 MiB) with one structural block, all six cell parameters and fractional atom coordinates. It handles comments, quoted/semicolon text, loops, uncertainty notation, multiple elements and partial occupancy. Symmetry comes from explicit operations, including centering, or one unambiguous setting in the bundled Gemmi 0.7.5 table. Ambiguous space-group origins/settings require explicit operations or a Hall/extended H–M symbol; there is no silent P1 fallback. Symmetry is checked for metric compatibility, identity and closure; equivalent sites are deduplicated. Missing occupancy defaults to 1 with a visible note. CIF 2, Cartesian-only/macromolecular models, magnetic and modulated structures are unsupported. Atomic displacement parameters are not modeled.

For uploaded crystals, enter three-index **[u v w]** and click **Apply zone axis**. Hexagonal four-index directions [u v t w] must be converted to [u−t, v−t, w]. The sample x strain axis and 13° parent orientation convention remain unchanged. The same heuristic kinematic scattering model applies, using the uploaded unit cell and expanded sites. Overlapping disks still require a smaller convergence angle; importing does not silently change optical settings. Interactive limits: 512 input sites, 1,024 expanded sites, 192 symmetry operations, 2,500 allowed reflections, and bounded enumeration/contribution counts. Large supercells may be rejected.

Evaluator settings contain `customCrystal`, including the derived sites, current zone/reflections, original filename and SHA-256, but no raw CIF text. Browser and local exports use these same derived values. AI inputs include the uploaded **candidate parent structure** alongside the built-ins, without its filename, chosen zone, reflection list, orientation basis or file hash. Nothing is added to the public website by uploading a CIF.

## Full-size export

From the workbench export dialog, download the evaluator-only settings JSON. Either stream the full 2 GiB NPY to a chosen folder in a supporting browser, or download the portable HDF5 exporter ZIP and follow RUN.txt. The fallback requires Node.js 20+ and Python 3.12+. In this repository:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r diffraction-studio/local/requirements.txt
python diffraction-studio/local/export.py --settings exports/settings.json --output "$HOME/Downloads/diffraction-case" --verify
```

`exports/settings.json` is a local evaluator file, not tracked. Use a **new** output folder. Outputs are `ai-input/` and `private-answer/` with a matching neutral case ID. Share only `ai-input/`. HDF5 uses per-frame chunks, LZF compression and the same JavaScript engine as the browser. Ctrl-C cancels; incomplete outputs are marked partial. Browser streaming uses an INCOMPLETE.json marker until COMPLETE.json commits the package. See [local exporter instructions](diffraction-studio/local/README.md).

The public flower and generator are a known development/demo case. Fresh withheld evaluations need independently private parameters/fields and isolated model runs. Atomic scattering weights are explicitly heuristic, not the full Ophus/py4DSTEM intensity calculation; this is not multislice. Fab-aperture geometry is estimated, not calibrated.

## Verification

```sh
node --test tests/*.test.mjs
.venv/bin/python tests/cif_reference.py
.venv/bin/python tests/export_regression.py
```

The focused suite checks field hashes/orientation, all mask polarities and cases, CIF-derived allowed/extinct reflections, analytic disk centers and strain sign, disk separation, seed invariance/reproducibility, output isolation and streaming completion/cancellation. The Python check writes/reopens an eight-frame HDF5 fixture. CI runs both without source CIFs or user data. See [verification record](VERIFICATION.md) and [sources, input hashes and aperture estimates](SOURCES.md).

To regenerate reference assets from your own local CIF folder (read-only input):

```sh
.venv/bin/python diffraction-studio/local/preprocess.py --cif-dir /path/to/cif-folder --out diffraction-studio/assets/crystals.json --source-confirmed
```

Use `--source-confirmed` only after establishing source/redistribution rights. Gemmi expands CIFs; ASE independently validates sites and reciprocal metrics. This command regenerates the curated Al, Fe and Ti references. The browser upload path supports additional user structures independently.

## Publication

The inspected remote is public `thelmasun01/test`; its default branch is `gh-pages`, and its existing Pages deployment used that branch. Root `index.html` is unmodified. No raw CIF, task brief, absolute personal path, private answer or full cube is included in tracked files. The authenticated account has write access; gh-pages is unprotected and there are no repository rulesets. Updates use the existing branch-based Pages mechanism. A feature branch and PR retain a reviewable change history. Verify the completed Pages deployment and its reported URL after each update.
