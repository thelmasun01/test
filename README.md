# Diffraction Studio

A buildless English/Chinese 4D-STEM benchmark designer. The existing repository root page is preserved; the app lives in `diffraction-studio/` for the GitHub Pages project subpath `/test/diffraction-studio/`.

Run locally with `python3 scripts/serve.py`, then open **http://127.0.0.1:8766/test/diffraction-studio/**. No npm install or build is required. The browser uses a module worker for on-demand 256² frames from the exact 128² float64 flower. The eight cases combine circular / fabricated 2-, 3-, 4-ring masks with two stopper states. Scientific assumptions, axes, dose normalization and mask reconstruction uncertainties are visible in both languages.

## Convergence and real-space position

The default convergence semiangle is **1 mrad** (about **4.98 px radius** at 200 kV and 0.008 Å⁻¹/px). Change the semiangle with the number box or slider. Radius derives from the chosen angle, energy and detector sampling; it is no longer an independent setting. Under-resolved bullseye rings/supports produce a warning below 2 pixels in the controls, matrix and export dialog. Their sampling diagnostics are saved only with private truth. Very small disks can clip the fixed dose at uint16; the preview reports clipping. Overlapping disks are rejected because the model assumes isolated disks.

Use **Real-space scan position** x/y inputs or sliders (0–127), click the strain map, or use its arrow keys to update diffraction at that location. Coordinates are scan indices; x increases rightward and y upward. The scan position changes the selected local frame, not the full-cube configuration. Rapid slider edits coalesce to the newest position.

New settings use version 2.1 and `convergenceMrad`. Old version-2.0 radius settings remain accepted and bitwise reproducible. Existing evaluator settings are not silently rewritten.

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
.venv/bin/python tests/export_regression.py
```

The focused suite checks field hashes/orientation, all mask polarities and cases, CIF-derived allowed/extinct reflections, analytic disk centers and strain sign, disk separation, seed invariance/reproducibility, output isolation and streaming completion/cancellation. The Python check writes/reopens an eight-frame HDF5 fixture. CI runs both without source CIFs or user data. See [verification record](VERIFICATION.md) and [sources, input hashes and aperture estimates](SOURCES.md).

To regenerate reference assets from your own local CIF folder (read-only input):

```sh
.venv/bin/python diffraction-studio/local/preprocess.py --cif-dir /path/to/cif-folder --out diffraction-studio/assets/crystals.json --source-confirmed
```

Use `--source-confirmed` only after establishing source/redistribution rights. Gemmi expands CIFs; ASE independently validates sites and reciprocal metrics. This curated demo supports the supplied Al, Fe and Ti cells and declared zone choices; it does not silently replace unknown structures.

## Publication

The inspected remote is public `thelmasun01/test`; its default branch is `gh-pages`, and its existing Pages deployment used that branch. Root `index.html` is unmodified. No raw CIF, task brief, absolute personal path, private answer or full cube is included in tracked files. The authenticated account has write access; gh-pages is unprotected and there are no repository rulesets. Updates use the existing branch-based Pages mechanism. A feature branch and PR retain a reviewable change history. Verify the completed Pages deployment and its reported URL after each update.
