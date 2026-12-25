import test from 'node:test'
import assert from 'node:assert/strict'
import {PGlite} from '@electric-sql/pglite'
import {createAPI} from './api.mjs'
test('tenant-specific ticket lifecycle and audit history',async t=>{
 const db=new PGlite()
 const {server,keys}=await createAPI(db)
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 t.after(async()=>{server.close();await db.close()})
 const [north,reader,south]=keys.keys()
 const call=async(key,method,path,body)=>{
  const res=await fetch('http://127.0.0.1:'+server.address().port+path,{method,headers:{Authorization:'Bearer '+key},body:JSON.stringify(body)})
  return {status:res.status,data:await res.json()}
 }
 assert.equal((await call(north,'POST','/tickets',{title:'Fix calendar'})).status,201)
 assert.equal((await call(reader,'GET','/tickets')).data.length,1)
 assert.deepEqual((await call(south,'GET','/tickets')).data,[])
 assert.equal((await call(north,'PATCH','/tickets/1',{closed:true})).data.closed,true)
 assert.equal((await call(north,'DELETE','/tickets/1')).status,200)
 assert.deepEqual((await call(north,'GET','/audit')).data.map(x=>x.action),['deleted','closed','created'])
})