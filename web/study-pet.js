// Dreamina 자세 원화를 기준으로 관절과 발의 접지점을 매 프레임 계산한다.
(()=>{
  const {sin,cos,PI,abs,min,max}=Math, tau=2*PI;
  const rand=(lo,hi)=>lo+Math.random()*(hi-lo);
  const clamp=(x,lo,hi)=>min(hi,max(lo,x));
  const ease=x=>x*x*(3-2*x);
  const mix=(a,b,u)=>a+(b-a)*u;

  window.studyPet=(hero,celebrate)=>{
    const stage=hero.querySelector('.sp-cat');
    const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
    if(!stage||!c)return;
    const pet=document.createElement('button');
    pet.type='button';pet.className='sp-pet';
    pet.setAttribute('aria-label','인스텝 고양이 쓰다듬기');
    stage.append(canvas,pet);stage.classList.add('live');
    const key='instep.cat.'+document.getElementById('study').dataset.reader;
    let bond=0;
    try{bond=clamp(Number(localStorage.getItem(key))||0,0,1);}catch{}
    let w,h,scale,book,floor,x,from,to,startY,endY,y,raf,last=0,time=0,elapsed=0,span=2;
    let state='sit',energy=.85,curiosity=.6,dir=-1,facing=-1,phase=0,lastPlay=0;
    let px,py,seen=-20,nextChase=0,awake=true,disposed=false,perched=true,party=0;
    const events=new AbortController(),opts={signal:events.signal};
    const low=()=>min(w/2,56*scale);
    const high=()=>max(w/2,w-low());
    const bounded=v=>clamp(v,low(),high());
    const stride=()=>38*scale;
    function resize(){
      const old=w;
      w=stage.clientWidth;h=stage.clientHeight;
      if(!w||!h)return;
      const density=min(2.5,devicePixelRatio||1);
      canvas.width=Math.round(w*density);canvas.height=Math.round(h*density);
      c.setTransform(density,0,0,density,0,0);
      scale=min(h/158,w/245,1.15);
      book=bounded(w*.64);floor=h-10*scale;
      if(old&&x!=null){
        x=bounded(x*w/old);from=bounded(from*w/old);to=bounded(to*w/old);
        if(perched)x=from=to=book;
      }else x=from=to=book;
      startY=endY=y=perched?47:0;
      if(state==='leap'){if(perched)x=book;begin('sit',1);}
      if(!old)begin('sit',1.5);
      if(!old&&celebrate){party=1.55;begin('cheer',1.15);}
    }
    function begin(name,duration,target=x,height=y){
      state=name;span=duration;elapsed=0;from=x;to=bounded(target);startY=y;endY=height;
      if(abs(to-from)>2)dir=Math.sign(to-from);
      stage.dataset.action=name;
    }
    function walk(target,fast=false){
      target=bounded(target);
      const distance=abs(target-x);
      if(distance<12*scale)return begin('look',rand(1,2));
      begin(fast?'chase':'walk',.34+distance/(scale*(fast?133:rand(46,76))),target);
    }
    function leap(up){
      const side=x>book?1:-1;
      const target=up?book:(high()-book>100*scale&&Math.random()<.35?high():book-rand(85,140)*scale);
      if(up&&abs(x-book)>145*scale){walk(book+side*100*scale);return;}
      begin('leap',.93, target,up?47:0);
    }
    function choose(){
      const hour=new Date().getHours(),night=hour>=18||hour<6;
      const idle=time-lastPlay;
      if(state==='nap'){energy=1;begin('stretch',2.9);return;}
      if(state==='doze'){begin('nap',rand(9,19));return;}
      if(energy<.17||idle>55&&state!=='stretch'&&Math.random()<.55){
        lastPlay=time;begin('doze',2.1);return;
      }
      if(time-seen<2&&time>nextChase&&Math.random()<curiosity+bond*.2){
        nextChase=time+rand(3,6);
        if(perched)leap(false);else walk(px,true);
        return;
      }
      const choices=[
        ['sit',1.1,1.4,3.6],['look',1.5,1,2.6],['groom',1.2,2.6,4.8],
        ['knead',perched?1.8:.7,2.2,4],['stretch',.9,2.1,3.5],['sniff',1,1.4,2.7],
        ['roll',perched?0:.8,2.3,3.3],['hunt',curiosity*(night?3:1.8),1.4,2.3],
        ['doze',night?.12:.48,2,3],['walk',perched?0:night?4.8:3.8],
        ['leap',perched?4:1.7]
      ].filter(([name])=>name!==state);
      let n=rand(0,choices.reduce((v,a)=>v+a[1],0));
      const [name,,a,b]=choices.find(item=>(n-=item[1])<=0)||choices[0];
      if(name==='leap')return leap(!perched);
      if(name==='walk'){
        const mid=(low()+high())/2;
        return walk(x<mid?rand(mid,high()):rand(low(),mid));
      }
      begin(name,rand(a,b));
    }

    function grad(x1,y1,x2,y2,colors){
      const g=c.createLinearGradient(x1,y1,x2,y2);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
    }
    function oval(x,y,a,b,fill,rotation=0){
      c.beginPath();c.ellipse(x,y,a,b,rotation,0,tau);c.fillStyle=fill;c.fill();
    }
    function ball(x,y,a,b,dim=false,rot=0){
      c.save();c.translate(x,y);c.rotate(rot);c.scale(a,b);
      const g=c.createRadialGradient(-.34,-.65,.05,0,-.3,1.3);
      const shades=dim?['#e7e7ea','#b6b6bf','#858791','#676a72']:['#fff','#eeeff3','#c4c5cb','#94959e','#e3e5ea'];
      shades.forEach((color,i)=>g.addColorStop(i/(shades.length-1),color));
      oval(0,0,1,1,g);c.restore();
    }
    function fill(d,color){c.fillStyle=color;c.fill(new Path2D(d));}
    function tube(points,r,dim=false){
      const p=new Path2D();p.moveTo(points[0],points[1]);p.bezierCurveTo(...points.slice(2));
      c.lineCap='round';
      for(const [offset,width,color] of [[0,2,'#92949d'],[-.13,1.78,'#c6c7ce'],[-.33,1.29,'#e6e7ec'],[-.56,.58,'#fafafa']]){
        c.save();if(dim)c.globalAlpha*=.68;
        c.translate(-.16*r,offset*r);c.strokeStyle=color;c.lineWidth=r*width;c.stroke(p);c.restore();
      }
    }
    function star(x,y,r,angle){
      c.save();c.translate(x,y);c.rotate(angle);c.scale(r,r);c.shadowBlur=10;c.shadowColor='#eef5ffa0';
      fill('M0 -1 Q.12 -.12 1 0 Q.12 .12 0 1 Q-.12 .12 -1 0 Q-.12 -.12 0 -1',grad(-1,0,1,0,['#9199ad','#fff','#969aa8']));
      c.restore();
    }
    function books(){
      c.save();c.translate(book,floor);c.scale(scale,scale);
      oval(0,0,78,7,'#0005');
      for(let i=0;i<3;i++){
        c.save();c.translate([0,-4,3][i],-3-i*14);c.rotate([-.035,.04,-.025][i]);
        const width=118-i*9,l=-width/2;
        c.beginPath();c.roundRect(l,-15,width,15,4);
        c.fillStyle=grad(l,0,l+width,0,i===1?['#a9acb6','#fbfbff','#7a7c88','#bfc0c6']:['#12141b','#4c505a','#101218','#494c57']);c.fill();
        c.fillStyle=grad(0,-13,0,-2,['#797b85','#ededf2','#93949d']);c.fillRect(l+width*.36,-12,width*.64,10);
        c.fillStyle='#fff7';c.fillRect(l+3,-15,width-5,1);
        c.restore();
      }
      c.restore();
    }
    function head(cx,cy,tilt,turn,twitch){
      c.save();c.translate(cx,cy);c.rotate(tilt);
      for(const sign of [-1,1]){
        c.save();c.scale(sign,1);c.translate(16,-14);c.rotate(.17+sign*twitch);
        fill('M-12 -2 Q-1 -15 5 -16 Q10 -17 8 6Z',grad(0,-16,7,3,['#fff','#d2d3da','#91939c']));
        fill('M-8 -3 Q1 -13 4 -13 Q7 -11 6 2Z',grad(-3,-9,6,0,['#888b97','#e1e1e6','#fff']));
        c.restore();
      }
      ball(0,0,26,21);
      oval(-10,-12,9,2.6,'#ffffffaf',-.32);oval(21,1,1.3,5,'#ffffff8c',.14);
      c.translate(4*turn,.5);c.scale(1-.19*abs(turn),1);
      fill('M-22 2 C-15 16 6 16 15 1 L11 0 L21 -5 L20 6 L17 4 C7 21 -17 19 -22 2Z','#202127');
      c.restore();
    }

    function draw(){
      const t=clamp(elapsed/span,0,1),pulse=sin(PI*t),blend=ease(min(1,t*5,(1-t)*5));
      const pose=name=>state===name?blend:0;
      const moving=pose('walk')+pose('chase'),jump=pose('leap'),stretch=pose('stretch');
      const sniff=pose('sniff'),nap=state==='nap'?ease(min(1,(1-t)*5)):state==='doze'?ease(t):0;
      const roll=pose('roll'),groom=pose('groom'),rub=pose('rub'),hunt=pose('hunt');
      const lean=moving+jump+stretch+sniff+nap+roll,d=facing;
      const near=time-seen<1.8,look=near?clamp((px-x)/(65*scale),-1,1):d;
      const breath=sin(time*3)*.9,step=sin(tau*phase);
      const hip=-15*d*lean,shoulder=14*d*lean;
      const back=-20-7*lean+13*nap-6*stretch+breath;
      const chest=-25-4*lean+16*stretch+17*nap+9*sniff+breath+moving*abs(step)*2;
      const hx=d*(22*lean+5*groom)+3*look,hy=chest+mix(-25,-15,lean)+6*nap+3*sniff+groom*(4+3*sin(time*7));
      const lift=24*pulse*jump+pose('cheer')*16*abs(sin(tau*t));
      c.clearRect(0,0,w,h);
      books();
      c.save();c.translate(book,floor-59*scale);c.scale(scale,scale);
      c.rotate(-.27);
      c.strokeStyle='#dfe8ff45';c.lineWidth=.65;
      c.beginPath();c.ellipse(0,0,95,33,0,0,tau);c.stroke();
      for(const a of [time*.55,time*.55+PI])star(95*cos(a),33*sin(a),5+sin(time*2+a),a);
      c.restore();
      if(near)star(px,py,5*scale,time);
      c.save();c.translate(x,floor-y*scale);c.scale(scale,scale);
      oval(0,0,32+lean*10,4,'#0005');
      c.translate(0,-lift);
      if(roll){const angle=ease(t)*tau;
        const clearance=max(0,hx*sin(angle)+(hy+29)*cos(angle)+3);
        c.translate(0,-29-clearance);c.rotate(angle);c.translate(0,29);}
      const wag=sin(time*2.4)*9*(1-nap);
      tube([hip,back+7,hip-35*d,-1,-49*d,-27-wag,-36*d,-32-wag+nap*29],5);
      function leg(front,far){
        const p=phase+(front?.22:0)+(far?.5:0),cycle=p%1;
        const foot=cycle<.6?(.3-cycle):.3*(2*ease((cycle-.6)/.4)-1);
        const reach=front?stretch*14+groom*9+hunt*14:0;
        const fx=(front?shoulder:hip)+d*(reach+(front?4:-5)+(far?-7:6)+moving*38*foot);
        let fy=-4-moving*8*max(0,sin((cycle-.6)/.4*PI))-jump*10;
        if(front)fy-=pose('knead')*8*max(0,(far?-1:1)*sin(time*8));
        if(front&&!far)fy-=groom*(24+6*sin(time*7))+hunt*(27+8*sin(time*9));
        const ax=front?shoulder:hip,ay=front?chest:back;
        tube([ax,ay,ax-d*5,ay+9,fx-d*4,fy,fx,fy],5.5,far);
        ball(fx,fy,7,4.6,far);
      }
      leg(false,true);leg(true,true);
      ball(hip,back,17,18-5*nap);
      ball((hip+shoulder)/2,(back+chest)/2,16+14*lean,17-5*nap,false,Math.atan2(chest-back,shoulder-hip||.01));
      ball(shoulder,chest,15,16-4*nap);
      leg(false,false);
      if(!groom&&!hunt)leg(true,false);
      if(nap)tube([-24*d,-10,-35*d,0,-7*d,-3,10*d,-5],5);
      const tilt=pose('look')*.25*sin(4*t)+rub*.36*sin(9*t)+groom*.16*sin(time*7)+nap*.26;
      head(hx+rub*6*sin(9*t),hy,tilt,look*.7,.23*max(0,sin(time*4))**12);
      if(groom||hunt)leg(true,false);
      if(hunt)star(d*(32+7*sin(time*9)),-37+8*cos(time*9),6*hunt,time);
      if(party>0||rub){
        for(let i=0;i<6;i++)star(43*cos(i+time),-36+32*sin(i+time),6*max(rub,min(1,party*2)),time);
      }
      c.restore();
      pet.style.cssText='left:'+(x-34*scale)+'px;top:'+(floor-(y+lift+80)*scale)+'px;width:'+68*scale+'px;height:'+80*scale+'px';
    }
    function frame(now){
      if(disposed||!awake||document.hidden)return;
      raf=requestAnimationFrame(frame);
      if(!w||!h||now-last<31)return;
      const dt=min(.065,(now-last)/1000);last=now;
      time+=dt;elapsed+=dt;party=max(0,party-dt);
      const prev=x;
      x=mix(from,to,ease(min(1,elapsed/span)));
      y=mix(startY,endY,ease(min(1,elapsed/span)));
      phase+=abs(x-prev)/stride();
      facing=mix(facing,dir,min(1,dt*10));
      energy=clamp(energy-dt*(state==='walk'?.046:.012),0,1);
      curiosity=clamp(curiosity+dt*(state==='hunt'?-.15:.04),.25,1);
      if(elapsed>=span){perched=endY===47;choose();}
      draw();
    }
    function resume(){
      cancelAnimationFrame(raf);last=performance.now();frame(last);
    }
    stage.addEventListener('pointermove',event=>{
      const rect=stage.getBoundingClientRect();
      px=event.clientX-rect.left;py=event.clientY-rect.top;
      seen=lastPlay=time;
      if(state==='nap'){energy=.9;begin('stretch',1.6);}
    },opts);
    stage.addEventListener('pointerleave',()=>{seen=-20;},opts);
    pet.addEventListener('click',()=>{
      lastPlay=time;bond=min(1,bond+.05);energy=.95;
      try{localStorage.setItem(key,String(bond));}catch{}
      if(state==='leap'||state==='roll'){party=1.2;return;}
      begin(!perched&&Math.random()<.35?'roll':'rub',1.85);
    },opts);
    document.addEventListener('visibilitychange',resume,opts);
    const size=new ResizeObserver(resize);
    const visibility=new IntersectionObserver(([entry])=>{awake=entry.isIntersecting;resume();});
    resize();size.observe(stage);visibility.observe(stage);
    return ()=>{disposed=true;cancelAnimationFrame(raf);events.abort();size.disconnect();visibility.disconnect();};
  };
})();
