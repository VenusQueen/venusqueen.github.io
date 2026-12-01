// Cerebral Atlas: independent white-matter reference reconstruction.
// Data are fetched from their published source, not redistributed by this site.
// Voxel-face extraction preserves the source segmentation without smoothing.
const BASE='https://raw.githubusercontent.com/MASILab/PreQual/a93db7136e83f98b788cbc04b79ded0f504de98f/src/SUPPLEMENTAL/';
export const sourceURL=BASE+'JHU-ICBM-labels-1mm.nii.gz';
export const labelURL=BASE+'JHU_label.txt';
export const parts=['Anterior limb','Posterior limb','Retrolenticular part'];
export const palette=[0xe4ae5c,0x69b9b1,0xa49bd4];
export async function loadCapsule(THREE,{signal,file}={}){
  const packed=file?await file.arrayBuffer():await fetch(sourceURL,{signal}).then(r=>{if(!r.ok)throw Error('MRI source HTTP '+r.status);return r.arrayBuffer();});
  // Check the pinned Git blob identity, including when the same source is provided locally.
  const prefix=new TextEncoder().encode('blob '+packed.byteLength+'\0'), gitBytes=new Uint8Array(prefix.length+packed.byteLength);
  gitBytes.set(prefix);gitBytes.set(new Uint8Array(packed),prefix.length);
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',gitBytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!=='d9a2e523815c018b4af43216092eb05d1a6ea9df')throw Error('The input is not the pinned JHU volume. Download the linked source file.');
  const labelsText=Array.from({length:22},(_,i)=>['Anterior_limb_of_internal_capsule_R','Anterior_limb_of_internal_capsule_L','Posterior_limb_of_internal_capsule_R','Posterior_limb_of_internal_capsule_L','Retrolenticular_part_of_internal_capsule_R','Retrolenticular_part_of_internal_capsule_L'][i-16]||'Other').join('\n');
  const bytes=new Uint8Array(packed);
  let buffer=packed;
  if(bytes[0]===31&&bytes[1]===139){
    if(typeof DecompressionStream==='undefined')throw Error('This browser does not support gzip decompression.');
    buffer=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const dv=new DataView(buffer);
  if(buffer.byteLength<352)throw Error('Truncated NIfTI header.');
  const le=dv.getInt32(0,true)===348;
  if(dv.getInt32(0,le)!==348||String.fromCharCode(...new Uint8Array(buffer,344,3))!=='n+1')throw Error('Expected a single-file NIfTI-1 volume.');
  const dim=[42,44,46].map(o=>dv.getInt16(o,le));
  if(dv.getInt16(40,le)!==3||dim.some(x=>x<1||x>512))throw Error('Expected a three-dimensional label map.');
  const [nx,ny,nz]=dim, count=nx*ny*nz, dtype=dv.getInt16(70,le), offset=Math.round(dv.getFloat32(108,le));
  const types={2:[1,'getUint8'],4:[2,'getInt16'],8:[4,'getInt32'],16:[4,'getFloat32'],64:[8,'getFloat64'],256:[1,'getInt8'],512:[2,'getUint16'],768:[4,'getUint32']};
  const t=types[dtype];if(!t||offset<352||offset+count*t[0]>buffer.byteLength)throw Error('Invalid volume dimensions or datatype.');
  const slope=dv.getFloat32(112,le)||1, intercept=dv.getFloat32(116,le)||0;
  const value=i=>dv[t[1]](offset+i*t[0],le)*slope+intercept;
  const labels=labelsText.trim().split(/\r?\n/);
  const entries=labels.map((x,i)=>({id:i+1,label:x.replace(/_/g,' '),part:Math.floor((i+1-17)/2)})).filter(x=>/internal capsule/i.test(x.label));
  if(entries.length!==6||entries.some((e,i)=>e.id!==17+i))throw Error('Unexpected source label dictionary.');
  if(dv.getInt16(254,le)<=0)throw Error('No valid sform affine: anatomical coordinates cannot be established.');
  const a=Array.from({length:3},(_,i)=>Array.from({length:4},(_,j)=>dv.getFloat32(280+16*i+4*j,le)));
  const det=a[0][0]*(a[1][1]*a[2][2]-a[1][2]*a[2][1])-a[0][1]*(a[1][0]*a[2][2]-a[1][2]*a[2][0])+a[0][2]*(a[1][0]*a[2][1]-a[1][1]*a[2][0]);
  if(!Number.isFinite(det)||Math.abs(det)<1e-9||a.flat().some(x=>!Number.isFinite(x)))throw Error('Invalid sform affine.');
  const world=(x,y,z)=>a.map(row=>row[0]*x+row[1]*y+row[2]*z+row[3]);
  const target=new Map(entries.map(e=>[e.id,{...e,positions:[],voxels:0,sum:[0,0,0]}]));
  const faces=[
    [[-1,0,0],[[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]]],
    [[1,0,0],[[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5],[.5,-.5,.5]]],
    [[0,-1,0],[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]]],
    [[0,1,0],[[-.5,.5,-.5],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5]]],
    [[0,0,-1],[[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5],[.5,-.5,-.5]]],
    [[0,0,1],[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]]
  ];
  // World axes are RAS mm. Three.js axes: R, S, -A (right-handed).
  const vertex=(x,y,z)=>{const [r,ant,s]=world(x,y,z);return [r,s,-ant];};
  const index=(x,y,z)=>x+nx*(y+ny*z);
  const sample=(x,y,z)=>x<0||x>=nx||y<0||y>=ny||z<0||z>=nz?0:value(index(x,y,z));
  const order=det>0?[0,1,2,0,2,3]:[0,2,1,0,3,2];
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const id=sample(x,y,z),e=target.get(id);if(!e)continue;
    e.voxels++;const p=world(x,y,z);for(let i=0;i<3;i++)e.sum[i]+=p[i];
    for(const [dir,corners] of faces){if(sample(x+dir[0],y+dir[1],z+dir[2])===id)continue;
      for(const i of order){const c=corners[i];e.positions.push(...vertex(x+c[0],y+c[1],z+c[2]));}
    }
  }
  const group=new THREE.Group();group.name='Independent JHU internal capsule reference';
  const records=[];
  for(const e of target.values()){
    if(!e.voxels||!e.positions.length)throw Error('Missing expected MRI label '+e.id);
    const center=e.sum.map(v=>v/e.voxels);
    // Do not silently trust old left/right label dictionaries; check the affine.
    const expected=e.label.endsWith(' R')?1:-1;
    const side=Math.sign(center[0])===expected?(expected===1?'Right':'Left'):'Side unverified';
    const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(e.positions,3));geom.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({color:palette[e.part],roughness:.72,metalness:0,side:THREE.DoubleSide});
    const mesh=new THREE.Mesh(geom,mat);mesh.name=parts[e.part]+' · '+side;mesh.userData={capsulePart:e.part,side,label:e.id,voxels:e.voxels};
    group.add(mesh);records.push({id:e.id,part:parts[e.part],side,voxels:e.voxels,centerRAS:center.map(v=>+v.toFixed(2))});
  }
  // Require bilateral centroids for each partition; do not overlay on the Allen atlas.
  for(let i=0;i<3;i++){const pair=records.slice(i*2,i*2+2);if(pair[0].centerRAS[0]*pair[1].centerRAS[0]>=0)throw Error('Bilateral coordinate check failed.');}
  return {group,records,source:sourceURL,dimensions:dim};
}
