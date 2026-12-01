#!/usr/bin/env python3
"""Experimental JHU-to-Allen MRI-space registration; never alters the live HRA GLB.

Requires antspyx, nibabel, numpy, scipy. Supply verified, corresponding
brain-extracted T2 (or other matched contrast) reference images. No automatic
template substitution, reflection, or unvalidated export into the web atlas.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path

import numpy as np
import nibabel as nib
from scipy.ndimage import binary_erosion, distance_transform_edt

PINNED_JHU_BLOB = "d9a2e523815c018b4af43216092eb05d1a6ea9df"
LABELS = range(17, 23)

def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()

def inspect(path, label=False):
    img = nib.load(str(path))
    if len(img.shape) != 3:
        raise ValueError(f"{path}: expected 3D image")
    a = img.affine
    if not np.isfinite(a).all() or abs(np.linalg.det(a[:3, :3])) < 1e-9:
        raise ValueError(f"{path}: invalid affine")
    if not (int(img.header["sform_code"]) or int(img.header["qform_code"])):
        raise ValueError(f"{path}: missing coded spatial transform")
    arr = img.get_fdata()
    if not np.isfinite(arr).all():
        raise ValueError(f"{path}: non-finite voxels")
    if label and not np.allclose(arr, np.rint(arr), atol=1e-6, rtol=0):
        raise ValueError(f"{path}: noninteger segmentation")
    return img, {"path": str(path), "sha256": sha256(path),
                 "shape": list(img.shape), "affine_RAS_mm": a.tolist(),
                 "axis_codes": list(nib.aff2axcodes(a)),
                 "voxel_size_mm": list(map(float, nib.affines.voxel_sizes(a)))}

def metrics(a, b, affine):
    """Same-grid binary masks; HD95 uses physical distances, no interpolation."""
    a, b = a.astype(bool), b.astype(bool)
    if not a.any() or not b.any():
        raise ValueError("Cannot benchmark an empty label")
    A = affine[:3, :3]
    spacing = np.linalg.norm(A, axis=0)
    normalized = A / spacing
    if not np.allclose(normalized.T @ normalized, np.eye(3), atol=1e-5):
        raise ValueError("HD95 needs an orthogonal grid")
    sa = a & ~binary_erosion(a)
    sb = b & ~binary_erosion(b)
    da = distance_transform_edt(~sa, sampling=spacing)[sb]
    db = distance_transform_edt(~sb, sampling=spacing)[sa]
    ca = nib.affines.apply_affine(affine, np.argwhere(a).mean(0))
    cb = nib.affines.apply_affine(affine, np.argwhere(b).mean(0))
    voxel_volume = abs(np.linalg.det(A))
    return {"dice": float(2 * np.count_nonzero(a & b) / (a.sum() + b.sum())),
            "hd95_mm": float(max(np.percentile(da, 95), np.percentile(db, 95))),
            "centroid_error_mm": float(np.linalg.norm(ca - cb)),
            "candidate_volume_mm3": float(a.sum() * voxel_volume),
            "reference_volume_mm3": float(b.sum() * voxel_volume)}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--moving", type=Path, required=True, help="Verified JHU-space brain-extracted intensity reference")
    p.add_argument("--fixed", type=Path, required=True, help="Verified ICBM2009b symmetric brain-extracted intensity reference")
    p.add_argument("--labels", type=Path, required=True, help="Exact pinned JHU label .nii.gz")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--provenance", type=Path, required=True, help="JSON with moving_space, fixed_space, moving_source, fixed_source, evidence, contrast")
    p.add_argument("--independent-labels", type=Path, help="Optional independent equivalent six-label mask in exact fixed grid")
    p.add_argument("--independent-provenance", type=Path, help="Required with independent labels; document source and equivalence of IDs 17–22")
    args = p.parse_args()
    provenance = json.loads(args.provenance.read_text())
    for key in ("moving_space", "fixed_space", "moving_source", "fixed_source", "evidence", "contrast"):
        if not isinstance(provenance.get(key), str) or not provenance[key].strip():
            p.error("Missing provenance: " + key)
    if provenance["fixed_space"] != "MNI152NLin2009bSym":
        p.error("Fixed template must be MNI152NLin2009bSym")
    if provenance["moving_space"] != "JHU-ICBM-DTI-81":
        p.error("Moving image must have documented JHU ICBM-DTI-81 space")
    raw = args.labels.read_bytes()
    blob = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
    if blob != PINNED_JHU_BLOB:
        p.error("Labels do not match the pinned JHU input")
    moving, mp = inspect(args.moving)
    fixed, fp = inspect(args.fixed)
    labels, lp = inspect(args.labels, label=True)
    # Deliberately conservative: require moving intensity reference to match
    # the label grid. Resampling a different grid needs a separately justified step.
    if moving.shape != labels.shape or not np.allclose(moving.affine, labels.affine, atol=1e-4, rtol=0):
        p.error("Moving intensity grid differs from label grid; verify source space and resample explicitly first")
    args.out.mkdir(parents=True, exist_ok=False)
    os.environ.setdefault("ITK_GLOBAL_DEFAULT_NUMBER_OF_THREADS", "1")
    import ants
    fixed_a = ants.image_read(str(args.fixed))
    moving_a = ants.image_read(str(args.moving))
    labels_a = ants.image_read(str(args.labels))
    # Affine baseline first. Compare with nonlinear registration separately
    # only after independent landmark evaluation; do not use labels to fit.
    reg = ants.registration(fixed=fixed_a, moving=moving_a,
                            type_of_transform="Affine", aff_metric="mattes",
                            random_seed=42, outprefix=str(args.out / "jhu_to_2009b_"))
    tx = reg["fwdtransforms"]
    affine_tx = ants.read_transform(tx[0])
    params = np.asarray(affine_tx.parameters)
    if params.size != 12 or np.linalg.det(params[:9].reshape(3, 3)) <= 0:
        raise RuntimeError("Unexpected or reflecting affine")
    warped = ants.apply_transforms(fixed=fixed_a, moving=labels_a,
                                    transformlist=tx, interpolator="genericLabel")
    out_label = args.out / "jhu_labels_provisional.nii.gz"
    ants.image_write(warped, str(out_label))
    ants.image_write(reg["warpedmovout"], str(args.out / "moving_reference_warped.nii.gz"))
    result, rp = inspect(out_label, label=True)
    if result.shape != fixed.shape or not np.allclose(result.affine, fixed.affine, atol=1e-4, rtol=0):
        raise RuntimeError("Warped segmentation not on fixed grid")
    data = np.rint(result.get_fdata()).astype(np.int32)
    source = np.rint(labels.get_fdata()).astype(np.int32)
    if not set(np.unique(data)).issubset(set(np.unique(source)) | {0}):
        raise RuntimeError("Unexpected interpolated labels")
    rows = []
    for lab in LABELS:
        mask = data == lab
        if not mask.any():
            raise RuntimeError(f"Missing transformed label {lab}")
        center = nib.affines.apply_affine(result.affine, np.argwhere(mask).mean(0))
        if np.sign(center[0]) != (1 if lab % 2 else -1):
            raise RuntimeError(f"Laterality check failed for label {lab}")
        rows.append({"label": lab, "voxels": int(mask.sum()), "centroid_RAS_mm": center.tolist()})
    report = {"status": "provisional_unvalidated", "provenance": provenance,
              "moving": mp, "fixed": fp, "source_labels": lp,
              "transforms": [{"path": x, "sha256": sha256(x)} for x in tx],
              "warped": rp, "labels": rows, "antspy_version": ants.__version__,
              "limitations": ["No held-out landmark evaluation yet",
                              "Not registered to the resized HRA display mesh",
                              "Never implies independent anatomical or clinical validation"]}
    if args.independent_labels:
        if not args.independent_provenance:
            p.error("Independent labels require documented provenance and label equivalence")
        ip = json.loads(args.independent_provenance.read_text())
        if not all(ip.get(k) for k in ("source", "space", "label_equivalence", "independence_evidence")):
            p.error("Missing independent comparison provenance")
        if ip["space"] != provenance["fixed_space"]:
            p.error("Independent reference has different documented space")
        ref, refp = inspect(args.independent_labels, label=True)
        if ref.shape != result.shape or not np.allclose(ref.affine, result.affine, atol=1e-4, rtol=0):
            p.error("Independent reference must be on exactly the same grid")
        if refp["sha256"] == rp["sha256"]:
            p.error("Cannot call identical data an independent reference")
        refdata = np.rint(ref.get_fdata()).astype(np.int32)
        report["independent_comparison"] = {"provenance": ip, "reference": refp,
            "per_label": [{"label": l, **metrics(data == l, refdata == l, result.affine)} for l in LABELS]}
    (args.out / "registration_report.json").write_text(json.dumps(report, indent=2))
    print("Provisional registration written. Do not publish an overlay before landmark and anatomical review.")

if __name__ == "__main__":
    main()
