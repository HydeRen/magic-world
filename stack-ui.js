import {factory} from './stack-deck.js?v=21';

const entries=[
  ['LEARN','顺序记牌','左右翻看整副牌，记住每张牌的位置。'],
  ['QUIZ','随机抽考','抽一张牌猜位置，或抽一个位置猜牌，再揭晓答案。'],
  ['CUT','切牌距离','分别抽出两张牌，算从左牌向后走几步能到右牌。相同算 52 步。'],
  ['SPRINT','限时冲刺','90 秒内答完 52 张。选出牌序编号，答错扣一颗心。通关用时越短越好。'],
  ['CUPS','三杯找球','盯住藏球的杯子，等换位结束再猜。小心假动作！猜中得一分。'],
  ['MONTE','三张找 A','记住 A 的位置。留意两次翻开的 K 是否相同。猜中得一分。'],
  ['ORDER','还原牌序','从上排按牌序选出前两张，最后一张自动归位。52 后接 1，共 17 组。'],
  ['HILO','猜高低','比较下一张的牌序编号。猜对奖池翻倍，收下才入账。筹码只在本局有效。'],
  ['BRIGHT','屏幕亮度','每次改变 10%，仅调节这台游戏机的屏幕。'],
  ['COLOR','主题颜色','挑选你喜欢的屏幕颜色。按保存后生效。'],
  ['STACK','我的牌序','可导入自己的 52 张牌序。仅保存在这台设备，冲刺使用出厂牌序。']
];
const themes=['#07463f','#0c3859','#44285e','#64273a','#704122','#212735'];
const gold='#ffcf82',cream='#fff6dc',green='#71f9ad',red='#ff8485';
const rand=n=>Math.floor(Math.random()*n);
const slot=i=>62+i*98;
const goal=[100,300,1000];
const suits={H:'♥',D:'♦',C:'♣',S:'♠'};
const speed=ms=>(ms/1000).toFixed(2)+' 秒';
export function parseDeck(str){
  const rows=str.trim().toUpperCase().split(/[\s，,]+/).map(x=>x.replace(/[\\/]/g,'').replace(/^X/,'10').replace(/[♥♦♣♠]/,s=>Object.keys(suits).find(k=>suits[k]===s)));
  return rows.length===52&&new Set(rows).size===52&&rows.every(x=>factory.includes(x))?rows:null;
}
function read(key,def){try{return localStorage.getItem('stack21.'+key)??def}catch{return def}}
function write(key,v){try{localStorage.setItem('stack21.'+key,v);return true}catch{return false}}

export function consoleUI({send,reset,click}){
  const dialog=document.createElement('dialog');
  dialog.id='magicStack';
  dialog.setAttribute('aria-label','Magic Stack 牌序游戏机');
  dialog.innerHTML=`
    <div class="ms-unit">
      <div class="ms-brand">♦ &nbsp; MAGIC STACK &nbsp; ♦</div>
      <canvas width="640" height="640" aria-label="游戏机屏幕"></canvas>
      <div class="ms-pad">${[1,2,3,4].map(n=>'<button data-pad="'+n+'"><i>'+n+'</i><span></span></button>').join('')}</div>
    </div>
    <section class="ms-guide">
      <div class="ms-nav"><button data-home>主菜单</button><button data-board>全服排行</button><button data-close aria-label="退出游戏机">退出</button></div>
      <div class="ms-copy"><small></small><h2></h2><p></p></div>
      <div class="ms-list"></div>
      <div class="ms-note" role="status"></div>
    </section>`;
  document.body.append(dialog);
  const $=q=>dialog.querySelector(q);
  const canvas=$('canvas'), g=canvas.getContext('2d',{alpha:false});
  g.scale(2,2);
  const pad=[...dialog.querySelectorAll('[data-pad]')];
  const list=$('.ms-list'),note=$('.ms-note');
  const cup=new Image(),back=new Image();
  cup.src='/stack/cup.png';back.src='/stack/back.png';
  let theme=Math.max(0,Math.min(5,read('theme',0)|0)),light=Math.max(0,Math.min(100,read('light',100)|0));
  let deck=parseDeck(read('deck',''))||factory;
  back.onload=()=>{if(dialog.open&&state.mode==='MENU')home()};
  let menu=0,state={},task=0,delayTimer,ticker,frame,waiter,serial=0;
  function labels(...names){
    pad.forEach((b,i)=>{
      b.lastElementChild.textContent=names[i]||'—';
      b.disabled=!names[i];b.setAttribute('aria-label',(i+1)+' '+(names[i]||'空'));
    });
  }
  function explain(code,title,desc){
    $('.ms-copy small').textContent=code;
    $('.ms-copy h2').textContent=title;
    $('.ms-copy p').textContent=desc;
  }
  function stop(){
    task++;cancelAnimationFrame(frame);clearInterval(ticker);clearTimeout(delayTimer);
    if(waiter){clearTimeout(waiter.timer);waiter=null}
    if(state.ranked)send({type:'stack',action:'leave'});
    state={};list.replaceChildren();note.textContent='';delete note.dataset.hint;
    canvas.style.filter='brightness('+Math.max(12,light)+'%)';
  }
  function request(data,done){
    const request=++serial;
    const fail=text=>{
      if(data.action==='finish'){result('本局未上榜',text);return}
      home();delete note.dataset.hint;note.textContent=text;
    };
    waiter={request,done,fail,timer:setTimeout(()=>fail('连接超时，请再试一次'),8000)};
    if(!send({type:'stack',request,...data}))fail('正在重新连接游戏');
  }
  function receive(msg){
    if(!waiter||waiter.request!==msg.request)return;
    const w=waiter;waiter=null;clearTimeout(w.timer);
    if(msg.error)w.fail(msg.error);else w.done(msg);
  }
  function after(ms,fn){
    state.busy=true;
    clearTimeout(delayTimer);
    delayTimer=setTimeout(()=>{state.busy=false;fn()},ms);
  }
  function box(x,y,w,h,r,fill,stroke,line=2){
    g.beginPath();g.roundRect(x,y,w,h,r);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.lineWidth=line;g.strokeStyle=stroke;g.stroke()}
  }
  function text(s,x,y,size=18,color=cream,max=298,font='system-ui,sans-serif'){
    g.textAlign='center';g.textBaseline='middle';g.fillStyle=color;
    g.font='bold '+size+'px '+font;g.fillText(String(s),x,y,max);
  }
  function screen(title,bottom,color=gold,bg=themes[theme]){
    g.fillStyle=bg;g.fillRect(0,0,320,320);
    box(5,5,310,310,5,null,'#edb060',2);
    box(10,10,300,300,3,null,'#ffffff30',1);
    text(title,160,32,19,gold,284);
    box(20,52,280,1,0,'#d3a969');
    box(20,266,280,1,0,'#d3a969');
    text(bottom,160,287,17,color,282);
  }
  function card(x,y,value,w=78,border=null){
    const h=w*1.43;
    box(x-w/2,y-h/2+4,w,h,7,'#0004');
    box(x-w/2,y-h/2,w,h,7,value==null?'#ffffff10':'#fffaf0',border||'#d6b785',border?5:1.5);
    if(value==null)return;
    if(value==='back'){
      if(back.naturalWidth)g.drawImage(back,x-w/2+3,y-h/2+3,w-6,h-6);
      else box(x-w/2+4,y-h/2+4,w-8,h-8,4,'#b52d42');
    }else if(typeof value==='number'||value==='?'){
      text(value,x,y+1,w*.62,'#1a2433',w-6,'Georgia,serif');
    }else{
      const suit=value.at(-1),color='HD'.includes(suit)?'#c8293d':'#171c2a';
      text(value.slice(0,-1),x,y-h*.19,w*.64,color,w-7,'Georgia,serif');
      text(suits[suit],x,y+h*.21,w*.57,color,w-6,'Georgia,serif');
    }
  }
  function home(){
    stop();state.mode='MENU';
    const [code,title,desc]=entries[menu];
    screen('MODE SELECT','◀    '+String(menu+1).padStart(2,'0')+'  /  11    ▶');
    for(const dir of [-1,1]){
      g.save();g.translate(160+dir*42,165);g.rotate(dir*.2);
      card(0,0,'back',109);g.restore();
    }
    box(88,70,144,180,10,'#fff6df','#dcb36a',3);
    text('♠',108,92,23,'#1e2632');text('♦',211,229,23,'#c93242');
    text(code,160,143,27,'#18283a',133,'Georgia,serif');
    text(title,160,181,21,'#923341');
    labels('进入','上一个','下一个','休眠');
    explain('MODE SELECT   /   '+(menu+1).toString().padStart(2,'0'),title,desc);
    entries.forEach((e,i)=>{
      const b=document.createElement('button');b.textContent=e[1];b.dataset.mode=e[0];
      b.classList.toggle('selected',menu===i);
      b.onclick=()=>{menu=i;start()};list.append(b);
    });
    note.dataset.hint='';note.textContent='点选模式直接玩，或用数字键 1 – 4 操作';
  }
  function start(){
    stop();
    const [mode,title,desc]=entries[menu];
    state={mode,i:0,round:0,score:0,chosen:theme};
    explain('MAGIC STACK   /   '+mode,title,desc);
    if(['SPRINT','MONTE','CUPS'].includes(mode)){
      state.busy=state.ranked=true;
      if(mode==='SPRINT')note.textContent='统一使用出厂牌序 · 服务器计时';
      labels('返回');
      screen(mode,'正在发牌…');
      request({action:'start',mode},m=>{
        state.id=m.id;
        if(mode==='SPRINT')beginSprint(m.questions);
        else watch(m.plan);
      });
    }else if(mode==='ORDER'){
      state.first=rand(52);state.streak=0;packet();
    }else if(mode==='HILO'){
      Object.assign(state,{stage:0,chips:3,pot:0,i:rand(52)});
      hilo();
    }else if(menu<3)study();
    else settings();
  }
  function study(){
    const s=state;
    const learn=s.mode==='LEARN',cut=s.mode==='CUT';
    const a=cut?s.left:learn||s.reveal||s.side===2?s.i:null;
    const b=cut?s.right:learn||s.reveal||s.side===3?s.i:null;
    screen(s.mode,cut?(s.reveal?'切牌距离 · 步':'抽取左右两张牌'):learn?'牌面        /        位置':'先猜一猜，再揭晓');
    card(90,157,a==null?'?':deck[a],111);
    card(230,157,b==null?'?':cut?(s.reveal?(b-a+52)%52||52:deck[b]):b+1,111);
    if(learn)labels('返回','上一张','下一张','复位');
    else if(cut)labels('返回','抽左牌','抽右牌',s.reveal?'还原':'计算');
    else labels('返回','抽牌','抽位置','揭晓');
  }
  function beginSprint(questions){
    Object.assign(state,{questions,picks:[],lives:3,end:performance.now()+90000,busy:false});
    labels('返回','左','中','右');
    sprint();
    ticker=setInterval(()=>{
      const s=state;
      if(s.picks.length===52||!s.lives)return;
      if(performance.now()>=s.end)result('时间到',s.score+' 张正确');
      else if(!s.busy&&s.seconds!==Math.ceil((s.end-performance.now())/1000))sprint();
    },60);
  }
  function sprint(pick){
    const s=state,q=s.questions[s.picks.length],answer=q.options.indexOf(q.card);
    const judged=pick!==undefined;
    if(judged){
      if(performance.now()>=s.end)return result('时间到',s.score+' 张正确');
      s.picks.push(pick);
      if(answer===pick)s.score++;else s.lives--;
    }
    s.seconds=Math.max(0,Math.ceil((s.end-performance.now())/1000));
    screen('SPRINT     '+s.seconds+' s     '+(s.picks.length+(judged?0:1))+'/52','♥ '.repeat(s.lives)+'  ·  '+s.score+' 张正确',red);
    card(160,106,factory[q.card],64);
    q.options.forEach((v,i)=>card(slot(i),207,v+1,70,judged?(i===answer?green:i===pick?red:null):null));
    if(!judged)return;
    if(!s.lives)return after(420,()=>result('挑战失败',s.score+' 张正确'));
    if(s.picks.length===52){
      s.busy=true;
      clearInterval(ticker);
      request({action:'finish',id:s.id,picks:s.picks},m=>result('挑战成功',speed(m.ms)+' · '+s.score+' 张正确'+(m.best?' · 新纪录':'')));
    }else after(answer===pick?170:500,()=>sprint());
  }
  function result(title,desc){
    clearInterval(ticker);clearTimeout(delayTimer);
    state.finished=true;state.busy=false;labels('返回','再来');
    screen(state.mode,'按 2 再来一局');
    text('✦',160,99,42,gold);
    text(title,160,157,34);
    text(desc,160,215,17,gold);
  }
  function packet(){
    const s=state;
    const base=s.first+s.round*3;
    s.packet=[0,1,2].map(i=>(base+i)%52);
    s.row=s.packet.slice();s.placed=0;
    for(let i=2;i>0;i--){const j=rand(i+1);[s.row[i],s.row[j]]=[s.row[j],s.row[i]]}
    order();
  }
  function order(pick){
    const s=state,correct=s.row.indexOf(s.packet[s.placed]);
    if(pick!=null&&s.row[pick]==null)return;
    const miss=pick!=null&&pick!==correct;
    if(miss)s.streak=0;
    screen('ORDER    '+(s.round+1)+'/17    连对 '+s.streak,miss?'再试一次':s.placed===3?'本组完成':s.placed?'选出第二张':'选出第一张',miss?red:gold);
    labels('返回','左','中','右');
    s.row.forEach((v,i)=>{
      card(slot(i),105,v==null?null:deck[v],61,pick==null?null:i===correct?green:i===pick?red:null);
      card(slot(i),212,i<s.placed?deck[s.packet[i]]:null,61);
    });
    if(pick==null)return;
    if(miss)return after(320,()=>order());
    after(140,()=>{
      s.row[pick]=null;
      if(++s.placed<2)return order();
      s.row.fill(null);s.placed=3;s.streak++;order();
      after(430,()=>++s.round===17?result('还原成功','17 / 17 组'):packet());
    });
  }
  function hilo(key){
    const s=state,ante=s.stage+1;
    let next=null,good,info='奖池 '+s.pot+'   ·   每手 '+ante;
    labels('返回','低','收下','高');
    if(key===3){
      if(!s.pot)info='猜对一次后才能收下';
      else{
        s.chips+=s.pot;s.pot=0;
        const pass=s.chips>=goal[s.stage];
        info=pass?'第 '+ante+' 关达成':'已收下筹码';
        after(pass?940:420,()=>{
          if(pass&&++s.stage===3)return result('三关达成',s.chips+' 枚筹码');
          s.i=rand(52);hilo();
        });
      }
    }else if(key){
      if(!s.pot){
        if(s.chips<ante)return result('筹码不足','本局结束');
        s.chips-=ante;s.pot=ante;
      }
      next=rand(51);if(next>=s.i)next++;
      good=(next<s.i)===(key===2);
      s.pot=good?Math.min(1024,s.pot*2):0;
      info=good?'猜对了 · 奖池 '+s.pot:'猜错了 · 奖池清空';
      after(good?620:980,()=>{
        if(!good&&s.chips<ante)return result('筹码不足','本局结束');
        s.i=good?next:rand(52);hilo();
      });
    }
    screen('HILO    '+s.chips+' / '+goal[s.stage]+' 枚',info,good===false?red:gold);
    card(160,145,deck[s.i],82);
    for(const [x,lower] of [[64,true],[256,false]]){
      const reveal=next!=null&&(next<s.i)===lower;
      card(x,145,reveal?deck[next]:null,76,reveal?(good?green:red):null);
      text(lower?'低':'高',x,231,17);
    }
    if(next!=null)text('#'+(s.i+1),160,231,20,gold);
  }
  // Run each swap on its own visible timeline so slow phones can follow the trick.
  function animate(ms,paint,done){
    const token=task;
    let previous=performance.now(),elapsed=0;
    function tick(now){
      if(task!==token)return;
      elapsed+=Math.min(60,Math.max(0,now-previous));previous=now;
      paint(Math.min(1,elapsed/ms));
      if(elapsed<ms)frame=requestAnimationFrame(tick);
      else done();
    }
    tick(previous);
  }
  function table(caption){
    screen(state.mode+'    第 '+(state.round+1)+' 轮    '+state.score+' 分',caption);
  }
  function showCup(x,y,lift=0){
    if(lift>0){
      g.fillStyle='#ff5d53';g.beginPath();g.arc(x,y+33,12,0,Math.PI*2);g.fill();
      g.fillStyle='#ffbbaf';g.beginPath();g.arc(x-4,y+29,4,0,Math.PI*2);g.fill();
    }
    if(cup.naturalWidth)g.drawImage(cup,x-39,y-47-lift,78,94);
    else{
      box(x-32,y-40-lift,64,82,9,'#bb742d',gold);
      box(x-39,y+35-lift,78,10,4,gold);
    }
  }
  const faces=['AS','KH','KD'];
  function watch(plan){
    const s=state,cups=s.mode==='CUPS';
    s.busy=true;
    labels('返回');
    if(!cups){
      // Cards revealed after the guess are their true faces, including a double turnover.
      s.actual=[];
      s.actual[plan.first]=plan.faces[0]===plan.faces[1]?0:plan.faces[0];
      s.actual[2-plan.first]=plan.faces[1];
      s.actual[1]=3-s.actual[0]-s.actual[2];
    }
    let moveIndex=0;
    function move(){
      const step=plan.moves[moveIndex++];
      if(!step){
        table(cups?'球在哪里？':'A 在哪里？');
        for(let i=0;i<3;i++)cups?showCup(slot(i),160):card(slot(i),160,'back');
        labels('返回','左','中','右');s.busy=false;
        return;
      }
      const {a,b,ms,feint}=step;
      animate(ms,p=>{
        table('看仔细了');
        const u=Math.min(1,p*ms/(feint?236:cups?198:144));
        const lift=Math.sin(Math.PI*u);
        const mix=feint?lift*.3:u;
        for(const i of [3-a-b,b,a]){
          const dir=i===a?1:i===b?-1:0;
          const x=slot(i)+(slot(b)-slot(a))*dir*mix;
          if(cups)showCup(x,160-dir*lift*18);
          else card(x,160,'back');
        }
      },()=>{
        if(!cups)[s.actual[a],s.actual[b]]=[s.actual[b],s.actual[a]];
        move();
      });
    }
    if(cups){
      const hold=s.round?0:520;
      animate(hold+280,p=>{
        table('记住球的位置');
        for(let i=0;i<3;i++)showCup(slot(i),160,i===plan.slot?51*Math.min(1,(1-p)*(hold+280)/280):0);
      },move);
    }else{
      function deal(k){
        const dest=k?2-plan.first:plan.first;
        animate(536+(k?200:120),p=>{
          const t=p*(536+(k?200:120)),flip=Math.max(0,Math.min(1,(t-260)/132));
          const x=160+(slot(dest)-160)*Math.max(0,Math.min(1,(t-392)/144));
          table(plan.faces[0]===plan.faces[1]?(k?'同一张 K':'看这张 K'):'留意发牌顺序');
          if(k)card(slot(plan.first),160,'back');
          if(t>=392)card(160,160,'back');
          g.save();g.translate(x,160);g.scale(Math.max(.04,Math.abs(1-2*flip)),1);
          card(0,0,flip<.5?faces[plan.faces[k]]:'back');g.restore();
        },()=>k?move():deal(1));
      }
      deal(0);
    }
  }
  function pick(index){
    const s=state;s.busy=true;
    request({action:'pick',id:s.id,round:s.round,pick:index},m=>{
      s.score=m.score;
      table(index===m.answer?'猜对了  +1':'再接再厉');
      for(let i=0;i<3;i++){
        const color=i===m.answer?green:i===index?red:null;
        if(s.mode==='CUPS'){
          if(color)box(slot(i)-44,64,88,176,9,null,color,3);
          showCup(slot(i),176,i===m.answer?54:0);
        }else card(slot(i),160,faces[s.actual[i]],78,color);
      }
      if(m.best)note.textContent='个人新纪录 · '+s.score+' 分';
      after(850,()=>{s.round++;watch(m.plan)});
    });
  }
  function settings(key){
    const s=state;
    if(s.mode==='BRIGHT'){
      if(key===4)return home();
      if(key){
        light=Math.max(0,Math.min(100,light+(key===2?10:-10)));
        write('light',light);
      }
      canvas.style.filter='brightness('+Math.max(12,light)+'%)';
      screen('BRIGHT','屏幕亮度');
      text(light+'%',160,134,46);
      box(49,191,222,16,8,'#0005');
      if(light)box(49,191,light*2.22,16,8,gold);
      labels('返回','调亮','调暗','完成');
    }else if(s.mode==='COLOR'){
      if(key===4){theme=s.chosen;write('theme',theme);return home()}
      if(key)s.chosen=(s.chosen+(key===2?5:1))%6;
      screen('COLOR','选择屏幕颜色',gold,themes[s.chosen]);
      themes.forEach((c,i)=>box(34+i%3*88,83+Math.floor(i/3)*82,76,66,9,c,i===s.chosen?cream:'#fff4',i===s.chosen?5:1));
      labels('取消','上一个','下一个','保存');
    }else{
      screen('STACK',deck===factory?'出厂牌序':'本机自定义牌序');
      deck.forEach((v,i)=>text(v.slice(0,-1)+suits[v.at(-1)],37+i%8*35,76+Math.floor(i/8)*28,15,'HD'.includes(v.at(-1))?'#ffaaa2':cream,33));
      labels('返回','导入','复位');
      if(key===2)$('#stackFile').click();
      if(key===3){deck=factory;write('deck','');note.textContent='已恢复出厂牌序';settings()}
      if(!$('#stackFile')){
        const input=document.createElement('input');
        input.id='stackFile';input.type='file';input.accept='.txt,text/plain';input.hidden=true;
        input.onchange=async()=>{
          const file=input.files[0];if(!file)return;
          input.value='';
          const data=file.size<=4096?parseDeck(await file.text().catch(()=>'')):null;
          if(s!==state)return;
          if(!data){note.textContent='请使用 52 张不重复的牌，例如 4C 2H 7D';return}
          deck=data;
          note.textContent=write('deck',deck.join(' '))?'已保存到本机':'仅本次有效';
          settings();
        };
        list.append(input);
        note.textContent='导入 questions.txt · 仅保存在本机';
      }
    }
  }
  function board(){
    if(state.mode==='BOARD')return;
    stop();state.mode='BOARD';state.tab=0;
    explain('HALL OF FAME','全服排行','每项取个人最佳，显示前十名。');
    screen('TOP 10','读取中…');labels('返回');
    request({action:'board'},m=>{state.boards=m.boards;rank()});
  }
  function rank(key){
    if(key)state.tab=key-2;
    const mode=['SPRINT','CUPS','MONTE'][state.tab];
    const rows=state.boards[mode];
    screen(mode+'   /   TOP 10',state.tab?'累计猜中 · 单局最高':'通关用时 · 越短越好');
    labels('返回','冲刺','三杯','找 A');
    if(!rows.length)text('等你来创下首个纪录',160,156,21);
    rows.forEach((r,i)=>{
      text(i+1,37,70+20*i,15,gold);
      text(r.name,125,70+20*i,15,cream,140);
      text(state.tab?r.value+' 分':speed(r.value),250,70+20*i,15,green,90);
    });
  }
  function press(n){
    const s=state;
    if(n===1){
      if(s.mode==='MENU')return start();
      return home();
    }
    if(s.busy||pad[n-1].disabled)return;
    if(s.finished)return start();
    switch(s.mode){
      case 'MENU':
        if(n===4){
          s.mode='SLEEP';labels('唤醒');g.fillStyle='#090d13';g.fillRect(0,0,320,320);
          text('按 1 唤醒',160,160,17,'#aaa');list.replaceChildren();
          explain('SLEEP','休眠中','按红色按钮返回主菜单。');note.textContent='';return;
        }
        menu=(menu+(n===2?10:1))%11;return home();
      case 'LEARN':s.i=n===4?0:(s.i+(n===2?51:1))%52;return study();
      case 'QUIZ':
        if(n===4)s.reveal=!!s.side;
        else{s.side=n;s.i=rand(52);s.reveal=false}
        return study();
      case 'CUT':
        if(n===4)s.reveal=s.left!=null&&s.right!=null&&!s.reveal;
        else{s[n===2?'left':'right']=rand(52);s.reveal=false}
        return study();
      case 'SPRINT':return sprint(n-2);
      case 'ORDER':return order(n-2);
      case 'HILO':return hilo(n);
      case 'CUPS':case 'MONTE':return pick(n-2);
      case 'BOARD':return rank(n);
      default:return settings(n);
    }
  }
  pad.forEach((b,i)=>b.onclick=()=>press(i+1));
  $('[data-close]').onclick=()=>dialog.close();
  $('[data-home]').onclick=home;
  $('[data-board]').onclick=board;
  dialog.addEventListener('close',()=>{stop();reset()});
  window.addEventListener('keydown',e=>{
    if(!dialog.open||e.ctrlKey||e.metaKey||e.altKey||e.key==='Escape')return;
    e.stopImmediatePropagation();
    const match=/^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if(!match)return;
    e.preventDefault();
    const b=pad[+match[1]-1];
    if(!e.repeat&&!b.disabled){
      b.animate([{transform:'translateY(4px)'},{transform:'none'}],135);
      click();press(+match[1]);
    }
  },true);
  return {get open(){return dialog.open},show(){home();dialog.showModal()},close(){dialog.close()},receive};
}
