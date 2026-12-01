# MRI-space registration feasibility — 2026-12-01

## Finding

The current HRA brain-male v1.4 GLB is a display-space reference, not a verified MNI-coordinate surface. NIH's description of the related HRA v1.3 model states that the Allen anatomical structures were mirrored and resized to fit the Visible Human reference bodies. We have not established the exact v1.4 GLB-to-MRI transform. Do not transfer numerical coordinates from a NIfTI directly into that GLB.

The underlying Allen Human Reference Atlas 3D 2020 v1.0.0 was drawn on the ICBM 2009b nonlinear symmetric template. The JHU ICBM-DTI-81 reference derives from an older ICBM152 template; the name MNI alone does not establish coordinate equivalence. Published corrections to earlier JHU distributions describe orientation and label issues. The currently pinned PreQual copy has already passed checks for capsule label laterality and source-volume fidelity, but those checks do not independently verify the entire atlas.

## Reference sources
- [Allen 2020 README, version 1.0.0](https://download.alleninstitute.org/informatics-archive/allen_human_reference_atlas_3d_2020/version_1/README.pdf)
- [Original Allen annotation volumes](https://download.alleninstitute.org/informatics-archive/allen_human_reference_atlas_3d_2020/version_1/)
- [NIH HRA brain provenance](https://3d.nih.gov/entries/20960)
- [Exact HRA version used on site](https://purl.humanatlas.io/ref-organ/brain-male/v1.4)
- [Mori et al. 2008](https://pubmed.ncbi.nlm.nih.gov/18255316/)
- [Rohlfing 2013, orientation and label corrections](https://doi.org/10.3389/fnins.2013.00004)
- [PreQual pinned source directory](https://github.com/MASILab/PreQual/tree/a93db7136e83f98b788cbc04b79ded0f504de98f/src/SUPPLEMENTAL)
- [TemplateFlow 2009b symmetric template](https://github.com/templateflow/tpl-MNI152NLin2009bSym)

## Registration plan
Use the original MRI-space reference volumes and a provisional affine baseline. Prefer matched T2 contrast if available, with documented brain extraction and a verified moving reference matching the pinned label grid. Inspect qform/sform, orientations, intensity contrast, and brain masks before fitting. The exact target is MNI152NLin2009bSym; do not silently substitute a different MNI template. The Allen annotation is a label map, not an intensity reference. Acquire original reference images under their respective terms before running.

The script `research/register_jhu_to_allen.py` accepts the two reference intensity images, pinned labels and a provenance JSON. It checks the source label hash, grids, finite values, affine determinant, label preservation and laterality. ANTs estimates the provisional affine from intensities, not the evaluated labels. The script writes warped labels and a provenance/metric report. Optional independently sourced equivalent labels on the target grid allow per-label Dice, HD95 (maximum of directed 95th percentile surface distances), centroid error and volumes. Different anatomical definitions may make comparisons invalid. Independently supplied label equivalence and provenance must be reviewed manually.

Example provenance file (replace placeholders with verified information):
```json
{
  "moving_space": "JHU-ICBM-DTI-81",
  "fixed_space": "MNI152NLin2009bSym",
  "moving_source": "verified image source and version",
  "fixed_source": "verified image source and version",
  "evidence": "reference grid and contrast verification, extraction procedure",
  "contrast": "T2w"
}
```

Example command, after installing free scientific libraries in an isolated environment:
```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install antspyx nibabel numpy scipy
python research/register_jhu_to_allen.py --moving jhu_reference_brain.nii.gz --fixed icbm2009b_reference_brain.nii.gz --labels JHU-ICBM-labels-1mm.nii.gz --provenance provenance.json --out registration-affine
```
Record installed package versions and input hashes. Do not commit licensed reference volumes without verifying redistribution rights.

## Acceptance gates (not passed yet)
1. Verify source intensity files and coordinate metadata; confirm matching contrast, image support and exact target template.
2. Run affine baseline; inspect overlay in three planes, including basal ganglia and internal capsule.
3. Compare corresponding withheld landmarks in physical millimeters; preregister tolerances with a qualified reviewer. If needed compare a nonlinear alternative without tuning against withheld labels.
4. Benchmark equivalent independent segmentations if available. Do not treat original JHU labels as independent ground truth. Report unavailable labels.
5. Either reconstruct the Allen anatomy directly from its original annotation in MRI space or recover and validate the exact HRA v1.4 display transformation. Only then consider an integrated mesh. Keep provisional outputs separate from the live site.

## Current blocker
The external Allen download could not be fetched from the execution environment; NiBabel and ANTs are not installed there. The script has been committed but no actual registration, Dice/HD95 benchmark or held-out landmark evaluation has been run. The production atlas is unchanged. No paid service is required.
