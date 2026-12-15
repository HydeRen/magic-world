// Runs its own 127.0.0.1:8001 child process. Never connects to a running game.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {setTimeout:wait}=require('node:timers/promises');
const WS=require('ws'), DB=require('better-sqlite3');
const dir=path.join(require('node:os').tmpdir(),'opencode');
fs.mkdirSync(dir,{recursive:true});
const tmp=fs.mkdtempSync(path.join(dir,'battle-')), db=path.join(tmp,'test.sqlite');
const port=8001,base='127.0.0.1:'+port, clients=[];
let server;
async function start(){
  server=spawn(process.execPath,['server/server.js'],{cwd:path.join(__dirname,'..'),
    env:{...process.env,HOST:'127.0.0.1',PORT:String(port),MAGIC_DB_PATH:db},stdio:['ignore','ignore','inherit']});
  for(let n=0;n<60;n++){
    await wait(100);
    if(server.exitCode!==null) throw Error('test server failed');
    const h=await fetch('http://'+base+'/health',{signal:AbortSignal.timeout(800)}).then(r=>r.json()).catch(()=>null);
    if(h){assert.equal(h.pid,server.pid); assert.equal(fs.realpathSync(h.dbPath),fs.realpathSync(db));return;}
  }
  throw Error('test server timeout');
}
async function stop(){
  for(const c of clients.splice(0))c.ws.terminate();
  if(server && server.exitCode===null && server.signalCode===null){
    const closed=new Promise(r=>server.once('exit',r));
    server.kill('SIGTERM');await closed;
  }
}
async function join(classId,token){
  const ws=new WS('ws://'+base+'/ws'), events=[];
  const c={ws,events,send:msg=>ws.send(JSON.stringify(msg)),move:(x,z)=>c.send({type:'move',x,z,rot:0,y:0}),
    cast:(targetId,angle=0)=>c.send({type:'cast',targetId,angle,weaponId:'vanish',fx:'heart'}),
    skill:(skillId,targetId,angle=0)=>c.send({type:'skill',skillId,targetId,angle}),
    async take(type,predicate=()=>true,timeout=3500){
      for(let i=0;i<timeout;i+=25){
        const k=events.findIndex(m=>m.type===type&&predicate(m));
        if(k!==-1)return events.splice(k,1)[0];await wait(25);
      }
      const msgs=events.filter(m=>m.message).map(m=>m.message).slice(-3);
      throw Error(classId+' missing '+type+' '+predicate+' '+msgs.join(','));
    }};
  clients.push(c);
  ws.on('message',data=>{const m=JSON.parse(data);
    if(m.type==='npcList'){c.npcs=m.items;return;}
    if(m.type!=='snapshot')events.push(m);
  });
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  c.send({type:'hello',token});
  let session=await c.take('session');
  if(session.status==='need_create'){
    c.send({type:'createCharacter',name:'测'+classId,classId,gender:'male'});
    session=await c.take('session');
  }
  assert.equal(session.status,'alive');c.id=session.identityId;c.character=session.character;return c;
}
async function run(main){
  try{await main();}
  catch(e){console.error(e);process.exitCode=1;}
  finally{await stop();fs.rmSync(tmp,{force:true,recursive:true});}
}
module.exports={run,join,db,start,stop,base};
