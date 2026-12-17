'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
module.exports=function({db,players,send,keyFile}){
  if(keyFile && !fs.existsSync(keyFile))
    fs.writeFileSync(keyFile,crypto.randomBytes(24).toString('hex'),{mode:0o600,flag:'wx'});
  const key=keyFile?fs.readFileSync(keyFile,'utf8').trim():crypto.randomBytes(24).toString('hex');
  db.exec(`CREATE TABLE IF NOT EXISTS attendance(day TEXT,player TEXT,seconds INTEGER,
    PRIMARY KEY(day,player))`);
  const attendance=db.prepare(`INSERT INTO attendance VALUES(?, ?, 10)
    ON CONFLICT(day,player) DO UPDATE SET seconds=seconds+10`);
  const day=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
  const tick=db.transaction(()=>{
    for(const id of players.keys()) attendance.run(day(),id);
  });
  setInterval(tick,10000).unref();
  let notice='';
  return function(req,res,url){
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const provided=Buffer.from(req.headers.authorization||'');
    const expected=Buffer.from('Bearer '+key);
    if(!key || provided.length!==expected.length || !crypto.timingSafeEqual(provided,expected)){
      res.writeHead(403);return res.end('{}');
    }
    const q=url.searchParams;
    if(req.method==='POST'){
      notice=(q.get('notice')||'').trim().slice(0,100);
      if(notice)for(const p of players.values())send(p.ws,{type:'notice',text:'公告 · '+notice});
    }
    const stats=db.prepare(`SELECT day,count(*) people,sum(seconds) seconds FROM attendance
      GROUP BY day ORDER BY day DESC LIMIT 7`).all();
    const live=[...players.values()].map(p=>[p.name,p.room==='veil'?'幻术大陆':p.hall?'城堡':'广场',Math.round(p.x),Math.round(p.z),p.classId,p.weaponId]);
    const popular=db.prepare(`SELECT class_id,weapon,count(*) n FROM characters GROUP BY class_id,weapon ORDER BY n DESC`).all();
    const rows=db.prepare(`SELECT id,datetime(sent_at/1000,'unixepoch','+8 hours') time,area,kind,name,body
      FROM chat_messages WHERE (kind=@kind OR @kind='') AND (area=@area OR @area='')
      AND (instr(body,@term) OR instr(name,@term)) AND id<@before
      AND (@date='' OR date(sent_at/1000,'unixepoch','+8 hours')=@date)
      ORDER BY id DESC LIMIT 100`).all({term:q.get('term')||'',kind:q.get('kind')||'',area:q.get('area')||'',
        date:q.get('date')||'',before:Number(q.get('before'))||Number.MAX_SAFE_INTEGER});
    const oracle=db.prepare(`SELECT id,datetime(at/1000,'unixepoch','+8 hours') time,character_name,deity,role,body,model
      FROM oracle_messages ORDER BY id DESC LIMIT 100`).all();
    let deaths=[];
    try{ deaths=db.prepare('SELECT * FROM death_records ORDER BY id DESC LIMIT 50').all(); }catch(_){ deaths=[]; }
    res.end(JSON.stringify({stats,live,popular,rows,oracle,notice,deaths}));
  };
};
