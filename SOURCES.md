# Inputs, scientific provenance and estimates

The user confirmed the three supplied CIFs originate from Materials Project and authorized publishing attributed **derived assets**. Raw CIFs remain in their original read-only source directory and are not bundled. The JSON reference assets expand symmetry and transform coordinates; they retain the input cell dimensions and occupancies. Materials Project data: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); cite Jain et al., *APL Materials* 1, 011002 (2013), [doi:10.1063/1.4812323](https://doi.org/10.1063/1.4812323). Derived assets are not endorsed by Materials Project.

| Original filename | Record | SHA-256 |
|---|---|---|
| Al mp-134.cif | [mp-134](https://materialsproject.org/materials/mp-134) | `6bb2f2c30b12dd7e5e71e9154a58103c4db47e87ea78861e53f4ff88ed1cadac` |
| Fe mp-13.cif | [mp-13](https://materialsproject.org/materials/mp-13) | `10c51e7c30f582e3712fa70332663493e7608c43af86ceace35e579339147cda` |
| Ti mp-46.cif | [mp-46](https://materialsproject.org/materials/mp-46) | `d14a5604cd6b7855f55d8288a91f57086111957a9eb3cdd35c3f601c777a755d` |

The original float64 strain file SHA-256 is `e5f4e5b3bd612cdc54d7e4160a5a4f39e3f709df4a8b5aa598debb74fdd74cca`; decoded little-endian C-order data SHA-256 is `c424a0bc26e9bc639ef4f3ea6a764813cf8e4d923f506430c1d455a39c58b6fa`. It is copied without numerical conversion. Row 0 is bottom. Checkpoints `[32,64] = -0.0032028826690965275` and `[95,64] = -0.0019015971439107777` fix orientation. The field prescribes local F=diag(1+εxx,1); it is not asserted to be a compatible global displacement field. The unstrained parent, not a scan strip, is the reference.

[Ophus et al. (2022), *Microscopy and Microanalysis* 28, 390–403](https://doi.org/10.1017/S1431927622000101), Methods Eqs. 1–4, supplies the reciprocal-lattice / basis structure-factor framework. This implementation uses **heuristic** fZ(q)=Z exp(−0.18q²), not verified Lobato single-atom factors or the full py4DSTEM intensity calculation. Crystal weights are |Fhkl/F000|², with occupancies and volume included. Exact zone-law projected reflections omit Ewald excitation errors, thickness and dynamical effects. [Gemmi](https://gemmi.readthedocs.io/en/stable/chemistry.html) 0.7.5 reads and expands CIFs; [ASE](https://ase-lib.org/ase/io/formatoptions.html) 3.30.0 independently checks sites and reciprocal metrics.

[Zeltmann et al. (2020), *Ultramicroscopy* 209, 112890](https://doi.org/10.1016/j.ultramic.2019.112890), [§3.4 and Fig. 5, PDF page 5](https://strobe.colorado.edu/wp-content/uploads/Patterned-probes-for-high-precision-4D-STEM-bragg-measurements.pdf#page=5), supplies the fabricated aperture family. No verifiable author mask/CAD was located. Geometry is an **estimated binary reconstruction** of the **40 µm examples**, based on diagonal grayscale transitions inspected at 600 dpi; neither the paper/SEM nor screenshots are redistributed.

| Preset | Transmitting normalized radial intervals |
|---|---|
| Circular | [0,1] |
| 2-ring | [0.25,0.50], [0.75,1] |
| 3-ring | [1/6,1/3], [0.50,2/3], [5/6,1] |
| 4-ring | [0.125,0.25], [0.375,0.50], [0.625,0.75], [0.875,1] |

Fabricated bullseye centers are **opaque**. Four aligned opaque cardinal supports (0°,90°,180°,270°) span every annulus; their estimated full constant linear width is 0.13R. Estimated uncertainty is roughly 0.02R. The 70 µm 3-ring middle opening appears wider (~0.46–0.67R), so it is not the selected reference. Plate diameter choices 10,20,40,70 µm are provenance only: normalized masks use the selected 40 µm reconstruction for every diameter. No instrument calibration is inferred from plate diameter. Angular support is set by reciprocal sampling, radius and relativistic wavelength at the proposed beam energy.

Version 2.1 defaults to a 1 mrad semiangle. Radius in pixels is alpha_mrad / (1000 × wavelength_A × reciprocal_pixel_Ainv), giving R≈4.98 px at 200 kV and 0.008 Å⁻¹/px. The narrowest four-ring opening is then ≈0.62 px and supports ≈0.65 px: under-resolved. Each selected bullseye warns when its narrowest open ring or support is below 2 detector pixels; this is a conservative sampling threshold, not a measured resolution guarantee. The 32× area integration does not recover final-pixel features lost through undersampling. The original R=18 px configuration remains reproducible with version 2.0 settings. Integrated transmitted counts are normalized across aperture variants. The independent detector-fixed stopper is applied after signal formation, then approximate variance-scaled counting noise. Numeric full-frame seed initialization is independent of tile order. Zero noise ignores the seed.

The prototype supplied by the user informed the navigation, bilingual controls and small ZIP/NPY packer. Its old cells, ramp, grid sizes, decorative disk profile and whole-cube allocation have been replaced.
