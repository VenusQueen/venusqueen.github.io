"""Affine registration QC in physical millimeters; synthetic tests are not anatomical validation."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_erosion, distance_transform_edt


def metrics(a, b, affine):
    a, b = np.asarray(a, bool), np.asarray(b, bool)
    affine = np.asarray(affine, float)
    if a.ndim != 3 or a.shape != b.shape or not a.any() or not b.any():
        raise ValueError('Expected nonempty 3D masks on one grid')
    if affine.shape != (4, 4) or not np.isfinite(affine).all():
        raise ValueError('Invalid affine')
    A = affine[:3, :3]
    spacing = np.linalg.norm(A, axis=0)
    if np.any(spacing == 0) or not np.allclose((A / spacing).T @ (A / spacing), np.eye(3), atol=1e-5):
        raise ValueError('HD95 needs an orthogonal, nondegenerate grid')
    sa, sb = a & ~binary_erosion(a), b & ~binary_erosion(b)
    da = distance_transform_edt(~sa, sampling=spacing)[sb]
    db = distance_transform_edt(~sb, sampling=spacing)[sa]
    dv = abs(np.linalg.det(A))
    return {'dice': float(2 * np.count_nonzero(a & b) / (a.sum() + b.sum())),
            'hd95_mm': float(max(np.percentile(da, 95), np.percentile(db, 95))),
            'centroid_error_mm': float(np.linalg.norm(A @ (np.argwhere(a).mean(0) - np.argwhere(b).mean(0)))),
            'candidate_volume_mm3': float(a.sum() * dv), 'reference_volume_mm3': float(b.sum() * dv)}


def moving_to_fixed_ras(parameters, center):
    """ITK affine pull map in LPS: y=A(x-c)+c+t. Invert for moving points."""
    p, c = np.asarray(parameters, float), np.asarray(center, float)
    if p.shape != (12,) or c.shape != (3,) or not np.isfinite(np.r_[p, c]).all():
        raise ValueError('Expected finite 3D ITK affine parameters and center')
    A, t = p[:9].reshape(3, 3), p[9:]
    if np.linalg.det(A) <= 0 or np.linalg.cond(A) > 1e8:
        raise ValueError('Reflecting or degenerate transform')
    pull = np.eye(4)
    pull[:3, :3], pull[:3, 3] = A, c + t - A @ c
    flip = np.diag([-1., -1., 1., 1.])
    return flip @ np.linalg.inv(pull) @ flip


def landmark_report(matrix, pairs):
    ids = [p['id'] for p in pairs]
    if len(ids) < 4 or len(set(ids)) != len(ids):
        raise ValueError('Need at least four uniquely identified landmarks')
    m = np.asarray([p['moving_ras_mm'] for p in pairs], float)
    f = np.asarray([p['fixed_ras_mm'] for p in pairs], float)
    if m.shape != (len(ids), 3) or f.shape != m.shape or not np.isfinite(np.r_[m, f]).all():
        raise ValueError('Expected finite RAS millimeter triples')
    if min(np.linalg.matrix_rank(m - m.mean(0)), np.linalg.matrix_rank(f - f.mean(0))) < 3:
        raise ValueError('Landmarks must span three dimensions')
    pred = m @ matrix[:3, :3].T + matrix[:3, 3]
    pre, post = np.linalg.norm(m - f, axis=1), np.linalg.norm(pred - f, axis=1)
    def stats(x):
        return {'mean_mm': float(x.mean()), 'median_mm': float(np.median(x)),
                'rmse_mm': float(np.sqrt(np.mean(x*x))), 'max_mm': float(x.max())}
    return {'n': len(ids), 'identity_baseline': stats(pre), 'registered': stats(post),
            'landmarks': [{'id': i, 'before_mm': float(a), 'after_mm': float(b),
                           'predicted_fixed_ras_mm': q.tolist()} for i, a, b, q in zip(ids, pre, post, pred)]}


def self_test():
    import unittest
    class QC(unittest.TestCase):
        def setUp(self):
            self.a = np.zeros((12,12,12), bool); self.a[3:6,3:6,3:6] = True
            self.aff = np.diag([2., 3., 4., 1.])
        def test_identical(self):
            r = metrics(self.a, self.a, self.aff)
            self.assertEqual(r['dice'], 1); self.assertEqual(r['hd95_mm'], 0)
            self.assertAlmostEqual(r['candidate_volume_mm3'], 648)
        def test_shift(self):
            r = metrics(self.a, np.roll(self.a, 1, axis=0), self.aff)
            self.assertAlmostEqual(r['dice'], 2/3); self.assertAlmostEqual(r['hd95_mm'], 2)
            self.assertAlmostEqual(r['centroid_error_mm'], 2)
        def test_disjoint(self):
            self.assertEqual(metrics(self.a, np.roll(self.a, 5, axis=0), self.aff)['dice'], 0)
        def test_empty(self):
            with self.assertRaises(ValueError): metrics(self.a, self.a & False, self.aff)
        def test_shear(self):
            self.aff[0,1] = 1
            with self.assertRaises(ValueError): metrics(self.a, self.a, self.aff)
        def test_translation(self):
            p = np.r_[np.eye(3).ravel(), [2,3,4]]
            np.testing.assert_allclose(moving_to_fixed_ras(p,[0,0,0])[:3,3], [2,3,-4])
        def test_center_rotation(self):
            A = np.array([[0,-1,0],[1,0,0],[0,0,1]])
            c, t, x = np.array([5,7,9]), np.array([2,3,4]), np.array([11,13,17])
            y = A @ (x-c)+c+t
            flip = np.array([-1,-1,1])
            matrix = moving_to_fixed_ras(np.r_[A.ravel(),t],c)
            np.testing.assert_allclose(matrix @ np.r_[y*flip,1], np.r_[x*flip,1])
        def test_reflection(self):
            with self.assertRaises(ValueError): moving_to_fixed_ras(np.r_[np.diag([-1,1,1]).ravel(),[0,0,0]],[0,0,0])
        def test_landmarks(self):
            m = np.array([[0,0,0],[1,0,0],[0,1,0],[0,0,1]])
            shift = np.array([2,3,-4]); matrix = np.eye(4); matrix[:3,3] = shift
            pairs = [{'id': str(i), 'moving_ras_mm': x, 'fixed_ras_mm': x+shift} for i,x in enumerate(m)]
            r = landmark_report(matrix,pairs)
            self.assertAlmostEqual(r['identity_baseline']['rmse_mm'], np.sqrt(29))
            self.assertEqual(r['registered']['rmse_mm'], 0)
        def test_coplanar(self):
            pairs = [{'id': str(i), 'moving_ras_mm':[i,i,0], 'fixed_ras_mm':[i,i,0]} for i in range(4)]
            with self.assertRaises(ValueError): landmark_report(np.eye(4),pairs)
    return unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(QC)).wasSuccessful()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--self-test', action='store_true')
    p.add_argument('--report', type=Path)
    p.add_argument('--landmarks', type=Path)
    p.add_argument('--out', type=Path)
    a = p.parse_args()
    if a.self_test:
        raise SystemExit(0 if self_test() else 1)
    if not all((a.report, a.landmarks, a.out)):
        p.error('Supply --report, --landmarks and --out, or --self-test')
    report = json.loads(a.report.read_text()); points = json.loads(a.landmarks.read_text())
    if report.get('status') != 'provisional_unvalidated' or len(report.get('transforms', [])) != 1:
        p.error('Expected a provisional single-affine registration report')
    for key in ('moving', 'fixed'):
        if points.get(key+'_sha256') != report[key]['sha256']:
            p.error('Landmark source hash mismatch: '+key)
    if points.get('coordinate_system') != 'RAS+ mm' or not points.get('reviewer') or not points.get('selection_protocol'):
        p.error('Document RAS+ mm coordinates, reviewer and withheld selection protocol')
    tx = report['transforms'][0]; path = Path(tx['path'])
    if hashlib.sha256(path.read_bytes()).hexdigest() != tx['sha256']:
        p.error('Transform checksum mismatch')
    import ants
    transform = ants.read_transform(str(path))
    matrix = moving_to_fixed_ras(transform.parameters, transform.fixed_parameters)
    result = {'status':'provisional_landmark_measurement_not_anatomical_validation',
              'moving_to_fixed_ras_matrix':matrix.tolist(), 'registration_report_sha256':hashlib.sha256(a.report.read_bytes()).hexdigest(),
              'landmarks_sha256':hashlib.sha256(a.landmarks.read_bytes()).hexdigest(),
              'landmark_qc':landmark_report(matrix,points['pairs'])}
    with a.out.open('x') as f: json.dump(result,f,indent=2)


if __name__ == '__main__':
    main()
