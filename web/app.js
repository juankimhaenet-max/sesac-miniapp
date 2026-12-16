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
  if(!preview.hidden)positionSuggestion();
}
function setQuestion(value){hideSuggestion();$('question').value=value;resizeQuestion();}
const names = {python:'파이썬', task:'git,github 작업순서', command:'git 명령어'};
let resourceView=null,featureLoading=false;
let historyEditing=false;
const selectedHistory=new Set();

let current = 'python', csrf = '', workspace = null, examples = {}, history = [], busy = false, generation = 0;
function notice(message='', error=false){
  $('notice').textContent=message;$('notice').classList.toggle('error',error);
}
function updateNavLens(){
  const active=$('dashboard').hidden?document.querySelector('.nav-items button.active'):$('dashboard-open');
  if(!active)return;
  const icon=active.querySelector('.nav-icon,.nav-symbol-slot');
  const box=icon.getBoundingClientRect();
  const top=$('nav-lens').parentElement.getBoundingClientRect().top;
  $('nav-lens').style.setProperty('--lens-y',(box.top-top+box.height/2-12)+'px');
}
async function api(url, body, onDelta, signal){
  const response=await fetch(url,{signal,credentials:'same-origin',method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-CSRF-Token':csrf,...(onDelta?{Accept:'application/x-ndjson'}:{})}:{},body:body?JSON.stringify(body):undefined});
  if(onDelta && response.headers.get('content-type')?.includes('application/x-ndjson')){
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending='';
    try{
      while(true){
        const {value,done}=await reader.read();
        if(done)throw new Error('답변이 중단됐어요. 다시 시도해 주세요.');
        const lines=(pending+value).split('\n');
        pending=lines.pop();
        for(const line of lines){
          const event=JSON.parse(line);
          if(event.error)throw new Error(event.error);
          if(event.done)return event.done;
          if(event.delta)onDelta(event.delta);
        }
      }
    }finally{reader.releaseLock();}
  }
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
function highlightCode(code,source,language){
  if(!/^(python|py|bash|shell|sh|git|console)?$/i.test(language)){
    code.textContent=source;
    return;
  }
  const tokens=/(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(\b(?:if|else|elif|for|in|while|def|class|return|import|from|as|with|try|except|finally|raise|and|or|not|is|True|False|None|lambda|yield|async|await|break|continue|pass|git)\b)|([a-zA-Z_]\w*(?=\s*\())|(\b\d+(?:\.\d+)?\b)|([a-zA-Z_]\w*)/g;
  const kinds=['comment','string','keyword','function','number','variable'];
  let start=0;
  for(const m of source.matchAll(tokens)){
    code.append(source.slice(start,m.index),element('span','syntax-'+kinds[m.slice(1).findIndex(v=>v!==undefined)],m[0]));
    start=m.index+m[0].length;
  }
  code.append(source.slice(start));
}
function markdown(parent,text){
  let language='';
  let code=null, lines=[];
  for(const line of text.split('\n')){
    if(line.trim().startsWith('```')){if(code){highlightCode(code,lines.join('\n'),language);lines=[];code=null;}else{language=line.trim().slice(3).trim();const pre=element('pre');code=element('code');pre.append(code);parent.append(pre);}continue;}
    if(code){lines.push(line);continue;}
    if(!line.trim())continue;
    const heading=/^#{1,6}\s+(.+)/.exec(line);
    const el=element(heading?'h3':'p');inline(el,heading?heading[1]:line);parent.append(el);
  }
  if(code)code.textContent=lines.join('\n');
}
function drawDiagram(panel,{type,title,nodes}){
  panel.dataset.layout=type;
  const list=element(type==='flow'?'ol':'ul','diagram-list');
  for(const {label,detail} of nodes){
    const node=element('li','diagram-node');
    node.append(element('strong','',label),element('span','',detail));
    node.style.setProperty('--order',list.children.length);
    list.append(node);
  }
  panel.replaceChildren(element('h3','',title),list);
}

function renderAnswer(text, index=0){
  const first=index===0;
  const request={feature:current,key:workspace.key,index};
  const controls=element('div','diagram-controls');
  const toggle=element('button','','다이어그램 펼치기');
  toggle.setAttribute('aria-expanded','false');
  toggle.type='button';
  const status=element('span');
  status.setAttribute('role','status');
  controls.append(toggle,status);
  const turn=element('div','answer-turn');turn.answerText=text;
  const tools=element('div','answer-tools');
  function tool(label,action){
    const button=element('button','',label);
    button.type='button';
    button.onclick=action;
    tools.append(button);
  }
  tool('복사',async()=>{
    try{await navigator.clipboard.writeText(text);toast('답변을 복사했어요.');}
    catch{toast('클립보드 권한을 확인해 주세요.');}
  });
  tool('재생성',()=>ask(false,{index,text,turn}));
  tool('질문',()=>{
    if(busy)return;
    if(current==='python')$('mode').value='follow';
    $('question').focus();
  });
  controls.append(tools);
  turn.append(controls);
  $('conversation').append(turn);
  const container=element('div','answer-original');
  const diagram=element('section','answer-diagram');
  const drawer=element('div','diagram-drawer');
  const clip=element('div','diagram-clip');
  drawer.id='diagram-'+index;
  toggle.setAttribute('aria-controls',drawer.id);
  drawer.inert=true;
  clip.append(diagram);
  drawer.append(clip);
  turn.append(drawer,container);
  toggle.onclick=async()=>{
    if(!diagram.childElementCount){
      toggle.disabled=true;
      toggle.textContent='다이어그램 생성 중…';
      status.textContent='';
      try{drawDiagram(diagram,await api('/api/diagram',request));}
      catch(error){status.textContent=error.message;toggle.textContent='다시 만들기';return;}
      finally{toggle.disabled=false;}
    }
    const open=drawer.classList.toggle('is-open');
    drawer.inert=!open;
    toggle.setAttribute('aria-expanded',String(open));
    toggle.textContent=open?'다이어그램 접기':'다이어그램 펼치기';
  };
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
  else{
    const question=text=>{
      const bubble=element('div','user-message',text);
      if(!workspace.key)return bubble;
      const row=element('div','question-row');
      row.append(bubble);
      attachReaction(row,bubble,workspace.key,workspace.reaction||'','질문',true);
      return row;
    };
    container.append(question(workspace.source));
    if(current==='python'){
      workspace.history.forEach((item,index)=>{
        if(item.role==='user')container.append(question(item.content));
        else renderAnswer(item.content,index);
      });
    }else renderAnswer(workspace.answer);
  }
  $('mode').hidden=current!=='python';$('mode').querySelector('[value=follow]').disabled=!workspace;
  $('mode').value='new';
}
function resourceButton(label,input){const button=element('button','resource-button',label);button.title=input;button.onclick=()=>{if(busy)return;setQuestion(input);setResources(false);ask(false);};return button;}
function showSkeleton(target,label,count){
  const status=element('span','visually-loading',label);
  status.setAttribute('role','status');
  target.replaceChildren(status);
  for(let i=0;i<count;i++){
    const block=element('div','answer-loading');
    block.setAttribute('aria-hidden','true');
    target.append(block);
  }
}
const foldedExamples=new Set(),unreadFeatures=new Set();
const peek=element('div','history-peek');
peek.hidden=true;
document.body.append(peek);
let peekTimer,peekRequest;
function hidePeek(){
  clearTimeout(peekTimer);
  peekRequest?.abort();
  peek.hidden=true;
}
function previewOnHover(button,input){
  button.removeAttribute('title');
  button.onpointerenter=event=>{
    if(event.pointerType==='touch'||busy)return;
    hidePeek();
    peekTimer=setTimeout(async()=>{
      const controller=new AbortController();
      peekRequest=controller;
      try{
        const {preview}=await api('/api/history/preview',{feature:current,text:input},null,controller.signal);
        if(!preview||controller.signal.aborted||!button.isConnected)return;
        peek.textContent=preview;
        peek.hidden=false;
        const box=button.getBoundingClientRect();
        peek.style.left=Math.min(box.left,innerWidth-peek.offsetWidth-12)+'px';
        peek.style.top=(box.bottom+peek.offsetHeight+8<innerHeight?box.bottom+6:Math.max(8,box.top-peek.offsetHeight-6))+'px';
      }catch{/* 미리보기 실패 시 카드는 그대로 사용할 수 있다. */}
    },500);
  };
  button.onpointerleave=hidePeek;
}
function highlightMatch(node,query){
  const value=node.textContent;
  let start=0,index=value.toLowerCase().indexOf(query);
  if(index<0)return;
  node.replaceChildren();
  while(index>=0){
    node.append(value.slice(start,index),element('mark','',value.slice(index,index+query.length)));
    start=index+query.length;
    index=value.toLowerCase().indexOf(query,start);
  }
  node.append(value.slice(start));
}
function updateFold(){
  const fold=$('fold-examples');
  fold.hidden=!$('examples').querySelector('details');
  fold.textContent=$('examples').querySelector('details[open]')?'모두 접기':'모두 펼치기';
}
$('fold-examples').onclick=()=>{
  const open=!$('examples').querySelector('details[open]');
  for(const section of $('examples').querySelectorAll('details'))section.open=open;
  updateFold();
};
const historyPins=new Map();
function setHistoryPin(feature,text,pinned){
  if(!historyPins.has(feature))historyPins.set(feature,new Set());
  const group=historyPins.get(feature);
  if(pinned)group.add(text);else group.delete(text);
}
function renderResources(){
  hidePeek();
  const filter=$('filter').value.toLowerCase();$('examples').replaceChildren();$('history').replaceChildren();
  for(const [category,items] of Object.entries(examples)){
    const section=element('details','example-category');
    const key=current+':'+category;
    section.open=!!filter||!foldedExamples.has(key);
    section.ontoggle=()=>{
      if(!section.isConnected)return;
      if(!filter){if(section.open)foldedExamples.delete(key);else foldedExamples.add(key);}
      updateFold();
    };
    const summary=element('summary','',category),options=element('div','example-options');let count=0;
    for(const item of items){
      const [label,input]=Array.isArray(item)?item:[item,item];
      if((label+' '+input).toLowerCase().includes(filter)){options.append(resourceButton(label,input));count++;}
    }
    if(count){summary.append(element('span','category-count',String(count)));section.append(summary,options);$('examples').append(section);}
  }
  if(featureLoading)showSkeleton($('examples'),'예시를 불러오는 중…',4);
  else if(!$('examples').children.length)$('examples').append(element('p','muted','검색어에 맞는 예시가 없어요.'));
  updateFold();
  const visible=history.filter(input=>input.toLowerCase().includes(filter));
  const pins=historyPins.get(current);
  if(!historyEditing&&pins?.size)visible.sort((a,b)=>Number(pins.has(b))-Number(pins.has(a)));
  for(const input of visible){
    const button=resourceButton('',input),reopen=button.onclick;
    button.classList.add('history-card');
    button.historyInput=input;
    const isCurrent=!!workspace&&workspace.source.trim()===input.trim();
    button.classList.toggle('is-current',isCurrent);
    const meta=element('span','history-card-meta');meta.append(element('span','',names[current]));
    button.classList.toggle('last-viewed',isCurrent);
    if(pins?.has(input))meta.append(element('span','','고정'));
    if(isCurrent)meta.append(element('span','history-new-label','NEW'));
    const lines=input.trim().split('\n');
    button.append(meta);
    button.append(element('span','history-card-title',lines[0].slice(0,160)));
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
    if(historyEditing){
      const row=element('div','history-edit-row');
      const select=document.createElement('input');select.type='checkbox';select.checked=selectedHistory.has(input);
      select.setAttribute('aria-label',input.slice(0,100)+' 선택');
      select.onchange=()=>{select.checked?selectedHistory.add(input):selectedHistory.delete(input);updateHistoryTools();};
      button.onclick=()=>{select.click();};
      row.historyInput=input;
      button.removeAttribute('title');
      row.append(button,select);$('history').append(row);
    }else{previewOnHover(button,input);$('history').append(button);}
  }
  if(featureLoading)showSkeleton($('history'),'학습 기록을 불러오는 중…',4);
  else if(!visible.length){
    const empty=element('div','history-empty');
    empty.append(element('strong','',history.length?'찾는 질문이 없어요.':'첫 질문부터 차곡차곡.'),element('p','',history.length?'다른 키워드로 검색해 보세요.':'질문하고 나면 이곳에서 저장한 해설을 다시 볼 수 있어요.'));
    if(!history.length){const start=element('button','history-start','필수 예시로 시작하기');start.onclick=()=>switchResourceView('examples');empty.append(start);}
    $('history').append(empty);
  }
  if(filter){
    for(const node of document.querySelectorAll('#examples .resource-button,.history-card-title,.history-preview'))highlightMatch(node,filter);
  }
  $('history-count').textContent=String(history.length);
  $('example-count').textContent=String(Object.values(examples).reduce((sum,items)=>sum+items.length,0));
  $('history-summary').textContent=filter?visible.length+'개의 검색 결과':history.length+'개의 저장한 질문';
  updateHistoryTools();
  const view=resourceView||(history.length?'history':'examples');
  for(const name of ['examples','history']){
    const selected=view===name,tab=$('resource-tab-'+name);
    tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
    $('resource-'+name).hidden=!selected;
  }
  for(const shortcut of document.querySelectorAll('[data-resource-shortcut]')){
    shortcut.setAttribute('aria-pressed',String($('app').classList.contains('resources-open') && shortcut.dataset.resourceShortcut===view));
  }
  $('resources').dataset.view=view;
  syncBookmark();
  $('filter').placeholder=view==='history'?'저장한 질문에서 찾기':'필수 예시에서 찾기';
  $('resource-context').textContent=view==='history'?names[current]+'에서 저장한 질문을 다시 열어 보세요.':names[current]+'의 필수 예시를 골라 바로 질문하세요.';

}
const finishHistoryDrag=enableCardDrag($('history'),'.history-edit-row',()=>historyEditing&&!busy,async cards=>{
  const preview=cards.map(row=>row.historyInput);
  const visible=new Set(preview);
  let index=0;
  const order=history.map(input=>visible.has(input)?preview[index++]:input);
  if(order.some((input,i)=>input!==history[i]))await changeHistory('reorder',order);
});
function updateHistoryTools(){
  $('history-edit').setAttribute('aria-pressed',String(historyEditing));
  $('history-edit').setAttribute('aria-label',historyEditing?'편집 완료':'학습 기록 편집');
  $('history-edit').disabled=busy||featureLoading;
  $('history-save').hidden=!historyEditing;
  $('history-save').disabled=busy||featureLoading;
  $('history-delete').hidden=!historyEditing;
  $('history-delete').disabled=busy||!selectedHistory.size;
  $('history-delete').textContent=selectedHistory.size?'선택 삭제 ('+selectedHistory.size+')':'선택 삭제';
}
async function changeHistory(action,items){
  const feature=current;
  setBusy(true);updateHistoryTools();
  try{
    const data=await api('/api/history',{feature,action,items});
    workspace=data.workspace;history=data.history;selectedHistory.clear();
    if(action==='delete')for(const text of items)setHistoryPin(feature,text,false);
    render();renderResources();
    toast(action==='delete'?'선택한 기록을 삭제했어요.':'기록 순서를 저장했어요.');
  }catch(error){
    const message=error.message;
    try{const data=await api('/api/state?feature='+feature);workspace=data.workspace;history=data.history;selectedHistory.clear();render();renderResources();}catch{}
    toast(message);
  }finally{setBusy(false);updateHistoryTools();}
}
$('history-edit').onclick=()=>{
  if(busy||featureLoading||historyEditing)return;
  historyEditing=true;selectedHistory.clear();renderResources();
};
$('history-save').onclick=async()=>{
  if(busy||!historyEditing)return;
  await finishHistoryDrag();
  historyEditing=false;selectedHistory.clear();renderResources();
};
$('history-delete').onclick=async()=>{
  if(busy||!selectedHistory.size)return;
  if(!confirm('선택한 '+selectedHistory.size+'개의 학습 기록과 이어진 대화를 함께 삭제할까요?'))return;
  await changeHistory('delete',[...selectedHistory]);
};

function setBusy(value){
  if(value)hideSuggestion();
  busy=value;const locked=busy||featureLoading;
  $('app').classList.toggle('is-thinking',busy);
  for(const id of ['send','paste','mode'])$(id).disabled=locked;
  $('question').readOnly=busy;
  document.querySelectorAll('[data-feature]').forEach(el=>el.disabled=busy);
  document.querySelectorAll('.resource-button').forEach(el=>el.disabled=locked);
  $('composer').setAttribute('aria-busy',String(locked));
  document.querySelectorAll('.history-edit-row input').forEach(el=>el.disabled=locked);
  updateHistoryTools();
  if(!value)notice($('notice').textContent,$('notice').classList.contains('error'));
}
const drafts=new Map();
async function selectFeature(name){
  if(busy||!Object.hasOwn(names,name))return;
  const token=++generation;
  historyEditing=false;selectedHistory.clear();
  rememberScroll();
  drafts.set(current,{text:$('question').value,mode:featureLoading?drafts.get(current)?.mode:$('mode').value});
  const draft=drafts.get(name);
  featureLoading=true;current=name;workspace=null;examples={};history=[];
  $('feature-name').textContent=names[name];$('context-label').textContent=names[name];setQuestion(draft?.text??'');$('filter').value='';
  document.querySelectorAll('[data-feature]').forEach(el=>{el.classList.toggle('active',el.dataset.feature===name);el.setAttribute('aria-current',el.dataset.feature===name?'page':'false');});
  render();renderResources();setBusy(false);requestAnimationFrame(updateNavLens);notice('학습 기록을 불러오는 중…');
  let data,error;
  try{data=await api('/api/state?feature='+name);}catch(failure){error=failure;}
  if(token!==generation)return;
  featureLoading=false;
  if(data){
    ({workspace,examples,history}=data);
    historyPins.set(name,new Set(data.pins||[]));
  }
  render();
  if(name==='python' && workspace && draft?.text && draft.mode==='follow')$('mode').value='follow';
  resizeQuestion();renderResources();restoreScroll();setBusy(false);notice(error?error.message:'',!!error);
}
let activeAnswer=null;
function setStopButton(active){
  const button=$('send');
  button.disabled=false;
  button.classList.toggle('stop-answer',active);
  button.textContent=active?'■':'↑';
  button.title=active?'답변 생성 중지':'질문 전송 (Ctrl+Enter)';
  button.setAttribute('aria-label',active?'답변 생성 중지':'질문 전송');
}
async function ask(follow,retry=null){
  if(busy||featureLoading)return;const text=retry?workspace.source:$('question').value;if(!text.trim()){setBusy(true);try{await api('/api/ask',{feature:current,text,follow:false});}catch(error){notice(error.message,true);}finally{workspace=null;render();renderResources();setBusy(false);}return;}if(text.length>12000){notice('입력은 12,000자 이내로 줄여 주세요.',true);return;}
  const token=++generation;
  setBusy(true);notice('');hideSelection();
  const feed=$('conversation');
  const controller=new AbortController();
  activeAnswer=controller;
  setStopButton(true);
  const oldTop=feed.scrollTop,oldMode=$('mode').value;
  if(!follow&&!retry)feed.replaceChildren();
  const bubble=element('div','user-message',text);
  const live=element('div','assistant-message answer-loading');
  live.setAttribute('aria-label','답변 작성 중');
  if(retry)retry.turn.replaceChildren(live);
  else{
    feed.append(bubble,live);
    feed.scrollTop=follow?feed.scrollHeight:0;
  }
  let output='',frame;
  function paint(){
    frame=0;
    if(!live.isConnected)return;
    const pinned=feed.scrollHeight-feed.scrollTop-feed.clientHeight<60;
    live.classList.remove('answer-loading');
    live.replaceChildren();
    markdown(live,output);
    if(pinned&&!retry)feed.scrollTop=feed.scrollHeight;
  }
  try{
    const payload={feature:current,text,follow:!!follow};
    if(retry)Object.assign(payload,{regenerate:retry.index,key:workspace.key,expected:retry.text});
    const data=await api('/api/ask',payload,delta=>{
      output+=delta;
      if(!frame)frame=requestAnimationFrame(paint);
    },controller.signal);
    if(token!==generation)return;
    if(!retry&&!data.cached&&!history.includes(data.workspace.source)&&data.history.includes(data.workspace.source))unreadFeatures.add(current);
    workspace=data.workspace;history=data.history;
    if(!retry){drafts.delete(current);setQuestion('');}
    render();renderResources();
    if(retry)$('mode').value=oldMode;
    toast(retry?'해설을 다시 만들었어요.':data.cached?'저장한 답변을 불러왔어요.':'학습 기록에 저장했어요.');
    feed.scrollTop=retry?oldTop:follow?feed.scrollHeight:0;
  }catch(error){
    if(token===generation){
      render();feed.scrollTop=oldTop;$('mode').value=oldMode;
      if(controller.signal.aborted)toast('답변 생성을 중지했어요.');
      else notice(error.message,true);
    }
  }finally{
    cancelAnimationFrame(frame);
    activeAnswer=null;setStopButton(false);setBusy(false);$('question').focus();
  }
}
const resourceScroll=document.querySelector('.resource-scroll');
const scrollPositions=new Map();
function scrollKey(){return current+':'+(resourceView||(history.length?'history':'examples'));}
function rememberScroll(){
  if(!featureLoading && !$('filter').value && $('app').classList.contains('resources-open')){
    scrollPositions.set(scrollKey(),resourceScroll.scrollTop);
  }
}
function restoreScroll(){
  if(!featureLoading && $('app').classList.contains('resources-open')){
    resourceScroll.scrollTop=scrollPositions.get(scrollKey())||0;
  }
}
const drawerPanel=$('resources');
const historyTab=document.querySelector('[data-resource-shortcut=history]');
function syncBookmark(){
  if($('app').classList.contains('resources-open')&&!$('resource-history').hidden)unreadFeatures.delete(current);
  const unread=unreadFeatures.has(current);
  historyTab.classList.toggle('unread',unread);
  historyTab.setAttribute('aria-label',unread?'학습 기록 바로 열기 · 새 기록 있음':'학습 기록 바로 열기');
}
let drawerMotion;
function setResources(open){
  hidePeek();
  const showing=$('app').classList.contains('resources-open');
  if(!open&&(!showing||drawerPanel.inert))return;
  drawerMotion?.cancel();
  const viewName=drawerPanel.dataset.view;
  const tab=document.querySelector('[data-resource-shortcut="'+viewName+'"]');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const origin=tab?.getBoundingClientRect();
  if(!open){
    rememberScroll();
    if(historyEditing)$('history-save').click();
    const finish=()=>{
      $('app').classList.remove('resources-open');
      drawerPanel.inert=false;
      $('expand-resources').setAttribute('aria-expanded','false');
      for(const shortcut of bookmarks.children)shortcut.setAttribute('aria-pressed','false');
      if(document.activeElement===document.body)tab?.focus({preventScroll:true});
    };
    if(reduced||!drawerPanel.offsetWidth){finish();return;}
    drawerPanel.inert=true;
    drawerMotion=drawerPanel.animate([{clipPath:'inset(0 round 12px)'},{clipPath:drawerPanel.dataset.clip,opacity:0}],{duration:240,easing:'ease-in'});
    drawerMotion.onfinish=finish;
    $('expand-resources').setAttribute('aria-expanded','false');
    document.querySelectorAll('[data-resource-shortcut]').forEach(el=>el.setAttribute('aria-pressed','false'));
    return;
  }
  drawerPanel.inert=false;
  $('app').classList.toggle('resources-open',open);$('expand-resources').setAttribute('aria-expanded',String(open));$('expand-resources').setAttribute('aria-label',open?'닫기 (Esc)':'필수 예시와 학습 기록 펼치기');$('expand-resources').title=open?'필수 예시와 기록 접기':'필수 예시와 기록 펼치기';
  syncBookmark();
  restoreScroll();
  if(!showing&&origin){
    const box=drawerPanel.getBoundingClientRect();
    const top=Math.max(0,origin.top-box.top);
    drawerPanel.dataset.clip='inset('+top+'px calc(100% - '+origin.width+'px) '+Math.max(0,box.height-top-origin.height)+'px 0 round 12px)';
    if(!reduced)drawerMotion=drawerPanel.animate([{clipPath:drawerPanel.dataset.clip,opacity:.6},{clipPath:'inset(0 round 12px)',opacity:1}],{duration:320,easing:'cubic-bezier(.18,.8,.2,1)'});
  }
  const view=resourceView||(history.length?'history':'examples');
  for(const shortcut of document.querySelectorAll('[data-resource-shortcut]')){
    shortcut.setAttribute('aria-pressed',String(open && shortcut.dataset.resourceShortcut===view));
  }
}
for(const shortcut of document.querySelectorAll('[data-resource-shortcut]')){
  shortcut.onclick=()=>{
    switchResourceView(shortcut.dataset.resourceShortcut);
    setResources(true);
  };
}
$('expand-resources').onclick=()=>setResources(!$('app').classList.contains('resources-open'));
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.repeat||event.isComposing||event.defaultPrevented||
     document.querySelector('dialog[open]')||!$('dash-choices').hidden)return;
  if(!$('dashboard').hidden&&dashEditing)return;
  const app=$('app');
  if(app.classList.contains('resources-open'))setResources(false);
  if(app.classList.contains('nav-open'))$('expand-nav').click();
});
$('expand-nav').onclick=()=>{const open=$('app').classList.toggle('nav-open');$('expand-nav').setAttribute('aria-expanded',String(open));$('expand-nav').setAttribute('aria-label',open?'메뉴 접기':'메뉴 펼치기');requestAnimationFrame(updateNavLens);};
document.querySelectorAll('[data-feature]').forEach(el=>el.onclick=()=>selectFeature(el.dataset.feature));
function switchResourceView(view){
  rememberScroll();
  resourceView=view;
  $('filter').value='';
  renderResources();
  restoreScroll();
  if(drawerPanel.offsetWidth&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    $('resource-'+view).animate([{opacity:0,transform:'translateX('+(view==='examples'?-12:12)+'px)'},{opacity:1,transform:'none'}],{duration:220});
  }
}
for(const tab of document.querySelectorAll('[data-resource-view]')){
  tab.onclick=()=>switchResourceView(tab.dataset.resourceView);
  tab.onkeydown=event=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    const view=event.key==='Home'?'examples':event.key==='End'?'history':tab.dataset.resourceView==='examples'?'history':'examples';
    switchResourceView(view);$('resource-tab-'+view).focus();
  };
}
$('filter').oninput=()=>{
  renderResources();
  if($('filter').value)resourceScroll.scrollTop=0;
  else restoreScroll();
};
window.addEventListener('resize',()=>{updateNavLens();resizeQuestion();});
$('question').addEventListener('input',resizeQuestion);
if('ResizeObserver' in window){
  let lastQuestionWidth=-1;
  const questionLayout=new ResizeObserver(entries=>{const width=entries[0].contentRect.width;if(width!==lastQuestionWidth){lastQuestionWidth=width;resizeQuestion();}});
  questionLayout.observe($('question'));
}
$('composer').onsubmit=event=>{event.preventDefault();if(activeAnswer){activeAnswer.abort();return;}ask(current==='python'&&$('mode').value==='follow');};
// Python completions stay in the browser and never become input until accepted.
const field=$('question');
const inputLayer=element('div','question-layer');
const preview=element('div','python-preview');
preview.setAttribute('aria-hidden','true');
const prefix=document.createTextNode('');
const suffix=element('span','');
preview.append(prefix,suffix);
field.before(inputLayer);
inputLayer.append(field,preview);
const pythonWords=[
  'print()', 'input()', 'int()', 'float()', 'str()', 'bool()',
  'len()', 'list()', 'dict()', 'tuple()', 'set()', 'range()', 'enumerate()', 'zip()', 'sum()', 'min()', 'max()',
  'sorted()', 'type()', 'isinstance()', 'abs()', 'round()', 'map()', 'filter()', 'open()', 'super()', 'help()',
  'all()', 'any()', 'reversed()', 'pow()', 'repr()', 'chr()', 'ord()', 'divmod()',
  'for', 'in', 'if', 'elif', 'else', 'while', 'def', 'return', 'break', 'continue', 'pass',
  'try', 'except', 'finally', 'raise', 'import', 'from', 'as', 'with', 'class', 'lambda',
  'and', 'or', 'not', 'is', 'yield', 'assert', 'async', 'await', 'del', 'global', 'nonlocal',
  'True', 'False', 'None', 'match', 'case',
  ...'aiter anext ascii bin breakpoint bytearray bytes callable classmethod compile complex delattr dir eval exec frozenset getattr globals hasattr hash hex id issubclass iter locals memoryview next object oct property slice staticmethod vars setattr'.split(' ').map(name=>name+'()'),
  ...'ArithmeticError AssertionError AttributeError EOFError Exception FileNotFoundError ImportError IndexError KeyError ModuleNotFoundError NameError OSError OverflowError RuntimeError StopIteration SyntaxError TypeError ValueError ZeroDivisionError'.split(' '),
  ...'collections itertools functools pathlib json csv re math statistics random datetime time os sys argparse hashlib typing dataclasses logging requests pandas numpy'.split(' ')
];
const methods='split strip join replace startswith endswith lower upper find format append extend insert pop remove sort reverse count index copy clear get keys values items update add read write splitlines rsplit lstrip rstrip removeprefix removesuffix capitalize casefold title swapcase center ljust rjust zfill isalnum isalpha isdecimal isdigit isidentifier islower isnumeric isspace istitle isupper partition rpartition rfind rindex encode format_map translate setdefault popitem fromkeys discard difference intersection union symmetric_difference issubset issuperset isdisjoint difference_update intersection_update symmetric_difference_update readline readlines writelines seek tell flush close exists is_file is_dir read_text write_text mkdir glob rglob resolve joinpath with_suffix'.split(' ').map(name=>name+'()');
const pythonModules={
  json:'load loads dump dumps', re:'search match fullmatch findall finditer sub split compile',
  math:'sqrt ceil floor factorial gcd lcm isclose sin cos radians log log10',
  random:'random randint randrange choice choices sample shuffle seed uniform',
  pathlib:'Path PurePath', collections:'Counter defaultdict deque namedtuple OrderedDict',
  itertools:'chain product permutations combinations count cycle repeat islice',
  functools:'reduce partial lru_cache cache wraps', csv:'reader writer DictReader DictWriter',
  datetime:'date datetime time timedelta timezone', time:'sleep time monotonic perf_counter',
  os:'getcwd listdir makedirs mkdir getenv remove rename walk', 'os.path':'join exists isfile isdir basename dirname splitext',
  statistics:'mean median mode stdev variance', logging:'debug info warning error exception basicConfig',
  requests:'get post put patch delete request Session', pandas:'read_csv read_excel DataFrame Series concat merge',
  numpy:'array arange zeros ones linspace reshape mean sum',
};
const suggestionList=element('div','python-options');
suggestionList.id='python-options';
suggestionList.hidden=true;
suggestionList.setAttribute('role','listbox');
suggestionList.setAttribute('aria-label','파이썬 코드 추천');
inputLayer.append(suggestionList);
field.setAttribute('aria-controls',suggestionList.id);
field.setAttribute('aria-autocomplete','both');
let suggestions=[],suggestionIndex=0,composing=false,suggestionToken='';
function showSuggestions(){
  suffix.textContent=suggestions[suggestionIndex];
  const pageSize=15;
  const start=Math.floor(suggestionIndex/pageSize)*pageSize;
  suggestionList.replaceChildren();
  suggestions.slice(start,start+pageSize).forEach((rest,i)=>{
    const index=start+i;
    const option=element('div','python-option',suggestionToken+rest);
    option.id='python-option-'+index;
    option.setAttribute('role','option');
    option.setAttribute('aria-selected',String(index===suggestionIndex));
    option.onpointerdown=event=>{
      if(event.button!==0)return;
      event.preventDefault();
      acceptSuggestion(rest);
    };
    suggestionList.append(option);
  });
  suggestionList.hidden=false;
  const active=suggestionList.children[suggestionIndex-start];
  if(active.offsetTop<suggestionList.scrollTop)suggestionList.scrollTop=active.offsetTop;
  else if(active.offsetTop+active.offsetHeight>suggestionList.scrollTop+suggestionList.clientHeight)
    suggestionList.scrollTop=active.offsetTop+active.offsetHeight-suggestionList.clientHeight+5;
  field.setAttribute('aria-activedescendant','python-option-'+suggestionIndex);
}
function acceptSuggestion(rest){
  field.setRangeText(rest,field.selectionStart,field.selectionEnd,'end');
  if(rest.endsWith('()'))field.setSelectionRange(field.value.length-1,field.value.length-1);
  hideSuggestion();resizeQuestion();
}
function hideSuggestion(){
  suggestionList.hidden=true;
  field.removeAttribute('aria-activedescendant');
  suggestions=[];suffix.textContent='';prefix.data='';preview.hidden=true;
}
function positionSuggestion(){
  const style=getComputedStyle(field);
  preview.style.font=style.font;
  preview.style.padding=style.padding;
  preview.style.wordBreak=style.wordBreak;
  preview.style.letterSpacing=style.letterSpacing;
  preview.style.width=field.clientWidth+'px';
  preview.scrollTop=field.scrollTop;
  preview.scrollLeft=field.scrollLeft;
}
const gitOptions={
  status:'--short --branch --porcelain',add:'-p -A -u --dry-run',commit:'-m --amend --no-edit --verbose',
  push:'-u --tags --dry-run',pull:'--rebase --ff-only',fetch:'--all --prune --tags',
  diff:'--staged --stat --name-only --cached',log:'--oneline --graph --all --decorate -p',
  branch:'-a -r -v --show-current',switch:'-c --detach',checkout:'-b --detach',
  merge:'--abort --continue --no-ff',clone:'--depth --branch',init:'-b --bare',
  remote:'-v add remove rename show',stash:'push list show apply pop',restore:'--staged --source',
  reset:'--soft --mixed',revert:'--no-edit --abort --continue',show:'--stat --name-only',
  rebase:'-i --continue --abort',tag:'-a -l',config:'--list --global --local',
  rm:'--cached',mv:'--dry-run',blame:'-L',reflog:'show','cherry-pick':'--continue --abort',
  help:'-a -g',version:'',bisect:'start good bad reset log run',worktree:'add list move remove prune',
  submodule:'add init update status sync',clean:'-n -d -x',grep:'-n -i --cached',
  describe:'--tags --always --dirty',shortlog:'-s -n',archive:'--format --output',
  'ls-files':'--stage --others --exclude-standard','ls-remote':'--heads --tags',
  'rev-parse':'--show-toplevel --short --abbrev-ref','merge-base':'--is-ancestor',
  'range-diff':'', 'format-patch':'--stdout', am:'--continue --abort --skip',
  bundle:'create verify list-heads', notes:'add show list', 'sparse-checkout':'init set add list disable',
  maintenance:'run start stop', fsck:'--full', gc:'--auto', var:'-l', credential:'fill approve reject',
  'check-ignore':'-v', 'cherry':'-v', 'show-ref':'--heads --tags'
};
function gitCandidates(line){
  const token=line.trimStart().replace(/[ \t]+/g,' ');
  if(!token)return [];
  const base='git '.startsWith(token)||token.startsWith('git ')?'git ':'';
  const commands=Object.keys(gitOptions);
  const name=token.slice(base.length).split(' ')[0];
  const words=Object.hasOwn(gitOptions,name)
    ?gitOptions[name].split(' ').filter(Boolean).map(option=>base+name+' '+option)
    :commands.map(command=>base+command);
  return [token,words];
}
function suggestCode(){
  hideSuggestion();
  if(current==='task'||field.readOnly||composing||document.activeElement!==field||
     field.selectionStart!==field.value.length||field.selectionEnd!==field.selectionStart)return;
  const line=field.value.split('\n').pop();
  let token,words;
  if(current==='command'){
    [token,words]=gitCandidates(line);
    if(!words)return;
  }else{
    if(/\d\.$/.test(line))return;
    const match=line.match(/(\.)([a-zA-Z_]*)$|(?:^|[\s(=,:+*/-])([a-zA-Z_]\w*)$/);
    if(!match)return;
    token=match[2]??match[3];
    const receiver=match[1] && line.slice(0,match.index).match(/[a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)*$/)?.[0];
    words=receiver && Object.hasOwn(pythonModules,receiver)
      ?pythonModules[receiver].split(' ').map(name=>name+'()')
      :match[1]?methods:pythonWords;
  }
  suggestionList.setAttribute('aria-label',current==='command'?'Git 명령어 추천':'파이썬 코드 추천');
  suggestions=words.filter(word=>word.startsWith(token)&&word.length>token.length)
    .map(word=>word.slice(token.length)).filter(rest=>field.value.length+rest.length<=field.maxLength);
  if(!suggestions.length)return;
  suggestionIndex=0;
  prefix.data=field.value;
  suggestionToken=token;
  showSuggestions();
  preview.hidden=false;
  positionSuggestion();
}
field.addEventListener('input',suggestCode);
field.addEventListener('compositionstart',()=>{composing=true;hideSuggestion();});
field.addEventListener('compositionend',()=>{composing=false;suggestCode();});
field.addEventListener('blur',hideSuggestion);
field.addEventListener('scroll',positionSuggestion);
field.addEventListener('selectionchange',()=>{
  if(field.selectionStart!==field.value.length||field.selectionEnd!==field.selectionStart)hideSuggestion();
});
field.addEventListener('keydown',event=>{
  if(!suggestions.length||event.isComposing||composing||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
  if(event.key==='Escape'){
    event.preventDefault();event.stopPropagation();hideSuggestion();
  }else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
    event.preventDefault();
    suggestionIndex=(suggestionIndex+(event.key==='ArrowDown'?1:-1)+suggestions.length)%suggestions.length;
    showSuggestions();
  }else if(event.key==='Tab'){
    event.preventDefault();
    acceptSuggestion(suggestions[suggestionIndex]);
  }
});
$('question').onkeydown=event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();$('composer').requestSubmit();}};
$('paste').onclick=async()=>{try{const text=await navigator.clipboard.readText();if(!text.trim()){notice('클립보드가 비어 있어요. 코드를 복사해 주세요.',true);return;}if(text.length>12000){notice('붙여넣을 내용은 12,000자 이내로 줄여 주세요.',true);return;}setQuestion(text);await ask(false);}catch{notice('클립보드 권한을 확인하거나 입력창에 직접 붙여넣어 주세요.',true);$('question').focus();}};
const museDialog=$('muse-dialog');
const museIsPublic=location.protocol==='https:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname);
$('muse-local').hidden=museIsPublic;
$('muse-request').value='이 주소의 API 명세로 INSTEP 커스텀 커넥터를 추가해 줘. 연결 키는 인증 정보 입력란에서 받을 수 있게 안내해 주고, 등록한 뒤 INSTEP 연결을 확인해 줘. 연결이 끝나면 내 시간대, 요일, 시각, 과목, 문제 수(1~5개)를 물어보고 뮤즈의 반복 작업을 설정해 줘. 예약 시간마다 INSTEP에서 퀴즈를 준비하고, 내가 답하면 답안을 INSTEP에 제출해 줘. '+new URL('/api/muse/openapi.json',location.origin).href;
async function copyMuseField(id,message){
  const field=$(id);
  try{
    await navigator.clipboard.writeText(field.value);
    toast('복사했어요.');
    $('muse-status').textContent=message;
  }catch{
    field.hidden=false;
    if(field.type==='password')field.type='text';
    field.focus();
    field.select();
    $('muse-status').textContent='선택된 내용을 직접 복사해 주세요.';
  }
}
$('muse-copy-request').disabled=!museIsPublic;
$('muse-copy-request').onclick=()=>copyMuseField('muse-request','연결 문구를 복사했어요. 뮤즈 채팅에 붙여넣으세요.');
$('muse-copy-token').onclick=()=>copyMuseField('muse-token','연결 키를 복사했어요. 뮤즈의 인증 정보 입력란에 붙여넣으세요.');
const museButtons=['muse-issue','muse-check','muse-disconnect'].map($);
$('muse-issue').disabled=!museIsPublic;
function clearMuseKey(){
  $('muse-token').value='';
  $('muse-token').type='password';
  $('muse-copy-token').hidden=true;
  $('muse-fields').hidden=true;
}
const weekdays = Array.from('월화수목금토일');
const scheduleDays = weekdays.map(day => {
  const button = element('button', '', day);
  button.type = 'button';
  button.setAttribute('aria-label', day + '요일');
  button.onclick = () => {
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    scheduleChanged();
  };
  $('schedule-days').append(button);
  return button;
});

function scheduleChanged(){
  $('schedule-options').disabled = !$('schedule-enabled').checked;
  $('schedule-copy').hidden = true;
  $('schedule-request').hidden = true;
  $('schedule-feedback').textContent = $('schedule-enabled').checked
    ? '과목과 문제 수는 다음 출제부터 적용돼요. 요일과 시간은 저장 후 뮤즈에 문구를 보내 변경하세요.'
    : '저장하면 뮤즈의 새 출제가 중지돼요. 반복 알림은 뮤즈에서도 취소하세요.';
}

function showSchedule(saved){
  const value = saved || {enabled:true, days:[0,1,2,3,4], time:'08:00', subject:'all', count:3};
  $('schedule-enabled').checked = value.enabled;
  $('schedule-time').value = value.time;
  $('schedule-subject').value = value.subject;
  $('schedule-count').value = value.count;
  scheduleDays.forEach((button, day) => button.setAttribute('aria-pressed', String(value.days.includes(day))));
  scheduleChanged();
  if(!saved){
    $('schedule-feedback').textContent = '저장 전에는 뮤즈에서 정한 조건으로 출제돼요. 저장 후 예약 문구를 뮤즈에 보내세요.';
    return;
  }
  const days = saved.days.map(day => weekdays[day]).join('·');
  const subject = $('schedule-subject').selectedOptions[0].textContent;
  $('schedule-request').value = saved.enabled
    ? 'INSTEP 퀴즈 반복 작업을 매주 ' + days + '요일 한국 시간 ' + saved.time +
      '에 ' + subject + ' ' + saved.count + '문제로 설정해 줘. 기존 작업이 있으면 중복 없이 수정해 줘. 매회 INSTEP에서 퀴즈를 받아 한 문제씩 내고 내가 답하면 채점과 기록을 요청해 줘.'
    : 'INSTEP 퀴즈 반복 작업을 취소하고 완료 여부를 알려 줘.';
  $('schedule-copy').hidden = false;
}

$('schedule-form').oninput = scheduleChanged;
$('schedule-form').onsubmit = async event => {
  event.preventDefault();
  const days = scheduleDays.flatMap((button, day) => button.getAttribute('aria-pressed') === 'true' ? [day] : []);
  if(!days.length){
    $('schedule-feedback').textContent = '요일을 하나 이상 선택해 주세요.';
    return;
  }
  const form = $('schedule-form');
  form.inert = true;
  try{
    const data = await api('/api/muse/schedule', {
      enabled:$('schedule-enabled').checked, days, time:$('schedule-time').value,
      subject:$('schedule-subject').value, count:Number($('schedule-count').value)
    });
    showSchedule(data.schedule);
    toast('예약 설정을 저장했어요.');
    $('schedule-feedback').textContent = data.schedule.enabled
      ? '저장했어요. 예약을 만들거나 요일·시간을 변경할 때는 아래 문구를 뮤즈에 보내세요.'
      : '출제를 중지했어요. 아래 문구를 뮤즈에 보내 반복 알림도 취소하세요.';
  }catch(error){
    $('schedule-feedback').textContent = error.message;
  }finally{
    form.inert = false;
  }
};
$('schedule-copy').onclick = async () => {
  const field = $('schedule-request');
  try{
    await navigator.clipboard.writeText(field.value);
    toast('복사했어요.');
    $('schedule-feedback').textContent = '복사했어요. 뮤즈 채팅에 붙여넣고 예약 결과를 확인하세요.';
  }catch{
    field.hidden = false;
    field.select();
    $('schedule-feedback').textContent = '선택된 문구를 직접 복사해 주세요.';
  }
};

const museLabels = {disconnected:'연결 전', pending:'인증 대기 중', connected:'연결됨'};
async function updateMuseConnection(action){
  museButtons.forEach(button=>button.disabled=true);
  $('muse-status').textContent='확인 중…';
  if(action)clearMuseKey();
  try{
    const data=await api('/api/muse/connection',action?{action}:undefined);
    ++profileRequest;
    setMuseDot(data.status);
    if(!museDialog.open)return;
    const connected=data.status==='connected';
    museDialog.dataset.state=data.status;
    $('muse-state').textContent=museLabels[data.status];
    $('muse-ready').hidden=!connected;
    if(connected)showSchedule(data.schedule);
    $('muse-setup').hidden=false;
    $('muse-setup').open=!connected;
    $('muse-check').textContent=connected?'상태 새로고침':'연결 확인';
    $('muse-status').textContent=action==='disconnect'?'연결을 해제했어요.':'';
    if(connected)clearMuseKey();
    $('muse-issue').textContent=data.status==='disconnected'?'연결 키 만들기':'연결 키 다시 만들기';
    $('muse-disconnect').hidden=data.status==='disconnected';
    if(data.token){
      $('muse-token').value=data.token;
      $('muse-fields').hidden=false;
      $('muse-copy-token').hidden=false;
    }
  }catch(error){
    $('muse-state').textContent='확인 실패';
    $('muse-status').textContent=error.message;
  }finally{
    museButtons.forEach(button=>button.disabled=false);
    $('muse-issue').disabled=!museIsPublic;
  }
}
$('muse-open').onclick=()=>{
  $('muse-ready').hidden=true;
  $('muse-setup').hidden=true;
  $('muse-disconnect').hidden=true;
  $('muse-state').textContent='연결 확인 중…';
  delete museDialog.dataset.state;
  museDialog.showModal();
  museDialog.scrollTop=0;
  if(!$('muse-check').disabled)updateMuseConnection();
};
museDialog.addEventListener('close',clearMuseKey);
$('muse-issue').onclick=()=>{
  if($('muse-disconnect').hidden||confirm('새 키를 발급하면 기존 연결 키가 해제됩니다. 계속할까요?'))updateMuseConnection('issue');
};
$('muse-check').onclick=()=>updateMuseConnection();
$('muse-disconnect').onclick=()=>{
  if(confirm('연결을 해제하면 뮤즈에서 예약 퀴즈를 가져올 수 없어요. 해제할까요?'))updateMuseConnection('disconnect');
};

function setMuseDot(status){
  const connected=status==='connected';
  $('muse-open').classList.toggle('connected',connected);
  $('muse-open').setAttribute('aria-label',connected?'뮤즈 연동 · 연결됨':'뮤즈 연동');
}
function renderAccount(data){
  setMuseDot(null);
  refreshProfileMuse();
  const name = data.account_name?.trim() || '';
  const email = data.account_email?.trim() || '';
  const label = email || name || 'Google 계정';
  const initial = Array.from(name || label)[0].toUpperCase();
  $('account-email').textContent = label;
  $('logout').setAttribute('aria-label', '계정 관리 · ' + label);
  $('profile-name').textContent = name || 'Google 계정';
  $('profile-email').textContent = email;
  $('account-letter').textContent = initial;
  $('profile-letter').textContent = initial;
  if(data.account_picture){
    for(const picture of [$('account-picture'), $('profile-photo')]){
      picture.onload = () => { picture.hidden = false; };
      picture.onerror = () => { picture.hidden = true; };
      picture.src = data.account_picture;
    }
  }
}

const accountDialog=$('account-dialog');
let accountPopup=null,accountPoll=null,accountPending=false;
function finishAccountPopup(message=''){
  clearInterval(accountPoll);accountPoll=null;accountPopup=null;accountPending=false;
  $('account-switch').disabled=false;$('confirm-logout').disabled=false;
  $('account-status').textContent=message;
}
$('logout').onclick=()=>{
  if(busy)return;
  if(!accountPending)$('account-status').textContent='';
  positionAccountDialog();
  accountDialog.showModal();
  refreshProfileMuse();
};
let profileRequest = 0;
async function refreshProfileMuse(){
  const request = ++profileRequest;
  const badge = $('profile-muse');
  badge.dataset.state = 'loading';
  badge.textContent = 'Muse 연결 확인 중…';
  try{
    const {status} = await api('/api/muse/connection');
    if(request !== profileRequest)return;
    setMuseDot(status);
    if(!accountDialog.open)return;
    badge.dataset.state = status;
    badge.textContent = 'Muse ' + (museLabels[status] || '확인 실패');
  }catch{
    if(request === profileRequest)badge.textContent = 'Muse 연결 확인 실패';
  }
}
function positionAccountDialog(){
  const icon = $('logout').querySelector('.nav-icon').getBoundingClientRect();
  const bottom = Math.max(12, Math.min(innerHeight - icon.bottom, innerHeight - 340));
  accountDialog.style.setProperty('--account-left', (icon.right + 8) + 'px');
  accountDialog.style.setProperty('--account-bottom', bottom + 'px');
}
window.addEventListener('resize', () => {
  if(accountDialog.open)positionAccountDialog();
});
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
    $('conversation').replaceChildren();$('history').replaceChildren();drafts.clear();setQuestion('');
    $('app').hidden=true;location.reload();
  }else if(event.data.status==='cancelled')finishAccountPopup('계정 전환을 취소했거나 로그인하지 못했어요. 현재 계정은 유지됩니다.');
});
$('confirm-logout').onclick=async()=>{
  if(busy||accountPending)return;
  $('confirm-logout').disabled=true;
  try{await api('/auth/logout',{});workspace=null;history=[];examples={};$('conversation').replaceChildren();$('history').replaceChildren();drafts.clear();setQuestion('');location.assign('/');}
  catch(error){$('account-status').textContent=error.message;$('confirm-logout').disabled=false;}
};
(async()=>{try{const data=await api('/api/session');csrf=data.csrf;if(!data.authenticated){showLogin(data.configured);if(new URLSearchParams(location.search).has('login'))$('login-status').textContent='로그인을 마치지 못했어요. Google로 로그인을 다시 눌러 주세요.';return;}$('study').dataset.reader=data.reading_id;renderAccount(data);startSidebarWeather();$('login').hidden=true;$('app').hidden=false;await selectFeature('python');}catch{$('login').hidden=false;$('login-status').textContent='서버에 연결하지 못했어요. 잠시 후 새로고침해 주세요.';}})();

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
for(const button of document.querySelectorAll('#navigation .nav-items button,#logout,#feedback-send')){
  const icon=button.querySelector('.nav-icon');
  const sky=document.createElement('canvas');
  const inward=button.id==='logout';
  const effectDialog=button.closest('#feedback-dialog');
  const effectLayer=effectDialog?.querySelector('.feedback-effects');
  sky.className=inward?'nav-galaxy inward':'nav-galaxy';
  if(effectDialog)sky.classList.add('feedback-galaxy');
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
    if(button.disabled){update();return;}
    const t=(now-start)/1000;
    const r=icon.getBoundingClientRect();
    const origin=effectLayer?.getBoundingClientRect();
    const x=r.left+r.width/2-78-(origin?.left??0);
    const y=r.top+r.height/2-80-(origin?.top??0);
    sky.style.transform='translate3d('+x+'px,'+y+'px,0)';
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
      const radius=effectDialog?distance:distance*.85;
      const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;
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
    if(!button.disabled && (!effectDialog || effectDialog.open) && (hover || button.matches(':focus-visible'))){
      (effectLayer || document.body).append(sky);start=performance.now();draw(start);
      sky.classList.add('lit');
    }else{
      sky.classList.remove('lit');fade=setTimeout(()=>sky.remove(),300);
    }
  }
  button.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'){hover=true;update();}});
  button.addEventListener('pointerleave',()=>{hover=false;update();});
  button.addEventListener('focus',update);
  button.addEventListener('blur',update);
  effectDialog?.addEventListener('close',()=>{hover=false;update();});
}

// 포인터 끝의 빛: 위치만 동기화하며 클릭·선택·기본 커서에는 개입하지 않습니다.
(() => {
  const glow=document.createElement('span');glow.id='pointer-glow';glow.className='pointer-glow';glow.setAttribute('aria-hidden','true');document.body.append(glow);
  const pointer=matchMedia('(hover:hover) and (pointer:fine)');let frame=0,x=0,y=0;
  const symbol=$('dashboard-open');
  let flight=null;
  function release(){
    flight?.cancel();
    flight=null;
    glow.classList.remove('in-flight');
  }
  function absorb(){
    const box=symbol.querySelector('.nav-symbol-slot').getBoundingClientRect();
    const cx=box.left+box.width*.16,cy=box.top+box.height*.84;
    const pose=(px,py,w,h,angle=40)=>`translate3d(${px}px,${py}px,0) rotate(${angle}deg) scale(${w},${h})`;
    // Keep one mask for the full arrow and slide the light along its centerline.
    const path=document.createElementNS('http://www.w3.org/2000/svg','path');
    path.setAttribute('d','M5.3 39.2 C16 48.7 34 42.2 40.6 26.5 Q41.7 23.9 43.6 21.2');
    const length=path.getTotalLength();
    const arrow={
      transform:pose(box.left+box.width/2,box.top+box.height/2,box.width/48,box.height/48,0),
      clipPath:'path("M5.3 39.2 C15 46 33 40.5 39.5 26 L36.2 25.6 L43.6 21.2 L43.1 29.1 L41.6 27.2 C35.6 44.4 15 49.1 5.3 39.2 Z")',
      backgroundRepeat:'no-repeat',borderRadius:'0px'
    };
    const sweep=Array.from({length:31},(_,i)=>{
      const t=i/30;
      const point=path.getPointAtLength(length*t*(.2+.8*t));
      const radius=8+11*t**12;
      return {...arrow,offset:.49+.26*t,opacity:Math.min(1,t*10),
        backgroundSize:2*radius+'px '+2*radius+'px',
        backgroundPosition:(point.x-radius)+'px '+(point.y-radius)+'px'};
    });
    glow.classList.add('in-flight');
    flight=glow.animate([
      {offset:0,transform:pose(x,y,1,1),opacity:1},
      {offset:.13,transform:pose(x,y,1.45,1.45),opacity:1,easing:'ease-in'},
      {offset:.32,transform:pose((x+cx)/2-9,(y+cy)/2+3,.85,1.12),opacity:1},
      {offset:.45,transform:pose(cx,cy,0,0),opacity:0,backgroundSize:'48px 48px',backgroundPosition:'0px 0px'},
      ...sweep,
      {...sweep.at(-1),offset:.80,easing:'steps(1,end)'},
      {...sweep.at(-1),offset:.81,opacity:0},
      {...sweep.at(-1),offset:1,opacity:0}
    ],{duration:1450});
    flight.onfinish=()=>{
      if(symbol.matches(':hover')&&glow.classList.contains('is-visible'))absorb();
      else release();
    };
  }
  symbol.addEventListener('pointerleave',release);
  const hide=()=>{release();cancelAnimationFrame(frame);frame=0;glow.classList.remove('is-visible');};
  document.addEventListener('pointermove',event=>{
    if(!pointer.matches||event.pointerType==='touch'){hide();return;}
    x=event.clientX;y=event.clientY;
    if(!flight && symbol.contains(event.target))absorb();
    if(!frame)frame=requestAnimationFrame(()=>{glow.style.transform=`translate3d(${x}px,${y}px,0)`;glow.classList.add('is-visible');frame=0;});
  },{passive:true});
  document.addEventListener('pointerout',event=>{if(!event.relatedTarget)hide();},{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
  window.addEventListener('blur',hide);pointer.addEventListener('change',hide);
})();

const topics={python:'Python',task:'Git 작업순서',command:'Git 명령어',study:'개인학습'};
let dashboardPage=0, topic='all', dashboardRequest=0;

function toggleDashboard(open){
  window.closeStudy?.();
  closeQuiz();
  dashboardRequest++;
  $('dashboard-splash')?.remove();
  $('dashboard').setAttribute('aria-busy',String(open));
  $('dashboard').hidden=!open;
  requestAnimationFrame(updateNavLens);
  $('app').classList.toggle('dashboard-open',open);
  $('dashboard-open').setAttribute('aria-pressed',String(open));
  if(!open && dashEditing)setDashEdit(false);
  if(!open)showChoices(false);
  if(open){
    setResources(false);
    const splash=window.instepSplash.create();
    splash.id='dashboard-splash';
    $('dashboard').append(splash);
    loadDashboard(dashboardPage);
  }else{
    resizeQuestion();
  }
}

const reactionFilter=$('dash-reaction');
const reactions = {
  unknown:['😵','모르겠어요'], hard:['😓','어려워요'],
  unsure:['🤔','애매해요'], important:['⭐','중요해요']
};

let dashEditing=false,dashSaving=false;
const dashGrid=$('dash-grid');
const library=new Map(),selectedCards=new Set();
let filteredCards=[],lastSelected=null,quickReview=false,libraryOrder=[],pendingDelete=null;
const dashSearch=$('dash-search'),dashSort=$('dash-sort');
const motionOK=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
function animateDash(el,frames,duration=220,delay=0){
  if(motionOK())return el.animate(frames,{duration,delay,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'});
}
function dashAction(label,action,cls=''){
  const btn=element('button',cls,label);
  btn.type='button';btn.onclick=action;
  return btn;
}
function cardUpdate(item,changes){
  const task=(item.saving||Promise.resolve()).then(async()=>{
    const {state}=await api('/api/dashboard/card',{key:item.key,...changes});
    Object.assign(item,state);
    return true;
  }).catch(error=>{toast(error.message);return false;});
  item.saving=task;
  return task;
}
function updateDashDelete(){
  const count=selectedCards.size;
  $('dash-edit').disabled=dashSaving;
  $('dash-delete').disabled=!count||dashSaving;
  $('dash-delete').textContent=count?'삭제 ('+count+')':'선택 삭제';
  $('dash-quiz').disabled=!count||count>5||dashSaving;
  $('dash-quiz').textContent=count>5?'최대 5장':'선택 퀴즈';
  $('dash-save').disabled=dashSaving;
}
function setDashEdit(active){
  dashEditing=active;
  dashGrid.classList.toggle('editing',active);
  $('dash-edit').setAttribute('aria-pressed',String(active));
  for(const id of ['dash-delete','dash-save','dash-quiz'])$(id).hidden=!active;
  if(!active){selectedCards.clear();lastSelected=null;}
  for(const tile of dashGrid.querySelectorAll('.dash-tile')){
    tile.querySelector('.dash-check').checked=selectedCards.has(tile.record.key);
    tile.querySelector('.dash-card').setAttribute('aria-disabled',String(active));
  }
  updateDashDelete();
}
function finishEdit(){
  setDashEdit(false);
  const btn=$('dash-edit'),icon=btn.firstElementChild;
  if(icon){icon.style.display='none';}
  btn.dataset.saved='✓';
  setTimeout(()=>{delete btn.dataset.saved;if(icon)icon.style.display='';},950);
}
$('dash-edit').onclick=()=>{
  if(dashSaving)return;
  if(dashEditing){$('dash-save').click();return;}
  if(quickReview)$('dash-review').click();
  setDashEdit(true);
};
$('dash-save').onclick=async()=>{
  if(!dashEditing||dashSaving)return;
  await finishDashboardDrag();
  finishEdit();
};
$('dash-quiz').onclick=()=>{
  if(busy||!selectedCards.size||selectedCards.size>5)return;
  const keys=[...selectedCards];
  openQuizView('quiz-open');
  startQuiz(false,keys);
};
function selectCard(tile,extend){
  const key=tile.record.key,checked=tile.querySelector('input').checked;
  const from=filteredCards.findIndex(x=>x.key===lastSelected),to=filteredCards.indexOf(tile.record);
  const range=extend&&from>=0?filteredCards.slice(Math.min(from,to),Math.max(from,to)+1):[tile.record];
  for(const item of range)checked?selectedCards.add(item.key):selectedCards.delete(item.key);
  for(const t of dashGrid.querySelectorAll('.dash-tile'))t.querySelector('input').checked=selectedCards.has(t.record.key);
  lastSelected=key;
  updateDashDelete();
}
$('dash-delete').onclick=async()=>{
  if(!selectedCards.size||dashSaving||pendingDelete)return;
  const items=[...selectedCards].map(k=>library.get(k)).filter(Boolean);
  if(!confirm('선택한 '+items.length+'개의 기록과 이어진 대화를 삭제할까요?'))return;
  dashSaving=true;
  const bar=element('div','dash-undo');
  bar.setAttribute('role','status');
  const pending={items};
  pendingDelete=pending;
  setDashEdit(false);
  const motions=[...dashGrid.querySelectorAll('.dash-tile')].filter(t=>items.includes(t.record))
    .map(t=>animateDash(t,[{opacity:1},{opacity:0,scale:'.85'}],160)?.finished);
  await Promise.allSettled(motions);
  renderLibrary(dashboardPage);
  bar.append(element('span','',items.length+'개 기록 삭제 예정'),dashAction('실행 취소',()=>{
    clearTimeout(pending.timer);pendingDelete=null;bar.remove();dashSaving=false;updateDashDelete();
    renderLibrary(dashboardPage);toast('삭제를 취소했어요.');
  }));
  document.body.append(bar);
  pending.timer=setTimeout(async()=>{
    bar.remove();
    try{
      for(const feature of Object.keys(topics)){
        const group=items.filter(r=>r.feature===feature);
        if(!group.length)continue;
        const data=await api('/api/history',{feature,action:'delete',items:group.map(r=>r.source)});
        group.forEach(r=>library.delete(r.key));
        if(current===feature&&!busy&&!featureLoading){
          workspace=data.workspace;history=data.history;render();renderResources();
        }
      }
      toast('기록을 삭제했어요.');
    }catch(error){toast(error.message);}
    finally{
      pendingDelete=null;dashSaving=false;updateDashDelete();
      if(!$('dashboard').hidden)loadDashboard(dashboardPage);
    }
  },5000);
};
function updateCounts(items){
  for(const tab of document.querySelectorAll('[data-topic]')){
    const count=items.filter(x=>tab.dataset.topic==='all'||tab.dataset.topic===x.feature).length;
    let badge=tab.querySelector('small');
    if(!badge){badge=element('small');tab.append(badge);}
    if(badge.textContent!==String(count)){
      badge.textContent=count;animateDash(badge,[{opacity:0,translate:'0 5px'},{opacity:1,translate:'none'}]);
    }
    tab.setAttribute('aria-pressed',String(topic===tab.dataset.topic));
  }
  for(const option of choices.children){
    option.dataset.count=items.filter(x=>(topic==='all'||x.feature===topic)&&(!option.value||option.value===x.reaction)).length;
  }
  positionTopic();
}
function positionTopic(){
  const tab=$('dash-tabs').querySelector('[aria-pressed=true]');
  if(!tab)return;
  const parent=$('dash-tabs');
  parent.style.setProperty('--tab-left',tab.offsetLeft+'px');
  parent.style.setProperty('--tab-width',tab.offsetWidth+'px');
}
new ResizeObserver(positionTopic).observe($('dash-tabs'));
let studyDashboard=[];
function renderLibrary(page){
  if(topic==='study'){
    const query=dashSearch.value.trim().toLowerCase();
    const items=studyDashboard.filter(c=>[c.title,c.project,c.summary].some(text=>text.toLowerCase().includes(query)));
    const pages=Math.max(1,Math.ceil(items.length/20));
    dashboardPage=Math.max(0,Math.min(page,pages-1));
    $('dash-number').textContent=(dashboardPage+1)+' / '+pages;
    $('dash-prev').disabled=!dashboardPage;
    $('dash-next').disabled=dashboardPage===pages-1;
    dashGrid.replaceChildren();
    for(const card of items.slice(dashboardPage*20,dashboardPage*20+20)){
      const tile=element('article','sp-panel sp-study-tile');tile.record=card;
      tile.append(element('small','',card.project),element('h3','',card.title),
        element('p','',card.summary),element('small','',card.total?'최근 점수 '+card.score+' / '+card.total:''),
        quizButton('단원 열기',()=>window.openStudyUnit(card.project_id,card.unit)),
        quizButton('카드 숨기기',async()=>{
          try{
            await api('/api/study/'+card.project_id+'/dashboard',{idx:card.unit,saved:false});
            studyDashboard=studyDashboard.filter(c=>c!==card);
            if(topic==='study')renderLibrary(dashboardPage);
          }catch(error){toast(error.message);}
        }));
      dashGrid.append(tile);
    }
    if(!items.length)dashGrid.append(element('p','dash-status','개인학습 카드가 없어요.'));
    return;
  }
  const query=dashSearch.value.trim().toLowerCase();
  const items=[...library.values()].filter(r=>!pendingDelete?.items.some(x=>x.key===r.key)&&
    (!query||[r.source,r.answer,r.note].some(v=>v?.toLowerCase().includes(query))));
  updateCounts(items);
  const order=new Map(libraryOrder.map((k,i)=>[k,i]));
  const sort=dashSort.value;
  filteredCards=items.filter(r=>(topic==='all'||topic===r.feature)&&(!reactionFilter.value||reactionFilter.value===r.reaction));
  filteredCards.sort((a,b)=>{
    const pin=Number(!!b.pinned)-Number(!!a.pinned);
    const date=(b.used||'').localeCompare(a.used||'');
    if(pin)return pin;
    if(sort==='views')return (b.views||0)-(a.views||0)||date;
    if(sort==='old')return -date;
    if(sort==='recent')return date;
    return (order.get(a.key)??-1)-(order.get(b.key)??-1)||date;
  });
  const pages=Math.max(1,Math.ceil(filteredCards.length/20));
  const oldPage=dashboardPage,oldRects=new Map([...dashGrid.querySelectorAll('.dash-tile')].map(t=>[t.record.key,t.getBoundingClientRect()]));
  dashboardPage=Math.max(0,Math.min(page,pages-1));
  $('dash-number').textContent=[dashboardPage+1,pages].map(n=>String(n).padStart(2,'0')).join(' / ');
  $('dash-prev').disabled=!dashboardPage;
  $('dash-next').disabled=dashboardPage===pages-1;
  const pageItems=filteredCards.slice(dashboardPage*20,dashboardPage*20+20);
  if(motionOK()&&page===oldPage&&document.activeElement!==dashSearch){
    for(const tile of dashGrid.querySelectorAll('.dash-tile')){
      if(pageItems.includes(tile.record)||pendingDelete)continue;
      const rect=tile.getBoundingClientRect();
      const ghost=tile.querySelector('.dash-card').cloneNode(true);
      ghost.classList.replace('dash-card','dash-exit');
      ghost.inert=true;
      Object.assign(ghost.style,{position:'fixed',left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',pointerEvents:'none',zIndex:4});
      document.body.append(ghost);
      animateDash(ghost,[{opacity:.9},{opacity:0,scale:'.78'}],140).onfinish=()=>ghost.remove();
    }
  }
  const latest=items.reduce((last,r)=>r.viewed&&(!last||r.viewed>last.viewed)?r:last,null);
  dashGrid.replaceChildren(...pageItems.map(item=>dashboardCard(item,item===latest)));
  if(oldPage!==dashboardPage||document.activeElement===dashSearch)dashGrid.scrollTop=0;
  if(!pageItems.length){
    const empty=element('div','dash-status dash-empty');
    const cat=element('img');cat.src='/assets/instep-symbol.svg';cat.alt='';
    empty.append(cat,element('p','',library.size?'조건에 맞는 학습 기록이 없어요.':'첫 질문으로 학습을 시작해 보세요.'),
      dashAction(library.size?'필터 초기화':'학습 시작',()=>{
        if(!library.size){toggleDashboard(false);$('question').focus();return;}
        topic='all';dashSearch.value='';choices.firstElementChild.click();
      }));
    dashGrid.append(empty);
  }
  setDashEdit(dashEditing);
  [...dashGrid.querySelectorAll('.dash-tile')].forEach((tile,i)=>{
    const old=oldRects.get(tile.record.key),box=tile.getBoundingClientRect();
    const x=old?old.left-box.left:Math.sign(dashboardPage-oldPage)*35;
    const y=old?old.top-box.top:6;
    if(!old||x||y)animateDash(tile,[{opacity:old?1:0,translate:x+'px '+y+'px'},{opacity:1,translate:'none'}],240,old?0:i*15);
  });
  dashFades();
}
function dashFades(){
  dashGrid.classList.toggle('top-fade',dashGrid.scrollTop>5);
  dashGrid.classList.toggle('bottom-fade',dashGrid.scrollHeight-dashGrid.clientHeight-dashGrid.scrollTop>5);
}
dashGrid.addEventListener('scroll',dashFades);
new ResizeObserver(dashFades).observe(dashGrid);
dashGrid.onpointermove=e=>{
  if(!motionOK()||e.pointerType==='touch'||dashEditing)return;
  const rect=dashGrid.getBoundingClientRect();
  dashGrid.style.setProperty('--light-x',e.clientX-rect.left+'px');
  dashGrid.style.setProperty('--light-y',e.clientY-rect.top+'px');
  const tile=e.target.closest('.dash-tile');
  if(!tile)return;
  const box=tile.getBoundingClientRect();
  const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height;
  tile.style.setProperty('--rx',(0.5-y)*3+'deg');
  tile.style.setProperty('--ry',(x-0.5)*3+'deg');
  tile.style.setProperty('--shine-x',x*100+'%');
  tile.style.setProperty('--shine-y',y*100+'%');
};
$('dash-find').onclick=()=>{
  dashSearch.hidden=!dashSearch.hidden;
  if(!dashSearch.hidden)dashSearch.focus();
  else{dashSearch.value='';renderLibrary(0);}
};
dashSearch.oninput=()=>renderLibrary(0);
dashSearch.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();$('dash-find').click();}};
dashSort.onchange=()=>renderLibrary(0);
$('dash-review').onclick=()=>{
  quickReview=!quickReview;
  $('dash-review').setAttribute('aria-pressed',String(quickReview));
  $('dash-review').textContent=quickReview?'복습 종료':'빠른 복습';
  renderLibrary(dashboardPage);
};
dashGrid.onkeydown=e=>{
  const tile=e.target.closest('.dash-tile');
  if(!tile||!e.target.matches('.dash-card'))return;
  const cols=getComputedStyle(dashGrid).gridTemplateColumns.split(' ').length;
  const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key];
  if(!delta)return;
  e.preventDefault();
  const i=filteredCards.indexOf(tile.record)+delta;
  if(i<0||i>=filteredCards.length)return;
  if(Math.floor(i/20)!==dashboardPage)renderLibrary(Math.floor(i/20));
  dashGrid.children[i%20].querySelector('.dash-card').focus();
};
function enableCardDrag(grid,selector,enabled,save){
  let drag=null;
  grid.addEventListener('pointerdown',event=>{
    const tile=event.target.closest(selector);
    if(drag||!enabled()||!tile||event.button!==0||event.target.closest('input'))return;
    grid.setPointerCapture(event.pointerId);
    drag={tile,extend:event.shiftKey,x:event.clientX,y:event.clientY,pointer:event.pointerId,original:[...grid.children]};
  });
  grid.addEventListener('pointermove',event=>{
    if(!drag||drag.pointer!==event.pointerId)return;
    const {tile,x,y}=drag;
    if(!drag.moved&&Math.hypot(event.clientX-x,event.clientY-y)<(event.pointerType==='touch'?16:11))return;
    if(grid===dashGrid&&dashSort.value!=='custom'){
      if(!drag.warned)toast('순서를 바꾸려면 사용자 지정순을 선택하세요.');
      drag.warned=true;
      return;
    }
    if(!drag.moved&&grid===dashGrid){
      const box=tile.getBoundingClientRect();
      drag.ghost=tile.querySelector('.dash-card').cloneNode(true);
      drag.ghost.classList.add('dash-ghost');
      Object.assign(drag.ghost.style,{width:box.width+'px',height:box.height+'px',left:box.left+'px',top:box.top+'px'});
      drag.ghost.inert=true;
      document.body.append(drag.ghost);
    }
    if(drag.ghost)drag.ghost.style.translate=(event.clientX-x)+'px '+(event.clientY-y)+'px';
    drag.moved=true;
    tile.classList.add('moving');
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest(selector);
    if(!target||tile===target||target.parentElement!==grid)return;
    if(grid===dashGrid&&!!target.record.pinned!==!!tile.record.pinned)return;
    // Ignore passing cards and require a deliberate move past the shared edge.
    if(target.getAnimations().some(a=>a.id==='card-shift'&&a.playState==='running'))return;
    const bounds=target.getBoundingClientRect();
    const insetX=Math.min(48,bounds.width*.22),insetY=Math.min(32,bounds.height*.22);
    if(event.clientX<bounds.left+insetX||event.clientX>bounds.right-insetX||
       event.clientY<bounds.top+insetY||event.clientY>bounds.bottom-insetY)return;
    if(drag.lastMove&&Math.hypot(event.clientX-drag.lastMove.x,event.clientY-drag.lastMove.y)<16)return;
    drag.lastMove={x:event.clientX,y:event.clientY};
    const cards=[...grid.children];
    const before=cards.map(c=>c.getBoundingClientRect());
    cards.forEach(c=>c.getAnimations().filter(a=>a.id==='card-shift').forEach(a=>a.cancel()));
    grid.insertBefore(tile,cards.indexOf(tile)<cards.indexOf(target)?target.nextSibling:target);
    cards.forEach((c,i)=>{
      const rect=c.getBoundingClientRect();
      const dx=before[i].left-rect.left,dy=before[i].top-rect.top;
      if(c!==tile&&(dx||dy))c.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'none'}],{id:'card-shift',duration:250,easing:'cubic-bezier(.22,.8,.24,1)'});
    });
  });
  function cancelDrag(){
    if(!drag)return;
    drag.ghost?.remove();
    drag.tile.classList.remove('moving');
    grid.replaceChildren(...drag.original);
    if(grid.hasPointerCapture(drag.pointer))grid.releasePointerCapture(drag.pointer);
    drag=null;
  }
  grid.addEventListener('lostpointercapture',cancelDrag);
  document.addEventListener('keydown',async event=>{
    if(event.key!=='Escape'||event.repeat||event.isComposing||event.defaultPrevented||
       document.querySelector('dialog[open]')||!$('dash-choices').hidden)return;
    if(grid===dashGrid){
      if(!dashEditing||$('dashboard').hidden)return;
      event.preventDefault();
      await finishDrag(false);
      finishEdit();
      $('dash-edit').focus();
    }else{
      if(!historyEditing||!$('dashboard').hidden||!$('app').classList.contains('resources-open')||
         $('resource-history').hidden)return;
      event.preventDefault();
      await finishDrag(false);
      historyEditing=false;
      selectedHistory.clear();
      renderResources();
      if($('app').classList.contains('resources-open'))$('history-edit').focus();
    }
  });
  grid.addEventListener('pointerup',()=>finishDrag(true));
  async function finishDrag(toggleSelection){
    if(!drag)return;
    drag.ghost?.remove();
    const {tile,moved,original,pointer,extend,warned}=drag;
    drag=null;
    if(grid.hasPointerCapture(pointer))grid.releasePointerCapture(pointer);
    tile.classList.remove('moving');
    if(!moved){
      if(toggleSelection&&!warned){tile.extend=extend;tile.querySelector('input').click();tile.extend=false;}
      return;
    }
    const cards=[...grid.children];
    if(cards.every((c,i)=>original[i]===c))return;
    await save(cards);
  }
  return ()=>finishDrag(false);
}
const finishDashboardDrag=enableCardDrag(dashGrid,'.dash-tile',()=>dashEditing&&!dashSaving,async cards=>{
  dashSaving=true;
  updateDashDelete();
  try{
    const items=cards.map(c=>c.record.key);
    await api('/api/dashboard/order',{items});
    const remaining=new Set(items),sorted=[...library.values()].sort((a,b)=>(b.used||'').localeCompare(a.used||''));
    const known=new Set(libraryOrder);
    const order=sorted.map(x=>x.key).filter(k=>!known.has(k)).concat(libraryOrder);
    let i=0;
    libraryOrder=order.map(k=>remaining.has(k)?items[i++]:k);
    dashSort.value='custom';
    renderLibrary(dashboardPage);toast('기록 순서를 저장했어요.');
  }
  catch(error){toast(error.message);await loadDashboard(dashboardPage);}
  finally{dashSaving=false;updateDashDelete();}
});

let detailItem=null,detailOrigin=null,closingDetail=false;
const detail=$('dash-detail');
function dashboardCard(item,recent){
  const {source,answer,feature,key,reaction=''}=item;
  const sections=answer.split(/^###\s+[^\n]+\n/m);
  const summary=(sections[1]||answer).replace(/```[\s\S]*?```/g,'').replace(/[*#`]/g,'').trim();
  const example=sections.slice(3).join('\n')||answer;
  const code=example.match(/```[^\n]*\n([\s\S]*?)```/)?.[1]||example.match(/`([^`\n]+)`/)?.[1];
  const line=source.trim().split('\n')[0];
  const title=feature==='command'||line.length<20?line:sections[1]?.match(/`([^`\n]{2,32})`/)?.[1]||line;
  const tile=element('div','dash-tile');
  tile.record=item;
  tile.classList.toggle('recent',recent);
  const card=element('button','dash-card');
  const subject=element('span','dash-subject',topics[feature]);
  subject.prepend(element('b','',{python:'</>',task:'⑂',command:'>_'}[feature]));
  if(item.note)subject.append(element('i','','✎'));
  const heading=element('strong','',title);
  const desc=element('span','dash-summary',summary);
  const query=dashSearch.value.trim().toLowerCase();
  if(query){
    highlightMatch(heading,query);
    const match=[source,summary,item.note,answer].find(v=>v?.toLowerCase().includes(query));
    if(match){
      const offset=Math.max(0,match.toLowerCase().indexOf(query)-12);
      desc.textContent=(offset?'…':'')+match.slice(offset,offset+155);
      highlightMatch(desc,query);
    }
  }
  card.append(subject,heading,desc);
  if(code){
    const preview=element('code');
    highlightCode(preview,code.trim().split('\n').slice(0,2).join('\n'),feature==='python'?'python':'bash');
    card.append(preview);
  }
  if(item.used)card.append(element('time','dash-date',new Date(item.used).toLocaleDateString('ko-KR')));
  const pin=dashAction('',async()=>{
    pin.disabled=true;
    if(await cardUpdate(item,{pinned:!item.pinned})){
      setHistoryPin(feature,source,item.pinned);
      if(current===feature)renderResources();
      toast(item.pinned?'첫 페이지에 고정했어요.':'고정을 해제했어요.');
      renderLibrary(item.pinned?0:dashboardPage);
    }
    pin.disabled=false;
  },'dash-pin');
  pin.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10v2l-1.5 1v5l3 3v1H5.5v-1l3-3V6L7 5Z"/><path d="M12 15v6"/></svg>';
  pin.setAttribute('aria-label',item.pinned?'고정 해제':'첫 페이지에 고정');
  pin.setAttribute('aria-pressed',String(!!item.pinned));
  if(quickReview)card.classList.add('covered');
  card.onclick=e=>{
    if(dashEditing){if(e.detail===0)check.click();return;}
    if(card.classList.contains('covered')){card.classList.remove('covered');return;}
    showDetail(item,card);
  };
  const check=element('input','dash-check');
  check.type='checkbox';
  check.setAttribute('aria-label',title+' 선택');
  check.onclick=e=>selectCard(tile,e.shiftKey||tile.extend);
  tile.append(card,pin,check);
  attachReaction(tile,card,key,reaction,title,false);
  return tile;
}
function detailTransform(card){
  const from=card.getBoundingClientRect(),to=detail.getBoundingClientRect();
  return {transform:'translate('+(from.left+from.width/2-to.left-to.width/2)+'px,'+(from.top+from.height/2-to.top-to.height/2)+'px) scale('+from.width/to.width+','+from.height/to.height+')',opacity:.25};
}
function moveDetail(step){
  const target=filteredCards[filteredCards.indexOf(detailItem)+step];
  if(target)showDetail(target);
}
function showDetail(item,origin){
  if(closingDetail)return;
  const index=filteredCards.indexOf(item);
  if(index>=0&&Math.floor(index/20)!==dashboardPage)renderLibrary(Math.floor(index/20));
  const tile=[...dashGrid.children].find(t=>t.record===item);
  detailOrigin=origin||tile?.querySelector('.dash-card');
  detailItem=item;
  dashGrid.querySelector('.recent')?.classList.remove('recent');
  tile?.classList.add('recent');
  item.viewed=new Date().toISOString();
  cardUpdate(item,{view:true});
  const body=$('dash-body'),tools=$('detail-tools');
  tools.hidden=false;
  const prev=dashAction('‹',()=>moveDetail(-1)),next=dashAction('›',()=>moveDetail(1));
  prev.disabled=index<=0;next.disabled=index<0||index===filteredCards.length-1;
  prev.setAttribute('aria-label','이전 기록');next.setAttribute('aria-label','다음 기록');
  const badge=element('div','detail-badge');
  attachReaction(badge,prev,item.key,item.reaction||'',item.source.slice(0,30),false);
  const follow=dashAction('이어서 질문 ↗',async()=>{
    if(busy||featureLoading){toast('현재 요청이 끝나면 다시 시도해 주세요.');return;}
    detail.close();
    toggleDashboard(false);
    if(current!==item.feature)await selectFeature(item.feature);
    if(current!==item.feature||busy||featureLoading)return;
    const draft=$('question').value;
    if(workspace?.key!==item.key){
      setQuestion(item.source);await ask(false);
      if(current!==item.feature)return;
      setQuestion(draft);
    }
    if(workspace?.key!==item.key)return;
    if(current==='python')$('mode').value='follow';
    else if(!draft)setQuestion(item.source+'\n');
    $('question').focus();resizeQuestion();
  });
  const chart=element('section','answer-diagram');chart.hidden=true;
  const diagram=dashAction('다이어그램',async()=>{
    if(!chart.childElementCount){
      diagram.disabled=true;diagram.textContent='생성 중…';
      try{drawDiagram(chart,await api('/api/diagram',{dashboard:true,key:item.key,feature:item.feature,index:0}));}
      catch(error){toast(error.message);return;}
      finally{diagram.disabled=false;diagram.textContent='다이어그램';}
    }
    chart.hidden=!chart.hidden;diagram.setAttribute('aria-pressed',String(!chart.hidden));
    if(!chart.hidden)detail.scrollTop=0;
  });
  tools.replaceChildren(prev,next,badge,diagram,follow);
  body.replaceChildren(element('pre','',item.source),chart);
  markdown(body,item.answer);
  for(const code of body.querySelectorAll('pre code')){
    const btn=dashAction('복사',async()=>{
      try{await navigator.clipboard.writeText(code.textContent);toast('코드를 복사했어요.');}
      catch{toast('클립보드 권한을 확인해 주세요.');}
    },'code-copy');
    code.parentElement.append(btn);
  }
  const note=element('textarea');note.value=item.note||'';note.maxLength=500;note.placeholder='나만의 메모를 남겨 보세요.';
  note.setAttribute('aria-label','개인 메모');
  const save=dashAction('메모 저장',async()=>{
    save.disabled=true;
    if(await cardUpdate(item,{note:note.value}))toast('메모를 저장했어요.');
    save.disabled=false;
  });
  const notes=element('div','detail-notes');notes.append(note,save);body.append(notes);
  const terms=r=>new Set((r.source+' '+r.answer.slice(0,160)).toLowerCase().match(/[a-z_가-힣]{2,}/g)||[]);
  const words=terms(item);
  const similar=[...library.values()].filter(x=>x!==item&&x.feature===item.feature)
    .map(x=>[x,[...terms(x)].filter(w=>words.has(w)).length]).filter(x=>x[1])
    .sort((a,b)=>b[1]-a[1]).slice(0,3);
  if(similar.length){
    const related=element('div','detail-related');related.append(element('strong','','관련 기록'));
    for(const [other] of similar)related.append(dashAction(other.source.slice(0,42),()=>showDetail(other)));
    body.append(related);
  }
  if(!detail.open){
    detail.showModal();
    if(detailOrigin)animateDash(detail,[detailTransform(detailOrigin),{transform:'none',opacity:1}],300);
  }else animateDash(body,[{opacity:.25,translate:'8px 0'},{opacity:1,translate:'none'}]);
  detail.scrollTop=0;readProgress();
}
function readProgress(){
  const length=detail.scrollHeight-detail.clientHeight;
  $('detail-progress').style.scale=((detailItem||attemptView)&&length>1?detail.scrollTop/length:0)+' 1';
}
detail.addEventListener('scroll',readProgress);
document.addEventListener('keydown',e=>{
  if(!detail.open||closingDetail)return;
  if(attemptView&&!attemptView.lesson&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();attemptView.nav(e.key==='ArrowLeft'?-1:1);return;
  }
  if(!detailItem||e.target.matches('textarea,input'))return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();moveDetail(e.key==='ArrowLeft'?-1:1);}
});
async function closeDetail(){
  if(closingDetail)return;
  closingDetail=true;
  const target=attemptView?.row||(detailItem&&detailOrigin);
  if(target?.isConnected){
    const motion=animateDash(detail,[{transform:'none',opacity:1},detailTransform(target)],210);
    await motion?.finished.catch(()=>{});
  }
  detail.close();
}
detail.oncancel=e=>{e.preventDefault();closeDetail();};
detail.onclose=()=>{
  closingDetail=false;
  if(attemptView){
    const active=attemptView;attemptView=null;
    const groups=active.row.closest('.log-groups');
    if(active.changed||groups?.classList.contains('pending-redraw')){
      groups?.classList.remove('pending-redraw');active.refresh();
    }
  }
  $('detail-tools').hidden=true;
  $('detail-tools').replaceChildren();
  $('detail-progress').style.scale='0 1';
  if(detailItem&&!$('dashboard').hidden){
    const key=detailItem.key,scroll=dashGrid.scrollTop;
    renderLibrary(dashboardPage);dashGrid.scrollTop=scroll;
    [...dashGrid.children].find(t=>t.record?.key===key)?.querySelector('.dash-card').focus({preventScroll:true});
  }
  detailItem=null;
};
document.addEventListener('pointerdown',event=>{
  for(const picker of document.querySelectorAll('.reaction-picker:not([hidden])')){
    const toggle=picker.previousElementSibling;
    if(picker.contains(event.target)||toggle.contains(event.target))continue;
    picker.hidden=true;
    toggle.setAttribute('aria-expanded','false');
  }
},true);

function paintReaction(button,value,emoji){
  button.replaceChildren(value==='unknown'||value==='unsure'
    ? element('span','emoji-'+value,emoji) : emoji);
}

function attachReaction(tile,card,key,reaction,title,isQuestion){
  const toggle=element('button','reaction-toggle');
  const picker=element('div','reaction-picker');
  picker.hidden=true;
  function refresh(){
    const selected=reactions[reaction];
    toggle.dataset.reaction=reaction;
    tile.classList.toggle('starred',reaction==='important');
    paintReaction(toggle,reaction,selected ? selected[0] : '☺');
    toggle.title=selected ? selected[1]+' · 감정표현 변경' : '감정표현 추가';
    toggle.setAttribute('aria-label',title+' '+toggle.title);
    toggle.setAttribute('aria-expanded',String(!picker.hidden));
    for(const option of picker.children){
      option.setAttribute('aria-pressed',String(option.dataset.value===reaction));
    }
  }
  for(const [value,[emoji,label]] of Object.entries(reactions)){
    const option=element('button','');
    paintReaction(option,value,emoji);
    if(!isQuestion)option.append(' '+label);
    option.setAttribute('aria-label',label);
    option.dataset.value=value;
    option.title=label+' · 다시 선택하면 해제됩니다';
    option.onclick=async()=>{
      if(toggle.disabled)return;
      picker.hidden=true;
      toggle.disabled=true;
      try{
        const result=await api('/api/dashboard/reaction',{key,reaction:reaction===value?'':value});
        reaction=result.reaction;
        toast(reaction?'이모지를 저장했어요.':'이모지를 해제했어요.');
        if(workspace?.key===key)workspace.reaction=reaction;
        document.querySelectorAll('.reaction-toggle').forEach(other=>{
          if(other.recordKey===key)other.syncReaction(reaction);
        });
        if(library.has(key)){
          library.get(key).reaction=reaction;
          if(!$('dashboard').hidden&&!detail.open){
            if(reactionFilter.value&&reaction!==reactionFilter.value)renderLibrary(dashboardPage);
            else updateCounts([...library.values()]);
          }
        }
      }catch(error){
        toast(error.message);
      }finally{
        toggle.disabled=false;
        refresh();
      }
    };
    picker.append(option);
  }
  toggle.onclick=()=>{picker.hidden=!picker.hidden;refresh();};
  tile.onfocusout=event=>{
    if(!tile.contains(event.relatedTarget)){picker.hidden=true;refresh();}
  };
  tile.onkeydown=event=>{
    if(event.key==='Escape'&&!picker.hidden){event.stopPropagation();picker.hidden=true;refresh();toggle.focus();}
  };
  card.addEventListener('click',()=>{picker.hidden=true;refresh();});
  toggle.recordKey=key;
  toggle.syncReaction=value=>{reaction=value;refresh();};
  if(isQuestion){
    const tools=element('div','question-reactions');
    tools.append(toggle,picker);
    tile.append(tools);
  }else tile.append(toggle,picker);
  refresh();
}

async function loadDashboard(page){
  const id=++dashboardRequest;
  showSkeleton(dashGrid,'학습 기록을 불러오는 중…',20);
  $('dash-prev').disabled=$('dash-next').disabled=true;
  try{
    let offset=0,states={},rows=[];
    while(true){
      const data=await api('/api/dashboard/library?offset='+offset);
      if(id!==dashboardRequest)return;
      if(!offset)states=data.states||{};
      rows.push(...data.cards);
      if(!data.more||!data.cards.length)break;
      offset+=data.cards.length;
    }
    const activity=await api('/api/study/activity').catch(()=>null);
    if(id!==dashboardRequest)return;
    studyDashboard=activity?.cards||[];
    library.clear();
    libraryOrder=states.dashboard_order||[];
    for(const item of rows){
      Object.assign(item,states['card_'+item.key],{reaction:states['reaction_'+item.key]||item.reaction||''});
      library.set(item.key,item);
    }
    renderLibrary(page);
  }catch(error){
    if(id!==dashboardRequest)return;
    const status=element('p','dash-status','학습 기록을 불러오지 못했어요. ');
    status.append(dashAction('다시 시도',()=>loadDashboard(page)));
    dashGrid.replaceChildren(status);
  }finally{
    const splash=$('dashboard-splash');
    if(id===dashboardRequest && splash && !splash.classList.contains('leaving')){
      $('dashboard').setAttribute('aria-busy','false');
      splash.classList.add('leaving');
      Promise.allSettled(splash.getAnimations().map(animation=>animation.finished))
        .then(()=>splash.remove());
    }
  }
}
$('dashboard-open').onclick=()=>toggleDashboard($('dashboard').hidden);
const choices=$('dash-choices');
function showChoices(open){
  choices.hidden=!open;
  reactionFilter.setAttribute('aria-expanded',String(open));
}
reactionFilter.onclick=()=>showChoices(choices.hidden);
for(const [value,[emoji,label]] of Object.entries({'':['전체','전체'],...reactions})){
  const option=element('button','');
  paintReaction(option,value,emoji);
  option.value=value;
  option.dataset.value=value;
  option.title=label;
  option.setAttribute('aria-label',label);
  option.setAttribute('aria-pressed',String(!value));
  option.onclick=()=>{
    reactionFilter.value=value;
    paintReaction(reactionFilter,value,value?emoji:'☺');
    reactionFilter.title='이모지 필터 · '+label;
    reactionFilter.setAttribute('aria-label',reactionFilter.title);
    for(const item of choices.children)item.setAttribute('aria-pressed',String(item===option));
    showChoices(false);
    reactionFilter.focus();
    renderLibrary(0);
  };
  choices.append(option);
}
document.addEventListener('click',event=>{
  if(!choices.hidden && !choices.contains(event.target) && event.target!==reactionFilter)showChoices(false);
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!choices.hidden){
    showChoices(false);
    reactionFilter.focus();
  }
});
choices.parentElement.addEventListener('focusout',event=>{
  if(!choices.contains(event.relatedTarget)&&event.relatedTarget!==reactionFilter)showChoices(false);
});
$('dash-close').onclick=closeDetail;
$('dash-prev').onclick=()=>renderLibrary(dashboardPage-1);
$('dash-next').onclick=()=>renderLibrary(dashboardPage+1);
for(const tab of document.querySelectorAll('[data-topic]')){
  tab.onclick=()=>{topic=tab.dataset.topic;renderLibrary(0);};
}
for(const menu of document.querySelectorAll('[data-feature]')){
  menu.addEventListener('click',()=>toggleDashboard(false));
}

const quizPanel=$('quiz-panel');
let quizRun=0;
// 심볼의 곡선을 따라 느리게 출발하고 오른쪽 위로 가속하는 배경 별빛.
function quizStarlight(){
  let frame;
  const timers=[];
  const active=new Map();
  function margins(){
    const p=quizPanel.getBoundingClientRect();
    const edge=Math.max(0,$('navigation').getBoundingClientRect().right);
    return {
      left:[edge,0,p.left-edge,innerHeight],
      right:[p.right,0,innerWidth-p.right,innerHeight],
      top:[Math.max(edge,p.left),0,p.width,p.top],
      bottom:[Math.max(edge,p.left),p.bottom,p.width,innerHeight-p.bottom]
    };
  }
  function fit(){
    if(!active.size)return;
    const areas=margins();
    for(const [sky,side] of active){
      const [x,y,w,h]=areas[side];
      sky.style.left=x+3+'px';sky.style.top=y+3+'px';
      sky.style.width=Math.max(0,w-6)+'px';sky.style.height=Math.max(0,h-6)+'px';
    }
    frame=requestAnimationFrame(fit);
  }
  function shoot(slot){
    if(!document.hidden&&active.size<3){
      const areas=margins();
      const sides=Object.keys(areas).filter(k=>areas[k][2]>=30&&areas[k][3]>=30);
      const occupied=new Set(active.values());
      const free=sides.filter(side=>!occupied.has(side));
      const pool=free.length?free:sides;
      if(pool.length){
        const side=pool[Math.floor(Math.random()*pool.length)];
        const [,,w,h]=areas[side];
        launch(side,w-6,h-6);
      }
      cancelAnimationFrame(frame);fit();
    }
    timers[slot]=setTimeout(shoot,1150+Math.random()**1.5*3600,slot);
  }
  function launch(side,w,h){
    const sky=document.createElementNS('http://www.w3.org/2000/svg','svg');
    sky.classList.add('quiz-starlight');
    sky.setAttribute('aria-hidden','true');
    sky.dataset.side=side;
    active.set(sky,side);
    $('quiz').prepend(sky);
    const horizontal=side==='top'||side==='bottom';
    const x=w*(.06+Math.random()*.55),y=h*(horizontal ? .5+Math.random()*.32 : .23+Math.random()*.68);
    const dx=(w-x)*.94,dy=y+40;
    const path=document.createElementNS(sky.namespaceURI,'path');
    path.setAttribute('d',`M${x} ${y} c${dx*.48} ${dy*.12} ${dx*.78} ${-dy*.25} ${dx} ${-dy}`);
    const length=path.getTotalLength();
    const frames=Array.from({length:61},(_,i)=>{
      const t=i/60,d=length*t*(.2+.8*t),p=path.getPointAtLength(d);
      return {offset:t,d,p,opacity:Math.min(1,t*8)};
    });
    const duration=650+Math.min(430,length*.55);
    for(const [width,alpha,tail] of [[2,.07,150],[1,.22,90],[1,.67,35]]){
      const streak=path.cloneNode();
      streak.setAttribute('stroke-width',width);
      streak.setAttribute('stroke-opacity',alpha);
      streak.setAttribute('stroke-dasharray',tail+' '+(length+tail));
      sky.append(streak);
      streak.animate(frames.map(({offset,d,opacity})=>({offset,opacity,strokeDashoffset:(tail-d)+'px'})),{duration});
    }
    const star=document.createElementNS(sky.namespaceURI,'circle');
    const flare=document.createElementNS(sky.namespaceURI,'g');
    star.setAttribute('r','2.8');
    const rays=document.createElementNS(sky.namespaceURI,'path');
    rays.setAttribute('class','quiz-flare');
    rays.setAttribute('d','M0 -17 Q1 -1 12 0 Q1 1 0 17 Q-1 1 -12 0 Q-1 -1 0 -17');
    flare.append(star,rays);sky.append(flare);
    rays.animate(frames.map(({offset:t})=>({
      offset:t,transform:`rotate(${-18+t*52}deg) scale(${.57+.68*Math.sin(t*11)**4})`,
      opacity:.65+.35*Math.sin(t*11)**2
    })),{duration});
    for(let i=0;i<18;i++){
      const t=.12+i*.04,p=frames[Math.round(t*60)].p;
      const dust=document.createElementNS(sky.namespaceURI,'circle');
      dust.setAttribute('r',String(.55+Math.random()*.85));
      dust.setAttribute('cx',p.x);dust.setAttribute('cy',p.y);
      sky.append(dust);
      dust.animate([{opacity:0},{opacity:1,offset:.18},
        {opacity:0,transform:`translate(${(Math.random()-.55)*38}px,${6+Math.random()*14}px)`}],
        {duration:Math.min(310,(1-t)*duration),delay:t*duration,fill:'both'});
    }
    flare.animate(frames.map(({offset,p,opacity})=>({offset,opacity,transform:`translate(${p.x}px,${p.y}px)`})),{duration}).onfinish=()=>{active.delete(sky);sky.remove();};
  }
  for(let slot=0;slot<3;slot++){
    timers[slot]=setTimeout(shoot,100+Math.random()*300+slot*(350+Math.random()*650),slot);
  }
  return ()=>{
    timers.forEach(id=>clearTimeout(id));
    cancelAnimationFrame(frame);
    for(const sky of active.keys())sky.remove();
    active.clear();
  };
}
let stopQuizLight;
function closeQuiz(){
  if($('quiz').hidden)return;
  quizRun++;
  stopQuizLight?.();
  $('quiz').hidden=true;
  $('app').classList.remove('quiz-open');
  $('quiz-open').classList.remove('active');
  $('quiz-history').classList.remove('active');
  document.querySelector('[data-feature="'+current+'"]').classList.add('active');
  requestAnimationFrame(updateNavLens);
}
function quizButton(label,action,style=''){
  const button=element('button',style,label);
  button.onclick=action;
  return button;
}
const quizPrefs={mode:'auto',subject:'all',project:'',count:'5',difficulty:'mixed',reaction:''};
const quizSubjects={all:'전체 과목',python:'Python',task:'Git 작업순서',command:'Git 명령어',study:'개인학습'};
const logPrefs={search:'',result:'all',days:'0',origin:'all',sort:'new',pinned:false};
function quizSelect(label,items,prefs,field,change){
  const wrap=element('label','quiz-field',label);
  const select=element('select');
  for(const [value,text] of Object.entries(items))select.add(new Option(text,value));
  select.value=prefs[field];
  select.onchange=()=>{prefs[field]=select.value;change();};
  wrap.append(select);
  return wrap;
}
function quizSegments(label,items,field,change){
  const wrap=element('div','quiz-field',label),group=element('div','quiz-segments');
  group.setAttribute('role','group');group.setAttribute('aria-label',label);
  for(const [key,text] of Object.entries(items)){
    const button=quizButton(text,()=>{quizPrefs[field]=key;change();});
    button.dataset.field=field;button.value=key;
    if(field==='difficulty'){
      const bars=element('span','level-bars');
      for(let i=1;i<=3;i++){
        const bar=element('i');bar.style.height=(3+i*3)+'px';
        if(i>{basic:1,mixed:2,applied:3}[key])bar.style.opacity='.23';
        bars.append(bar);
      }
      button.prepend(bars);
    }
    group.append(button);
  }
  wrap.append(group);return wrap;
}
function quizCat(state){
  const cat=element('span','tiny-planet '+state);
  const image=element('img');image.src='/assets/instep-symbol.svg';image.alt='';
  cat.append(image);cat.setAttribute('aria-hidden','true');return cat;
}
function quizIntro(){
  quizKeyAction=null;
  const run=++quizRun;
  const modes=element('div','quiz-modes'),fields=element('div','quiz-settings');
  const summary=element('p','quiz-estimate'),due=element('div','review-status','복습 일정을 확인하고 있어요.');
  const start=quizButton('퀴즈 시작',()=>startQuiz(false,null,{...quizPrefs,count:Number(quizPrefs.count)}),'quiz-primary launch-quiz');
  let available,edited=false,studyProjects={};
  function refresh(){
    for(const btn of modes.children)btn.setAttribute('aria-pressed',String(btn.value===quizPrefs.mode));
    for(const btn of fields.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.value===quizPrefs[btn.dataset.field]));
    const total=available?.filter(c=>(quizPrefs.subject==='all'||c.subject===quizPrefs.subject)&&
      (!quizPrefs.reaction||c.reaction===quizPrefs.reaction)&&(quizPrefs.mode==='auto'||c[quizPrefs.mode])).length;
    const count=Math.min(Number(quizPrefs.count),total??10);
    start.disabled=quizPrefs.subject==='study'?!Object.keys(studyProjects).length||quizPrefs.mode==='due':count===0;
    summary.textContent=(total==null?'':('출제 가능 '+total+'장 · '))+(count?'검토 후 최대 '+count+'문제 · 약 '+count+'~'+count*2+'분':'조건에 맞는 기록이 없어요. 다른 조건을 선택해 주세요.');
  }
  function change(){edited=true;setup();}
  for(const [key,label,desc] of [['auto','맞춤 퀴즈','복습할 개념부터 골고루'],['wrong','오답 복습','아직 졸업하지 않은 개념'],['due','오늘의 복습','복습일이 된 문제부터']]){
    const btn=quizButton('',()=>{quizPrefs.mode=key;change();});
    btn.value=key;btn.append(element('strong','',label),element('span','',desc));modes.append(btn);
  }
  function setup(){
    fields.replaceChildren(quizSelect('과목',quizSubjects,quizPrefs,'subject',change),
      quizSegments('문제 수',{3:'3',5:'5',10:'10'},'count',change),
      quizSelect('학습 표시',{'':'모든 기록',...Object.fromEntries(Object.entries(reactions).map(([k,v])=>[k,v.join(' ')]))},quizPrefs,'reaction',change),
      quizSegments('난이도',{basic:'기초',mixed:'혼합',applied:'응용'},'difficulty',change));
    if(quizPrefs.subject==='study'){
      fields.append(quizSelect('프로젝트',{'':'전체 프로젝트',...studyProjects},quizPrefs,'project',change));
      summary.textContent='학습한 PDF 단원에서 출제합니다.';
    }
    refresh();
    if(quizPrefs.subject==='study')summary.textContent=quizPrefs.mode==='due'?'개인학습은 맞춤 퀴즈와 오답 복습에서 지원합니다.':'선택한 PDF 프로젝트에서 출제합니다.';
  }
  api('/api/study/activity').then(data=>{if(run===quizRun){studyProjects=data.projects;setup();}}).catch(()=>{});
  setup();
  quizPanel.replaceChildren(element('small','','INSTEP  /  QUIZ'),element('h1','','맞춤 퀴즈'),due,modes,fields,summary,start,
    quizButton('Muse 예약 퀴즈',()=>startQuiz(true)),quizButton('풀이 기록',()=>openQuizView('quiz-history')));
  $('quiz').scrollTop=0;
  api('/api/quiz/review?options=1').then(({cards,day,preferences,available:pool})=>{
    if(run!==quizRun)return;
    available=pool;
    if(!edited&&preferences){Object.assign(quizPrefs,preferences,{count:String(preferences.count)});setup();}
    else refresh();
    const states=Object.values(cards),ready=states.filter(s=>s.due&&s.due<=day).length;
    const next=states.map(s=>s.due).filter(d=>d>day).sort()[0];
    due.textContent='오늘 복습 '+ready+'개 · 졸업 '+states.filter(s=>s.graduated).length+'개';
    if(next)due.append(element('span','due-clock','◷ 다음 복습 '+daysUntil(next,day)+'일 후'));
    else if(!ready)due.append(element('span','due-clock',states.length?'복습을 모두 마쳤어요.':'오답은 1·3·7일 뒤에 다시 만나요.'));
    if(!ready&&states.length)due.prepend(quizCat('sleeping'));
  }).catch(()=>{due.textContent='복습 일정을 불러오지 못했어요. 퀴즈는 시작할 수 있어요.';});
}
function daysUntil(date,day){return Math.max(0,Math.round((Date.parse(date)-Date.parse(day))/86400000));}
function openQuizView(id){
  if(busy)return;
  toggleDashboard(false);
  setResources(false);
  $('app').classList.add('quiz-open');
  $('quiz').hidden=false;
  stopQuizLight?.();stopQuizLight=quizStarlight();
  document.querySelectorAll('[data-feature]').forEach(el=>el.classList.remove('active'));
  $(id).classList.add('active');
  requestAnimationFrame(updateNavLens);
  const log=id==='quiz-history';
  $('quiz').setAttribute('aria-label',$(id).getAttribute('aria-label'));
  quizPanel.classList.toggle('quiz-log',log);
  if(log)loadQuizLog();else quizIntro();
}
for(const id of ['quiz-open','quiz-history'])$(id).onclick=()=>openQuizView(id);
window.openStudyExam=project=>{
  if(busy)return;
  openQuizView('quiz-open');
  startQuiz(false,null,{subject:'study',project,exam:true,count:3,mode:'auto'});
};
window.openStudyReview=(project,unit)=>{
  openQuizView('quiz-open');
  startQuiz(false,null,{...quizPrefs,subject:'study',project,unit,mode:'wrong',count:Number(quizPrefs.count)});
};

function openLesson(record){
  const body=$('dash-body');
  body.replaceChildren(element('pre','',record.source));markdown(body,record.answer);
  if(!detail.open)detail.showModal();
  detail.scrollTop=0;
}
function quizPin(q,refresh){
  const pin=quizButton('',async()=>{
    pin.disabled=true;
    try{
      await api('/api/quiz/record',{id:q.id,pinned:!q.pinned});
      q.pinned=!q.pinned;paint();refresh?.();
      toast(q.pinned?'문제를 고정했어요.':'고정을 해제했어요.');
    }catch(error){toast(error.message);}
    finally{pin.disabled=false;}
  },'quiz-pin');
  function paint(){
    pin.setAttribute('aria-label',q.pinned?'문제 고정 해제':'문제 고정');
    pin.setAttribute('aria-pressed',String(!!q.pinned));
  }
  pin.innerHTML='<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 3h10v2l-1.5 1v5l3 3v1H5.5v-1l3-3V6L7 5Z"/><path d="M12 15v6"/></svg>';
  paint();return pin;
}
function startVariant(id){
  if(!$('quiz-open').classList.contains('active'))openQuizView('quiz-open');
  startQuiz(false,null,{variant:id});
}
let attemptView=null,lastAttempt='';
function questionPreview(row,q){
  let timer;
  const hide=()=>{clearTimeout(timer);peek.hidden=true;};
  row.onpointerenter=e=>{
    if(e.pointerType==='touch')return;
    hidePeek();
    timer=setTimeout(()=>{
      if(!row.matches(':hover')||detail.open)return;
      const rect=row.getBoundingClientRect();
      peek.textContent=q.question+(q.code?'\n'+q.code.slice(0,165):'');
      peek.hidden=false;
      peek.style.left=Math.max(6,Math.min(rect.left,innerWidth-peek.offsetWidth-8))+'px';
      peek.style.top=(rect.bottom+peek.offsetHeight+10<innerHeight?rect.bottom+6:Math.max(6,rect.top-peek.offsetHeight-6))+'px';
    },500);
  };
  row.onpointerleave=row.onpointerdown=hide;
}
function showAttempt(q,date,refresh,row){
  hidePeek();
  const body=$('dash-body'),tools=$('detail-tools');
  const list=row.closest('.log-list');
  lastAttempt=q.id;
  document.querySelector('.log-row.last-attempt')?.classList.remove('last-attempt');
  row.classList.add('last-attempt');
  let hidden=false;
  const nav=step=>{
    const rows=[...list.querySelectorAll('.log-row')],index=rows.indexOf(row);
    if(step===1&&index===rows.length-1&&list.lastChild?.matches('button:not(.log-row)'))list.lastChild.click();
    const target=list.querySelectorAll('.log-row')[index+step];
    if(target){target.scrollIntoView({block:'nearest'});target.click();}
  };
  const prev=quizButton('‹',()=>nav(-1)),next=quizButton('›',()=>nav(1));
  prev.disabled=!row.previousElementSibling;next.disabled=!row.nextElementSibling;
  prev.setAttribute('aria-label','이전 문제');next.setAttribute('aria-label','다음 문제');
  const cover=quizButton('정답 가리기',()=>{hidden=!hidden;draw();cover.focus({preventScroll:true});});
  const actions=element('div','detail-related quiz-record-tools');
  const back=quizButton('← 문제로 돌아가기',()=>{attemptView.lesson=false;draw();});
  const original=quizButton('원본 학습 기록',async()=>{
    original.disabled=true;
    try{
      const lesson=await api('/api/quiz/original?id='+encodeURIComponent(q.id));
      if(detail.open&&attemptView?.id===q.id){
        attemptView.lesson=true;tools.replaceChildren(back);openLesson(lesson);readProgress();
      }
    }catch(error){toast(error.message);}
    finally{original.disabled=false;}
  });
  if(q.project_id)actions.append(quizButton('학습 단원 열기',()=>{detail.close();window.openStudyUnit(q.project_id,q.unit);}));
  if(q.key&&q.feature!=='study')actions.append(original,quizButton('변형 문제 풀기',()=>{detail.close();startVariant(q.id);}));
  if(q.origin!=='study')actions.append(quizButton('기록 삭제',async e=>{
    if(!confirm('이 풀이 기록만 삭제할까요? 학습 카드와 복습 일정은 유지됩니다.'))return;
    e.currentTarget.disabled=true;
    try{
      await api('/api/quiz/record',{id:q.id,action:'delete'});
      if(attemptView?.id===q.id)detail.close();
      await refresh(q.id);
    }catch(error){toast(error.message);actions.lastChild.disabled=false;}
  }));
  const pin=quizPin(q,()=>{
    if(attemptView?.id===q.id)attemptView.changed=true;
    else if(!detail.open)refresh();
  });
  row.retryAttempt=()=>{if(!hidden)cover.click();};
  function draw(){
    tools.hidden=false;cover.textContent=hidden?'정답 확인':'정답 가리기';
    tools.replaceChildren(prev,next,cover,...(q.origin==='study'?[]:[pin]));
    body.replaceChildren(element('small','',date+' · '+(q.project||names[q.feature])),element('h3','',q.question));
    if(q.code)body.append(quizCode(q));
    q.options.forEach((option,i)=>{
      const label=[i===q.choice?'내 선택':'',i===q.correct?'정답':''].filter(Boolean).join(' · ');
      const section=element('details','attempt-option');
      const line=element('summary','log-option',(i+1)+'. '+option);
      if(label&&!hidden)line.append(element('strong',i===q.correct?'log-ok':'log-miss',label));
      if(hidden){
        const button=quizButton(line.textContent,()=>{hidden=false;draw();body.querySelectorAll('.attempt-option')[i].open=true;},'log-option');
        body.append(button);
      }else{
        section.append(line);markdown(section,q.reasons[i]);
        section.open=!!label;body.append(section);
      }
    });
    if(q.page)body.append(element('small','','PDF '+q.page+'쪽'));
    body.append(actions);detail.scrollTop=0;readProgress();
  }
  if(attemptView?.changed)row.closest('.log-groups')?.classList.add('pending-redraw');
  attemptView={id:q.id,row,nav,refresh,changed:false,lesson:false};
  draw();
  if(!detail.open){
    detail.showModal();
    animateDash(detail,[detailTransform(row),{transform:'none',opacity:1}],265);
  }else animateDash(body,[{opacity:.3,translate:'8px 0'},{opacity:1,translate:'none'}]);
  readProgress();
}
detail.addEventListener('click',event=>{
  if(!attemptView||event.target!==detail)return;
  const r=detail.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDetail();
});
detail.addEventListener('toggle',()=>{if(attemptView)requestAnimationFrame(readProgress);},true);
function reviewBadge(state,day){
  const left=state.due?daysUntil(state.due,day):0;
  const text=state.graduated?'★ 졸업':left?'D-'+left:'복습일';
  const badge=element('small','review-badge'+(!left&&!state.graduated?' ready':''));
  badge.title=state.graduated?'졸업일 '+state.graduated:'다음 복습 '+state.due;
  if(!state.graduated)for(let n=0;n<3;n++)badge.append(element('i',n<state.step?'passed':''));
  badge.append(text);return badge;
}
function attemptDate(date){
  const d=new Date(date),today=new Date();today.setHours(0,0,0,0);
  const yesterday=new Date(today);yesterday.setDate(today.getDate()-1);
  const monday=new Date(today);monday.setDate(today.getDate()-(today.getDay()+6)%7);
  if(d>=today)return '오늘';
  if(d>=yesterday)return '어제';
  return (d>=monday?'이번 주 ':'')+d.toLocaleDateString('ko-KR',{month:'numeric',day:'numeric'});
}
function countUp(node,total,suffix=''){
  node.textContent=total+suffix;
  if(!motionOK())return;
  const start=performance.now();
  function tick(now){
    if(!node.isConnected)return;
    const t=Math.min(1,Math.max(0,(now-start)/570));
    node.textContent=Math.round(total*(1-(1-t)**3))+suffix;
    if(t<1)requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
async function loadQuizLog(){
  const run=++quizRun;
  const head=element('div','log-head'),tools=element('div','quiz-log-tools'),groups=element('div','log-groups');
  const search=element('input');search.type='search';search.placeholder='문제, 코드, 해설 검색';search.value=logPrefs.search;
  search.setAttribute('aria-label',search.placeholder);
  const attempts=[],sections=[],review={};
  const sizeGroups=()=>{groups.style.gridTemplateRows=sections.map(s=>s.list.hidden?'auto':'minmax(140px,1fr)').join(' ');};
  let day='';
  head.append(element('h2','','Quiz History'));
  for(const [key,label] of Object.entries({all:'전체',correct:'정답',wrong:'오답',done:'복습 졸업'})){
    const btn=quizButton(label,()=>{logPrefs.result=key;render();});
    btn.value=key;head.append(btn);
  }
  const pinned=quizButton('고정',()=>{logPrefs.pinned=!logPrefs.pinned;render();});
  tools.append(search,quizSelect('기간',{0:'전체 기간',7:'최근 7일',30:'최근 30일'},logPrefs,'days',render),
    quizSelect('출제',{all:'전체',app:'INSTEP',muse:'Muse',selected:'선택 퀴즈',variant:'변형 문제'},logPrefs,'origin',render),
    quizSelect('정렬',{new:'최신순',old:'오래된순',miss:'많이 틀린 순'},logPrefs,'sort',render),pinned);
  search.oninput=()=>{logPrefs.search=search.value;render();};
  quizPanel.replaceChildren(head,tools,groups);$('quiz').scrollTop=0;
  for(const feature of ['python','command','task','study']){
    const section=element('section','log-section'),list=element('div','log-list'),title=element('h3');
    title.textContent=quizSubjects[feature];section.append(title,list);groups.append(section);
    title.setAttribute('role','button');title.tabIndex=0;title.setAttribute('aria-expanded','true');
    title.onclick=()=>{list.hidden=!list.hidden;title.setAttribute('aria-expanded',String(!list.hidden));sizeGroups();};
    title.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();title.click();}};
    list.onscroll=hidePeek;
    sections.push({feature,title,list});showSkeleton(list,'풀이 기록을 불러오는 중…',3);
  }
  function render(keep=false){
    for(const btn of head.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.value===logPrefs.result));
    pinned.setAttribute('aria-pressed',String(logPrefs.pinned));
    const query=logPrefs.search.trim().toLowerCase(),cutoff=Date.now()-Number(logPrefs.days)*86400000;
    const counts={all:0,correct:0,wrong:0,done:0};
    const misses=new Map();
    for(const q of attempts)if(q.result==='wrong')misses.set(q.key||q.question,(misses.get(q.key||q.question)||0)+1);
    for(const {feature,title,list} of sections){
      const rows=attempts.filter(q=>q.feature===feature&&(!Number(logPrefs.days)||Date.parse(q.answered)>=cutoff)&&
        (!logPrefs.pinned||q.pinned)&&(!query||[q.question,q.code,q.project,...q.options,...q.reasons].some(t=>t?.toLowerCase().includes(query)))&&
        (logPrefs.origin==='all'||(logPrefs.origin==='app'?q.origin!=='muse':q.origin===logPrefs.origin)));
      const correct=rows.filter(q=>q.result==='correct').length;
      counts.all+=rows.length;counts.correct+=correct;counts.wrong+=rows.length-correct;
      counts.done+=rows.filter(q=>review[q.key]?.graduated).length;
      const percent=rows.length?Math.round(correct/rows.length*100):0;
      const meter=element('progress');meter.max=100;meter.value=percent;meter.setAttribute('aria-label','정답률');
      meter.title='정답 '+correct+'개 · 오답 '+(rows.length-correct)+'개';
      const rate=element('span');title.replaceChildren(quizSubjects[feature],meter,rate,element('small','',correct+' / '+rows.length+'문제'));
      const icon=document.querySelector('[data-feature="'+feature+'"] svg');
      if(icon)title.prepend(icon.cloneNode(true));
      if(rows.length)countUp(rate,percent,'%');else rate.textContent='—';
      const visible=rows.filter(q=>logPrefs.result==='all'||q.result===logPrefs.result||
        (logPrefs.result==='done'&&review[q.key]?.graduated));
      if(logPrefs.sort==='old')visible.reverse();
      if(logPrefs.sort==='miss')visible.sort((a,b)=>(misses.get(b.key||b.question)||0)-(misses.get(a.key||a.question)||0));
      const previousTop=keep===true?list.scrollTop:0;
      const limit=keep===true?Math.max(30,list.querySelectorAll('.log-row').length):30;
      list.replaceChildren();list.scrollTop=0;
      if(!visible.length)list.append(quizCat('waiting'),element('span','','해당하는 풀이 기록이 없어요.'));
      let offset=0;
      function more(size=30){
        for(const q of visible.slice(offset,offset+size)){
          const date=new Date(q.answered).toLocaleDateString('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit'});
          const row=quizButton('',()=>showAttempt(q,date,async id=>{
            if(id){
              await animateDash(row,[{opacity:1},{opacity:0,scale:'.92'}],170)?.finished;
              attempts.splice(attempts.indexOf(q),1);
            }
            const old=new Map([...list.children].map(el=>[el.dataset.id,el.getBoundingClientRect().top]));
            render(true);
            if(id)for(const el of list.children){
              const y=old.get(el.dataset.id)-el.getBoundingClientRect().top;
              if(y>0&&y<100)animateDash(el,[{translate:'0 '+y+'px'},{translate:'none'}]);
            }
          },row),'log-row');
          row.attempt=q;
          row.dataset.id=q.id;
          questionPreview(row,q);row.classList.toggle('last-attempt',lastAttempt===q.id);
          const ok=q.result==='correct',state=review[q.key];
          const label=element('span','log-question');
          let text=q.question;
          if(query){
            const match=[q.question,q.code,q.project,...q.options,...q.reasons].find(t=>t?.toLowerCase().includes(query));
            if(match){const start=Math.max(0,match.toLowerCase().indexOf(query)-10);text=(start?'…':'')+match.slice(start);}
          }
          label.textContent=(q.pinned?'◆ ':'')+text;
          if(query)highlightMatch(label,query);
          row.append(element('strong',ok?'log-ok':'log-miss',ok?'✓ 정답':'✕ 오답'),label);
          if(state?.graduated||state?.due)row.append(reviewBadge(state,day));
          const time=element('time','',attemptDate(q.answered));time.title=date;
          row.append(time);list.append(row);
        }
        offset+=size;
        if(visible.length>offset)list.append(quizButton('더 보기',e=>{e.currentTarget.remove();more();}));
      }
      more(limit);list.scrollTop=previousTop;
    }
    for(const btn of head.querySelectorAll('button'))btn.dataset.count=counts[btn.value];
  }
  try{
    const stats=await api('/api/quiz/review');
    if(run!==quizRun)return;
    day=stats.day;Object.assign(review,stats.cards);
    for(let page=0;;page++){
      const data=await api('/api/quiz/history?library=1&page='+page);
      if(run!==quizRun)return;
      attempts.push(...data.items.map(q=>({...q,origin:q.origin||(q.id.startsWith('quizlog_muse_')?'muse':'auto')})));
      if(!data.more)break;
    }
    const activity=await api('/api/study/activity').catch(()=>null);
    if(run!==quizRun)return;
    attempts.push(...(activity?.logs||[]));
    attempts.sort((a,b)=>b.answered.localeCompare(a.answered));
    render();
  }catch(error){
    if(run===quizRun)groups.replaceChildren(element('p','',error.message),quizButton('다시 시도',loadQuizLog));
  }
}
function quizCode(q){
  const box=element('div','quiz-code'),head=element('div','quiz-code-title',q.feature==='python'?'Python':'Git');
  const copy=quizButton('복사',async()=>{
    try{await navigator.clipboard.writeText(q.code);toast('코드를 복사했어요.');}
    catch{toast('클립보드 권한을 확인해 주세요.');}
  });
  head.append(copy);
  const pre=element('pre');
  for(const [index,line] of q.code.split('\n').entries()){
    const code=element('code');code.dataset.line=index+1;
    highlightCode(code,line,q.feature==='python'?'python':'bash');pre.append(code);
  }
  box.append(head,pre);return box;
}
function quizReason(text,option){
  const p=element('p','quiz-reason');
  const token=String(option).trim(),index=text.indexOf(token);
  if(index>=0&&token&&token.length<=32)p.append(text.slice(0,index),element('u','',token),text.slice(index+token.length));
  else p.textContent=text;
  return p;
}
function gradeMotion(options,chosen,correct,segment,combo){
  const ok=chosen===correct;
  segment.className=ok?'hit':'miss';
  segment.setAttribute('aria-label',ok?'정답':'오답');
  options.forEach((btn,i)=>{
    if(i!==chosen&&i!==correct){btn.classList.add('dimmed');return;}
    const icon=btn.querySelector('b');
    icon.textContent=i===correct?'✓':'×';
    icon.setAttribute('aria-label',(i+1)+'번 '+(i===correct?'정답':'오답'));
    animateDash(icon,[{scale:'.4',rotate:'-30deg'},{scale:'1.18',offset:.6},{scale:'1',rotate:'0deg'}],360,ok||i!==correct?0:180);
  });
  if(!ok)return;
  const btn=options[chosen];
  celebrateCorrect(btn,Math.min(24,8+combo*4));
  if(!motionOK())return;
  const from=btn.getBoundingClientRect(),to=segment.getBoundingClientRect();
  const dx=to.left+to.width/2-from.right+30,dy=to.top-from.top-from.height/2;
  for(let i=0;i<5;i++){
    const spark=element('i','quiz-spark','✦');btn.append(spark);
    const flight=animateDash(spark,[{opacity:0,translate:'0 0'},{opacity:1,translate:(dx*.4+i*12)+'px '+dy*.6+'px',offset:.5},{opacity:0,translate:dx+'px '+dy+'px'}],610,i*50);
    flight.finished.then(()=>spark.remove());
  }
  if(combo===3||combo===5){
    const reward=element('span',combo===3?'trio':'meteor',combo===3?'✦ ─ ✦ ─ ✦':'✦');
    segment.parentElement.append(reward);reward.onanimationend=()=>reward.remove();
  }
}
function showQuizScore(results,seconds,retry){
  const score=results.filter(r=>r.correct===r.choice).length;
  const total=results.length,percent=Math.round(score/total*100);
  const grid=element('div','score-summary'),stats=element('div','score-stats');
  const ring=element('div','score-ring'),number=element('strong');
  ring.style.setProperty('--slice',360/total+'deg');
  ring.append(number);
  stats.append(element('small','',retry?'재도전 결과':'풀이 결과'),element('h1','',score+' / '+total+' 정답'),
    element('p','','오답 '+(total-score)+'개　·　'+Math.floor(seconds/60)+'분 '+seconds%60+'초　·　평균 '+Math.round(seconds/total)+'초'));
  const previous=results.at(-1).previous;
  if(!retry&&Number.isInteger(previous)){
    const delta=percent-Math.round(previous/total*100);
    stats.append(element('small','',delta?'같은 조건의 지난 퀴즈보다 '+Math.abs(delta)+'%p '+(delta>0?'상승':'하락'):'지난 퀴즈와 같은 정답률'));
  }
  grid.append(ring,stats);
  const list=element('div','quiz-breakdown'),tags=element('div','result-tags');
  results.forEach((entry,i)=>{
    const ok=entry.correct===entry.choice;
    const row=quizButton((i+1)+'  '+(ok?'✓':'✕'),()=>openLesson(entry),ok?'log-ok':'log-miss');
    row.setAttribute('aria-label',(i+1)+'번 '+(ok?'정답':'오답')+' 학습 기록 열기');
    questionPreview(row,entry);list.append(row);
    if(!ok)tags.append(quizButton(entry.source.slice(0,32),()=>openLesson(entry)));
  });
  quizPanel.replaceChildren(grid,list,element('p','',score===total?'모든 문제를 맞혔어요!':'다시 볼 개념'),tags);
  function fill(){
    countUp(number,percent,'%');
    ring.style.setProperty('--score',percent+'%');
    animateDash(ring,[{'--score':'0%'},{'--score':percent+'%'}],800);
  }
  fill();ring.onpointerenter=fill;
  if(score===total){
    const cat=element('img','quiz-cat');cat.src='/assets/instep-symbol.svg';cat.alt='만점';
    ring.append(cat,element('span','score-orbit'));celebrateCorrect(ring,24);
  }
}
let quizKeyAction=null;
document.addEventListener('keydown',e=>{
  if(!quizKeyAction||$('quiz').hidden||!$('quiz-open').classList.contains('active')||
    e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('dialog[open]')||
    e.target.closest('textarea,select,input,[contenteditable=true]'))return;
  quizKeyAction(e);
});
async function startQuiz(scheduled=false,keys=null,settings={}){
  const run=++quizRun;
  quizKeyAction=null;
  quizPanel.replaceChildren(window.instepSplash.create('학습 기록을 바탕으로 문제를 만들고 검토하고 있어요.'));
  const splash=quizPanel.querySelector('.inline-splash');
  if(splash)for(let i=0;i<8;i++){
    const star=element('i','gather-star','✦');star.style.setProperty('--n',i);splash.append(star);
  }
  let round;
  try{round=scheduled?await api('/api/quiz/scheduled'):await api('/api/quiz/start',keys?{keys}:settings);}
  catch(error){
    if(run===quizRun)quizPanel.replaceChildren(element('p','',error.message),quizButton('다시 시도',()=>startQuiz(scheduled,keys,settings),'quiz-primary'),quizButton('뒤로',quizIntro));
    return;
  }
  if(run!==quizRun)return;
  if(!round.questions.length){
    quizPanel.replaceChildren(element('h2','','조건에 맞는 학습 기록이 없어요'),
      element('p','','복습 일정과 과목, 학습 표시를 확인하거나 먼저 질문을 남겨 보세요.'),
      quizButton('출제 조건 변경',quizIntro,'quiz-primary'),quizButton('학습하러 가기',closeQuiz));
    return;
  }
  function play(indices,retry=false){
    const wrong=[],results=[],start=performance.now();
    let combo=0;
    function show(pos){
      quizKeyAction=null;$('quiz').scrollTop=0;
      if(pos===indices.length){
        showQuizScore(results,Math.round((performance.now()-start)/1000),retry);
        if(wrong.length&&!scheduled)quizPanel.append(quizButton('틀린 '+wrong.length+'문제 다시 풀기',()=>play(wrong,true),'quiz-primary'));
        const miss=results.find(r=>r.choice!==r.correct&&r.log_id);
        if(miss)quizPanel.append(quizButton('첫 오답 변형 문제',()=>startVariant(miss.log_id)));
        quizPanel.append(quizButton('새 퀴즈',quizIntro),quizButton('풀이 기록',()=>openQuizView('quiz-history')),
          quizButton('학습 기록 보기',()=>toggleDashboard(true)));
        return;
      }
      const index=indices[pos],q=round.questions[index];
      const head=element('div','quiz-stage-head'),progress=element('div','quiz-track');
      const label=retry?'재도전':scheduled?'예약 퀴즈':settings.variant?'변형 문제':'맞춤 퀴즈';
      const counter=element('span','quiz-counter',(pos+1)+' / '+indices.length);
      head.append(element('small','',topics[q.feature]+'  ·  '+label),counter);
      const segments=indices.map((_,i)=>{
        const r=results[i];
        const seg=element('i',r?(r.correct===r.choice?'hit':'miss'):i===pos?'current':'');
        seg.setAttribute('aria-label',r?(r.correct===r.choice?'정답':'오답'):i===pos?'현재':'대기');
        progress.append(seg);return seg;
      });
      quizPanel.replaceChildren(head,progress,element('h2','',q.question));
      if(q.code)quizPanel.append(quizCode(q));
      const feedback=element('div','quiz-feedback'),hint=element('div','quiz-keys','1 – 4 선택　·　Enter 다음 문제');
      const options=q.options.map((label,i)=>quizButton('',async()=>{
        quizKeyAction=null;
        options[i].classList.add('confirming');
        animateDash(options[i],[{scale:'1'},{scale:'.975'},{scale:'1'}],190);
        options.forEach(b=>b.disabled=true);
        feedback.textContent='채점하고 있어요…';
        try{
          const answer=scheduled
            ?await api('/api/quiz/scheduled/answer',{round_id:round.round_id,index,choice:i})
            :await api('/api/quiz/answer',{token:round.token,index,choice:i});
          if(run!==quizRun)return;
          const chosen=answer.choice??i;
          const ok=chosen===answer.correct;
          results.push({...answer,choice:chosen});
          combo=ok?combo+1:0;
          if(!ok){wrong.push(index);options[chosen].classList.add('incorrect');}
          const correct=options[answer.correct];
          correct.classList.add('correct');
          gradeMotion(options,chosen,answer.correct,segments[pos],combo);
          feedback.replaceChildren(element('strong',ok?'log-ok':'log-miss',ok?'정답이에요!':'정답은 '+(answer.correct+1)+'번이에요.'));
          if(combo>1)feedback.append(element('small','quiz-combo',combo+' 연속 정답'));
          if(answer.log_id)feedback.append(quizPin({id:answer.log_id,pinned:answer.pinned}));
          if(chosen!==i)feedback.append(element('p','','이미 제출한 첫 답안 '+(chosen+1)+'번으로 채점했어요.'));
          if(!ok)feedback.append(quizReason('내가 고른 보기 · '+answer.reasons[chosen],q.options[chosen]));
          feedback.append(quizReason(answer.reasons[answer.correct],q.options[answer.correct]));
          if(answer.progress?.graduated){
            const pass=element('small','review-pass','✓ 3단계 복습 졸업');
            pass.classList.add('graduation');pass.append(quizCat('graduated'));feedback.append(pass);
            animateDash(pass,[{color:'#ffa6a6',opacity:.3,translate:'-6px 0'},{color:'#93dabe',opacity:1,translate:'none'}],550);
          }
          else if(answer.progress?.due)feedback.append(element('small','review-pass','다음 복습 · '+answer.progress.due));
          const next=quizButton(pos+1===indices.length?'결과 보기':'다음 문제',async()=>{
            if(next.disabled)return;
            next.disabled=true;quizKeyAction=null;
            await animateDash(quizPanel,[{opacity:1},{opacity:0,translate:'-18px 0'}],135)?.finished;
            if(run===quizRun)show(pos+1);
          },'quiz-primary');
          const buttons=element('div','feedback-actions');
          buttons.append(quizButton('학습 기록 다시 보기',()=>openLesson(answer)),next);
          const explanation=element('div','feedback-text');
          explanation.append(...feedback.childNodes);feedback.append(explanation,buttons);
          hint.textContent='Enter로 '+next.textContent;
          quizKeyAction=e=>{
            if(e.key==='Enter'&&(!e.target.closest('button')||e.target===next||e.target.disabled)){
              e.preventDefault();next.click();
            }
          };
          animateDash(feedback,[{opacity:0,translate:'0 -6px'},{opacity:1,translate:'none'}]);
          if(feedback.getBoundingClientRect().top>innerHeight-90)feedback.scrollIntoView({block:'nearest',behavior:'smooth'});
        }catch(error){
          if(run!==quizRun)return;
          feedback.replaceChildren(element('p','',error.message),quizButton('처음으로',quizIntro));
          options.forEach(b=>{b.disabled=false;b.classList.remove('confirming');});quizKeyAction=choose;
        }
      },'quiz-option'));
      function choose(e){
        if(/^[1-4]$/.test(e.key)){e.preventDefault();options[Number(e.key)-1].click();}
      }
      quizKeyAction=choose;
      options.forEach((btn,i)=>{
        btn.append(element('b','',i+1),element('span','',q.options[i]));
      });
      const answers=element('div','answer-options');answers.append(...options);
      answers.onpointermove=e=>{
        if(!motionOK()||options[0].disabled)return;
        for(const btn of options){
          const rect=btn.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
          btn.style.setProperty('--qx',x+'px');btn.style.setProperty('--qy',y+'px');
          const distance=Math.max(20,Math.hypot(x-26,y-rect.height/2));
          btn.firstChild.style.translate=Math.abs(y-rect.height/2)<35?2*(x-26)/distance+'px '+2*(y-rect.height/2)/distance+'px':'';
        }
      };
      answers.onpointerleave=()=>options.forEach(b=>b.firstChild.style.translate='');
      quizPanel.append(answers,hint,feedback);
      animateDash(quizPanel,[{opacity:.4,translate:'18px 0'},{opacity:1,translate:'none'}],220);
    }
    show(0);
  }
  play(round.questions.map((_,i)=>i));
}

// Keep a single anonymous visitor ID for this browser.
function presenceVisitor(){
  const createId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  try{
    let visitor = localStorage.getItem('instep-visitor');
    if(!visitor){
      visitor = createId();
      localStorage.setItem('instep-visitor', visitor);
    }
    return visitor;
  }catch{
    return createId();
  }
}
const visitorId = presenceVisitor();
let presencePending = false;
async function refreshPresence(){
  if(document.hidden || presencePending)return;
  presencePending = true;
  try{
    const response = await fetch('/api/presence', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({visitor:visitorId})
    });
    if(!response.ok)return;
    const {total, online} = await response.json();
    $('presence-total').textContent = total.toLocaleString('ko-KR') + '명';
    $('presence-online').textContent = online.toLocaleString('ko-KR') + '명';
    $('presence-count').hidden = false;
  }catch{
    // The counter is optional to the learning flow.
  }finally{
    presencePending = false;
  }
}
refreshPresence();
setInterval(refreshPresence, 60000);
document.addEventListener('visibilitychange', refreshPresence);

const feedbackDialog = $('feedback-dialog');
const feedbackForm = $('feedback-form');
const feedbackMessage = $('feedback-message');
const feedbackStatus = $('feedback-status');
const feedbackSend = $('feedback-send');
const feedbackCoin = $('feedback-coin');
const feedbackBank = $('feedback-bank');
feedbackCoin.onclick = () => {
  feedbackBank.hidden = !feedbackBank.hidden;
  feedbackCoin.setAttribute('aria-expanded', String(!feedbackBank.hidden));
};
feedbackDialog.addEventListener('click', event => {
  if(event.target !== feedbackDialog) return;
  const box = feedbackDialog.getBoundingClientRect();
  const {clientX:x, clientY:y} = event;
  if(x < box.left || x > box.right || y < box.top || y > box.bottom) feedbackDialog.close();
});
feedbackDialog.addEventListener('close', () => {
  feedbackBank.hidden = true;
  feedbackCoin.setAttribute('aria-expanded', 'false');
});
$('feedback-open').onclick = () => {
  feedbackForm.hidden = $('app').hidden;
  feedbackStatus.textContent = feedbackForm.hidden ? '의견을 보내려면 Google 계정으로 로그인해 주세요.' : '';
  positionFeedbackDialog();
  feedbackDialog.showModal();
};
function positionFeedbackDialog(){
  const button = $('feedback-open').getBoundingClientRect();
  feedbackDialog.style.setProperty('--feedback-top', (button.bottom + 5) + 'px');
}
window.addEventListener('resize', () => {
  if(feedbackDialog.open)positionFeedbackDialog();
});
new ResizeObserver(() => {
  if(feedbackDialog.open)positionFeedbackDialog();
}).observe(document.querySelector('.site-corner'));
feedbackForm.onsubmit = async event => {
  event.preventDefault();
  const message = feedbackMessage.value.trim();
  if(!message){
    feedbackStatus.textContent = '의견을 입력해 주세요.';
    return;
  }
  feedbackSend.disabled = true;
  feedbackMessage.readOnly = true;
  feedbackStatus.textContent = '보내는 중…';
  try{
    await api('/api/feedback', {message});
    feedbackMessage.value = '';
    feedbackForm.hidden = true;
    feedbackStatus.textContent = '의견을 보냈어요. 감사합니다.';
  }catch(error){
    feedbackStatus.textContent = error.message;
  }finally{
    feedbackSend.disabled = false;
    feedbackMessage.readOnly = false;
  }
};

function renderSidebarWeather(effect){
  const nav = $('navigation');
  const old = nav.querySelector('.sidebar-weather');
  if(old?.dataset.effect === effect) return;
  old?.remove();
  const count = {rain: 42, cloud: 6, snow: 34}[effect];
  if(!count) return;
  const layer = document.createElement('div');
  layer.className = 'sidebar-weather';
  layer.dataset.effect = effect;
  layer.setAttribute('aria-hidden', 'true');
  for(let i=0; i<count; i++){
    const particle = document.createElement('i');
    const depth = Math.random();
    if(effect==='cloud'){
      particle.style.top = (4+i*17+Math.random()*10)+'%';
      particle.style.left = (i%2 ? 82 : 18)+'%';
      particle.style.width = (120+depth*68)+'px';
      particle.style.animationDuration = (4+Math.random()*3)+'s';
      particle.style.animationDelay = -Math.random()*14+'s';
      layer.append(particle);
      continue;
    }
    particle.style.left = Math.random()*110 + '%';
    particle.style.opacity = .35 + depth*.65;
    particle.style.setProperty('--size', (.5 + depth*.65).toFixed(2));
    particle.style.animationDuration = (effect==='snow' ? 16-depth*9 :
      1.2*(1.5-depth*.75)) + 's';
    particle.style.setProperty('--offset', -Math.random()*20 + 's');
    particle.style.animationDelay = 'var(--offset)';
    layer.append(particle);
  }
  nav.prepend(layer);
}

function startSidebarWeather(){
  let nextUpdate = 0;
  async function refresh(){
    if(document.hidden || Date.now()<nextUpdate) return;
    nextUpdate = Date.now()+900000;
    try {
      const {effect} = await api('/api/sidebar-weather');
      renderSidebarWeather(effect);
    } catch { renderSidebarWeather(null); }
  }
  refresh();
  setInterval(refresh, 900000);
  document.addEventListener('visibilitychange', refresh);
}

const toastBox=element('div','result-toast');
toastBox.setAttribute('role','status');
let toastTimer;
function toast(message){
  clearTimeout(toastTimer);
  (document.querySelector('dialog[open]')||document.body).append(toastBox);
  toastBox.textContent=message;
  toastTimer=setTimeout(()=>toastBox.remove(),2400);
}

const selectionButton=element('button','selection-ask','바로 질문 ↗');
selectionButton.type='button';
selectionButton.hidden=true;
document.body.append(selectionButton);
let selectionText='';
function hideSelection(){selectionButton.hidden=true;selectionText='';}
document.addEventListener('selectionchange',()=>{
  const selection=window.getSelection();
  const root=$('conversation');
  if(!selection.rangeCount||selection.isCollapsed||busy||featureLoading||!root.contains(selection.anchorNode)||!root.contains(selection.focusNode))return hideSelection();
  const range=selection.getRangeAt(0);
  const box=range.getBoundingClientRect();
  const text=selection.toString().trim();
  if(!text||text.length>12000||!box.width)return hideSelection();
  selectionText=text;
  selectionButton.hidden=false;
  selectionButton.style.left=Math.max(8,Math.min(innerWidth-selectionButton.offsetWidth-8,box.left+(box.width-selectionButton.offsetWidth)/2))+'px';
  selectionButton.style.top=(box.top>52?box.top-selectionButton.offsetHeight-6:box.bottom+6)+'px';
});
selectionButton.onpointerdown=e=>e.preventDefault();
selectionButton.onclick=async()=>{
  if(!selectionText||busy||featureLoading)return;
  const selected=selectionText, draft=$('question').value;
  hideSelection();
  window.getSelection().removeAllRanges();
  setQuestion(selected);
  await ask(false);
  if(draft)setQuestion(draft);
};
document.addEventListener('pointerdown',e=>{if(e.target!==selectionButton)hideSelection();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideSelection();});
window.addEventListener('resize',hideSelection);
const scrollTimers=new WeakMap();
document.addEventListener('scroll',event=>{
  hideSelection();hidePeek();
  const el=event.target;
  if(!(el instanceof HTMLElement))return;
  el.classList.add('scrolling-now');
  clearTimeout(scrollTimers.get(el));
  scrollTimers.set(el,setTimeout(()=>el.classList.remove('scrolling-now'),750));
},true);

const sideNav=$('navigation');
let idleTimer,navFrame=0,navPoint,magnetIcon;
function wakeNav(){
  sideNav.classList.remove('nav-idle');
  clearTimeout(idleTimer);
  idleTimer=setTimeout(()=>sideNav.classList.add('nav-idle'),30000);
}
wakeNav();
sideNav.addEventListener('focusin',wakeNav);
sideNav.addEventListener('pointerdown',wakeNav);
sideNav.addEventListener('pointermove',event=>{
  wakeNav();
  if(!glassMotion.matches)return;
  navPoint={x:event.clientX,y:event.clientY,icon:event.target.closest('button')?.querySelector('.nav-icon')};
  if(!navFrame)navFrame=requestAnimationFrame(moveNavEffects);
});
sideNav.addEventListener('pointerleave',()=>{
  cancelAnimationFrame(navFrame);navFrame=0;
  magnetIcon?.style.removeProperty('translate');
  magnetIcon=null;
});
const scattering=new WeakSet();
function moveNavEffects(){
  navFrame=0;
  const {x,y,icon}=navPoint;
  if(magnetIcon!==icon)magnetIcon?.style.removeProperty('translate');
  magnetIcon=icon;
  if(icon){
    const box=icon.getBoundingClientRect();
    const dx=x-box.left-box.width/2,dy=y-box.top-box.height/2;
    const strength=3/Math.max(24,Math.hypot(dx,dy));
    icon.style.translate=dx*strength+'px '+dy*strength+'px';
  }
  for(const dot of sideNav.querySelectorAll('.sidebar-weather:not([data-effect=cloud]) i')){
    if(scattering.has(dot))continue;
    const box=dot.getBoundingClientRect();
    const dx=box.left+box.width/2-x,dy=box.top+box.height/2-y;
    const distance=Math.hypot(dx,dy);
    if(distance>58)continue;
    scattering.add(dot);
    const shift=(1-distance/58)*20;
    const motion=dot.animate([{translate:'0 0'},{translate:(dx<0?-shift:shift)+'px -4px',offset:.28},{translate:'0 0'}],
      {duration:570,easing:'ease-out'});
    motion.onfinish=motion.oncancel=()=>scattering.delete(dot);
  }
}

const conversation=$('conversation');
const jump=element('button','jump-latest','↓');
jump.type='button';
jump.hidden=true;
jump.setAttribute('aria-label','최신 답변으로 이동');
document.querySelector('.composer-area').prepend(jump);
function updateJump(){
  jump.hidden=conversation.scrollHeight-conversation.clientHeight-conversation.scrollTop<100;
}
jump.onclick=()=>conversation.scrollTo({top:conversation.scrollHeight,behavior:'smooth'});
conversation.addEventListener('scroll',updateJump);
new ResizeObserver(updateJump).observe(conversation);
new MutationObserver(updateJump).observe(conversation,{childList:true,subtree:true});
conversation.addEventListener('transitionend',updateJump);

function setDaylight(){
  const hour=new Date().getHours();
  document.documentElement.dataset.light=hour<6?'night':hour<11?'morning':hour<18?'day':hour<22?'evening':'night';
}
setDaylight();
setInterval(setDaylight,60000);
let typingTimer;
field.addEventListener('input',()=>{
  $('composer').classList.add('typing');
  clearTimeout(typingTimer);
  typingTimer=setTimeout(()=>$('composer').classList.remove('typing'),600);
});
function celebrateCorrect(button,count=12){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const burst=element('span','correct-burst');
  burst.setAttribute('aria-hidden','true');
  button.append(burst);
  for(let i=0;i<count;i++){
    const star=element('i','','✦');
    star.style.setProperty('--angle',i*360/count+'deg');
    star.style.setProperty('--reach',24+(i%3)*12+'px');
    burst.append(star);
  }
  setTimeout(()=>burst.remove(),950);
}

function updateFades(){
  resourceScroll.classList.toggle('has-top',resourceScroll.scrollTop>4);
  resourceScroll.classList.toggle('has-bottom',resourceScroll.scrollHeight-resourceScroll.scrollTop-resourceScroll.clientHeight>4);
}
resourceScroll.addEventListener('scroll',updateFades);
const fades=new ResizeObserver(updateFades);
fades.observe(resourceScroll);
for(const panel of resourceScroll.children)fades.observe(panel);
document.addEventListener('click',event=>{
  if(!event.composedPath().includes(drawerPanel)&&!event.composedPath().includes(bookmarks)&&!drawerPanel.inert)setResources(false);
});
document.addEventListener('keydown',event=>{
  if(!event.altKey||event.ctrlKey||event.metaKey||event.repeat||event.isComposing||
    !['KeyE','KeyH'].includes(event.code)||$('app').hidden||!$('dashboard').hidden||!$('quiz').hidden||document.querySelector('dialog[open]'))return;
  event.preventDefault();
  const view=event.code==='KeyE'?'examples':'history';
  switchResourceView(view);
  setResources(true);
  $('filter').focus({preventScroll:true});
});
const grip=$('drawer-grip');
function resizeDrawer(width){
  const size=Math.round(Math.max(360,Math.min(innerWidth*.55,width)));
  $('app').style.setProperty('--drawer-width',size+'px');
  grip.setAttribute('aria-valuenow',size);
}
grip.onpointerdown=e=>{
  if(e.button!==0)return;
  grip.setPointerCapture(e.pointerId);
  drawerPanel.classList.add('resizing');
  hidePeek();
};
grip.onpointermove=e=>{
  if(grip.hasPointerCapture(e.pointerId))resizeDrawer(e.clientX-drawerPanel.getBoundingClientRect().left);
};
grip.onlostpointercapture=()=>drawerPanel.classList.remove('resizing');
grip.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  resizeDrawer(drawerPanel.offsetWidth+(e.key==='ArrowLeft'?-24:24));
};
grip.ondblclick=()=>$('app').style.removeProperty('--drawer-width');
const bookmarks=document.querySelector('.navigation-bookmark');
bookmarks.onpointermove=e=>{
  const button=e.target.closest('button');
  if(!button||!glassMotion.matches)return;
  const box=button.getBoundingClientRect();
  button.style.setProperty('--shine',(e.clientY-box.top)+'px');
  if(!navFrame)navFrame=requestAnimationFrame(moveNavEffects);
  navPoint={x:e.clientX,y:e.clientY};
};
