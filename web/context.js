'use strict';
(()=>{
  // 메뉴 항목은 [이름, 실행 함수 또는 하위 목록, 아이콘] 순서다.
  const icons={
    open:'M5 19 19 5M6 5h13v13',copy:'M9 9h11v12H9zM5 15H3V3h11v2',
    ask:'M3 4h18v13H9l-6 4zM8 9h8M8 13h4',
    add:'M12 4v16M4 12h16',pin:'M7 4h10l-2 3v5l3 3H6l3-3V7zM12 15v6',
    delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
    edit:'M4 16 16 4l4 4L8 20H4zM14 6l4 4',
    quiz:'M5 3h14v18H5zM8 12l3 3 5-6',
    back:'M10 5l-7 7 7 7M3 12h18',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    focus:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    folder:'M3 5h7l2 3h9v11H3z',star:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z',
    redo:'M4 11a8 8 0 1 1 2 7M4 4v7h7',check:'M4 12l5 5L20 6'
  };
  let root,sub,origin,request=0,hover,hold,touch,suppress=0;
  const click=id=>()=>$(id).click();
  const copy=(value,label='복사')=>[label,async()=>{
    await navigator.clipboard.writeText(value);toast('복사했어요.');
  },'copy'];
  function close(restore=false){
    request++;clearTimeout(hover);sub?.remove();root?.remove();root=sub=null;
    if(restore&&origin?.isConnected)origin.focus({preventScroll:true});
  }
  function locate(menu,x,y,anchor){
    // 등장 애니메이션의 축소 비율과 무관하게 최종 크기로 배치한다.
    const width=menu.offsetWidth,height=menu.offsetHeight;
    if(anchor){
      const left=parseFloat(root.style.left);
      x=left+root.offsetWidth-2;
      if(x+width>innerWidth-6)x=left-width+2;
    }
    menu.style.left=Math.max(6,Math.min(x,innerWidth-width-6))+'px';
    menu.style.top=Math.max(6,Math.min(y,innerHeight-height-6))+'px';
  }
  function menuFor(items,host){
    const menu=element('div','instep-menu');
    menu.setAttribute('role','menu');menu.setAttribute('aria-label','빠른 작업');
    const highlight=element('i','ctx-light');menu.append(highlight);
    for(const item of items.filter(Boolean)){
      if(item==='-'){menu.append(element('hr'));continue;}
      const [label,action,icon='open']=item;
      const child=Array.isArray(action);
      if(child&&!action.length)continue;
      const b=element('button');b.type='button';b.tabIndex=-1;b.setAttribute('role','menuitem');
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      const path=document.createElementNS(svg.namespaceURI,'path');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
      path.setAttribute('d',icons[icon]);svg.append(path);
      b.append(svg,element('span','',label));
      if(icon==='delete')b.className='ctx-danger';
      if(child){b.setAttribute('aria-haspopup','menu');const arrow=element('b','','›');arrow.setAttribute('aria-hidden','true');b.append(arrow);}
      function expand(keyboard){
        clearTimeout(hover);
        if(sub?.anchor!==b){
          sub?.remove();sub=menuFor(action,host);sub.anchor=b;
          const rect=b.getBoundingClientRect();locate(sub,rect.right+4,rect.top-6,rect);
        }
        if(keyboard)sub.querySelector('button').focus({preventScroll:true});
      }
      b.onfocus=()=>{
        highlight.style.transform='translateY('+b.offsetTop+'px)';
        highlight.style.height=b.offsetHeight+'px';
        if(menu===root&&sub?.anchor!==b){sub?.remove();sub=null;}
      };
      b.onpointerenter=ev=>{
        if(ev.pointerType==='touch')return;
        clearTimeout(hover);b.focus({preventScroll:true});
        if(child)hover=setTimeout(()=>expand(false),165);
      };
      b.onpointerleave=()=>clearTimeout(hover);
      b.onclick=async event=>{
        event.stopPropagation();
        if(child){expand(true);return;}
        close(true);
        try{await action();}catch(err){toast(err.name==='NotAllowedError'?'클립보드 권한을 확인해 주세요.':err.message);}
      };
      menu.append(b);
    }
    host.append(menu);return menu;
  }
  const inside=t=>!!t.closest?.('.instep-menu');
  window.addEventListener('keydown',ev=>{
    if(!root){
      if(ev.key==='ContextMenu'||(ev.shiftKey&&ev.key==='F10')){
        const r=ev.target.getBoundingClientRect();
        if(show(ev.target,r.left+12,r.top+16))ev.preventDefault();
      }
      return;
    }
    if(ev.key==='Tab'){close(true);return;}
    ev.stopImmediatePropagation();ev.preventDefault();
    const b=document.activeElement,menu=b.closest('.instep-menu')||root;
    const buttons=[...menu.querySelectorAll('button')],i=buttons.indexOf(b);
    if(ev.key==='Escape'){close(true);return;}
    if(ev.key==='ArrowLeft'&&menu===sub){
      const parent=sub.anchor;sub.remove();sub=null;parent.focus({preventScroll:true});
    }
    if(['ArrowUp','ArrowDown'].includes(ev.key)){
      const next=buttons[(i+(ev.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length];
      next.focus({preventScroll:true});next.scrollIntoView({block:'nearest'});
    }
    if(ev.key==='Enter'||ev.key===' '||(ev.key==='ArrowRight'&&b.hasAttribute('aria-haspopup')))b.click();
  },true);
  function show(t,x,y){
    close();
    if($('app').hidden||!t.closest('#app,dialog[open],#feedback-open,#presence-count'))return false;
    hidePeek();
    const items=resolve(t);
    if(!items)return false;
    hideSelection();
    origin=document.activeElement;
    const token=request;
    const host=t.closest('dialog[open]')||document.body;
    Promise.resolve(items).then(rows=>{
      if(request!==token||!t.isConnected||!rows?.length)return;
      root=menuFor(rows,host);locate(root,x||0,y||0);
      root.querySelector('button')?.focus({preventScroll:true});
    }).catch(err=>toast(err.message));
    return true;
  }
  function cancelHold(){clearTimeout(hold);touch=null;}
  window.addEventListener('contextmenu',ev=>{
    cancelHold();
    if(ev.shiftKey){close();return;}
    if(ev.target.closest('.sp-draggable,.history-edit-row,.editing .dash-tile')&&ev.pointerType==='touch'){ev.preventDefault();return;}
    if(inside(ev.target)||performance.now()<suppress||show(ev.target,ev.clientX,ev.clientY)){
      ev.preventDefault();ev.stopImmediatePropagation();
    }
  },true);
  window.addEventListener('pointerdown',ev=>{
    cancelHold();
    if(inside(ev.target))return;
    close();suppress=0;
    if(ev.pointerType!=='touch'||!ev.isPrimary||ev.target.closest('input,textarea,select,[contenteditable],.sp-draggable,.history-edit-row,.editing .dash-tile'))return;
    touch=ev;
    hold=setTimeout(()=>{
      if(touch&&show(ev.target,ev.clientX,ev.clientY))suppress=performance.now()+1200;
    },500);
  },true);
  window.addEventListener('pointermove',e=>{
    if(touch&&Math.hypot(e.clientX-touch.clientX,e.clientY-touch.clientY)>10)cancelHold();
  },true);
  for(const type of ['pointerup','pointercancel','dragstart'])window.addEventListener(type,cancelHold,true);
  window.addEventListener('click',ev=>{
    if(performance.now()<suppress&&!inside(ev.target)){ev.preventDefault();ev.stopImmediatePropagation();suppress=0;}
  },true);
  window.addEventListener('scroll',e=>{if(!inside(e.target)){cancelHold();close();}},true);
  window.addEventListener('resize',()=>close());
  window.addEventListener('blur',()=>close());
  document.addEventListener('close',()=>close(),true);
  const reactionItems=apply=>Object.entries(reactions).map(([key,[emoji,label]])=>[emoji+' '+label,()=>apply(key),'star']);
  async function historyItems(card){
    const text=card.historyInput,feature=current;
    const item=await api('/api/history/preview',{feature,text,card:true});
    if(feature!==current)return [];
    return [
      ['기록 열기',()=>card.click()],
      [item.pinned?'고정 해제':'기록 고정',async()=>{
        if(await cardUpdate(item,{pinned:!item.pinned})){
          setHistoryPin(feature,text,item.pinned);
          renderResources();
          toast(item.pinned?'기록을 고정했어요.':'고정을 해제했어요.');
        }
      },'pin'],
      ['학습 표시',reactionItems(async value=>{
        const {reaction}=await api('/api/dashboard/reaction',{key:item.key,reaction:item.reaction===value?'':value});
        if(workspace?.key===item.key)workspace.reaction=reaction;
        document.querySelectorAll('.reaction-toggle').forEach(b=>{if(b.recordKey===item.key)b.syncReaction(reaction);});
        toast(reaction?'표시를 저장했어요.':'표시를 해제했어요.');
      }),'star'],copy(text,'질문 복사'),'-',
      ['기록 삭제',()=>{if(!busy&&feature===current&&confirm('이 학습 기록과 이어진 대화를 삭제할까요?'))return changeHistory('delete',[text]);},'delete']
    ];
  }
  function dashItems(tile){
    const item=tile.record;
    if(dashEditing)return [['선택 전환',()=>tile.querySelector('.dash-check').click(),'check'],['편집 저장',click('dash-save'),'edit']];
    return [
      ['카드 열기',()=>showDetail(item,tile.querySelector('.dash-card'))],
      [item.pinned?'고정 해제':'카드 고정',()=>tile.querySelector('.dash-pin').click(),'pin'],
      ['학습 표시',reactionItems(key=>tile.querySelector('.reaction-picker [data-value="'+key+'"]').click()),'star'],
      '-', ['맞춤 퀴즈 출제',()=>{if(!busy){openQuizView('quiz-open');startQuiz(false,[item.key]);}},'quiz'],
      copy(item.source+'\n\n'+item.answer,'내용 복사'),
      !dashSaving&&!pendingDelete&&['카드 삭제',()=>{
        selectedCards.clear();selectedCards.add(item.key);setDashEdit(true);$('dash-delete').click();
        if(!pendingDelete)setDashEdit(false);
      },'delete']
    ];
  }
  function quizItems(t){
    const row=t.closest('.log-row');
    if(row){
      const q=row.attempt;
      return [['풀이 상세 보기',()=>row.click()],
        ['다시 풀기',()=>{row.click();row.retryAttempt?.();},'redo'],
        q.key&&q.feature!=='study'&&['유사 문제 출제',()=>startVariant(q.id),'quiz'],
        q.project_id&&['학습 단원 열기',()=>window.openStudyUnit(q.project_id,q.unit)],
        copy(q.question,'문제 복사'),copy(q.reasons[q.correct],'해설 복사')];
    }
    const options=quizPanel.querySelectorAll('.quiz-option');
    if(options.length){
      const text=[quizPanel.querySelector('h2')?.textContent,quizPanel.querySelector('pre')?.textContent,...Array.from(options,b=>b.innerText)].filter(Boolean).join('\n');
      const feedback=quizPanel.querySelector('.feedback-text');
      return [copy(text,'문제 복사'),feedback&&['관련 학습 기록 보기',()=>quizPanel.querySelector('.feedback-actions button').click()],
        feedback&&copy(feedback.innerText,'해설 복사')];
    }
    return [quizPanel.classList.contains('quiz-log')?['맞춤 퀴즈',click('quiz-open'),'quiz']:['퀴즈 기록',click('quiz-history'),'quiz'],...common()];
  }
  function museItems(){
    const open=()=>{if(!museDialog.open)$('muse-open').click();};
    const focus=id=>async()=>{
      if(!museDialog.open)$('muse-open').click();
      for(let i=0;i<120&&museDialog.open&&$('muse-check').disabled;i++)await new Promise(r=>setTimeout(r,80));
      if(!museDialog.open)return;
      const target=$(id);
      if(target.closest('[hidden]')){toast('뮤즈 연결 상태를 먼저 확인해 주세요.');return;}
      if(target.tagName==='DETAILS')target.open=true;
      target.scrollIntoView({block:'nearest'});
    };
    return [['연결 상태 확인',()=>museDialog.open?updateMuseConnection():open(),'redo'],
      ['예약 설정',focus('schedule-form'),'quiz'],['연동 관리',focus('muse-setup'),'edit']];
  }
  function accountItems(){
    const open=()=>{if(!accountDialog.open)$('logout').click();};
    return [['계정 관리',open],['계정 전환',()=>{open();if(accountDialog.open)$('account-switch').click();},'redo'],
      '-', ['로그아웃',()=>{open();if(accountDialog.open&&confirm('로그아웃할까요?'))$('confirm-logout').click();},'delete']];
  }
  function newChat(){
    if(busy||featureLoading)return;
    if($('question').value.trim()&&!confirm('입력 중인 내용을 지우고 새 채팅을 시작할까요?'))return;
    toggleDashboard(false);setResources(false);workspace=null;setQuestion('');render();renderResources();$('question').focus();
  }
  let previous;
  const currentView=()=>!$('study').hidden?'study-open':!$('dashboard').hidden?'dashboard-open':!$('quiz').hidden?
    (quizPanel.classList.contains('quiz-log')?'quiz-history':'quiz-open'):current;
  document.addEventListener('click',ev=>{
    if(!ev.target.closest('#navigation [data-feature],#study-open,#quiz-open,#quiz-history,#dashboard-open'))return;
    const before=currentView();
    setTimeout(()=>{if(before!==currentView())previous=before;},0);
  },true);
  function common(){
    const focused=$('app').classList.contains('ctx-focus');
    return [
      ['이전 화면',()=>{
        if($('app').classList.contains('resources-open')){setResources(false);return;}
        const view=previous||current;
        if(view===currentView()){toast('이전 화면이 없어요.');return;}
        ($(view)||document.querySelector('[data-feature="'+view+'"]'))?.click();
      },'back'],
      !busy&&['새 채팅',newChat,'add'],
      $('dashboard').hidden&&['히스토리 대시보드',click('dashboard-open'),'grid'],
      [focused?'집중 모드 종료':'집중 모드',()=>{
        setResources(false);$('app').classList.toggle('ctx-focus');
        if(!focused)toast('Esc 키로 집중 모드를 종료할 수 있어요.');
      },'focus']
    ];
  }
  function textItems(text,code=false){
    const send=async prompt=>{
      if(busy||featureLoading)return;
      const draft=$('question').value;
      getSelection().removeAllRanges();hideSelection();
      setQuestion(prompt);await ask(false);if(draft)setQuestion(draft);
    };
    return [copy(text,code?'코드 복사':'복사'),!busy&&[code?'코드 설명':'선택한 부분 질문하기',()=>send(text),'ask'],
      !busy&&[code?'오류 확인':'쉽게 설명하기',()=>send(text+'\n'+(code?'오류가 있는지 확인하고 수정 방법을 알려 줘.':'쉽게 설명해 줘.')),'star'],
      !busy&&['사용 예시 보기',()=>send(text+'\n사용 예시를 보여 줘.'),'open']];
  }
  function resolve(t){
    if(t.closest('#question,#composer')){
      const q=$('question'),a=q.selectionStart,b=q.selectionEnd;
      return [a!==b&&copy(q.value.slice(a,b)),!busy&&['붙여넣기',async()=>{
        const text=await navigator.clipboard.readText();
        if(q.value.length+text.length-(b-a)>12000){toast('12,000자 이내로 입력해 주세요.');return;}
        q.setRangeText(text,a,b,'end');q.dispatchEvent(new Event('input',{bubbles:true}));q.focus();
      },'copy'],!busy&&['붙여넣고 바로 질문',click('paste'),'ask'],['전체 선택',()=>{q.focus();q.select();},'check'],
        !busy&&['입력 내용 지우기',()=>{setQuestion('');q.focus();},'delete']];
    }
    if(t.closest('input,textarea,select,[contenteditable=true]'))return null;
    if(t.closest('#logout,#account-dialog'))return accountItems();
    if(t.closest('#muse-open,#muse-dialog'))return museItems();
    if(t.closest('#feedback-open,#presence-count'))return [['개발자에게 의견 보내기',click('feedback-open'),'ask']];
    const dialog=t.closest('dialog');
    if(dialog){
      const text=getSelection().toString().trim()||t.closest('pre')?.innerText||dialog.querySelector('#dash-body')?.innerText;
      return [text&&copy(text),['닫기',()=>dialog.close(),'back']];
    }
    const nav=t.closest('#navigation');
    if(nav){
      const button=t.closest('button:not(#expand-nav)');
      return [button&&['기능 열기',()=>button.click()],[$('app').classList.contains('nav-open')?'사이드바 접기':'사이드바 펼치기',click('expand-nav'),'grid']];
    }
    if(t.closest('#quiz'))return quizItems(t);
    if(t.closest('#study')){
      const study=window.studyMenu?.(t);
      return study||[['학습 목록',click('study-open'),'back']];
    }
    const tile=t.closest('.dash-tile');
    if(tile)return dashItems(tile);
    const personal=t.closest('.sp-study-tile');
    if(personal)return [['단원 열기',()=>personal.querySelector('button').click()],['종합시험',()=>window.openStudyExam(personal.record.project_id),'quiz'],
      copy(personal.record.summary),['카드 숨기기',()=>personal.querySelector('button:last-child').click(),'back']];
    const historyCard=t.closest('.history-card');
    if(historyCard&&!historyEditing)return historyItems(historyCard);
    const example=t.closest('#examples .resource-button');
    if(example)return [['바로 질문',()=>example.click(),'ask'],['입력창에 넣기',()=>{setResources(false);setQuestion(example.title);$('question').focus();},'edit'],copy(example.title,'예시 복사')];
    if(t.closest('#conversation')){
      const sel=getSelection();
      if(sel.toString().trim()&&$('conversation').contains(sel.anchorNode)&&$('conversation').contains(sel.focusNode))return textItems(sel.toString().trim());
      const pre=t.closest('pre');
      if(pre)return textItems(pre.textContent,true);
      const turn=t.closest('.answer-turn');
      if(turn&&turn.answerText){
        const tools=turn.querySelectorAll('.answer-tools button'),diagram=turn.querySelector('.diagram-controls>button');
        return [copy(turn.answerText,'해설 복사'),!busy&&['이어서 질문',()=>tools[2].click(),'ask'],
          !busy&&['다시 생성',()=>tools[1].click(),'redo'],!busy&&[diagram.textContent,()=>diagram.click(),'grid']];
      }
      const msg=t.closest('.user-message');
      if(msg)return [copy(msg.innerText),['입력창에 넣기',()=>{setQuestion(msg.innerText);$('question').focus();},'edit']];
    }
    return common();
  }
  window.addEventListener('keydown',ev=>{
    if(ev.key==='Escape'&&!root&&!document.querySelector('dialog[open]')&&$('app').classList.contains('ctx-focus')){
      ev.stopImmediatePropagation();$('app').classList.remove('ctx-focus');
    }
  },true);
})();
