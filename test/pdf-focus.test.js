import test from 'node:test';
import assert from 'node:assert/strict';
import {selectionRect,clipToSelection,focusedGuides,normalizeRegion,denormalizeRegion} from '../src/pdf-focus.js';
const page={x:0,y:0,width:10,height:8};
test('PDF focus clamps selection to the page and accepts either corner order',()=>{
 const a={x:4,y:3},b={x:-1,y:0};
 assert.deepEqual(selectionRect(a,b,page),{x:0,y:0,width:4,height:3});
 assert.deepEqual(selectionRect(b,a,page),selectionRect(a,b,page));
 assert.equal(selectionRect(a,a,page),null);
});
test('focus clips crossing guides, preserves source indexes and never mutates original guides',()=>{
 const region={x:2,y:2,width:4,height:4};
 const guides=[{a:{x:0,y:3},b:{x:8,y:3},layer:'line'},{a:{x:0,y:1},b:{x:1,y:1}}];
 const copy=structuredClone(guides);
 assert.deepEqual(clipToSelection(guides[0].a,guides[0].b,region),{a:{x:2,y:3},b:{x:6,y:3}});
 assert.deepEqual(focusedGuides(guides,region),[{a:{x:2,y:3},b:{x:6,y:3},layer:'line',sourceIndex:0}]);
 assert.deepEqual(focusedGuides(guides,null),copy);
 assert.deepEqual(guides,copy);
});
test('focused area follows the same physical drawing when scale changes',()=>{
 const r={x:2.5,y:2,width:5,height:4};
 assert.deepEqual(denormalizeRegion(normalizeRegion(r,page),{x:0,y:0,width:20,height:16}),{x:5,y:4,width:10,height:8});
});
