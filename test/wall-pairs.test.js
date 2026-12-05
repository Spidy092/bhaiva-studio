import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wallFacePairs} from '../src/wall-pairs.js';
const line=(x,y,a,b,layer='WALL_FACE')=>({a:{x,y},b:{x:a,y:b},layer});
const rules={minWidth:.09,maxWidth:.28,endTolerance:.015,angleTolerance:.5};
test('unique parallel CAD faces create a centerline and infer measured thickness, with reversed endpoints',()=>{
 const r=wallFacePairs([line(0,0,5,0),line(5,.21,0,.21),line(2,4,7,4,'ANNOTATION')],rules);
 assert.equal(r.accepted.length,1);assert.deepEqual(r.accepted[0].a,{x:0,y:.105});assert.equal(r.accepted[0].thickness,.21);assert.equal(r.unmatched,1);
});
test('ambiguous, different-layer, and nonaligned wall faces are never guessed',()=>{
 const t=wallFacePairs([line(0,0,5,0),line(0,.12,5,.12),line(0,.24,5,.24)],rules);
 assert.equal(t.accepted.length,0);assert.equal(t.ambiguous,3);
 assert.equal(wallFacePairs([line(0,0,5,0),line(0,.20,5,.20,'OTHER'),line(.3,.22,4.6,.22)],rules).accepted.length,0);
});
