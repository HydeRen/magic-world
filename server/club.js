'use strict';
module.exports=function({db,players,send,broadcast,stmt,saveCharacter}){
  db.exec(`CREATE TABLE IF NOT EXISTS contacts(owner TEXT,peer TEXT,status TEXT,PRIMARY KEY(owner,peer));
    CREATE TABLE IF NOT EXISTS stars(post INTEGER,owner TEXT,PRIMARY KEY(post,owner));
    CREATE TABLE IF NOT EXISTS replies(post INTEGER,message INTEGER PRIMARY KEY);`);
  const relation=db.prepare('SELECT status FROM contacts WHERE owner=? AND peer=?');
  const get=(a,b)=>relation.get(a,b)?.status;
  const blockSet=new Set(db.prepare("SELECT owner,peer FROM contacts WHERE status='block'").all().map(r=>r.owner+':'+r.peer));
  const blocked=(a,b)=>blockSet.has(a+':'+b)||blockSet.has(b+':'+a);
  const near=(p,q)=>p&&q&&p!==q&&p.hp>0&&q.hp>0&&p.room===q.room&&
    ((p.hall&&p.room!=='veil')||Math.hypot(p.x-q.x,p.z-q.z)<12)&&!blocked(p.identityId,q.identityId);
  let artist=null;
  function stage(){
    if(!artist?.hall || players.get(artist.identityId)!==artist || Date.now()>artist.ends)artist=null;
    return artist;
  }
  function roster(p){
    const id=p.identityId;
    const users=db.prepare(`SELECT c.identity_id id,c.name FROM characters c WHERE c.identity_id IN
      (SELECT peer FROM contacts WHERE owner=? UNION SELECT owner FROM contacts WHERE peer=?)`).all(id,id);
    const people=new Map(users.map(u=>[u.id,u.name]));
    for(const q of players.values())people.set(q.identityId,q.name);
    const list=[];
    for(const [other,name] of people){
      if(other===id || get(other,id)==='block')continue;
      const q=players.get(other);
      const status=get(id,other);
      list.push({id:other,name,online:!!q,hall:q?.hall,room:q?.room,status:status|| (get(other,id)==='ask'?'incoming':'')});
    }
    send(p.ws,{type:'people',list});
  }
  function wall(p){
    const posts=db.prepare(`SELECT id,name,body,(SELECT count(*) FROM stars WHERE post=m.id) likes
      FROM chat_messages m WHERE kind='idea' AND area='hall' ORDER BY id DESC LIMIT 24`).all();
    const replies=db.prepare(`SELECT name,body FROM replies JOIN chat_messages ON id=message WHERE post=? ORDER BY id DESC LIMIT 6`);
    for(const item of posts)item.replies=replies.all(item.id);
    send(p.ws,{type:'wall',posts});
  }
  function handle(p,m){
    if(!p || p.state!=='alive')return;
    const id=p.identityId,other=String(m.to||''),q=players.get(other),at=Date.now();
    const tell=(u,text)=>send(u.ws,{type:'notice',text});
    if(m.action==='voice'){p.voice=m.on===true;return;}
    if(m.action==='signal'){
      if(p.voice&&q?.voice&&near(p,q)&&['offer','answer','candidate'].includes(m.data?.type))
        send(q.ws,{type:'signal',from:id,data:m.data});
      return;
    }
    if(at<(p.clubAt||0))return;
    p.clubAt=at+150;
    if(m.action==='people')return roster(p);
    const body=String(m.text||'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,160);
    if(p.hall&&p.room!=='veil'){
      if(m.action==='wall')return wall(p);
      if(m.action==='stage'){
        if(stage()&&artist!==p)return tell(p,artist.name+' 正在表演');
        const start=!artist;
        artist=start?p:null;
        p.ends=at+120000;
        Object.assign(p,{x:0,y:0,z:start?-8:-5,rot:0});
        saveCharacter(p);
        send(p.ws,{type:'relocate',x:p.x,z:p.z});
        broadcast({type:'notice',text:p.name+(start?' 登台了！面向红幕观看演出':' 谢幕了')},null,true);
        return;
      }
      if(m.action==='perform' || m.action==='clap'){
        if(!stage())return tell(p,'当前无人登台');
        if(m.action==='perform' && p!==artist)return tell(p,'请先登台');
        if(at<(p.lastShow||0))return;
        p.lastShow=at+1500;
        broadcast({type:'show',clap:m.action==='clap',name:p.name,x:artist.x,z:artist.z},null,true);
        return;
      }
      if(['like','reply','idea'].includes(m.action)){
        const post=Number(m.post);
        if(m.action!=='idea'&&!db.prepare("SELECT id FROM chat_messages WHERE kind='idea' AND area='hall' AND id=?").get(post))return;
        if(m.action==='like')db.prepare('INSERT OR IGNORE INTO stars VALUES(?,?)').run(post,id);
        else if(body&&at>=(p.session.nextChat||0)){
          p.session.nextChat=at+800;
          db.transaction(()=>{
            const r=stmt.recordChat.run(at,id,p.version,p.name,'hall',m.action==='idea'?'idea':'comment',body);
            if(m.action==='reply')db.prepare('INSERT INTO replies VALUES(?,?)').run(post,r.lastInsertRowid);
          })();
        }else return tell(p,'请稍后重试');
        return wall(p);
      }
    }
    if(other===id||!stmt.getCharacter.get(other))return;
    const status=get(id,other);
    if(m.action==='block'||m.action==='remove'){
      db.prepare('DELETE FROM contacts WHERE (owner=? AND peer=?) OR (owner=? AND peer=? AND status!=?)').run(id,other,other,id,'block');
      blockSet.delete(id+':'+other);
      if(m.action==='block'){
        db.prepare("INSERT INTO contacts VALUES(?,?,'block')").run(id,other);
        blockSet.add(id+':'+other);
      }
    }else if(blocked(id,other))return;
    else if(m.action==='add'&&!status){
      if(get(other,id)==='ask'){
        db.prepare("INSERT OR REPLACE INTO contacts VALUES(?,?,'friend'),(?,?,'friend')").run(id,other,other,id);
        if(q)tell(q,p.name+' 已同意好友请求');
      }else{
        db.prepare("INSERT INTO contacts VALUES(?,?,'ask')").run(id,other);
        if(q)tell(q,p.name+' 申请加好友，打开聊天 → 好友查看');
      }
    }else if(status==='friend' && ['dm','invite'].includes(m.action)){
      if(!q)return tell(p,'好友不在线');
      if(at<(p.session.nextChat||0))return tell(p,'请稍后再发');
      const text=m.action==='invite'?`来${p.room==='veil'?'幻术大陆':p.hall?'城堡':'广场'}集合 (${Math.round(p.x)}, ${Math.round(p.z)})`:body;
      if(!text)return;
      p.session.nextChat=at+800;
      stmt.recordChat.run(at,id,p.version,p.name,'private','chat',text);
      for(const user of [p,q])send(user.ws,{type:'dm',name:p.name+' → '+q.name,text});
      return;
    }
    roster(p);if(q)roster(q);
  }
  return {handle,blocked,near,stage};
};
