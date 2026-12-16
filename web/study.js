'use strict';
(()=>{
  const root=$('study'), menu=$('study-open'), e=element;
  let session=null;
  const live=s=>s===session&&!root.hidden;
  const post=(path,data={})=>api('/api/study/'+path,data);
  const call=(s,action,data)=>post(s.project.id+'/'+action,data);
  function btn(text,action,cls=''){
    const button=e('button',cls,text);
    button.type='button';
    button.onclick=async()=>{
      if(button.disabled)return;
      button.disabled=true;
      try{await action(button);}catch(err){toast(err.message);}finally{button.disabled=false;}
    };
    return button;
  }
  function box(cls,...children){
    const node=e('div',cls);
    node.append(...children);
    return node;
  }
  function field(hint,limit=120){
    const node=e('input');
    node.placeholder=hint;node.maxLength=limit;node.setAttribute('aria-label',hint);
    return node;
  }
  function screen(view){
    const s=session={view,body:box('sp-wrap')};
    root.replaceChildren(s.body);root.scrollTop=0;
    return s;
  }
  function errorBox(err,retry){
    return box('sp-panel sp-error',e('p','',err.message),btn('다시 시도',retry));
  }
  window.closeStudy=()=>{
    if(root.hidden)return;
    session=null;root.hidden=true;root.replaceChildren();
    menu.classList.remove('active');menu.setAttribute('aria-pressed','false');
    $('app').classList.remove('study-open');
    document.querySelector('[data-feature="'+current+'"]').classList.add('active');
    resizeQuestion();requestAnimationFrame(updateNavLens);
  };
  menu.onclick=()=>{
    if(!root.hidden){
      if(session?.view!=='library')library();
      return;
    }
    if(busy)return;
    toggleDashboard(false);setResources(false);
    document.querySelectorAll('[data-feature]').forEach(el=>el.classList.remove('active'));
    menu.classList.add('active');menu.setAttribute('aria-pressed','true');
    $('app').classList.add('study-open');root.hidden=false;
    requestAnimationFrame(updateNavLens);library();
  };

  function meter(done,total){
    const bar=e('progress');bar.max=total;bar.value=done;
    return box('sp-row sp-meter',bar,e('span','',Math.round(done/total*100)+'%'));
  }
  async function library(){
    const s=screen('library');
    const title=box('sp-row sp-top',box('',e('h1','','Study Projects'),e('p','','PDF로 나만의 학습 교재를 만들어 보세요.')),
      btn('＋ 새 프로젝트',pick,'sp-white'));
    s.body.append(title);
    const input=e('input');input.type='file';input.accept='.pdf,application/pdf';input.hidden=true;
    function pick(){input.value='';input.click();}
    input.onchange=()=>{if(input.files.length)preview(input.files[0]);};
    const drop=btn('⇧　PDF를 여기에 끌어다 놓으세요',pick,'sp-drop');
    drop.ondragover=ev=>{ev.preventDefault();drop.classList.add('over');};
    drop.ondragleave=()=>drop.classList.remove('over');
    drop.ondrop=ev=>{
      ev.preventDefault();drop.classList.remove('over');
      if(ev.dataTransfer.files.length===1)preview(ev.dataTransfer.files[0]);
      else toast('PDF 한 개를 선택하세요.');
    };
    const hero=box('sp-hero sp-panel',box('sp-cat'));
    const list=box('sp-cards'),tools=box('sp-row sp-tools');
    const search=field('프로젝트 검색'),sort=e('select');
    sort.setAttribute('aria-label','프로젝트 정렬');
    sort.add(new Option('최근 학습순','recent'));sort.add(new Option('이름순','name'));sort.add(new Option('진도순','done'));
    hero.append(e('small','','첫 프로젝트'),e('h2','','PDF로 시작하기'),e('p','','목차부터 개념 카드, 실습과 퀴즈까지'),btn('PDF 선택하기  →',pick,'sp-white'));
    s.body.append(input,hero,tools,list,drop,e('p','sp-note','텍스트 PDF 한 파일 · 최대 20MB · 300쪽'));
    list.append(e('p','','교재를 찾고 있어요…'));
    let projects,privateUnavailable;
    try{({projects,privateUnavailable}=await api('/api/study'));}catch(err){list.replaceChildren(errorBox(err,library));return;}
    if(!live(s))return;
    if(privateUnavailable)tools.before(e('p','sp-warning','개인 교재 저장소에 연결하지 못했어요. 기본 교재는 계속 이용할 수 있습니다.'));
    const latest=projects.find(p=>p.status==='ready');
    if(latest){
      const chapter=e('p','','단원 '+latest.current_unit+' / '+latest.total);
      hero.replaceChildren(box('sp-cat'),e('small','',latest.updated?'이어서 학습':'첫 번째 교재'),e('h2','',latest.title),chapter,
        btn(latest.updated?'학습 계속하기  →':'학습 시작하기  →',()=>openBook(latest.id),'sp-white'));
      post(latest.id+'/detail').then(({units})=>{
        const u=units.find(item=>item.idx===latest.current_unit);
        if(u)chapter.textContent=String(u.idx).padStart(2,'0')+'　'+u.title;
      }).catch(()=>{});
    }
    tools.append(e('h2','','학습 프로젝트  '+projects.length),search,sort);
    list.classList.add('sp-desktop');
    const folders = box('sp-folders sp-path');
    tools.after(folders);
    let folderState;
    let editing=false;
    const selectedProjects=new Set();
    let draggedProjects=[];
    const batch=box('sp-folders');
    folders.after(batch);
    const reviewPanel=box('sp-panel sp-review-list');
    reviewPanel.hidden=true;
    list.before(reviewPanel);

    async function showReview(button){
      if(!reviewPanel.hidden){reviewPanel.hidden=true;button.setAttribute('aria-expanded','false');return;}
      const {review}=await api('/api/study/activity');
      if(!live(s))return;
      reviewPanel.replaceChildren(e('h3','','복습할 단원'));
      for(const unit of review){
        const reasons=[unit.wrong?'최근 오답':'',unit.marked?'직접 표시':''].filter(Boolean).join(' · ');
        reviewPanel.append(btn(unit.project+' / '+unit.title+' · '+reasons,()=>openBook(unit.project_id,false,unit.unit)));
      }
      if(!review.length)reviewPanel.append(e('p','','복습할 단원이 없어요.'));
      reviewPanel.hidden=false;
      button.setAttribute('aria-expanded','true');
    }

    batch.classList.add('sp-selection');
    function renderBatch(){
      batch.replaceChildren();
      if(!editing)return;
      const selected=selectedProjects.size;
      const tiles=[...list.querySelectorAll('.sp-draggable')];
      batch.append(e('strong','',selected+'개 선택'),btn(selected?'선택 해제':'모두 선택',()=>{
        selectedProjects.clear();
        if(!selected)tiles.forEach(tile=>selectedProjects.add(tile.dataset.id));
        renderCards();
      }));
      if(!selected)return;
      if(selected===1){
        const id=[...selectedProjects][0];
        const index=tiles.findIndex(tile=>tile.dataset.id===id);
        if(index>=0){
          for(const [offset,label] of [[-1,'↑ 앞으로'],[1,'↓ 뒤로']]){
            const other=tiles[index+offset];
            const step=btn(label,()=>saveFolders(next=>{
              const ids=manualIds(),a=ids.indexOf(id),b=ids.indexOf(other.dataset.id);
              [ids[a],ids[b]]=[ids[b],ids[a]];
              next.order=ids;
            }));
            step.disabled=!other;
            batch.append(step);
          }
        }
      }
      const move=e('select');
      move.setAttribute('aria-label','이동할 폴더');
      move.add(new Option('폴더 선택',''));
      move.add(new Option('폴더에서 꺼내기','outside'));
      for(const folder of folderState.folders)move.add(new Option(folder.name,folder.id));
      const apply=btn('이동',()=>saveFolders(next=>{
        for(const id of selectedProjects){
          if(move.value==='outside')delete next.placements[id];
          else next.placements[id]=move.value;
        }
      },()=>{
        selectedFolder=move.value==='outside'?'*':move.value;
        selectedProjects.clear();
        search.value='';
      }),'sp-white');
      apply.disabled=true;
      move.onchange=()=>{apply.disabled=!move.value;};
      batch.append(move,apply);
    }

    sort.add(new Option('사용자 지정순','manual'));
    let selectedFolder = '*';
    let savingFolders = false;
    try{
      folderState = await api('/api/study/folders');
    }catch(err){
      folders.append(e('p','sp-warning',err.message),btn('다시 시도',library));
    }
    if(!live(s))return;
    if(folderState?.order?.length)sort.value='manual';
    const reviewButton=btn('복습할 단원',showReview);
    reviewButton.setAttribute('aria-expanded','false');
    tools.append(reviewButton);
    if(folderState){
      const edit=btn('',()=>{
        editing=!editing;
        if(!editing)selectedProjects.clear();
        finish.hidden=!editing;
        edit.setAttribute('aria-pressed',String(editing));
        sort.disabled=editing;
        if(editing)sort.value='manual';
        renderFolders();
        renderCards();
      });
      edit.setAttribute('aria-pressed','false');
      edit.append($('dash-edit').querySelector('svg').cloneNode(true));
      edit.classList.add('sp-pencil');
      edit.setAttribute('aria-label','교재 편집');
      const finish=btn('완료',()=>edit.click(),'sp-white');
      finish.hidden=true;
      tools.append(edit,finish);
      root.onkeydown=event=>{
        if(event.key==='Escape'&&editing)edit.click();
      };
    }

    async function saveFolders(change,afterSave){
      if(savingFolders)return;
      savingFolders=true;
      try{
        const next=structuredClone(folderState);
        change(next);
        folderState=await post('folders',next);
        if(!live(s))return;
        afterSave?.();
        if(selectedFolder && selectedFolder!=='*' && !folderState.folders.some(f=>f.id===selectedFolder))selectedFolder='*';
        renderFolders();
        renderCards();
      }finally{savingFolders=false;}
    }

    function navigateFolder(id){
      selectedFolder=id;
      selectedProjects.clear();
      search.value='';
      renderFolders();
      renderCards();
    }

    function desktopItem(button,open){
      button.onclick=event=>{
        if(event.detail===0||event.pointerType==='touch'||matchMedia('(pointer:coarse)').matches){
          open();
          return;
        }
        list.querySelector('.selected')?.classList.remove('selected');
        button.classList.add('selected');
      };
      button.ondblclick=open;
    }

    function dropTarget(target,id){
      target.ondragover=event=>{
        if(!draggedProjects.length)return;
        event.preventDefault();
        event.dataTransfer.dropEffect='move';
        target.classList.add('sp-drop-target');
      };
      target.ondragleave=event=>{
        if(!target.contains(event.relatedTarget))target.classList.remove('sp-drop-target');
      };
      target.ondrop=async event=>{
        if(!draggedProjects.length)return;
        event.preventDefault();
        target.classList.remove('sp-drop-target');
        const ids=draggedProjects;
        draggedProjects=[];
        try{
          await saveFolders(next=>{
            for(const key of ids){
              if(id)next.placements[key]=id;
              else delete next.placements[key];
            }
          },()=>{selectedProjects.clear();toast(ids.length+'개 교재를 이동했어요.');});
        }catch(err){toast(err.message);}
      };
    }

    function renderFolders(){
      if(!folderState)return;
      folders.replaceChildren();
      const active=folderState.folders.find(f=>f.id===selectedFolder);
      if(!active){
        folders.append(btn('＋ 새 폴더',async()=>{
          const name=prompt('폴더 이름')?.trim();
          if(name)await saveFolders(next=>next.folders.push({id:crypto.randomUUID(),name}));
        }));
        return;
      }
      const up=btn('‹ 학습 프로젝트',()=>navigateFolder('*'));
      dropTarget(up,'');
      folders.append(up,e('strong','',active.name));
      folders.append(btn('이름 변경',async()=>{
        const name=prompt('폴더 이름',active.name)?.trim();
        if(name)await saveFolders(next=>{next.folders.find(f=>f.id===active.id).name=name;});
      }),btn('폴더 삭제',async()=>{
        if(!confirm('폴더를 삭제할까요? 교재는 상위 목록으로 이동합니다.'))return;
        await saveFolders(next=>{
          next.folders=next.folders.filter(f=>f.id!==active.id);
          for(const id of Object.keys(next.placements))if(next.placements[id]===active.id)delete next.placements[id];
        },()=>{selectedFolder='*';search.value='';selectedProjects.clear();});
      }));
    }

    function drawDirectories(query){
      if(selectedFolder!=='*'||!folderState)return;
      for(const folder of folderState.folders){
        if(!folder.name.toLowerCase().includes(query))continue;
        const books=projects.filter(p=>folderState.placements[p.id]===folder.id);
        const done=books.reduce((sum,p)=>sum+p.completed,0);
        const total=books.reduce((sum,p)=>sum+p.total,0);
        const tab=e('button','sp-folder-card');
        tab.append(box('sp-folder-icon'),e('strong','',folder.name),
          e('small','',books.length+'개 교재 · '+done+' / '+total+' 단원'));
        if(total)tab.append(meter(done,total));
        desktopItem(tab,()=>navigateFolder(folder.id));
        dropTarget(tab,folder.id);
        list.append(tab);
      }
    }
    function manualIds(){
      const known=new Set(projects.map(p=>p.id));
      return [...new Set([...(folderState?.order||[]).filter(id=>known.has(id)),...known])];
    }

    function renderCards(){
      list.replaceChildren();
      const query=search.value.trim().toLowerCase();
      drawDirectories(query);
      const shown=projects.filter(p=>{
        const folder=folderState?.placements[p.id]||'';
        return (selectedFolder==='*'?(!folder||!!query):selectedFolder===folder)&&p.title.toLowerCase().includes(query);
      });
      if(sort.value==='name')shown.sort((a,b)=>a.title.localeCompare(b.title,'ko'));
      if(sort.value==='done')shown.sort((a,b)=>b.completed/b.total-a.completed/a.total);
      if(sort.value==='manual'){
        const rank=new Map(manualIds().map((id,index)=>[id,index]));
        shown.sort((a,b)=>rank.get(a.id)-rank.get(b.id));
      }
      for(const [index,p] of shown.entries()){
        const ready=p.status==='ready';
        const card=btn('',()=>ready?openBook(p.id):p.status==='draft'?pick():remove(),'sp-card');
        const openCard=card.onclick;
        desktopItem(card,()=>openCard());
        card.append(e('strong','',p.title),e('span','',ready?
          p.completed+' / '+p.total+' 단원':p.status==='draft'?'같은 PDF로 가져오기 재개':'삭제 재시도'),meter(p.completed,p.total));
        async function remove(){
          if(confirm('“'+p.title+'” 원본과 단원별 학습 기록을 모두 삭제할까요?')){
            await post(p.id+'/delete');if(live(s))library();
          }
        }
        const actions=e('details','sp-actions'),more=e('summary','','•••');
        more.setAttribute('aria-label','프로젝트 관리');
        const panel=box('sp-panel');
        if(!editing&&folderState?.folders.length){
          const move=e('select');
          move.setAttribute('aria-label',p.title+' 이동할 폴더');
          move.add(new Option('폴더에서 꺼내기',''));
          for(const folder of folderState.folders)move.add(new Option(folder.name,folder.id));
          move.value=folderState.placements[p.id]||'';
          const moveButton=btn('폴더로 이동',()=>saveFolders(next=>{
            if(move.value)next.placements[p.id]=move.value;
            else delete next.placements[p.id];
          }));
          panel.append(move,moveButton);
        }
        if(ready&&!p.default)panel.append(btn('이름 변경',async()=>{
          const title=prompt('프로젝트 이름',p.title)?.trim();
          if(title){await post(p.id+'/rename',{title});if(live(s))library();}
        }));
        if(!p.default)panel.append(btn('삭제',remove,'sp-danger'));
        actions.append(more,panel);
        actions.ontoggle=()=>{if(actions.open)list.querySelectorAll('details').forEach(el=>{if(el!==actions)el.open=false;});};
        const tile=box('sp-tile',card);
        if(p.default)tile.append(e('small','sp-default','기본 교재'));
        if(folderState){
          tile.draggable=true;
          if(editing)tile.classList.add('sp-draggable');
          tile.ondragstart=event=>{
            if(savingFolders||event.target.closest('.sp-edit-controls')){
              event.preventDefault();
              return;
            }
            draggedProjects=selectedProjects.has(p.id)?[...selectedProjects]:[p.id];
            event.dataTransfer.effectAllowed='move';
            event.dataTransfer.setData('text/plain',p.title);
          };
          tile.ondragend=()=>{
            draggedProjects=[];
            root.querySelectorAll('.sp-drop-target,.sp-insert').forEach(target=>target.classList.remove('sp-drop-target','sp-insert'));
          };
        }
        if(editing){
          card.onclick=null;card.ondblclick=null;
          card.disabled=true;
          const controls=box('sp-edit-controls');
          const pickerLabel=e('label'),check=e('input');
          check.type='checkbox';
          check.checked=selectedProjects.has(p.id);
          check.setAttribute('aria-label',p.title+' 선택');
          check.onchange=()=>{
            if(check.checked)selectedProjects.add(p.id);
            else selectedProjects.delete(p.id);
            renderBatch();
            tile.tabIndex=-1;tile.focus({preventScroll:true});
          };
          pickerLabel.append(check);
          controls.append(pickerLabel);
          tile.dataset.id=p.id;
          tile.onclick=event=>{
            if(!event.target.closest('.sp-edit-controls'))check.click();
          };
          tile.ondragover=event=>{
            if(draggedProjects.length===1&&draggedProjects[0]!==p.id){
              event.preventDefault();
              tile.classList.add('sp-insert');
            }
          };
          tile.ondragleave=()=>tile.classList.remove('sp-insert');
          tile.ondrop=async event=>{
            event.preventDefault();
            tile.classList.remove('sp-insert');
            const [source]=draggedProjects;
            if(draggedProjects.length!==1||source===p.id)return;
            try{
              await saveFolders(next=>{
                const ids=manualIds(),target=ids.indexOf(p.id);
                ids.splice(ids.indexOf(source),1);
                ids.splice(target,0,source);
                next.order=ids;
              });
            }catch(err){toast(err.message);}
          };
          tile.append(controls);
        }else if(panel.childElementCount)tile.append(actions);
        list.append(tile);
      }
      renderBatch();
      if(!list.childElementCount&&projects.length)list.append(e('p','',search.value.trim()?'검색 결과가 없어요.':'이 목록에 프로젝트가 없어요.'));
    }
    search.oninput=sort.onchange=renderCards;renderFolders();renderCards();
  }

  async function preview(file){
    const s=screen(),status=e('p','', 'PDF 확인 중…'),panel=box('sp-panel sp-preview',e('h2','','새 프로젝트'),status);
    const back=btn('‹  Study Projects',library);
    s.body.append(back,panel);
    try{
      const {readStudyPdf,importStudy}=await import('./study-pdf.js');
      const parsed=await readStudyPdf(file,undefined,(a,b)=>status.textContent='PDF 읽는 중 · '+a+' / '+b);
      if(!live(s))return;
      status.textContent=parsed.pageCount+'쪽 · '+parsed.units.length+'개 단원';
      const title=field('프로젝트 이름');title.value=file.name.replace(/\.pdf$/i,'').slice(0,120);
      const outline=e('ol','sp-outline');
      for(const u of parsed.units)outline.append(e('li','',u.title+' · '+u.source[0].page+'쪽'));
      const info=e('p','sp-note','원본과 학습 기록은 계정별로 비공개 보관합니다. 선택한 단원의 텍스트와 질문을 Solar에 보내며 사용량에 따라 비용이 발생할 수 있어요. 그림과 코드 들여쓰기는 원본을 확인하세요.');
      const auto=e('input');auto.type='checkbox';
      const label=e('label');label.append(auto,' 화면을 열어 둔 동안 모든 단원 순서대로 생성');
      const feedback=e('p','sp-message');feedback.setAttribute('role','status');
      let copy=false;
      const submit=btn('저장하고 첫 단원 학습하기',async()=>{
        if(!title.value.trim()){title.focus();return;}
        title.disabled=auto.disabled=true;
        try{
          const result=await importStudy(file,parsed,title.value.trim(),copy,(action,data)=>{
            if(!live(s))throw Error('가져오기 중단');
            return post(action,data);
          },msg=>feedback.textContent=msg);
          if(!live(s))return;
          if(result.duplicate){
            if(result.status==='deleting')throw Error('목록에서 삭제를 먼저 완료해 주세요.');
            feedback.replaceChildren('같은 PDF가 있어요. ',btn('기존 프로젝트 열기',()=>openBook(result.duplicate)));
            copy=true;submit.textContent='새 프로젝트로 한 번 더 저장';
          }else {if(auto.checked)await post(result.id+"/auto",{enabled:true});if(live(s))openBook(result.id);}
        }catch(err){feedback.textContent=err.message;}
        finally{title.disabled=auto.disabled=false;}
      },'sp-white');
      panel.append(title,outline,...parsed.warnings.map(w=>e('p','sp-warning',w)),info,label,feedback,submit);
    }catch(err){panel.replaceChildren(errorBox(err,library));}
  }

  window.openStudyUnit=(id,idx)=>{
    if(root.hidden)menu.click();
    if(!root.hidden)openBook(id,false,idx);
  };
  async function openBook(id,auto=false,requestedUnit){
    const s=screen();
    s.body.append(e('p','','단원을 불러오는 중…'));
    try{
      const {project,units}=await post(id+'/detail');
      if(!live(s))return;
      Object.assign(s,{project,units,auto:project.auto_generate||auto,idx:project.current_unit,cache:new Map(),drafts:new Map()});
      s.side=e('details','sp-panel sp-side');s.side.open=innerWidth>760;
      s.side.append(e('summary','','단원 목차'));s.toc=box('sp-toc');s.side.append(s.toc);
      s.main=box('sp-panel sp-lesson');s.main.setAttribute('aria-live','polite');
      const top=box('sp-row sp-crumb',btn('‹  Study Projects',library),e('strong','',project.title),
        btn('원본 PDF 보기 ↗',()=>original(s,units[s.idx-1].first_page)));
      s.body.replaceChildren(top,box('sp-book',s.side,s.main));
      if(project.warnings)s.body.insertBefore(e('p','sp-warning',project.warnings),top.nextSibling);
      choose(s,units.some(u=>u.idx===requestedUnit)?requestedUnit:s.idx);
    }catch(err){s.body.replaceChildren(btn('‹  Study Projects',library),errorBox(err,()=>openBook(id)));}
  }
  async function original(s,page){
    const tab=window.open('about:blank','_blank');
    if(tab)tab.opener=null;
    try{
      const {url}=await call(s,'read');
      if(!tab)throw Error('원본을 보려면 팝업을 허용하세요.');
      tab.location.replace(url+'#page='+page);
    }catch(err){tab?.close();throw err;}
  }
  const cite=(s,n)=>btn('PDF '+n+'쪽 ↗',()=>original(s,n),'sp-cite');
  function toc(s){
    const completed=s.units.filter(u=>u.done).length;
    const ready=s.units.filter(u=>u.state==='ready').length;
    s.toc.replaceChildren(e('p','','학습 완료 '+completed+' / '+s.units.length),meter(completed,s.units.length));
    if(ready<s.units.length){
      s.toc.append(btn(s.auto?'자동 생성 일시 정지':'나머지 단원 자동 생성',()=>{
        return setAuto(s,!s.auto);
      },'sp-auto'));
    }
    s.toc.append(e('small','','교재 생성 '+ready+' / '+s.units.length));
    for(const u of s.units){
      const row=btn('',()=>choose(s,u.idx),u.idx===s.idx?'selected':'');
      row.append(e('span','',u.done?'✓':String(u.idx).padStart(2,'0')),box('',e('strong','',u.title),
        e('small','',u.first_page+'쪽 · '+(s.working===u.idx?'준비 중':u.state==='ready'?'생성 완료':u.state==='failed'?'재시도':'대기'))));
      s.toc.append(row);
    }
  }
  async function setAuto(s,enabled){
    if(!enabled)s.auto=false;
    await call(s,'auto',{enabled});
    if(!live(s))return;
    s.auto=enabled;toc(s);if(enabled)pump(s);
  }
  function choose(s,idx){
    s.idx=idx;root.scrollTop=0;
    if(innerWidth<=760)s.side.open=false;
    s.progress=(s.progress||Promise.resolve()).then(()=>call(s,'progress',{idx})).catch(err=>toast(err.message));
    if(s.cache.has(idx))lesson(s);
    else s.main.replaceChildren(e('h2','',s.units[idx-1].title),e('p','sp-wait','단원 교재를 준비하고 있어요…'));
    toc(s);pump(s);
  }
  // 한 번에 한 단원만 생성. 선택한 단원이 자동 대기열보다 먼저 처리된다.
  async function pump(s){
    if(!live(s)||s.working)return;
    const u=!s.cache.has(s.idx)?s.units[s.idx-1]:s.auto&&s.units.find(v=>v.state!=='ready');
    if(!u){if(s.auto)setAuto(s,false).catch(err=>toast(err.message));return;}
    s.working=u.idx;toc(s);
    try{
      const data=await call(s,'lesson',{idx:u.idx});
      if(!live(s))return;
      s.cache.set(u.idx,data);u.state='ready';
      if(u.idx===s.idx)lesson(s);
    }catch(err){
      if(!live(s))return;
      if(s.auto)setAuto(s,false).catch(err=>toast(err.message));
      s.auto=false;u.state='failed';
      if(u.idx===s.idx){s.main.replaceChildren(errorBox(err,()=>choose(s,u.idx)));return;}
      toast(u.idx+'단원 · '+err.message);
    }finally{s.working=null;if(live(s))toc(s);}
    pump(s);
  }
  function lesson(s){
    const idx=s.idx,u=s.units[idx-1],data=s.cache.get(idx),l=data.lesson;
    const active=()=>live(s)&&idx===s.idx;
    const done=btn(u.done?'✓ 학습 완료':'완료 표시',async()=>{
      const next=!u.done;
      await call(s,'progress',{idx,done:next});
      u.done=next;done.textContent=next?'✓ 학습 완료':'완료 표시';toc(s);
    });
    const title=box('sp-row',e('small','','CHAPTER '+String(idx).padStart(2,'0')+'　·　PDF '+u.first_page+(u.last_page!==u.first_page?'–'+u.last_page:'')+'쪽'),done);
    s.main.replaceChildren(title,e('h2','',l.title));
    for(const item of l.sections){
      const h=e('h3','',item.title);h.append(cite(s,item.page));
      s.main.append(h,e('p','sp-text',item.text));
    }
    if(l.uncited.length)s.main.append(e('p','sp-note','설명에서 직접 인용하지 않은 쪽 · '+l.uncited.join(', ')));
    if(l.diagram.length){
      const flow=box('sp-flow');
      for(const node of l.diagram)flow.append(e('strong','',node));
      s.main.append(flow);
    }
    const concepts=box('sp-cards');
    for(const c of l.concepts){
      const card=e('details','sp-concept'),head=e('summary','',c.title);
      head.append(e('p','',c.text));
      card.append(head,e('p','','비유 · '+c.analogy),e('p','','예시 · '+c.example),cite(s,c.page));
      concepts.append(card);
    }
    s.main.append(e('h3','','핵심 개념'),concepts);
    const actions=box('sp-row sp-controls'),practice=box('sp-practice'),review=box('sp-review');
    if(l.code){
      const pre=e('pre'),code=e('code');
      highlightCode(code,l.code,'python');pre.append(code);
      practice.append(e('small','','AI가 만든 실습 예제 · 실행 전 원본과 비교하세요.'),pre);practice.hidden=true;
      actions.append(btn('〈/〉 실습 코드 보기',b=>{
        practice.hidden=!practice.hidden;b.textContent=practice.hidden?'〈/〉 실습 코드 보기':'실습 접기';
      }));
    }
    let marked=false,markLoaded=false;
    const mark=btn('복습 표시',async button=>{
      if(!markLoaded)return;
      const {saved}=await call(s,'review-mark',{idx,saved:!marked});
      marked=saved;
      button.textContent=marked?'복습 표시 해제':'복습 표시';
      button.setAttribute('aria-pressed',String(marked));
    });
    mark.disabled=true;
    api('/api/study/activity').then(({review})=>{
      marked=review.some(unit=>unit.project_id===s.project.id&&unit.unit===idx&&unit.marked);
      markLoaded=true;
      mark.disabled=false;
      mark.textContent=marked?'복습 표시 해제':'복습 표시';
      mark.setAttribute('aria-pressed',String(marked));
    }).catch(()=>{mark.textContent='복습 표시를 불러오지 못했어요';});
    actions.append(mark);
    actions.append(btn('대시보드에 추가',async button=>{
      await call(s,'dashboard',{idx,saved:true});
      button.textContent='대시보드에 추가됨';
    }));
    actions.append(btn('복습 퀴즈 풀기',async b=>{
      if(review.childElementCount){review.replaceChildren();b.textContent='복습 퀴즈 풀기';return;}
      if(!data.quiz.length){
        b.textContent='문항 검토 중…';
        try{data.quiz=(await call(s,'quiz',{idx})).quiz;}finally{b.textContent='복습 퀴즈 풀기';}
      }
      b.textContent='퀴즈 접기';quiz(s,idx,data,review);
    },'sp-blue'));
    const latestAttempt=data.attempts.at(-1);
    if(latestAttempt){
      const score=latestAttempt.results.filter(r=>r.choice===r.correct).length;
      actions.append(e('small','','최근 풀이 '+score+' / '+latestAttempt.results.length));
      if(score<latestAttempt.results.length){
        actions.append(btn('틀린 문제 복습',()=>window.openStudyReview(s.project.id,idx)));
      }
    }
    const chat=box('sp-chat');
    const message=item=>{
      chat.append(e('strong','',item.question),e('p','sp-text',item.text));
      if(item.page)chat.append(cite(s,item.page));
    };
    data.chat.forEach(message);
    const input=field('이 단원에서 궁금한 점을 질문하세요',1200);
    input.value=s.drafts.get(idx)||'';input.oninput=()=>s.drafts.set(idx,input.value);
    const ask=btn('질문',async b=>{
      const question=input.value.trim();if(!question)return;
      input.disabled=true;b.textContent='…';
      try{
        data.chat=(await call(s,'ask',{idx,question})).chat;
        input.value='';s.drafts.delete(idx);
        if(active()){lesson(s);s.main.lastChild.scrollIntoView({block:'nearest'});}
      }finally{input.disabled=false;b.textContent='질문';}
    },'sp-white');
    input.onkeydown=ev=>{if(!ev.isComposing&&ev.key==='Enter')ask.click();};
    s.main.append(actions,practice,review,chat,box('sp-row sp-ask',input,ask));
  }

  function quiz(s,idx,data,panel,show=false){
    panel.replaceChildren();
    const choices=[];
    data.quiz.forEach((q,i)=>{
      const group=e('fieldset'),r=show&&data.attempts.at(-1).results[i];
      group.append(e('legend','',(i+1)+'. '+q.question));
      q.options.forEach((o,j)=>{
        const radio=e('input');radio.type='radio';radio.name='sp-'+i;
        radio.onchange=()=>choices[i]=j;
        const label=e('label');label.append(radio,o);group.append(label);
        if(r){radio.disabled=true;radio.checked=r.choice===j;if(r.correct===j)label.className='sp-correct';}
      });
      if(r)group.append(e('p','',(r.choice===r.correct?'정답 · ':'오답 · ')+r.reason),cite(s,r.page));
      panel.append(group);
    });
    panel.append(show?btn('다시 풀기',()=>quiz(s,idx,data,panel)):btn('채점하기',async()=>{
      if(data.quiz.some((_,i)=>choices[i]===undefined))throw Error('각 문제의 답을 선택하세요.');
      data.attempts=(await call(s,'answer',{idx,choices})).attempts;
      quiz(s,idx,data,panel,true);
    },'sp-blue'));
    for(const a of [...data.attempts].reverse()){
      const log=e('details');
      log.append(e('summary','','이전 풀이 · '+new Date(a.date).toLocaleString('ko-KR')));
      a.results.forEach((r,i)=>{
        const opts=data.quiz[i].options;
        log.append(e('p','',(i+1)+'. 선택 '+opts[r.choice]+' / 정답 '+opts[r.correct]+' · '+r.reason),cite(s,r.page));
      });
      panel.append(log);
    }
  }
})();
