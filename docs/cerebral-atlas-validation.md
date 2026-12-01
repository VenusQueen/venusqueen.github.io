# Cerebral Atlas — validation protocol

## Scope and current evidence

The Cerebral Atlas is an educational/reference visualization, not a diagnostic or patient-specific tool. Source-name coverage is not independent anatomical validation.

- The original browser-exported mesh audit contains 283 source group names. All 283 exactly match the committed regression fixture (no missing or extra names).
- The offline regression suite previously passed 22 checks and 200 seeded question-generation trials.
- The JHU internal capsule reconstruction passed an independent voxel-count, centroid and signed triangle-volume calculation in a geometry-only test adapter. Browser/WebGL rendering was not exercised. Its input checksum was checked in an earlier test; the automated Node script performs the actual checksum check again.
- The JHU segmentation is displayed independently from the Allen/HRA model. No spatial registration, independent anatomical agreement, or learning efficacy has been established.

## Reproduction

Use Node.js 22 or later, no paid software or npm dependencies are required.

```sh
node tests/atlas-regression.mjs
node tests/atlas-capsule-benchmark.mjs
# Or supply the original pinned compressed label volume:
node tests/atlas-capsule-benchmark.mjs /path/to/JHU-ICBM-labels-1mm.nii.gz
```

GitHub Actions workflow: `.github/workflows/atlas-validation.yml`. Runs on relevant pushes to main, pull requests and manual dispatch. Reports are uploaded for 14 days. The workflow configuration is committed; check the Actions tab for actual execution results.

## Quantitative source-fidelity results

JHU ICBM-DTI-81 pinned label source: [PreQual source volume](https://github.com/MASILab/PreQual/blob/a93db7136e83f98b788cbc04b79ded0f504de98f/src/SUPPLEMENTAL/JHU-ICBM-labels-1mm.nii.gz) and [label dictionary](https://github.com/MASILab/PreQual/blob/a93db7136e83f98b788cbc04b79ded0f504de98f/src/SUPPLEMENTAL/JHU_label.txt). The source volume is not redistributed. Check original dataset terms before additional distribution or commercial use.

Grid 182 × 218 × 182; 1 mm isotropic; sform 4; affine rows [-1,0,0,90], [0,1,0,-126], [0,0,1,-72]. The surface algorithm exposes voxel faces and applies the source affine. Enclosed volume is computed independently from oriented triangles using the divergence theorem. Each voxel contributes 1 mm³.

| Label | Subdivision | Side | Voxel volume (mm³) | Mesh volume (mm³) | Error (mm³) | Triangles |
|---|---|---|---:|---:|---:|---:|
| 17 | Anterior limb | R | 3138 | 3138 | 0 | 4644 |
| 18 | Anterior limb | L | 3018 | 3018 | 0 | 4636 |
| 19 | Posterior limb | R | 3754 | 3754 | 0 | 4832 |
| 20 | Posterior limb | L | 3752 | 3752 | 0 | 4824 |
| 21 | Retrolenticular part | R | 2515 | 2515 | 0 | 4060 |
| 22 | Retrolenticular part | L | 2469 | 2469 | 0 | 4000 |

All six centroid coordinates agree with an independently calculated voxel centroid (to 0.01 mm), and all six laterality checks agree with the label dictionary. Exact source-volume conservation is expected from voxel-face extraction; equal volumes alone do not establish spatial overlap, topological manifoldness, independent anatomical accuracy, or clinical suitability.

## Next validation stages — not yet performed

1. **Browser acceptance:** test Chromium, Firefox, Safari; record browser versions, viewport, model load status, screenshot, cutaways, reversible exploded displacement, pathway selection, quiz scoring, and failure recovery. Native AR requires compatible physical iOS and Android devices. Test QR scanning with the actual camera. Record failures, not only successes.
2. **Anatomical labels:** compare each curated region's matched names to the HRA reference ontology and independent anatomical literature. Classify each as exact, subset, missing, or uncertain; keep primary motor cortex separate from full precentral gyrus. Seek independent neuroanatomy feedback on the labels and descriptions.
3. **Registration feasibility:** obtain source coordinate metadata and compatible reference anatomy for both datasets; establish whether there is an appropriate transformation. Use open software (3D Slicer, ANTs, Python). Do not align based only on visual plausibility. Save affine/nonlinear transforms and versioned inputs. Validate on withheld landmarks; report target registration error in mm and distribution, not just averages.
4. **Independent anatomical comparison:** where equivalent labels exist in a separately sourced segmentation and a justified common grid, resample masks with nearest-neighbor interpolation and report Dice overlap, 95th-percentile Hausdorff distance (mm), centroid error and volume differences. Report per side and per label, including excluded or unavailable labels. Set acceptance tolerances with a subject-matter reviewer before examining results; atlas variability and differing label definitions may limit attainable agreement. Comparing the mesh to the exact input segmentation is source-fidelity, not independent anatomical validation.
5. **Performance:** record model transfer bytes, load duration, triangle/vertex count and device/browser configuration. Compare any optimized model with the original before replacement. Retain attribution and identify simplification.
6. **External review:** invite a qualified reviewer to check scientific scope and a separate software reviewer to reproduce tests. Record feedback and revisions; do not describe the project as peer-reviewed without formal review.
7. **Research evaluation:** learning experiments require a separate protocol and appropriate ethics determination before recruitment or research data collection.

## Reproducibility record

Keep commit SHA, source file hash, versions, commands, test outputs, known limitations and date for every release. The live Technical validation panel can export a runtime JSON report. Source checks do not certify clinical use.
