# Full-resolution export

Install Node.js 20+ and Python 3.12+. Unzip the local exporter kit, open a terminal in its directory, then run:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r local/requirements.txt
python local/export.py --settings settings.json --output "$HOME/Downloads/diffraction-case" --verify
```

Choose a **new** output directory. The full array is `(128,128,256,256)` uint16, 2 GiB before compression; allow at least 2.3 GB free plus answer files. HDF5 uses per-frame chunks and LZF compression. Only a frame, its metadata, and small fixed mask tables are resident. Node runs the exact `engine.mjs` used by the browser worker; there is no second implementation to drift. `--verify` reopens the HDF5 file and compares scattered frames (including both asymmetric checkpoints, top/bottom and final position) to the same engine.

Share **only `ai-input/`**. Keep `private-answer/`, settings, this generator and the public demo page out of isolated model runs. Inputs contain intensity.h5, calibration.json, candidates.json, task.txt. Answers contain maps.h5 (dimensionless tensor components, rotation_rad, valid, stopper_mask), peaks.csv, and truth.json. The case ID matches across both. `--mode input` or `--mode truth` generates only one side. The same settings.json preserves the same ID. A manual settings file without case_id will receive a new ID each run.

Ctrl-C cancels; incomplete files retain `.partial` in their names and no COMPLETE.json is written. Existing output folders are never overwritten. `--limit-frames 8` is a regression-only partial layout, not a benchmark export. Full scan y=0 is at the bottom; detector rows increase downward. There is no reference ROI.

The seed is a uint32; independent frame RNG initialization makes tile order irrelevant. Noise is an explicitly approximate variance-scaled four-uniform distribution, not exact Poisson counting. All output values are linear counts; display logs never enter exports.

The public flower is a development/demo case with known truth. Truly withheld evaluations require independently chosen private fields/parameters, a separately validated generator version and isolated AI runs. The current version intentionally fixes the supplied flower; editing it is outside this demo configuration.

Version 2.1 settings store `convergenceMrad`; disk radius derives from beam energy and detector sampling. Version 2.0 radius-based settings still reproduce the old frames exactly. Under-resolved bullseye rings/supports (<2 px) emit an exporter warning and are recorded in private `truth.json` under `sampling`; neither optical truth nor sampling diagnostics leak into the AI calibration. Lowering convergence concentrates the fixed transmitted dose and may clip uint16 counts. The preview reports clipping.

Version 2.2 settings can include `convergenceMode: "c2"` with `c2Calibration.referenceDiameterUm`, `referenceConvergenceMrad` and `voltageKV`. The shared engine derives the angle from the selected `plateDiameter`; it rejects missing or nonpositive references, mismatched beam energy, unsupported angles and overlapping disks. Reference data and derived sampling are retained in private answers only. Old 2.0/2.1 settings remain supported.

Uploaded CIF structures (settings v2.3) are embedded as derived `customCrystal` data in the settings JSON. The original CIF is not needed to reproduce the selected zone. The portable exporter includes the shared engine; it does not need the browser parser or symmetry table. Keep settings private: they include the source filename/hash and selected orientation. AI candidates include only the parent structure and no chosen zone/reflection data. v2.2 C2-calibrated settings remain supported.
