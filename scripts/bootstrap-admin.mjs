import {randomBytes,createHash,randomUUID} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const email=process.argv[2];
if(!email||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw Error('Valid email required');
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const id=randomUUID(),token=randomBytes(32).toString('hex'),hash=createHash('sha256').update(token).digest('hex');
const sql="INSERT INTO users(id,email,role,active) SELECT "+quote(id)+","+quote(email)+",'admin',1 WHERE NOT EXISTS(SELECT 1 FROM users WHERE role='admin');\nINSERT INTO invitations(token_hash,user_id,expires_at) SELECT "+quote(hash)+",id,"+(Date.now()+900000)+" FROM users WHERE id="+quote(id)+";\n";
writeFileSync('bootstrap.private.sql',sql,{mode:0o600,flag:'wx'});
console.log('Code à usage unique (15 min): '+token);
