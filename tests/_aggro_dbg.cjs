const WS=require('ws');const {randomUUID}=require('node:crypto');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const msgs=[];const ws=new WS(process.env.MAGIC_WS_URL);
ws.on('message',r=>msgs.push(JSON.parse(r)));
(async()=>{
 await new Promise(r=>ws.once('open',r));
 const send=(type,data={})=>ws.send(JSON.stringify({type,...data}));
 send('hello',{token:randomUUID()});await sleep(400);
 send('createCharacter',{name:'调试'+Date.now()%1000,classId:'card'});await sleep(1500);
 const pick=()=>{const l=msgs.filter(m=>m.type==='npcList').at(-1);const n=l.items.filter(n=>n.hostile&&!n.rank&&!n.gate);const p=n.length?n:l.items.filter(n=>n.hostile&&!n.rank);return p.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];};
 let e=pick();console.log('enemy',e.id,e.name,Math.round(e.x),Math.round(e.z));
 send('move',{x:e.x,z:e.z+20});await sleep(2500);
 for(let a=0;a<4;a++){
  e=pick(); const spot={x:e.x,z:e.z+20};
  send('move',{x:spot.x,z:spot.z});await sleep(200);
  const castId=randomUUID();
  send('cast',{castId,weaponId:'cards',x:spot.x,y:2,z:spot.z,dx:0,dy:0,dz:-1});
  await sleep(700);
  send('hitClaim',{castId,targetId:e.id,weaponId:'cards'});
  await sleep(1200);
  const hit=msgs.filter(m=>m.type==='strike'&&m.targetId===e.id).length;
  console.log('attempt',a,'enemy',Math.round(e.x),Math.round(e.z),'strikes',hit);
  if(hit)break;
 }
 for(let i=0;i<20;i++){
  await sleep(1000);
  const l=msgs.filter(m=>m.type==='npcList').at(-1);
  const n=l.items.find(x=>x.id===e.id);
  const c=msgs.filter(m=>m.type==='combat').at(-1);
  const hits=msgs.filter(m=>m.type==='hit').length;
  console.log(i,'npc',n&&n.hp,n&&Math.round(n.x),n&&Math.round(n.z),'tgt',n&&n.targetId&&String(n.targetId).slice(0,5),'windup',n&&!!n.windup,'| me',c&&Math.round(c.character.x),c&&Math.round(c.character.z),'hp',c&&c.character.hp,'hits',hits);
  if(hits)break;
 }
 ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
