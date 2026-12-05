import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestPdfWalls,suggestDoorSpan} from '../src/pdf-draft.js';
const g=(y)=>({a:{x:1,y},b:{x:3,y}});
test('PDF wall proposals use only mutually unique, closely parallel faces',()=>{
 const r=suggestPdfWalls([g(1),g(1.05),{a:{x:4,y:2},b:{x:5,y:2.5}}],10);
 assert.equal(r.length,1);
 assert.deepEqual(r[0].source,[0,1]);assert.ok(Math.abs(r[0].a.y-1.025)<1e-9);
 assert.equal(suggestPdfWalls([g(1),g(1.035),g(1.07)],10).length,0);
 assert.equal(suggestPdfWalls(Array(601).fill(g(1)),10).length,0);
});
test('marked PDF doorway returns width only on one matching host wall',()=>{
 const w={...g(1),id:'w',thickness:.18};
 const a={x:1.2,y:1.04},b={x:2.1,y:1.03};
 assert.ok(Math.abs(suggestDoorSpan(a,b,[w]).width-.9)<1e-9);
 assert.equal(suggestDoorSpan(a,b,[w,{...w,id:'w2'}]),null);
 assert.equal(suggestDoorSpan(a,{x:3.3,y:1},[w]),null);
 assert.equal(suggestDoorSpan(a,{x:2.1,y:1.4},[w]),null);
});
