'use strict';
const $ = id => document.getElementById(id);
function resizeQuestion(){
  const field=$('question');
  if(!field.getClientRects().length)return;
  const limit=Math.min(180,Math.max(80,window.innerHeight*.22));
  field.style.height='auto';
  const desired=field.scrollHeight;
  field.style.height=Math.max(34,Math.min(desired,limit))+'px';
  field.style.overflowY=desired>limit?'auto':'hidden';
}
function setQuestion(value){$('question').value=value;resizeQuestion();}
const names = {python:'파이썬', task:'git,github 작업순서', command:'git 명령어'};
let resourceView=null,featureLoading=false;
let current = 'python', csrf = '', workspace = null, examples = {}, history = [], busy = false, generation = 0;
function notice(message='', error=false){
  $('notice').textContent=message;$('notice').classList.toggle('error',error);
  const state=error?'error':busy||featureLoading?'busy':message.includes('저장')?'saved':'ready';
  $('motion-state').dataset.state=state;
  $('motion-state').querySelector('.island-label').textContent=error?'다시 확인해 주세요':featureLoading?'학습 준비 중':busy?'생각을 정리하는 중':state==='saved'?'기록에 담았어요':'학습 준비';
}
function updateNavLens(){
  const active=document.querySelector('.nav-items button.active');
  if(active){
    const icon=active.querySelector('.nav-icon');
    $('nav-lens').style.setProperty('--lens-y',(active.offsetTop+(active.offsetHeight-icon.offsetHeight)/2)+'px');
    $('nav-lens').style.setProperty('--lens-size',icon.offsetWidth+'px');
  }
}
async function api(url, body){
  const response=await fetch(url,{credentials:'same-origin',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-CSRF-Token':csrf}:{},body:body?JSON.stringify(body):undefined});
  const data=await response.json().catch(()=>({error:'서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'}));
  if(response.status===401){workspace=null;showLogin(true);}
  if(!response.ok)throw new Error(data.error||'요청을 처리하지 못했습니다.');
  return data;
}
function showLogin(configured){$('app').hidden=true;featureLoading=false;++generation;$('login').hidden=false;if(!configured){$('login-status').textContent='로그인 연결을 준비하고 있어요. 잠시 후 다시 접속해 주세요.';document.querySelector('.google').setAttribute('aria-disabled','true');}}
function element(tag, className, text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
// 모델 출력은 HTML로 삽입하지 않습니다. 코드·강조 등 허용한 서식만 DOM으로 만듭니다.
function inline(parent,text){
  const tokens=text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  for(const token of tokens){if(token.startsWith('`')&&token.endsWith('`'))parent.append(element('code','',token.slice(1,-1)));else if(token.startsWith('**')&&token.endsWith('**'))parent.append(element('strong','',token.slice(2,-2)));else parent.append(document.createTextNode(token));}
}
function markdown(parent,text){
  let code=null, lines=[];
  for(const line of text.split('\n')){
    if(line.trim().startsWith('```')){if(code){code.textContent=lines.join('\n');lines=[];code=null;}else{const pre=element('pre');code=element('code');pre.append(code);parent.append(pre);}continue;}
    if(code){lines.push(line);continue;}
    if(!line.trim())continue;
    const heading=/^#{1,6}\s+(.+)/.exec(line);
    const el=element(heading?'h3':'p');inline(el,heading?heading[1]:line);parent.append(el);
  }
  if(code)code.textContent=lines.join('\n');
}
function renderAnswer(text, first=false){
  const container=$('conversation');
  const sections=text.split(/^###\s+/m);
  if(first&&sections.length>=3){
    if(sections[0].trim()){const intro=element('div','assistant-message');markdown(intro,sections[0]);container.append(intro);}
    const grid=element('div','answer-grid');
    for(const section of sections.slice(1)){const line=section.indexOf('\n');const card=element('section','answer-card');card.append(element('h3','',line<0?section:section.slice(0,line)));markdown(card,line<0?'':section.slice(line+1));grid.append(card);}container.append(grid);
  }else{const message=element('div','assistant-message');markdown(message,text);container.append(message);}
}
function render(){
  const container=$('conversation');container.replaceChildren();
  if(featureLoading||!workspace){
    container.append(window.instepSplash.create(featureLoading?'학습 기록을 불러오는 중…':busy?'설명을 정리하고 있어요.':'질문을 입력해 학습을 시작해 보세요.'));
  }
  else{container.append(element('div','user-message',workspace.source));if(current==='python'){workspace.history.forEach((item,index)=>{if(item.role==='user')container.append(element('div','user-message',item.content));else renderAnswer(item.content,index===0);});}else renderAnswer(workspace.answer,true);}
  $('mode').hidden=current!=='python';$('mode').querySelector('[value=follow]').disabled=!workspace;
  $('mode').value=workspace&&current==='python'?'follow':'new';
}
function resourceButton(label,input){const button=element('button','resource-button',label);button.title=input;button.onclick=()=>{if(busy)return;setQuestion(input);ask(false);if(innerWidth<=1180)setResources(false);};return button;}
function renderResources(){
  const filter=$('filter').value.toLowerCase();$('examples').replaceChildren();$('history').replaceChildren();
  for(const [category,items] of Object.entries(examples)){
    const section=element('details','example-category');section.open=true;
    const summary=element('summary','',category),options=element('div','example-options');let count=0;
    for(const item of items){
      const [label,input]=Array.isArray(item)?item:[item,item];
      if((label+' '+input).toLowerCase().includes(filter)){options.append(resourceButton(label,input));count++;}
    }
    if(count){summary.append(element('span','category-count',String(count)));section.append(summary,options);$('examples').append(section);}
  }
  if(!$('examples').children.length)$('examples').append(element('p','muted',featureLoading?'예시를 불러오는 중…':'검색어에 맞는 예시가 없어요.'));
  const visible=history.filter(input=>input.toLowerCase().includes(filter));
  for(const input of visible){
    const button=resourceButton('',input),reopen=button.onclick;
    button.classList.add('history-card');
    const isCurrent=!!workspace&&workspace.source.trim()===input.trim();
    button.classList.toggle('is-current',isCurrent);
    const meta=element('span','history-card-meta');meta.append(element('span','',names[current]));
    if(isCurrent)meta.append(element('span','history-current-label','현재 학습'));
    const lines=input.trim().split('\n');
    button.append(meta,element('span','history-card-title',lines[0].slice(0,160)));
    if(lines.length>1)button.append(element('code','history-preview',lines.slice(0,3).map(line=>line.slice(0,120)).join('\n')));
    const action=element('span','history-card-action',isCurrent?'이어서 보기':'저장한 해설 다시 보기');
    action.append(element('span','','↗'));button.append(action);
    button.onclick=()=>{
      if(busy)return;
      if(workspace&&workspace.source.trim()===input.trim()){
        $('conversation').scrollTop=0;notice();
        if(innerWidth<=1180)setResources(false);$('question').focus();
      }else reopen();
    };
    $('history').append(button);
  }
  if(!visible.length){
    const empty=element('div','history-empty');
    empty.append(element('strong','',featureLoading?'학습 기록을 불러오는 중…':history.length?'찾는 질문이 없어요.':'첫 질문부터 차곡차곡.'),element('p','',history.length?'다른 키워드로 검색해 보세요.':'질문하고 나면 이곳에서 저장한 해설을 다시 볼 수 있어요.'));
    if(!history.length){const start=element('button','history-start','필수 예시로 시작하기');start.onclick=()=>switchResourceView('examples');empty.append(start);}
    $('history').append(empty);
  }
  $('history-count').textContent=String(history.length);
  $('example-count').textContent=String(Object.values(examples).reduce((sum,items)=>sum+items.length,0));
  $('history-summary').textContent=filter?visible.length+'개의 검색 결과':history.length+'개의 저장한 질문';
  const view=resourceView||(history.length?'history':'examples');
  for(const name of ['examples','history']){
    const selected=view===name,tab=$('resource-tab-'+name);
    tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
    $('resource-'+name).hidden=!selected;
  }
  $('filter').placeholder=view==='history'?'저장한 질문에서 찾기':'필수 예시에서 찾기';
  $('resource-context').textContent=view==='history'?names[current]+'에서 저장한 질문을 다시 열어 보세요.':names[current]+'의 필수 예시를 골라 바로 질문하세요.';

}
function setBusy(value){
  busy=value;const locked=busy||featureLoading;
  $('app').classList.toggle('is-thinking',busy);
  for(const id of ['send','paste','mode'])$(id).disabled=locked;
  $('question').readOnly=busy;
  document.querySelectorAll('[data-feature]').forEach(el=>el.disabled=busy);
  document.querySelectorAll('.resource-button').forEach(el=>el.disabled=locked);
  $('composer').setAttribute('aria-busy',String(locked));
  if(!value)notice($('notice').textContent,$('notice').classList.contains('error'));
}
async function selectFeature(name){
  if(busy||!Object.hasOwn(names,name))return;
  const token=++generation,minimum=new Promise(resolve=>setTimeout(resolve,1000));
  featureLoading=true;current=name;workspace=null;examples={};history=[];
  $('feature-name').textContent=names[name];$('context-label').textContent=names[name];setQuestion('');$('filter').value='';
  document.querySelectorAll('[data-feature]').forEach(el=>{el.classList.toggle('active',el.dataset.feature===name);el.setAttribute('aria-current',el.dataset.feature===name?'page':'false');});
  render();renderResources();setBusy(false);requestAnimationFrame(updateNavLens);notice('학습 기록을 불러오는 중…');
  let data,error;
  try{data=await api('/api/state?feature='+name);}catch(failure){error=failure;}
  await minimum;
  if(token!==generation)return;
  featureLoading=false;
  if(data)({workspace,examples,history}=data);
  render();renderResources();setBusy(false);notice(error?error.message:'',!!error);
}
async function ask(follow){
  if(busy||featureLoading)return;const text=$('question').value;if(!text.trim()){setBusy(true);try{await api('/api/ask',{feature:current,text,follow:false});}catch(error){notice(error.message,true);}finally{workspace=null;render();renderResources();setBusy(false);}return;}if(text.length>12000){notice('입력은 12,000자 이내로 줄여 주세요.',true);return;}
  const token=++generation;setBusy(true);notice('답변을 만들고 있어요…');$('notice').classList.add('loading');
  if(!follow){workspace=null;render();}
  try{const data=await api('/api/ask',{feature:current,text,follow:!!follow});if(token!==generation)return;workspace=data.workspace;history=data.history;setQuestion('');render();renderResources();notice(data.cached?'저장한 답변을 불러왔어요.':'답변과 학습 기록을 저장했어요.');$('conversation').scrollTop=follow?$('conversation').scrollHeight:0;}
  catch(error){if(token===generation)notice(error.message,true);}
  finally{$('notice').classList.remove('loading');setBusy(false);$('question').focus();}
}
function setResources(open){$('app').classList.toggle('resources-open',open);$('expand-resources').setAttribute('aria-expanded',String(open));$('expand-resources').title=open?'필수 예시와 기록 접기':'필수 예시와 기록 펼치기';}
$('expand-resources').onclick=()=>setResources(!$('app').classList.contains('resources-open'));
$('expand-nav').onclick=()=>{const open=$('app').classList.toggle('nav-open');$('expand-nav').setAttribute('aria-expanded',String(open));$('expand-nav').setAttribute('aria-label',open?'메뉴 접기':'메뉴 펼치기');$('expand-nav').title=open?'메뉴 접기':'메뉴 펼치기';requestAnimationFrame(updateNavLens);};
document.querySelectorAll('[data-feature]').forEach(el=>el.onclick=()=>selectFeature(el.dataset.feature));
function switchResourceView(view){resourceView=view;$('filter').value='';renderResources();document.querySelector('.resource-scroll').scrollTop=0;}
for(const tab of document.querySelectorAll('[data-resource-view]')){
  tab.onclick=()=>switchResourceView(tab.dataset.resourceView);
  tab.onkeydown=event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    const view=event.key==='Home'?'examples':event.key==='End'?'history':tab.dataset.resourceView==='examples'?'history':'examples';
    switchResourceView(view);$('resource-tab-'+view).focus();
  };
}
$('filter').oninput=renderResources;
window.addEventListener('resize',()=>{updateNavLens();resizeQuestion();});
$('question').addEventListener('input',resizeQuestion);
if('ResizeObserver' in window){
  let lastQuestionWidth=-1;
  const questionLayout=new ResizeObserver(entries=>{const width=entries[0].contentRect.width;if(width!==lastQuestionWidth){lastQuestionWidth=width;resizeQuestion();}});
  questionLayout.observe($('question'));
}
$('composer').onsubmit=event=>{event.preventDefault();ask(current==='python'&&$('mode').value==='follow');};
$('question').onkeydown=event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();$('composer').requestSubmit();}};
$('paste').onclick=async()=>{try{const text=await navigator.clipboard.readText();if(!text.trim()){notice('클립보드가 비어 있어요. 코드를 복사해 주세요.',true);return;}if(text.length>12000){notice('붙여넣을 내용은 12,000자 이내로 줄여 주세요.',true);return;}setQuestion(text);await ask(false);}catch{notice('클립보드 권한을 확인하거나 입력창에 직접 붙여넣어 주세요.',true);$('question').focus();}};
const accountDialog=$('account-dialog');
let accountPopup=null,accountPoll=null,accountPending=false;
function finishAccountPopup(message=''){
  clearInterval(accountPoll);accountPoll=null;accountPopup=null;accountPending=false;
  $('account-switch').disabled=false;$('confirm-logout').disabled=false;
  $('account-status').textContent=message;
}
$('logout').onclick=()=>{if(busy)return;$('account-status').textContent='';accountDialog.showModal();};
$('account-cancel').onclick=()=>accountDialog.close();
accountDialog.addEventListener('click',event=>{if(event.target===accountDialog){const r=accountDialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)accountDialog.close();}});
$('account-switch').onclick=async()=>{
  if(accountPending)return;
  // Open during the click so browser popup blocking does not interrupt OAuth.
  accountPopup=window.open('about:blank','instep-account-switch','popup,width=500,height=680');
  if(!accountPopup){$('account-status').textContent='팝업을 허용한 뒤 다시 눌러 주세요.';return;}
  accountPending=true;$('account-switch').disabled=true;$('confirm-logout').disabled=true;
  $('account-status').textContent='Google 창에서 계정을 선택해 주세요. 현재 화면은 그대로 유지돼요.';
  try{
    const result=await api('/auth/switch',{});
    accountPopup.location.replace(result.url);
    accountPoll=setInterval(()=>{if(accountPopup&&accountPopup.closed)finishAccountPopup('전환 창이 닫혔어요. 현재 계정은 유지됩니다.');},750);
  }catch(error){if(accountPopup)accountPopup.close();finishAccountPopup(error.message);}
};
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==accountPopup||!accountPending||event.data?.type!=='instep-account-switch')return;
  if(event.data.status==='success'){
    finishAccountPopup();++generation;workspace=null;history=[];examples={};
    $('conversation').replaceChildren();$('history').replaceChildren();setQuestion('');
    $('app').hidden=true;location.reload();
  }else if(event.data.status==='cancelled')finishAccountPopup('계정 전환을 취소했거나 로그인하지 못했어요. 현재 계정은 유지됩니다.');
});
$('confirm-logout').onclick=async()=>{
  if(busy||accountPending)return;
  $('confirm-logout').disabled=true;
  try{await api('/auth/logout',{});workspace=null;history=[];examples={};$('conversation').replaceChildren();$('history').replaceChildren();setQuestion('');location.assign('/');}
  catch(error){$('account-status').textContent=error.message;$('confirm-logout').disabled=false;}
};
(async()=>{try{const data=await api('/api/session');csrf=data.csrf;if(!data.authenticated){showLogin(data.configured);if(new URLSearchParams(location.search).has('login'))$('login-status').textContent='로그인을 마치지 못했어요. Google로 로그인을 다시 눌러 주세요.';return;}$('login').hidden=true;$('app').hidden=false;await selectFeature('python');}catch{$('login').hidden=false;$('login-status').textContent='서버에 연결하지 못했어요. 잠시 후 새로고침해 주세요.';}})();

// 유리 표면의 반사광만 포인터를 따라 움직입니다. 텍스트·레이아웃은 움직이지 않습니다.
const glassSurfaces=document.querySelectorAll('#navigation,#resources,#composer,.google');
const glassMotion=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
for(const surface of glassSurfaces){
  let frame=0,point=null;
  surface.addEventListener('pointermove',event=>{
    if(!glassMotion.matches)return;
    const rect=surface.getBoundingClientRect();
    point=[(event.clientX-rect.left)/rect.width*100,(event.clientY-rect.top)/rect.height*100];
    if(!frame)frame=requestAnimationFrame(()=>{
      surface.style.setProperty('--glass-x',point[0].toFixed(1)+'%');
      surface.style.setProperty('--glass-y',point[1].toFixed(1)+'%');frame=0;
    });
  });
  const reset=()=>{cancelAnimationFrame(frame);frame=0;surface.style.removeProperty('--glass-x');surface.style.removeProperty('--glass-y');};
  surface.addEventListener('pointerleave',reset);
  glassMotion.addEventListener('change',reset);
}

// 사이드바 경계 바깥까지 별빛이 번지도록 작은 캔버스를 화면 위에 둡니다.
for(const button of document.querySelectorAll('#navigation .nav-items button,#logout')){
  const icon=button.querySelector('.nav-icon');
  const sky=document.createElement('canvas');
  const inward=button.id==='logout';
  sky.className=inward?'nav-galaxy inward':'nav-galaxy';
  sky.setAttribute('aria-hidden','true');
  sky.width=384;sky.height=320;
  const ctx=sky.getContext('2d');
  if(!ctx)continue;
  ctx.setTransform(2,0,0,2,156,160);
  ctx.globalCompositeOperation=inward?'source-over':'lighter';
  const dust=Array.from({length:144},(_,i)=>({
    angle:i*2.39996, delay:i<48?i*.006-.20:.12+(i-48)*.014,
    duration:1.65+Math.random()*.85, reach:50+Math.random()*24,
    size:i%9===0?1.4:.55+Math.random()*.44
  }));
  const halo=ctx.createRadialGradient(0,0,0,0,0,1);
  if(inward){
    halo.addColorStop(0,'#ffffff');
    halo.addColorStop(.28,'#dce4f4a0');
    halo.addColorStop(1,'#acbddb00');
  }else{
    halo.addColorStop(0,'#ddebff');
    halo.addColorStop(.24,'#729cff80');
    halo.addColorStop(1,'#5262ca00');
  }
  function glow(x,y,w,h,alpha){
    ctx.save();ctx.translate(x,y);ctx.scale(w,h);ctx.globalAlpha=alpha;
    ctx.fillStyle=halo;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function drawInflow(t,iconRect){
    const bounds=$('navigation').getBoundingClientRect();
    const centerX=iconRect.left+iconRect.width/2;
    const centerY=iconRect.top+iconRect.height/2;
    const edge=Math.min(centerX-bounds.left,bounds.right-centerX,bounds.bottom-centerY);
    const radius=Math.max(0,Math.min(28,edge-8));
    if(!radius)return;
    // 로그아웃에서는 별이 바깥에서 시작해 중심에 가까워질수록 작아집니다.
    dust.forEach(({angle,delay,duration,reach,size},index)=>{
      if(index%3!==0)return;
      const cycle=(t+2-delay)/duration;
      const p=1-(cycle%1);
      const distance=radius*(reach/74)*p*(1.45-.45*p);
      const x=Math.cos(angle)*distance;
      const y=Math.sin(angle)*distance;
      const light=Math.min(1,distance/10)*(1-p**3);
      if(size>1){
        glow(x,y,7,7,light*.75);
        glow(x,y,4,.75,light);
        glow(x,y,.75,4,light);
      }else{
        glow(x,y,3,3,light*.55);
      }
      ctx.globalAlpha=light;
      ctx.fillStyle='#020204';
      ctx.beginPath();
      ctx.arc(x,y,size,0,Math.PI*2);
      ctx.fill();
    });
  }
  let frame,start,fade,hover=false;
  function draw(now){
    const t=(now-start)/1000;
    const r=icon.getBoundingClientRect();
    sky.style.transform='translate3d('+(r.left+r.width/2-78)+'px,'+(r.top+r.height/2-80)+'px,0)';
    ctx.clearRect(-78,-80,192,160);
    ctx.save();
    if(inward)drawInflow(t,r);
    else drawOutflow(t);
    ctx.restore();
    frame=requestAnimationFrame(draw);
  }
  function drawOutflow(t){
    glow(0,0,24,24,.18+.12*Math.exp(-3*t));
    dust.forEach(({angle,delay,duration,reach,size})=>{
      if(t<delay)return;
      const p=((t-delay)/duration)%1;
      // 기호 중심에서 출발해 바깥으로 갈수록 느려지고 희미해집니다.
      const distance=reach*p*(1.45-.45*p);
      const x=Math.cos(angle)*distance,y=Math.sin(angle)*distance;
      const light=Math.min(1,distance/7)*(1-p**3);
      if(size>1){
        glow(x,y,7,7,light*.8);
        glow(x,y,4,.75,light);glow(x,y,.75,4,light);
      }
      ctx.globalAlpha=light;ctx.fillStyle='#edf4ff';
      ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.fill();
    });
  }
  function update(){
    clearTimeout(fade);cancelAnimationFrame(frame);
    if(hover||button.matches(':focus-visible')){
      document.body.append(sky);start=performance.now();draw(start);
      sky.classList.add('lit');
    }else{
      sky.classList.remove('lit');fade=setTimeout(()=>sky.remove(),300);
    }
  }
  button.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'){hover=true;update();}});
  button.addEventListener('pointerleave',()=>{hover=false;update();});
  button.addEventListener('focus',update);
  button.addEventListener('blur',update);
}

// 포인터 끝의 빛: 위치만 동기화하며 클릭·선택·기본 커서에는 개입하지 않습니다.
(() => {
  const glow=document.createElement('span');glow.id='pointer-glow';glow.className='pointer-glow';glow.setAttribute('aria-hidden','true');document.body.append(glow);
  const pointer=matchMedia('(hover:hover) and (pointer:fine)');let frame=0,x=0,y=0;
  const hide=()=>{cancelAnimationFrame(frame);frame=0;glow.classList.remove('is-visible');};
  document.addEventListener('pointermove',event=>{
    if(!pointer.matches||event.pointerType==='touch'){hide();return;}
    x=event.clientX;y=event.clientY;
    if(!frame)frame=requestAnimationFrame(()=>{glow.style.transform=`translate3d(${x}px,${y}px,0)`;glow.classList.add('is-visible');frame=0;});
  },{passive:true});
  document.addEventListener('pointerout',event=>{if(!event.relatedTarget)hide();},{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
  window.addEventListener('blur',hide);pointer.addEventListener('change',hide);
})();
