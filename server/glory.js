'use strict';
// Catalogue and entitlement checks are shared by the fitting room and every purchase.
const forge=[[5000,1],[10000,2],[15000,4],[25000,7],[45000,10]];
const items=[];
function add(slot,id,name,color,gold=0,stamps=0,rule=''){
  items.push({slot,id,name,color,gold,stamps,rule});
}
for(const [id,name,color,rule] of [
  ['new','魔术新星','#8efabb','达到 10 级'],['clear','秘境挑战者','#76ceff','通关一次'],
  ['master','大魔术师','#cf96ff','通关 10 次'],['legend','传奇魔术师','#ffd56b','通关 30 次'],
  ['cards','牌灵收藏家','#f9bfff','集齐 52 张牌灵'],['rich','岛上首富','#ffe785','当前金币榜第一'],
  ['fast','极速传说','#ff8059','当前赛车总成绩第一'],['hand','神之手','#ffcf65','武器强化至 +5']
])add('title',id,name,color,0,0,rule);
add('title','archmage','幻术宗师','#efc5ff',0,0,'到幻术大陆神秘商店兑换');
add('ring','aurora','暮光星环','#ffdda6',0,0,'到幻术大陆神秘商店兑换');
add('title','cash','钞能力者','#ffbcf0',200000);
for(const row of [
  ['sigil','魔法阵','#be89ff',20000,8],['poker','扑克领域','#e2c2ff',30000,12],
  ['cosmos','星辰之海','#87cfff',50000,20],['fire','烈焰之环','#ff8856',50000,20],
  ['angel','天使降临','#fff4c8',80000,30],['royal','至尊魔术师','#ffce61',150000,50]
])add('ring',...row);
for(const row of [
  ['deck','扑克牌','#fff2cc',10000],['rose','玫瑰花瓣','#ff779e',15000],['star','星光','#ffda6f',20000],
  ['rainbow','彩虹','#89ffe0',30000],['bolt','闪电','#72dfff',40000],['coin','金钱的味道','#ffca40',50000]
])add('trail',...row);
const fateAwards={destiny:1,wheel:5,prism:10,miracle:20};
for(const [id,name,slot] of [['destiny','命运掌控者','title'],['wheel','命运轮盘','ring'],['prism','幻彩扑克牌','trail'],['miracle','奇迹魔术师','title']])
  add(slot,id,name,'#f8cd78',0,0,'命运魔境通关 '+fateAwards[id]+' 次');
const num=v=>Number.isSafeInteger(v)&&v>0?v:0;
function read(v={}){
  return {fateWins:num(v?.fateWins),stamps:num(v?.stamps),wins:num(v?.wins),plus:Math.min(num(v?.plus),5),
    bought:items.filter(i=>(i.gold||i.id==='archmage'||i.id==='aurora')&&Array.isArray(v?.bought)&&v.bought.includes(i.id)).map(i=>i.id),
    title:v?.title||'',ring:v?.ring||'',trail:v?.trail||''};
}
function create({db,stmt,save,send,combat,nearShop,nearCloth,fullDeck}){
  const fastest=db.prepare('SELECT player FROM race_records r JOIN characters c ON c.identity_id=r.player WHERE total>0 ORDER BY total,c.name,player LIMIT 1');
  let rich,fast,refresh=0;
  function update(at){
    if(at<refresh)return;
    refresh=at+3000;rich=stmt.boardGold.get()?.id;fast=fastest.get()?.player;
  }
  function owns(p,id){
    const g=p.glory;
    if(Object.hasOwn(fateAwards,id))return (g.fateWins||0)>=fateAwards[id];
    switch(id){
      case 'new':return p.level>=10;
      case 'clear':return g.wins>=1;
      case 'master':return g.wins>=10;
      case 'legend':return g.wins>=30;
      case 'hand':return g.plus===5;
      case 'rich':return rich===p.identityId;
      case 'fast':return fast===p.identityId;
      case 'cards':return fullDeck(p);
      default:return g.bought.includes(id);
    }
  }
  function look(p){
    const g=p.glory||=read();
    return {title:g.title&&owns(p,g.title)?g.title:'',ring:g.ring,trail:g.trail,plus:g.plus};
  }
  function handle(p,m){
    const g=p.glory||=read();
    const reply=(message='',ok=false)=>send(p.ws,{type:'glory',message,ok,look:look(p),items,forge,
      gold:p.gold,stamps:p.glory.stamps,wins:p.glory.wins,owned:items.filter(i=>owns(p,i.id)).map(i=>i.id)});
    if(m.action==='list')return reply();
    const next=read(g);
    let gold=0,stamps=0,message;
    if(m.action==='forge'){
      if(!nearShop(p)&&!nearCloth(p))return reply('请到培根魔术或魔术服饰店强化');
      if(!forge[g.plus]||m.level!==g.plus)return reply('强化等级已变化');
      [gold,stamps]=forge[g.plus];next.plus++;
      message='武器栏已强化至 +'+next.plus;
    }else if(m.action==='clear'&&['title','ring','trail'].includes(m.slot)){
      next[m.slot]='';message='已卸下';
    }else{
      const it=items.find(i=>i.id===m.id);
      if(!it)return reply('没有这项外观');
      if(m.action==='buy'){
        if(!it.gold||owns(p,it.id))return reply('请检查解锁条件或已有外观');
        if(!nearCloth(p)&&Math.hypot(p.x-125,p.z+125)>6)return reply('请到魔术服饰店或英灵祭坛兑换');
        gold=it.gold;stamps=it.stamps;next.bought.push(it.id);
      }else if(m.action!=='wear'||!owns(p,it.id))return reply('尚未解锁');
      next[it.slot]=it.id;message='已佩戴「'+it.name+'」';
    }
    if(p.gold<gold||g.stamps<stamps)return reply('金币或印章不足');
    next.stamps-=stamps;
    save({...p,glory:next,gold:p.gold-gold});
    p.gold-=gold;p.glory=next;refresh=0;update(Date.now());combat(p);reply(message,true);
  }
  function catalog(p){
    return {items,owned:items.filter(i=>owns(p,i.id)).map(i=>i.id),forge,
      smith:nearShop(p)||nearCloth(p),cloth:nearCloth(p),
      altar:Math.hypot(p.x-125,p.z+125)<=6};
  }
  return {look,handle,update,catalog};
}
module.exports={read,create,forge};
