import test from 'node:test';
import assert from 'node:assert/strict';
import {publicState,mediaReferences} from '../src/editorial-state.mjs';
const state={"title":"Test","tagline":"","homeId":"a","pages":[{"id":"a","status":"published","blocks":[{"type":"text","text":"public"},{"type":"text","hideOnSite":true,"text":"hidden"}]},{"id":"b","status":"private","blocks":[{"type":"document","mediaId":"secret"}]},{"id":"c","status":"draft","blocks":[{"type":"text","text":"draft"}]}]};
test('anonymous visitors cannot read private blocks',()=>assert.deepEqual(publicState(state).pages[1].blocks,[]));
test('members can read private blocks',()=>assert.equal(publicState(state,{role:'member',active:1}).pages[1].blocks[0].mediaId,'secret'));
test('draft pages and hidden blocks are excluded',()=>{assert.equal(publicState(state).pages.length,2);assert.equal(publicState(state).pages[0].blocks.length,1)});
test('private media references do not grant public access',()=>assert.equal(mediaReferences(state,'secret',true).length,0));
