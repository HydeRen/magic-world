const WS=require('ws');const {randomUUID}=require('crypto');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const ws=new WS(process.env.MAGIC_WS_URL);const msgs=[];
ws.on('message',r=>msgs.push(JSON.parse(r)));
(async()=>{
 await new Promise(r=>ws.once('open',r));
 const send=(t,d={})=>ws.send(JSON.stringify({type:t,...d}));
 send('hello',{token:randomUUID()});await sleep(300);
 send('createCharacter',{name:'烤串'+Date.now()%1000,classId:'card'});await sleep(800);
 send('move',{x:-54,y:0,z:6,rot:0,moving:false});
 for(let i=0;i<40;i++){
  await sleep(1000);
  const l=msgs.filter(m=>m.type==='npcList').at(-1);
  const t=l&&l.items.find(n=>n.host);
  const notices=msgs.filter(m=>m.type==='notice').map(m=>m.text).slice(-1);
  console.log(i,'tiger',t&&Math.round(t.x),t&&Math.round(t.z),'mode',t&&t.mode,'moving',t&&t.moving,'notice',notices[0]||'');
 }
 ws.close();
})().catch(e=>{console.error(e);process.exit(1)});
