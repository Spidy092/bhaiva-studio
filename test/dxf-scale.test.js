import test from 'node:test';
import assert from 'node:assert/strict';
import {dimensionScale, feetInches} from '../src/dxf-scale.js';
const fixture=()=>({
 entities:[[696,0,"58'-0\""],[0,564,"47'-0\""],[82.5,0,String.raw`6'-10\S1/2;"`],[0,150,"12'-6\""]].map(([x,y,text],i)=>({
  type:'DIMENSION',dimensionType:32,actualMeasurement:x+y,angle:x===0?90:0,block:'D'+i,
  linearOrAngularPoint1:{x:i,y:i},linearOrAngularPoint2:{x:i+x,y:i+y}, sampleLabel:text
 })),
 get blocks(){return Object.fromEntries(this.entities.map(e=>[e.block,{entities:[{type:'MTEXT',text:e.sampleLabel}]}]));}
});
test('feet and inches, including DXF stacked fractions, require explicit architectural units',()=>{
 assert.equal(feetInches(String.raw`\A1;6'-10\S1/2;"`),82.5);
 for(const bad of ['696','12 mm','3\'-14"','5\'-1/0"','<>','1\'-3" typ'])assert.equal(feetInches(bad),null);
});
test('conflicting header is surfaced only when multiple distinct dimensions and axes agree',()=>{
 const d=fixture();
 assert.equal(dimensionScale(d,.001).metresPerUnit,.0254);
 assert.equal(dimensionScale(d,.001).count,4);
 assert.equal(dimensionScale(d,.0254),null);
 const c=fixture(); c.entities[0].sampleLabel="57'-0\"";
 assert.equal(dimensionScale(c,.001),null);
 const duplicates=fixture(); duplicates.entities=Array(10).fill(duplicates.entities[0]);
 assert.equal(dimensionScale(duplicates,.001),null);
});
