import test from 'node:test';
import assert from 'node:assert/strict';
import {validateReservation,expectedPartSize,PART_SIZE,MAX_FILE,reserveUpload,storageUsage} from '../worker/src/library.mjs';
test('file size bounds',()=>{for(const size of [0,-1,MAX_FILE+1,1.5])assert.throws(()=>validateReservation({size,title:'Test',category:'science'}));assert.equal(validateReservation({size:MAX_FILE,title:'Test',category:'science'}).size,MAX_FILE)});
test('part bounds and final length',()=>{assert.equal(expectedPartSize(PART_SIZE+1,1),PART_SIZE);assert.equal(expectedPartSize(PART_SIZE+1,2),1);assert.throws(()=>expectedPartSize(PART_SIZE+1,3))});
test('non admin cannot reserve',async()=>assert.rejects(reserveUpload(null,{role:'member'},{}),/Forbidden/));
test('storage alerts include reservations',async()=>{const r=await storageUsage({prepare:()=>({first:async()=>({stored:1600000000,reserved:300000000})})});assert.equal(r.alert,95);assert.equal(r.remaining,100000000)});
