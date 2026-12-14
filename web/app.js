'use strict';
const $ = id => document.getElementById(id);
const names = {python:'파이썬', task:'git,github 작업순서', command:'git 명령어'};
let current = 'python', csrf = '', workspace = null, examples = {}, history = [], busy = false, generation = 0;
function notice(message='', error=false){$('notice').textContent=message;$('notice').classList.toggle('error',error);}
async function api(url, body){
  const response=await fetch(url,{credentials:'same-origin',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-CSRF-Token':csrf}:{},body:body?JSON.stringify(body):undefined});
  const data=await response.json().catch(()=>({error:'서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'}));
  if(response.status===401){workspace=null;showLogin(true);}
  if(!response.ok)throw new Error(data.error||'요청을 처리하지 못했습니다.');
  return data;
}
function showLogin(configured){$('app').hidden=true;$('login').hidden=false;if(!configured){$('login-status').textContent='로그인 연결을 준비하고 있어요. 잠시 후 다시 접속해 주세요.';document.querySelector('.google').setAttribute('aria-disabled','true');}}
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
  if(!workspace){const empty=element('div','empty');empty.append(element('span','','⌘'),element('h2','','궁금한 코드를 물어보세요.'),element('p','','코드나 키워드를 붙여넣거나, 오른쪽 필수 예시로 시작해 보세요.'));container.append(empty);}
  else{container.append(element('div','user-message',workspace.source));if(current==='python'){workspace.history.forEach((item,index)=>{if(item.role==='user')container.append(element('div','user-message',item.content));else renderAnswer(item.content,index===0);});}else renderAnswer(workspace.answer,true);}
  $('mode').hidden=current!=='python';$('mode').querySelector('[value=follow]').disabled=!workspace;
  $('mode').value=workspace&&current==='python'?'follow':'new';$('download').disabled=!workspace;
}
function resourceButton(label,input){const button=element('button','resource-button',label);button.title=input;button.onclick=()=>{if(busy)return;$('question').value=input;ask(false);if(innerWidth<=700)setResources(false);};return button;}
function renderResources(){
  const filter=$('filter').value.toLowerCase();$('examples').replaceChildren();$('history').replaceChildren();
  for(const [category,items] of Object.entries(examples)){const section=element('details');section.open=!!filter;section.append(element('summary','',category));let count=0;for(const item of items){const [label,input]=Array.isArray(item)?item:[item,item];if((label+' '+input).toLowerCase().includes(filter)){section.append(resourceButton(label,input));count++;}}if(count)$('examples').append(section);}
  for(const input of history){if(input.toLowerCase().includes(filter))$('history').append(resourceButton(input,input));}
  $('history-count').textContent=String(history.length);if(!history.length)$('history').append(element('p','muted','아직 저장한 기록이 없어요.'));
}
function setBusy(value){busy=value;for(const id of ['send','paste','mode'])$(id).disabled=value;$('question').readOnly=value;document.querySelectorAll('[data-feature],.resource-button').forEach(el=>el.disabled=value);$('composer').setAttribute('aria-busy',String(value));}
async function selectFeature(name){
  if(busy)return;const token=++generation;current=name;workspace=null;examples={};history=[];$('feature-name').textContent=names[name];$('context-label').textContent=names[name];$('question').value='';$('filter').value='';document.querySelectorAll('[data-feature]').forEach(el=>{el.classList.toggle('active',el.dataset.feature===name);el.setAttribute('aria-current',el.dataset.feature===name?'page':'false');});render();renderResources();notice('학습 기록을 불러오는 중…');
  try{const data=await api('/api/state?feature='+name);if(token!==generation)return;({workspace,examples,history}=data);render();renderResources();notice();}catch(error){if(token===generation)notice(error.message,true);}
}
async function ask(follow){
  if(busy)return;const text=$('question').value;if(!text.trim()){setBusy(true);try{await api('/api/ask',{feature:current,text,follow:false});}catch(error){notice(error.message,true);}finally{workspace=null;render();setBusy(false);}return;}if(text.length>12000){notice('입력은 12,000자 이내로 줄여 주세요.',true);return;}
  const token=++generation;setBusy(true);notice('답변을 만들고 있어요…');$('notice').classList.add('loading');
  if(!follow){workspace=null;render();}
  try{const data=await api('/api/ask',{feature:current,text,follow:!!follow});if(token!==generation)return;workspace=data.workspace;history=data.history;$('question').value='';render();renderResources();notice(data.cached?'저장한 답변을 불러왔어요.':'답변과 학습 기록을 저장했어요.');$('conversation').scrollTop=follow?$('conversation').scrollHeight:0;}
  catch(error){if(token===generation)notice(error.message,true);}
  finally{$('notice').classList.remove('loading');setBusy(false);$('question').focus();}
}
function setResources(open){$('app').classList.toggle('resources-open',open);$('expand-resources').setAttribute('aria-expanded',String(open));$('expand-resources').title=open?'필수 예시와 기록 접기':'필수 예시와 기록 펼치기';}
$('expand-resources').onclick=()=>setResources(!$('app').classList.contains('resources-open'));
$('expand-nav').onclick=()=>{const open=$('app').classList.toggle('nav-open');$('expand-nav').setAttribute('aria-expanded',String(open));$('expand-nav').setAttribute('aria-label',open?'메뉴 접기':'메뉴 펼치기');};
document.querySelectorAll('[data-feature]').forEach(el=>el.onclick=()=>selectFeature(el.dataset.feature));
$('filter').oninput=renderResources;
$('composer').onsubmit=event=>{event.preventDefault();ask(current==='python'&&$('mode').value==='follow');};
$('question').onkeydown=event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();$('composer').requestSubmit();}};
$('paste').onclick=async()=>{try{const text=await navigator.clipboard.readText();if(!text.trim()){notice('클립보드가 비어 있어요. 코드를 복사해 주세요.',true);return;}if(text.length>12000){notice('붙여넣을 내용은 12,000자 이내로 줄여 주세요.',true);return;}$('question').value=text;await ask(false);}catch{notice('클립보드 권한을 확인하거나 입력창에 직접 붙여넣어 주세요.',true);$('question').focus();}};
$('logout').onclick=async()=>{if(busy)return;try{await api('/auth/logout',{});workspace=null;history=[];examples={};$('conversation').replaceChildren();$('history').replaceChildren();$('question').value='';location.assign('/');}catch(error){notice(error.message,true);}};
$('download').onclick=()=>{if(!workspace)return;const text='# '+names[current]+'\n\n'+workspace.source+'\n\n'+(current==='python'?workspace.history.map(item=>item.role==='user'?'## 질문\n'+item.content:item.content).join('\n\n'):workspace.answer);const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));link.download='코드-학습-해설.md';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);};
(async()=>{try{const data=await api('/api/session');csrf=data.csrf;if(!data.authenticated){showLogin(data.configured);if(new URLSearchParams(location.search).has('login'))$('login-status').textContent='로그인을 마치지 못했어요. Google로 로그인을 다시 눌러 주세요.';return;}$('login').hidden=true;$('app').hidden=false;await selectFeature('python');}catch{$('login').hidden=false;$('login-status').textContent='서버에 연결하지 못했어요. 잠시 후 새로고침해 주세요.';}})();
