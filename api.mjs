import {PGlite} from '@electric-sql/pglite'
import pg from 'pg'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export async function createAPI(db){
 const schema=readFileSync('schema.sql','utf8')
 if(db.exec)await db.exec(schema);else await db.query(schema)
 const keys=new Map()
 for(const tenant of ['north','south']){
  await db.query('INSERT INTO tenants VALUES ($1) ON CONFLICT DO NOTHING',[tenant])
  for(const role of ['admin','reader'])keys.set(randomUUID(),{tenant,role})
 }
 const server=createServer(async(req,res)=>{
  function send(code,data){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))}
  const member=keys.get(req.headers.authorization?.match(/^Bearer (.+)$/)?.[1])
  if(!member)return send(401,{error:'Sign in first'})
  const {tenant,role}=member
  try{
   const method=req.method
   if(method==='GET'&&req.url==='/tickets')return send(200,(await db.query('SELECT id,title,closed FROM tickets WHERE tenant=$1 ORDER BY id',[tenant])).rows)
   if(role!=='admin')return send(403,{error:'Admin role required'})
   if(method==='GET'&&req.url==='/audit')return send(200,(await db.query('SELECT * FROM audit WHERE tenant=$1 ORDER BY id DESC',[tenant])).rows)
   const id=req.url.match(/^\/tickets\/(\d{1,9})$/)?.[1]
   let raw=''
   for await(const part of req){raw+=part;if(raw.length>2048)return send(413,{error:'Body too large'})}
   let body
   try{body=JSON.parse(raw||'{}')}catch{return send(400,{error:'Invalid JSON'})}
   let sql,value,action
   if(method==='POST'&&req.url==='/tickets'){
    value=body?.title?.trim?.()
    if(!value||value.length>180)return send(400,{error:'Supply a title of 1 to 180 characters'})
    sql='INSERT INTO tickets(tenant,title) VALUES ($1,$2)';action='created'
   }else if(id&&method==='PATCH'&&typeof body?.closed==='boolean'){
    sql='UPDATE tickets SET closed=$2 WHERE tenant=$1 AND id=$5';value=body.closed;action=value?'closed':'reopened'
   }else if(id&&method==='DELETE'){
    sql='DELETE FROM tickets WHERE tenant=$1 AND id=$2';value=id;action='deleted'
   }else return send(400,{error:'Unknown route or invalid fields'})
   // A single PostgreSQL statement ties each audit record to a successful change.
   const args=[tenant,value,role,action]
   if(method==='PATCH')args.push(id)
   const {rows}=await db.query('WITH changed AS ('+sql+' RETURNING id,title,closed), logged AS (INSERT INTO audit(tenant,actor,action,ticket_id) SELECT $1,$3,$4,id FROM changed RETURNING ticket_id) SELECT * FROM changed',args)
   if(!rows.length)return send(404,{error:'Ticket not found'})
   send(method==='POST'?201:200,rows[0])
  }catch{send(500,{error:'Database operation failed'})}
 })
 return {server,keys}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const db=process.env.DATABASE_URL?new pg.Pool({connectionString:process.env.DATABASE_URL}):new PGlite('./local-data')
 const {server,keys}=await createAPI(db)
 server.listen(4180,'127.0.0.1',()=>{console.log('http://127.0.0.1:4180');for(const [key,m] of keys)console.log(m.tenant,m.role,key)})
}