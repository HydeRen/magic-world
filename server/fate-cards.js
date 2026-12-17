'use strict';
const Rules=require('../combat');
const libs=Promise.all(['wave','reward','stats','status'].map(s=>import('miaoda-game-'+s+'-core')))
  .then(a=>Object.assign({},...a));
const suits='♠♥♣♦';
const cards=[];
function add(suit,rows){
  for(const [id,name,tip,tier,max=1] of rows)cards.push({id,name,tip,tier,max,suit});
}
add('♠',[
 ['power','魔力增幅','自身伤害 +20%',0,4],['fast','极速手法','普攻速度 +25%',0,3],
 ['double','双重施法','普攻追加一发 60% 伤害的飞弹',2],['crit','致命一击','额外 15% 概率使直击伤害翻倍',1,3],
 ['pierce','魔法穿透','普攻穿透目标，伤及后方敌人',1],['fan','散射魔术','普攻向两侧各追加一枚半伤飞弹',2],
 ['rage','狂暴','生命越低伤害越高，最多 +60%',0],['blast','连环爆破','击杀时对周围造成爆炸伤害',1]
]);
add('♥',[
 ['life','生命强化','生命上限 +30%，同时补足增量',0,4],['leech','生命汲取','直接伤害吸血 5%，每秒上限 3% 生命',2,2],
 ['heal','自动恢复','战斗中每秒恢复 1% 生命',2],['shield','魔法护盾','每 10 秒获得 10% 生命护盾',1],
 ['armor','钢铁之躯','减伤 +15%，最多 45%',1,3],['revive','替身魔术','本局致命伤时复活一次，恢复半血',2],
 ['escape','紧急逃脱','首次低于两成生命时无敌 3 秒，每层一次',1],['reflect','反弹魔术','反弹 80% 实际受到的伤害',0,2]
]);
add('♣',[
 ['pet','牌灵强化','牌灵与召唤物伤害 +40%',0,3],['petSpeed','极速牌灵','牌灵与自动召唤攻击速度 +30%',0,3],
 ['clone','分身魔术','分身每秒攻击一次，造成 65% 攻击伤害',1],['birds','白鸽军团','每 4 秒派出 3 只白鸽袭击敌人',1],
 ['orbit','环绕飞牌','三张牌环绕自身，每秒打击近敌',2],['gun','魔法炮台','定期架起炮台，每 1.5 秒射击',1],
 ['twin','双生牌灵','额外召唤一张主动攻击的牌灵',2],['bond','灵魂契约','召唤伤害吸血 10%，每秒上限 2% 生命',1]
]);
add('♦',[
 ['fire','烈焰附魔','直击点燃目标，持续 3 秒',0,3],['ice','寒冰附魔','直击使目标减速 35%，持续 2 秒',0],
 ['arc','闪电连锁','直击有 25% 概率弹射到附近 3 个敌人',1,3],['poison','剧毒魔术','直击施毒 4 秒，最多叠加 4 层',1],
 ['cd','时间魔术','技能冷却缩短 20%，合计最多 60%',2,2],['pull','引力魔术','每 8 秒把附近怪物拉到身边',0],
 ['dodge','瞬间移动','受到攻击时额外 12% 概率闪避',1,2],['luck','幸运魔术','提高后续史诗和传说牌的出现率',0,2]
]);
add('♠', [['five','千手魔术师','普攻变成五发，每发 45% 伤害',3]]);
add('♦', [['stop','时间停止','每 20 秒冻结全场普通怪物 3 秒',3],['bolt','天降神罚','每 5 秒落雷重击最多 4 个敌人',3],
 ['cool','无限手彩','技能冷却缩短 40%，合计最多 60%',3],['hole','黑洞','每 10 秒聚拢怪群，持续造成伤害',3]]);
add('♥', [['immortal','不死之身','每层首次致命伤时保留 1 血，无敌 3 秒',3],['bet','赌徒','直击额外暴击率 +50%，生命上限 −30%',3]]);
add('♣', [['mirror','镜像魔术','两个分身各造成 40% 攻击伤害',3]]);
add('★',[['big','大王 · 命运主宰','本局普通属性牌效果翻倍',4],['small','小王 · 偷天换日','立即再获得三张不同的随机牌',4]]);
const byId=Object.fromEntries(cards.map(c=>[c.id,c]));
function draw(run,min=0,jokers=true){
  const luck=run.b.luck||0,weights=[50,30,15+luck*7,5+luck*4];
  const available=cards.filter(c=>c.tier<4&&(run.b[c.id]||0)<c.max);
  const counts=weights.map((_,i)=>available.filter(c=>c.tier===i).length);
  const entries=available.map(c=>({value:c.id,weight:weights[c.tier]/counts[c.tier]}));
  const table=pool=>new run.lib.LootTable({rolls:3,unique:true,entries:pool}).roll(run.rng);
  const hand=table(entries);
  if(min&&!hand.some(id=>byId[id].tier>=min)){
    const [up]=table(entries.filter(e=>byId[e.value].tier>=min));
    if(up)hand[0]=up;
  }
  if(jokers&&run.roll()<.006){
    const id=run.pick(['small','big']);
    if(!run.b[id])hand[0]=id;
  }
  return hand;
}
function recalc(r){
  const b=r.b,p=r.p,x=b.big?2:1;
  const s=new r.lib.StatSet({hp:1,power:1,speed:1,pet:1,petSpeed:1,cd:1,taken:1});
  for(const [id,stat,k] of [['life','hp',.3],['power','power',.2],['fast','speed',.25],['pet','pet',.4],['petSpeed','petSpeed',.3],['cd','cd',-.2],['cool','cd',-.4],['armor','taken',-.15]]){
    if(b[id])s.applyBuff({id,modifiers:[{stat,op:'percentAdd',value:k*b[id]*(byId[id].tier===0?x:1)}]});
  }
  const max=Math.max(1,Math.round(r.baseHp*s.get('hp')*(b.bet?.7:1)*(b.deal?.8:1)));
  p.hp=Math.min(max,p.hp+Math.max(0,max-p.maxHp));p.maxHp=max;
  r.power=s.get('power');r.rate=Math.min(2.2,s.get('speed'));
  r.pet=s.get('pet');r.petRate=Math.min(2.5,s.get('petSpeed'));
  r.cd=Math.max(.4,s.get('cd'));r.taken=s.get('taken');
  r.crit=Math.min(.8,.15*(b.crit||0)+(b.bet?.5:0));
}
function grant(r,id){
  const a=[id];
  if(id==='small')a.push(...draw(r,0,false));
  for(const k of a)r.b[k]=(r.b[k]||0)+1;
  recalc(r);r.message='获得 '+a.map(k=>byId[k].name).join('、');
}
module.exports={libs,cards,byId,draw,recalc,grant,Rules};
