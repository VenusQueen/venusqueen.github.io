# Registration quality-control milestone

## Implemented
- `registration_qc.py` provides the physical-space mask metrics shared by the registration pipeline, and a separate evaluation of withheld anatomical point pairs (TRE).
- The affine is an ITK fixed-to-moving image pull map in LPS. Invert it and conjugate by diag(-1,-1,1,1) for moving-to-fixed RAS point coordinates. Include the actual transform center.
- Report identity baseline and registered mean, median, RMSE, maximum and individual landmark errors. The report records hashes of both inputs and the transform, and never labels the result clinically or anatomically validated.
- Reject reflection, ill-conditioned matrices, empty masks, sheared distance grids, duplicate or coplanar landmarks and identical independent capsule comparisons.
- GitHub Actions runs the synthetic tests on relevant changes. Workflow execution has not yet been confirmed.

## Synthetic results (local NumPy 2.3.5, SciPy 1.17.0)
10/10 tests passed. Identical masks: Dice 1, HD95 0 mm; 3x3x3 mask with 2x3x4 mm voxels: 648 mm³. One voxel shift along 2 mm axis: Dice 2/3, HD95 2 mm, centroid displacement 2 mm. Known landmark translation: identity RMSE sqrt(29) = 5.385 mm, recovered RMSE 0 mm. These are constructed fixtures, not anatomical accuracy results. The ANTs file-reading path and actual registration remain untested.

## Candidate reference inputs
- Moving T2: [FSL JHU data directory](https://git.fmrib.ox.ac.uk/fsl/data_atlases/-/tree/master/JHU), file JHU-ICBM-T2-1mm.nii.gz. On an FSL installation check `$FSLDIR/data/atlases/JHU/`. Confirm release, grid, orientation, brain extraction and provenance against the pinned label volume; same filename alone is not sufficient.
- Fixed T2: [TemplateFlow browser](https://www.templateflow.org/browse/), exact template MNI152NLin2009bSym, file tpl-MNI152NLin2009bSym_res-1_T2w.nii.gz. Check mask availability and geometry; if needed prepare a documented brain-extracted version. Do not substitute a different MNI template.
- [FSL orientation correction history](https://pmc.ncbi.nlm.nih.gov/articles/PMC3555077/).
- [ANTs point transform direction and LPS coordinates](https://github.com/ANTsX/ANTs/wiki/Forward-and-inverse-warps-for-warping-images%2C-pointsets-and-Jacobians).

## Run after acquiring the reference images
Follow registration-feasibility.md. Keep reference inputs, registration outputs and working files outside the public website; confirm data terms before redistribution. Verify qform/sform consistency and reference identity before fitting.

Select corresponding landmarks independently, ideally by a qualified reviewer blinded to the registered overlay. Use widely distributed reproducible structures (e.g. anterior/posterior commissure centers and bilateral ventricular landmarks when identifiable). Record definitions and repeatability; at least four noncoplanar pairs are a software minimum, not an adequate scientific sample. Do not tune on held-out points.

Example landmark JSON schema (placeholders, not measured coordinates):
```json
{
  "coordinate_system": "RAS+ mm",
  "reviewer": "reviewer identifier",
  "selection_protocol": "independent landmark definitions and selection procedure",
  "moving_sha256": "from registration_report.json",
  "fixed_sha256": "from registration_report.json",
  "pairs": []
}
```
Each pair has id, moving_ras_mm and fixed_ras_mm (three physical millimeter coordinates). Run:
```bash
python research/registration_qc.py --self-test
python research/registration_qc.py --report registration-affine/registration_report.json --landmarks landmarks.json --out landmark-qc.json
```
Run from the same working directory as the original registration (transform paths are recorded relative to that directory if relative paths were used). Predefine scientifically justified tolerances and retain all results. No overlay into HRA display space until independent review and a verified display transform or MRI-space reconstruction.

## Outstanding
Real images not downloaded or inspected here; no actual ANTs fit or real landmark or Dice/HD95 results. The live atlas remains unchanged. The next experimental task is to obtain and inspect the two T2 reference images and matching brain masks in a research computing environment.
