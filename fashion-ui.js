import {looks} from './fashions.js?v=6';
import {thumbs} from './thumbs.js?v=6';

const suits={S:'♠ 黑桃',H:'♥ 红心',C:'♣ 梅花',D:'♦ 方块'};
const groups=[
  ['奇境',['ember','tide','grove','storm']],
  ['远行',['wolf','sun','petal']],
  ['经典',['fox','jade','pilot']],
  ['集卡限定',['count','luna','sakura','ace']]
];
const names=new Map(looks.map(t=>[t.id,t.name]));
const groupFor=id=>groups.findIndex(([,ids])=>ids.includes(id));
const money=n=>n.toLocaleString('en-US');
const ready=it=>it.requirements.every(r=>r.count===r.total);
const action=(key,text,disabled=false)=>'<button type="button" data-do="'+key+'" '+(disabled?'disabled':'')+'>'+text+'</button>';

export function fashionPanel({closet,identity,gold,wand,near,send,goShop}){
  let host,shop,items=new Map(),selected='',angle=-.15,confirm=false,notice='',pending=false,timer,last='';
  function clearSelection(){
    angle=-.15;confirm=false;notice='';last='';
  }
  function reset(){selected='';clearSelection();}
  function update(list){
    items=new Map(list.map(it=>[it.id,it]));
    if(!list.length){reset();pending=false;clearTimeout(timer);}
  }
  function result(data){
    pending=false;clearTimeout(timer);confirm=false;
    notice=data.message || (data.purchased?'已购买'+names.get(data.fashionId)+'，可随时穿戴':data.fashionId?'已穿戴'+names.get(data.fashionId):'已恢复原貌');
    if(host?.closest('dialog')?.open&&!host.hidden)render(host,shop);
  }
  function request(type,fashionId){
    if(pending)return;
    pending=true;notice='';confirm=false;
    timer=setTimeout(()=>{
      send({type:'getGear'});
      result({message:'未收到确认，请核对余额和已购状态。'});
    },6500);
    send({type,fashionId});
  }
  function click(e){
    const btn=e.target.closest('button');
    if(!btn||btn.disabled||pending)return;
    const d=btn.dataset;
    if(d.look||d.series){
      selected=d.look||groups[Number(d.series)][1][0];clearSelection();
    }else if(d.do==='turn')angle+=Math.PI/2;
    else if(d.do==='cancel')clearSelection();
    else if(d.do==='visit'){
      const id=selected;goShop();selected=id;
      render(document.getElementById('shopLooks'),true);return;
    }else if(d.do==='buy'&&shop&&near()){
      if(confirm)request('buyFashion',selected);
      else {confirm=true;notice='';}
    }else if(d.do==='wear')request('setFashion',selected);
    else if(d.do==='off')request('setFashion','');
    render(host,shop);
  }
  function render(el,inShop){
    const user=identity();
    if(!user)return;
    if(host!==el){host=el;host.onclick=click;last='';}
    shop=inShop;
    if(!items.size){host.textContent='正在读取时装…';last='';return;}
    const active=user.fashionId;
    if(!items.has(selected))selected=active||(!shop&&[...items.values()].find(t=>t.owned)?.id)||'ember';
    const it=items.get(selected);
    if(!it)return;
    const sig=JSON.stringify([shop,selected,active,user.magicBunny,angle,notice,pending,confirm,wand(),gold(),near(),...items.values()]);
    if(sig===last)return;
    last=sig;
    const group=groupFor(selected);
    const owned=[...items.values()].filter(i=>i.owned).length;
    const tabs=groups.map(([name],i)=>'<button type="button" data-series="'+i+'" aria-pressed="'+(i===group)+'">'+name+'</button>').join('');
    const cards=groups[group][1].map(id=>{
      const item=items.get(id);
      const state=active===id?'穿戴中':item.owned?'已拥有':!ready(item)?'待集齐':money(item.price)+' 金';
      return '<button type="button" data-look="'+id+'" aria-pressed="'+(selected===id)+'"><img alt="" src="'+thumbs[id]+'"><b>'+names.get(id)+'</b><small>'+state+'</small></button>';
    }).join('');
    const progress=it.requirements.map(r=>'<span class="'+(r.count===r.total?'done':'')+'">'+suits[r.suit]+' '+r.count+'/'+r.total+'</span>').join('');
    const canBuy=ready(it),short=it.price-gold();
    const price=money(it.price)+' 金币';
    const current=active?names.get(active):user.magicBunny?'巫女小兔':'经典魔术师';
    let hint='',buttons='';
    if(pending)hint='正在确认…';
    else if(it.owned){
      hint='永久拥有 · 保留武器与装备属性';
      if(active!==selected)buttons=action('wear','穿戴');
    }else if(!canBuy)hint='集齐下方宠物卡后可购买，购入不消耗卡片';
    else if(!shop||!near()){
      hint='前往奥莱街服饰店购买';
      if(near())buttons=action('visit','去购买');
    }else if(short>0)hint='还差 '+money(short)+' 金币';
    else if(confirm){
      hint='确认花费 '+price+' 购买'+names.get(selected)+'？';
      buttons=action('cancel','取消')+action('buy','确认购买');
    }else{
      hint=progress?'已集齐 · 购买不消耗宠物卡':'购买后永久拥有';
      buttons=action('buy','购买');
    }
    if(active&&!confirm&&!pending)buttons=action('off','恢复原貌')+buttons;
    host.innerHTML='<div class="fc"><div class="fcStage"><div class="fcModel"></div><div>'+action('turn','转身')+'<span>当前 · '+current+'</span></div></div>'+
      '<div class="fcCatalog"><div class="fcSeries">'+tabs+'</div><div class="fcCards">'+cards+'</div>'+
      '<div class="fcTitle"><b>'+names.get(selected)+'</b><strong>'+(it.owned?(active===selected?'穿戴中':'已拥有'):price)+'</strong></div>'+
      '<div class="fcHint" aria-live="polite"></div><div class="fcProgress">'+(!it.owned?progress:'')+'</div>'+
      '<div class="fcActions"><span>已拥有 '+owned+' / '+items.size+'</span>'+buttons+'</div></div></div>';
    host.querySelector('.fcHint').textContent=notice||hint;
    closet.preview(host.querySelector('.fcModel'),{classId:user.classId,gender:user.gender,robeColor:user.color,wandId:wand(),fashionId:selected},angle);
  }
  return {render,update,reset,result};
}
