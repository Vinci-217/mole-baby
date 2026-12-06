import {describe,it,expect} from 'vitest';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {PLAY_TOOLS,playToolClip,playToolForm,playToolSource} from './original-play-tools';
import {uploadedMotion} from './uploaded-actions';
import {originalPlayTools} from './pet-original-actions';
import type {RamForm} from './original-actions';

const forms:RamForm[]=['junior','middle','senior','classic','super','water','wood','fire'];
describe('stage-matched original play timelines',()=>{
 it('uses exact ordinary stages and pet101 for every special form, including stale menu IDs',()=>{
  for(const form of forms){
   const target=playToolForm(form),level={junior:2,middle:3,senior:4,classic:101}[target as 'classic'];
   const rows=originalPlayTools(form);expect(rows).toHaveLength(11);
   for(const[source]of PLAY_TOOLS){
    const native=playToolClip(form,'uploaded-'+source)!;expect(native.level).toBe(level);
    const row=rows.find(row=>row.sourceId===source)!;
    expect(row.clip).toBe(native);
    if(row.item.reusable)expect(playToolClip(form,'use',row.sourceId)).toBe(native);
    expect(uploadedMotion(form,'use',row.sourceId)).toBe(uploadedMotion(form,'official-'+row.id));
    const stale=playToolClip('junior','uploaded-'+source)!;
    for(const action of ['uploaded-'+source,'official-'+stale.id,'ambient-'+stale.id]){
     expect(playToolClip(form,action)?.id).toBe(native.id);
     const frames=uploadedMotion(form,action);
     expect(frames?.form).toBe(source==='180097'?'junior':target);
    }
   }
  }
  expect(originalPlayTools('seed')).toEqual([]);expect(playToolClip('seed','play')).toBeUndefined();
  for(const action of ['idle','pet','drag','dizzy','walk-left','focus','spell','element-fire-1','eat-bear-biscuit'])expect(playToolSource(action)).toBeUndefined();
 });
 it('verifies original bytes and exported full timelines for all 44 stage/tool combinations',()=>{
  let exported=0,swfs=0;
  for(const form of ['junior','middle','senior','classic'] as const)for(const[source]of PLAY_TOOLS){
   const clip=playToolClip(form,'uploaded-'+source)!;
   const bytes=fs.readFileSync('public/assets/original/official/files/'+clip.path);
   expect(createHash('sha256').update(bytes).digest('hex')).toBe(clip.sha256);swfs++;
   const spec=uploadedMotion(form,'uploaded-'+source)!;
   const table=JSON.parse(fs.readFileSync('public/assets/original/uploaded-actions/'+spec.assetKey+'/clip.json','utf8'));
   expect(table.sourceSha256).toBe(clip.sha256);expect(table.frames).toBe(spec.frames);expect(table.frameMap).toHaveLength(spec.frames);
   expect(table.fps).toBe(24);expect(table.frames).toBeGreaterThan(50);exported++;
   if(source==='180097'){
    expect(table.frames).toBe(194);
    expect(table.bodySprite).toBe(28);
    expect(uploadedMotion(form,'original-use-180097',source)).toBe(spec);
   }
  }
  expect(swfs).toBe(44);expect(exported).toBe(44);
 });
});
