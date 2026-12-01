import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.mjs';
import {cookie,randomToken,hash} from '../worker/src/auth.mjs';
test('disabled by default',async()=>assert.equal((await worker.fetch(new Request('https://example.org/'),{})).status,503));
test('cross origin denied',async()=>assert.equal((await worker.fetch(new Request('https://example.org/api/login',{method:'POST',headers:{Origin:'https://evil.org'}}),{ENABLE_SITE:'true'})).status,403));
test('private media denied without storage read',async()=>{const env={ENABLE_SITE:'true',DB:{prepare:()=>({bind:()=>({first:async()=>({id:'a',visibility:'private',status:'published'})})})},MEDIA:{get(){throw Error('must not read')}}};for(const method of ['GET','HEAD'])assert.equal((await worker.fetch(new Request('https://example.org/media/a',{method}),env)).status,404)});
test('session cookie and token',async()=>{const t=randomToken();assert.match(t,/^[a-f0-9]{64}$/);assert.match(await hash(t),/^[a-f0-9]{64}$/);assert.match(cookie(t,86400),/Secure; HttpOnly; SameSite=Strict/)});
