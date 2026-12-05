import {test} from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import argon2 from 'argon2';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
test('PostgreSQL constraints and Argon2id', {skip:!process.env.TEST_DATABASE_URL},async()=>{
 const pool=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});const c=await pool.connect();
 try{await c.query('BEGIN');const schema='test_'+randomUUID().replaceAll('-','');await c.query('CREATE SCHEMA '+schema);await c.query('SET LOCAL search_path TO '+schema);await c.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
 const a=randomUUID(),b=randomUUID(),l=randomUUID(),h=await argon2.hash('integration-password',{type:argon2.argon2id});assert.ok(await argon2.verify(h,'integration-password'));
 await c.query('INSERT INTO accounts(id,username,password_hash) VALUES($1,$2,$3),($4,$5,$3)',[a,'alice',h,b,'bob']);
 await c.query('INSERT INTO saves(account_id,slot,revision,payload) VALUES($1,$2,1,$3)',[a,'slot',{wave:2}]);
 assert.equal((await c.query('SELECT * FROM saves WHERE account_id=$1 AND slot=$2',[b,'slot'])).rowCount,0);
 await c.query('INSERT INTO friendships(sender,recipient,accepted) VALUES($1,$2,true)',[a,b]);
 await c.query('INSERT INTO lobbies(id,owner) VALUES($1,$2)',[l,a]);
 await c.query('INSERT INTO lobby_members(lobby_id,account_id) VALUES($1,$2)',[l,b]);
 const can=()=>c.query('SELECT l.id FROM lobbies l WHERE l.id=$2 AND (l.owner=$1 OR EXISTS(SELECT 1 FROM lobby_members m WHERE m.lobby_id=l.id AND m.account_id=$1 AND m.accepted))',[b,l]);
 assert.equal((await can()).rowCount,0);await c.query('UPDATE lobby_members SET accepted=true WHERE lobby_id=$1 AND account_id=$2',[l,b]);assert.equal((await can()).rowCount,1);
 await c.query('INSERT INTO lobby_worlds(lobby_id,payload) VALUES($1,$2)',[l,{version:1,kills:3}]);assert.equal((await c.query('SELECT payload FROM lobby_worlds WHERE lobby_id=$1',[l])).rows[0].payload.kills,3);
 await c.query('INSERT INTO lobby_characters(lobby_id,account_id,payload) VALUES($1,$2,$3)',[l,a,{version:1,x:1774,y:1785,hp:80}]);assert.equal((await c.query('SELECT payload FROM lobby_characters WHERE lobby_id=$1 AND account_id=$2',[l,a])).rows[0].payload.hp,80);assert.equal((await c.query('SELECT * FROM lobby_characters WHERE lobby_id=$1 AND account_id=$2',[l,b])).rowCount,0);
 await c.query('SAVEPOINT checkpoint');await c.query('UPDATE lobby_worlds SET payload=$2 WHERE lobby_id=$1',[l,{kills:99}]);await assert.rejects(c.query('INSERT INTO lobby_characters(lobby_id,account_id,payload) VALUES($1,$2,$3)',[l,randomUUID(),{scrap:99}]),{code:'23503'});await c.query('ROLLBACK TO SAVEPOINT checkpoint');assert.equal((await c.query('SELECT payload FROM lobby_worlds WHERE lobby_id=$1',[l])).rows[0].payload.kills,3);
 await c.query('DELETE FROM lobbies WHERE id=$1',[l]);assert.equal((await c.query('SELECT * FROM lobby_members')).rowCount,0);assert.equal((await c.query('SELECT * FROM lobby_worlds')).rowCount,0);assert.equal((await c.query('SELECT * FROM lobby_characters')).rowCount,0);
 }finally{await c.query('ROLLBACK');c.release();await pool.end()}
});
