// Quantitative source-fidelity benchmark for the six JHU label surfaces.
// Node.js 22+, no dependencies. Pass a locally downloaded pinned .nii.gz
// as argv[2], or fetch the original source directly. No data redistribution.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {webcrypto} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
// Load the exact browser implementation without altering its source or adding dependencies.
const source = readFileSync(new URL('../atlas-white-matter.js', import.meta.url), 'utf8');
const {loadCapsule,sourceURL}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const data=process.argv[2]?await readFile(process.argv[2]):Buffer.from(await (async()=>{const r=await fetch(sourceURL,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error('Source HTTP '+r.status);return r.arrayBuffer();})());
const nifti=gunzipSync(data), dims=[42,44,46].map(x=>nifti.readInt16LE(x));
assert.deepEqual(dims,[182,218,182]);
assert.equal(nifti.readInt16LE(70),2);
assert.equal(nifti.readInt16LE(254),4);
const affine=Array.from({length:3},(_,i)=>Array.from({length:4},(_,j)=>nifti.readFloatLE(280+16*i+4*j)));
assert.deepEqual(affine,[[-1,0,0,90],[0,1,0,-126],[0,0,1,-72]]);
const [nx,ny,nz]=dims,offset=nifti.readFloatLE(108);
const reference=new Map(Array.from({length:6},(_,i)=>[i+17,{voxels:0,sum:[0,0,0]}]));
// Independent direct label tally; the source grid is 1 mm isotropic.
for(let i=0;i<nx*ny*nz;i++){
 const s=reference.get(nifti[offset+i]);if(!s)continue;
 const x=i%nx,y=Math.floor(i/nx)%ny,z=Math.floor(i/(nx*ny));
 s.voxels++;s.sum[0]+=90-x;s.sum[1]+=y-126;s.sum[2]+=z-72;
}
// Small geometry adapter executes the real browser reconstruction, not a rewritten algorithm.
const THREE={Group:class{constructor(){this.children=[];}add(m){this.children.push(m);}},
 BufferGeometry:class{setAttribute(k,v){this[k]=v;}computeVertexNormals(){}},
 Float32BufferAttribute:class{constructor(data,itemSize){this.array=new Float32Array(data);this.itemSize=itemSize;}},
 MeshStandardMaterial:class{constructor(p){Object.assign(this,p);}},
 Mesh:class{constructor(geometry,material){Object.assign(this,{geometry,material});}},DoubleSide:2};
const result=await loadCapsule(THREE,{file:{arrayBuffer:async()=>data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)}});
assert.equal(result.records.length,6);
assert.equal(result.group.children.length,6);
const expected=[3138,3018,3754,3752,2515,2469];
const expectedTriangles=[4644,4636,4832,4824,4060,4000];
const report=result.records.map((r,i)=>{
 const ref=reference.get(r.id),p=result.group.children[i].geometry.position.array;
 assert.equal(r.id,17+i);
 assert.equal(ref.voxels,expected[i]);
 assert.equal(r.voxels,ref.voxels);
 assert.equal(r.side,i%2?'Left':'Right');
 assert.deepEqual(r.centerRAS,ref.sum.map(x=>+(x/ref.voxels).toFixed(2)));
 assert.equal(p.length/9,expectedTriangles[i]);
 assert(p.every(Number.isFinite));
 // Signed volume of a closed oriented triangle surface, using divergence theorem.
 let vol6=0,area=0;
 for(let j=0;j<p.length;j+=9){
  const [ax,ay,az,bx,by,bz,cx,cy,cz]=p.subarray(j,j+9);
  vol6+=ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);
  const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
  area+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;
 }
 const volume=vol6/6;
 assert(Math.abs(volume-ref.voxels)<1e-6,'Oriented surface volume mismatch for label '+r.id);
 return {...r,triangles:p.length/9,sourceVolumeMM3:ref.voxels,surfaceVolumeMM3:volume,volumeErrorMM3:volume-ref.voxels,surfaceAreaMM2:area};
});
console.log(JSON.stringify({passed:6,source:sourceURL,dimensions:dims,affine,labels:report,limitations:'Source-fidelity check only; not independent anatomical validation, Dice overlap, registration, or WebGL rendering.'},null,2));
