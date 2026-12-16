// Locally synthesized, cached mono effects. No network requests or microphone.
(function(){
  'use strict';
  const toggle=document.getElementById('soundToggle'), slider=document.getElementById('soundVolume');
  const percent=document.getElementById('soundPercent');
  const Audio=window.AudioContext||window.webkitAudioContext;
  let ctx,master,bus,volume=55,muted=false,active=0;
  try{
    const saved=JSON.parse(localStorage.getItem('mw.sfx.v1')||'{}');
    if(Number.isFinite(saved.volume))volume=Math.max(0,Math.min(100,saved.volume));
    muted=saved.muted===true;
  }catch{}
  const cache=new Map(), last=new Map();
  const gain=()=>muted||document.hidden?0:volume/100;
  function update(persist=false){
    slider.value=volume;
    percent.textContent=volume+'%';
    toggle.textContent=Audio?(muted||!volume?'音效关':'音效开'):'不支持音效';
    toggle.setAttribute('aria-pressed',String(!!Audio&&!muted&&volume>0));
    toggle.disabled=slider.disabled=!Audio;
    if(!gain())stopEngine();
    if(master)master.gain.setTargetAtTime(gain(),ctx.currentTime,.012);
    if(persist)try{localStorage.setItem('mw.sfx.v1',JSON.stringify({muted,volume}));}catch{}
  }
  function unlock(){
    if(!Audio||!gain())return;
    try{
      if(!ctx||ctx.state==='closed'){
        ctx=new Audio({latencyHint:'interactive'});
        master=ctx.createGain();master.gain.value=gain();
        bus=ctx.createDynamicsCompressor();
        bus.threshold.value=-12;bus.knee.value=12;bus.ratio.value=6;
        bus.attack.value=.004;bus.release.value=.18;
        bus.connect(master);master.connect(ctx.destination);
      }
      if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
    }catch{ctx=null;master=null;bus=null;}
  }
  const motifs={
    doubleFlip:[659,988,1318],fan:[440,587,880],pull:[784,523,330],forced:[330,660,988,1320],
    dove:[1046,880,659],bonfire:[196,293,392],snowfall:[1568,1319,1175,988],ribbon:[740,988,740],
    foretell:[880,1319,1760],summon:[247,370,494,740],hypnosis:[740,554,370],suggestion:[523,659,784,1046],
    taunt:[294,220],aforce:[330,494,660],muscle:[196,247,294],skill:[523,784],
    star:[1175,1568],heart:[784,988],mind:[494,740],moon:[880,1320],lightning:[1760,880,1976],white:[659,988],blue:[740,1109],red:[392,784],
    dodge:[988,1480],heal:[523,784,1046],critical:[1175,1760],coin:[1318,1976]
  };
  // Build each short sample once. Swept pitched partials + two filtered noise bands.
  function sample(key){
    if(cache.has(key))return cache.get(key);
    const rate=ctx.sampleRate;
    const seconds=key==='jump'?.275:key==='land'?.145:key==='step'?.165:key==='click'?.09:key==='hurt'?.29:key==='hit'?.17:key==='cast'?.2:.64;
    const buffer=ctx.createBuffer(1,Math.ceil(seconds*rate),rate), data=buffer.getChannelData(0);
    function layer(start,dur,from,to,amp,noise=false,attack=.004){
      let phase=0, low=0,high=0;
      const offset=Math.round(rate*start),length=Math.min(data.length-offset,Math.floor(rate*dur));
      for(let i=0;i<length;i++){
        const t=i/rate,u=i/length,f=from*Math.pow(to/from,u);
        const env=Math.min(1,t/attack)*Math.pow(1-u,2)*Math.exp(-2.6*u);
        let v;
        if(noise){
          const x=Math.random()*2-1;
          low+=(x-low)*(1-Math.exp(-6.283*f/rate));
          high+=(x-high)*(1-Math.exp(-1.6*f/rate));
          v=(low-high)*2.2;
        }else{phase+=6.283*f/rate;v=Math.sin(phase);}
        data[offset+i]+=amp*env*v;
      }
    }
    switch(key){
      case 'click':
        layer(0,.054,990,680,.21);layer(.014,.068,1480,1310,.08);break;
      case 'jump':
        // Shoe push-off, rising air and a short, bright magic overtone.
        layer(0,.079,182,97,.21);
        layer(.006,.23,520,4100,.36,true,.025);
        layer(.016,.238,335,1040,.24,false,.028);
        layer(.065,.19,730,1510,.097,false,.016);break;
      case 'land':
        layer(0,.13,156,66,.28);
        layer(.003,.112,2350,470,.25,true);
        layer(.026,.107,102,64,.12);break;
      case 'step':
        layer(0,.086,178,78,.18);layer(.001,.12,1600,460,.26,true);
        layer(.046,.112,3600,820,.085,true);break;
      case 'hurt':
        layer(0,.25,206,48,.48);layer(.002,.18,1600,300,.46,true);
        layer(.026,.25,109,64,.2);break;
      case 'hit':case 'critical':
        layer(0,.112,3800,900,.36,true);layer(.004,.135,385,108,.34);break;
      case 'cast':case 'blue':case 'white':case 'red':case 'lightning':case 'star':case 'heart':case 'mind':case 'moon':
        if(key==='lightning')for(let i=0;i<3;i++)layer(i*.048,.085,7400,280,.6,true);
        layer(0,.17,560,5200,.38,true,.028);layer(.01,.13,460,1260,.092);
        layer(.025,.1,4200,2100,.16,true);break;
      case 'fan':case 'doubleFlip':
        for(let i=0;i<3;i++)layer(i*.052,.12,4900,950,.32,true);break;
      case 'bonfire':case 'smoke':case 'pull':
        layer(0,.54,200,1850,.46,true,.045);layer(.07,.34,940,150,.3,true);break;
      case 'dove':case 'snowfall':case 'ribbon':
        layer(.01,.4,2900,600,.27,true,.024);break;
    }
    const notes=motifs[key]||[];
    notes.forEach((hz,i)=>{
      const at=i*.066;
      layer(at,.36,hz,hz*.998,.168,false,.006);
      layer(at,.21,hz*2.005,hz*2,.044);
      layer(at+.072,.33,hz,hz*.999,.038);
    });
    cache.set(key,buffer);
    return buffer;
  }
  // One seamless mono loop for the local race car. Firing pulses, a little
  // crank wobble and filtered exhaust noise keep it audible on phone speakers.
  let motor=null;
  function engineBuffer(){
    if(cache.has('engine'))return cache.get('engine');
    const n=Math.round(ctx.sampleRate*.5);
    const buffer=ctx.createBuffer(1,n,ctx.sampleRate),data=buffer.getChannelData(0);
    let low=0,mid=0;
    for(let i=0;i<n;i++){
      const a=2*Math.PI*i/n;
      const phase=24*a+.16*Math.sin(3*a)+.06*Math.sin(7*a);
      const noise=Math.random()*2-1;
      mid+=.23*(noise-mid);low+=.045*(noise-low);
      const exhaust=(mid-low)*Math.min(1,i/96,(n-1-i)/96);
      const beat=.78+.16*Math.cos(phase)+.06*Math.sin(phase/2);
      data[i]=beat*(.27*Math.sin(phase)+.29*Math.sin(2*phase)+.13*Math.sin(3*phase+.3)
        +.09*Math.sin(5*phase)+.05*Math.sin(8*phase)+.48*exhaust);
    }
    cache.set('engine',buffer);
    return buffer;
  }
  function stopEngine(){
    if(!motor)return;
    const {src,trim}=motor,at=src.context.currentTime;
    motor=null;
    trim.gain.setTargetAtTime(0,at,.018);
    src.stop(at+.1);
  }
  function engine(speed,throttle=0){
    if(!Number.isFinite(speed)||!gain()||ctx?.state!=='running'){
      stopEngine();return;
    }
    const at=ctx.currentTime;
    if(!motor){
      const src=ctx.createBufferSource(),trim=ctx.createGain();
      src.buffer=engineBuffer();src.loop=true;
      src.playbackRate.value=.82;trim.gain.value=0;
      src.connect(trim);trim.connect(bus);
      src.onended=()=>{src.disconnect();trim.disconnect();};
      src.start();motor={src,trim};
    }
    const v=Math.min(1,Math.abs(speed)/19),load=Math.min(1,Math.abs(throttle));
    const pitch=.82+1.95*v+.33*load;
    const level=.14+.13*v+.15*load;
    motor.src.playbackRate.setTargetAtTime(pitch,at,.09);
    motor.trim.gain.setTargetAtTime(level,at,.055);
  }

  function play(key,level=1,pitch=1){
    if(!ctx||!gain()||active>=16||!Number.isFinite(level)||level<=0||ctx.state==='closed')return;
    if(ctx.state!=='running' && (!['click','jump'].includes(key)||active))return;
    const now=performance.now();
    const interval=key==='step'?140:key==='hurt'?75:key==='click'?28:55;
    if(now-(last.get(key)??-Infinity)<interval)return;
    last.set(key,now);
    const src=ctx.createBufferSource(), trim=ctx.createGain();
    src.buffer=sample(key);
    src.playbackRate.value=pitch;
    trim.gain.value=Math.min(1,level);
    src.connect(trim);trim.connect(bus);
    active++;
    src.onended=()=>{active--;src.disconnect();trim.disconnect();};
    src.start();
  }
  toggle.addEventListener('click',()=>{
    muted=!!volume&&!muted;
    if(!volume)volume=55;
    unlock();update(true);if(!muted)play('click');
  });
  slider.addEventListener('input',()=>{
    volume=Number(slider.value);muted=false;unlock();update(true);
  });
  slider.addEventListener('change',()=>play('click'));
  document.addEventListener('visibilitychange',()=>update());
  const pressOnly='#classBtns button,#specialBtns button,#btnCast,#abBasic';
  for(const name of ['pointerdown','pointerup','keydown','touchend','click']){
    document.addEventListener(name,e=>{
      if(!e.isTrusted)return;
      if(!ctx||ctx.state!=='running')unlock();
      if(name!=='click'&&name!=='pointerdown')return;
      const b=e.target.closest?.('button,[role="button"]');
      if(!b||b===toggle||b.id==='btnJump'||b.id==='abJump'||b.disabled||b.getAttribute('aria-disabled')==='true')return;
      if(name==='pointerdown'?e.button===0&&b.matches(pressOnly):(!b.matches(pressOnly)||!e.detail))play('click');
    },{capture:true,passive:true});
  }
  window.addEventListener?.('pagehide',stopEngine);
  let distance=0,side=1;
  function walk(meters,running){
    if(!meters||meters>1){distance=0;return;}
    distance+=meters;
    const stride=running?2.65:2.07;
    if(distance<stride)return;
    distance%=stride;side*=-1;
    play('step', running ? 0.47 : 0.37,1+side*.05+Math.random()*.045+(running?.09:0));
  }
  update();
  window.MagicSounds=Object.freeze({walk,play,engine,stopEngine,skill:(id,level)=>play(Object.hasOwn(motifs,id)?id:'skill',level),
    cast:(fx,level)=>play(['moon','heart','star','mind','white','red','blue','lightning'].includes(fx)?fx:'cast',level,.98+Math.random()*.04)});
})();
