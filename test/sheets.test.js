import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alignSheets,evaluateAlignment,sheetReviewValid,sheetSynthetic,warp} from '../src/sheets.js';
import {demo,requireModel,toSnapshot} from '../src/model.js';
const close=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<1e-7;

test('sheet overlay corrects verified origin, scale and rotation',()=>{
 const a=[{x:1,y:1},{x:7,y:1},{x:1,y:5}],map=p=>({x:4-p.y*2,y:3+p.x*2}),b=a.map(map);
 const t=alignSheets(a,b);assert.ok(t);assert.ok(Math.abs(t.scale-.5)<1e-8);
 for(let i=0;i<3;i++)assert.ok(close(warp(b[i],t),a[i]));
});
test('two anchors do not imply verified alignment; independent residual uses explicit scale',()=>{
 const j=sheetSynthetic();assert.equal(evaluateAlignment(j).errorMm,0);assert.equal(evaluateAlignment(j).passed,true);
 j.revised.anchors[2].x+=.007;
 assert.equal(evaluateAlignment(j).errorMm,10);assert.equal(evaluateAlignment(j).passed,false);
 j.revised.anchors.pop();assert.match(evaluateAlignment(j).state,/not checked/);
 j.revised.anchors[2]={x:5,y:2};assert.match(evaluateAlignment(j).state,/away from/);
 j.revised.anchors[1]={...j.revised.anchors[0]};assert.equal(evaluateAlignment(j).transform,null);
});
test('claiming whole-sheet approval is not supported and remote image URLs are blocked',()=>{
 const m=demo();m.sheetReview=sheetSynthetic();assert.equal(sheetReviewValid(m.sheetReview),true);
 assert.equal(toSnapshot(m).sheetReview,undefined);
 m.sheetReview.prior.source.image='https://example.com/private.pdf';
 assert.throws(()=>requireModel(m),/Invalid sheet review/);
});
