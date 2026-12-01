// Offline regression tests for the current Cerebral Atlas source.
// Fixture: user's browser-exported HRA brain-male v1.4 mesh inventory (283 names).
// Run from any directory with Node.js: node tests/atlas-regression.mjs
import {readFileSync} from 'node:fs';
const names="amygdalohippocampal_area|amygdaloid_complex|angular_gyrus|anterior_amygdaloid_area|anterior_commissure|anterior_cortical_nucleus|anterior_horn_of_lateral_ventricle|anterior_intermediate_orbital_gyrus|anterior_nuclear_complex_of_thalamus|anterior_olfactory_nucleus|anterior_parahippocampal_gyrus|atrium_of_lateral_ventricle|basal_forebrain|basilar_part_of_pons|basolateral_nucleus_basal_nucleus|basomedial_nucleus_accessory_basal_nucleus|bed_nucleus_of_stria_terminalis|body_of_caudate|body_of_hippocampus|body_of_lateral_ventricle|central_canal_of_medulla_oblongata|central_nuclear_group|centromedian_nucleus_of_thalamus|cerebellar_deep_nuclei|cerebellar_vermis|cerebral_aqueduct|cerebral_peduncle_crus_cerebri|cingulate_gyrus_caudal_posterior_part|cingulate_gyrus_rostral_anterior_part|claustrum|corpus_callosum|cuneus|dorsal_lateral_geniculate_nucleus|external_segment_of_globus_pallidus|fornix|fourth_ventricle|frontal_agranular_insular_cortex_area_Fl|frontal_operculum|frontal_pole|frontomarginal_gyrus|gyrus_ambiens|gyrus_rectus_straight_gyrus|habenular_nuclei|head_of_caudate|head_of_hippocampus|hypothalamus|inferior_cerebellar_peduncle|inferior_colliculus|inferior_frontal_gyrus_opercular_part|inferior_frontal_gyrus_triangular_part|inferior_horn_of_lateral_ventricle|inferior_occipital_gyrus|inferior_olive|inferior_temporal_gyrus|ingulo_parahippocampal_isthmus|internal_segment_of_globus_pallidus|lateral_dorsal_nucleus_of_thalamus|lateral_hemisphere_of_cerebellum|lateral_nucleus|lateral_occipitotemporal_fusiform_gyrus_occipital_part|lateral_olfactory_gyrus|lateral_orbital_gyrus|lateral_posterior_nucleus_of_thalamus|limen_insula|lingual_gyrus_medial_occipitotemporal_gyrus|long_insular_gyri|mammillary_region_of_HTH|mammillothalamic_tract|medial_geniculate_nuclei|medial_nucleus|medial_orbital_gyrus|mediodorsal_nucleus_of_thalamus|midbrain_tegmentum|middle_cerebellar_peduncle|middle_frontal_gyrus|middle_temporal_gyrus|midline_nuclear_complex|nucleus_accumbens|occipital_pole|occipitotemporal_fusiform_gyrus_temporal_part|olfactory_bulb|olfactory_tract|optic_radiation|optic_tract|paracentral_lobule_caudal_part|paracentral_lobule_rostral_part|paracingulate_gyrus|parafascicular_nucleus_of_thalamus|paravermis_of_cerebellum|parietal_operculum|perirhinal_gyrus_rostral_part_of_FuGt|pineal_body|piriform_region|planum_polare|planum_temporale|pontine_tegmentum|postcentral_gyrus|posterior_cortical_nucleus|posterior_horn_of_lateral_ventricle|posterior_intermediate_orbital_gyrus|posterior_parahippocampal_gyrus|posteroventral_putamen|precuneus|preoptic_region_of_HTH|pretectal_region|primary_motor_cortex|pulvinar_of_thalamus|putamen|pyramidal_part_of_medulla_oblongata|red_nucleus|reuniens_nucleus_medioventral_nucleus_of_thalamus|rostral_gyrus|septal_nuclei|short_insular_gyri|subcallosal_gyrus_parolfactory_gyrus|substantia_nigra|subthalamic_nucleus|superior_cerebellar_peduncle_brachium_conjunctivum|superior_colliculus|superior_frontal_gyrus|superior_occipital_gyrus|superior_temporal_gyrus|supramarginal_gyrus|supraoptic_region_of_HTH|supraparietal_lobule|tail_of_caudate|tail_of_hippocampus|tegmentum_of_medulla_oblongata|temporal_agranular_insular_cortex_area_Tl|temporal_pole|thalamus|third_ventricle|transverse_temporal_gyrus_Heschls_gyrus|tuberal_region_of_HTH|ventral_anterior_nucleus_of_thalamus|ventral_lateral_nucleus_of_thalamus|ventral_posterior_lateral_nucleus|ventral_posterior_medial_nucleus|white_matter_of_forebrain|white_matter_of_hindbrain|zona_incerta";

function runChecks(html,white,names){
 const checks=[];
 function check(name,ok){checks.push({name,passed:!!ok});if(!ok)throw Error('FAIL: '+name);}
 const mods=[...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 const AF=Object.getPrototypeOf(async function(){}).constructor;
 check('Two inline atlas modules',mods.length===2);
 for(const source of mods)new AF(source);
 new AF(white.replace(/export (const|async function)/g,'$1'));
 check('JavaScript parses',true);
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 check('Unique DOM ids',ids.length===new Set(ids).size);
 const m=mods[1],curated=JSON.parse(m.match(/const curated=(\[\[.*?\]\]);/s)[1]);
 check('19 distinct educational profiles',curated.length===19&&new Set(curated.map(r=>r[0])).size===19);
 const part=(a,b)=>{const start=m.indexOf(a),end=m.indexOf(b,start);if(start<0||end<start)throw Error('Source section missing: '+a);return m.slice(start,end);};
 const meshNames=names.split('|').flatMap(n=>['Allen_'+n+'_L','Allen_'+n+'_R']).concat('VH_M_optic_chiasm');
 check('283 exact audited mesh names',meshNames.length===283&&new Set(meshNames).size===283);
 const groups=new Map(meshNames.map(k=>[k,[]])),matches=new Map(),lobeIds=new Set(['frontal','parietal','temporal','occipital']);
 const api=new Function('curated','groups','matches','lobeIds',part('const aliases=','function audit()')+'\n'+part('const pathways=[','function clearSelection')+'\n'+part('function shuffled','function resetQuiz')+'\nbuildMatches();return {pathways,pathwayKeys,quizPool,makeQuestions};')(curated,groups,matches,lobeIds);
 check('18/19 Allen name-mapped profiles',curated.filter(r=>matches.get(r[0]).length).length===18);
 for(const [id,n] of Object.entries({motor:2,cingulate:4,medulla:4,caudate:6,pons:4,cerebellum:8,capsule:0}))check(id+' exact count '+n,matches.get(id).length===n);
 check('Medulla excludes central canal',matches.get('medulla').every(k=>!k.includes('central_canal')));
 check('Cingulate excludes adjacent paracingulate',matches.get('cingulate').every(k=>!k.includes('paracingulate')));
 check('Eight pathway groups, twenty actual mesh names',api.pathways.length===8&&api.pathways.reduce((n,p)=>n+api.pathwayKeys(p).length,0)===20);
 let seed=1;const rng=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 const pool=api.quizPool();let valid=0;
 for(let i=0;i<200;i++){const q=api.makeQuestions(pool,rng);if(q.length===8&&new Set(q.map(x=>x.target[0])).size===8&&q.every(x=>x.options.length===4&&new Set(x.options.map(o=>o[0])).size===4&&x.options.includes(x.target)))valid++;}
 check('200 seeded quiz-generation trials',valid===200);
 check('Partial motor region and independent capsule excluded from quiz',!pool.some(r=>['motor','capsule'].includes(r[0])));
 check('JHU checksum pinned',white.includes('d9a2e523815c018b4af43216092eb05d1a6ea9df'));
 check('JHU separate-space warning retained',html.includes('No Allen–JHU spatial registration is asserted'));
 check('AR direct entry and lazy studio preserved',html.includes("location.hash!=='#ar'")&&html.includes("location.hash==='#ar'"));
 check('Runtime validation and recovery controls present',['studio-checks','studio-report','studio-retry','studio-fallback'].every(id=>ids.includes(id)));
 return {passed:checks.length,checks,quizTrials:valid,mappingCounts:Object.fromEntries(curated.map(r=>[r[1],matches.get(r[0]).length])),limitations:'Static and logic regression tests only; no browser, rendering, mobile AR or spatial registration validation.'};
}

const html=readFileSync(new URL('../atlas.html',import.meta.url),'utf8');
const white=readFileSync(new URL('../atlas-white-matter.js',import.meta.url),'utf8');
console.log(JSON.stringify(runChecks(html,white,names),null,2));
