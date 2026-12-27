'use strict';
(()=>{
  const root=$('study'), menu=$('study-open'), e=element;
  let session=null,celebrate=false;
  window.studyMenu=target=>session?.menu?.(target);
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
    root.classList.remove('sp-focus');root.onkeydown=null;
    session?.dispose?.();
    const s=session={view,body:box('sp-wrap')};
    root.replaceChildren(s.body);root.scrollTop=0;
    return s;
  }
  function errorBox(err,retry){
    return box('sp-panel sp-error',e('p','',err.message),btn('다시 시도',retry));
  }
  window.closeStudy=()=>{
    if(root.hidden)return;
    root.classList.remove('sp-focus');root.onkeydown=null;
    session?.dispose?.();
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
  async function library(initialFolder){
    const s=screen('library');
    const drop=btn('',pick,'sp-drop');
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('aria-hidden','true');
    const path=document.createElementNS(icon.namespaceURI,'path');
    path.setAttribute('d','M12 15V3m-5 5 5-5 5 5M4 14v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4');
    icon.append(path);
    const guide=e('small','','텍스트 PDF 1개 · 최대 20MB · 300쪽 이하');
    guide.id='sp-upload-guide';
    drop.setAttribute('aria-label','＋ 새 프로젝트');
    drop.setAttribute('aria-describedby',guide.id);
    drop.append(icon,e('strong','','새 프로젝트'),guide);
    const title=box('sp-row sp-top',box('',e('h1','','Study Projects'),e('p','','PDF로 나만의 학습 교재를 만들어 보세요.')),
      drop);
    s.body.append(title);
    const input=e('input');input.type='file';input.accept='.pdf,application/pdf';input.hidden=true;
    function pick(){input.value='';input.click();}
    input.onchange=()=>{if(input.files.length)preview(input.files[0]);};
    drop.ondragenter=drop.ondragover=ev=>{
      if(!ev.dataTransfer.types.includes('Files'))return;
      ev.preventDefault();ev.dataTransfer.dropEffect='copy';drop.classList.add('over');
    };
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
    s.body.append(input,hero,tools,list);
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
    s.dispose=window.studyPet?.(hero,celebrate);celebrate=false;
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
    let selectedFolder = typeof initialFolder==='string'?initialFolder:'*';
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
    const view=e('select');
    view.setAttribute('aria-label','교재 보기 방식');
    const viewKey='instep.view.'+root.dataset.reader;
    for(const [id,title] of [['grid','카드형'],['rows','목록형'],['mini','작은 카드형']])view.add(new Option(title,id));
    try{view.value=localStorage.getItem(viewKey)||'grid';}catch{}
    list.dataset.view=view.value;
    view.onchange=()=>{list.dataset.view=view.value;try{localStorage.setItem(viewKey,view.value);}catch{}};
    tools.append(view,reviewButton);
    s.menu=target=>{
      const local=target.closest('.sp-folder-card,.sp-tile');
      if(local?.menu)return local.menu();
      const active=folderState?.folders.find(f=>f.id===selectedFolder);
      return [['새 프로젝트',pick,'add'],editing&&['새 폴더',createFolder,'folder'],
        ...(editing&&active?folderMenu(active):[]),
        ['보기 방식',[...view.options].map(o=>[o.text,()=>{view.value=o.value;view.onchange();},o.selected?'check':'grid']),'grid'],
        folderState&&[editing?'편집 종료':'편집 모드',()=>tools.querySelector('.sp-pencil').click(),'edit']];
    };
    function folderMenu(folder){
      return folderControls(folder).map(b=>[b.textContent,()=>b.click(),b.classList.contains('sp-danger')?'delete':'edit']);
    }
    async function createFolder(){
      const name=prompt('폴더 이름')?.trim();
      if(name)await saveFolders(next=>next.folders.push({id:crypto.randomUUID(),name}));
    }
    if(folderState){
      if(!folderState.folders.some(f=>f.id===selectedFolder))selectedFolder='*';
    }
    function customize(folder){
      const color=e('select'),symbol=e('select');
      color.setAttribute('aria-label','폴더 색상');symbol.setAttribute('aria-label','폴더 심볼');
      for(const [v,t] of Object.entries({blue:'블루',mint:'민트',amber:'앰버',violet:'라벤더',rose:'로즈'}))color.add(new Option(t,v));
      for(const v of ['','★','◆','✦','✓','π','⚡'])symbol.add(new Option(v||'심볼 없음',v));
      color.value=folder.color||'blue';symbol.value=folder.symbol||'';
      const dialog=e('dialog','sp-custom');
      dialog.append(e('strong','',folder.name+' · 폴더 꾸미기'),box('sp-row',color,symbol),
        box('sp-row',btn('취소',()=>dialog.close()),btn('저장',async()=>{
          await saveFolders(next=>Object.assign(next.folders.find(f=>f.id===folder.id),{color:color.value,symbol:symbol.value}));
          dialog.close();
        },'sp-white')));
      dialog.onclose=()=>dialog.remove();s.body.append(dialog);dialog.showModal();
    }
    function folderControls(active){
      return [btn('폴더 꾸미기',()=>customize(active)),btn('이름 변경',async()=>{
        const name=prompt('폴더 이름',active.name)?.trim();
        if(name)await saveFolders(next=>{next.folders.find(f=>f.id===active.id).name=name;});
      }),btn('폴더 삭제',async()=>{
        if(!confirm('폴더를 삭제할까요? 교재는 상위 목록으로 이동합니다.'))return;
        await saveFolders(next=>{
          next.folders=next.folders.filter(f=>f.id!==active.id);
          for(const id of Object.keys(next.placements))if(next.placements[id]===active.id)delete next.placements[id];
        },()=>{selectedFolder='*';search.value='';selectedProjects.clear();});
      },'sp-danger')];
    }
    const reviewIds=new Set();
    api('/api/study/activity').then(({review})=>{
      if(!live(s))return;
      review.forEach(u=>reviewIds.add(u.project_id));
      list.querySelectorAll('[data-book]').forEach(b=>{if(reviewIds.has(b.dataset.book))stateLabel(b,'review');});
    }).catch(()=>{});
    function stateLabel(node,state){
      node.dataset.state=state;
      node.textContent={new:'미시작',reading:'학습 중',done:'완료',review:'복습 필요'}[state];
    }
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
        if(editing)folders.append(btn('＋ 새 폴더',createFolder));
        return;
      }
      const up=btn('‹ 학습 프로젝트',()=>navigateFolder('*'));
      dropTarget(up,'');
      folders.append(up,e('span','','›'),e('strong','',active.name));
      if(editing)folders.append(...folderControls(active));
    }

    function drawDirectories(query){
      if(selectedFolder!=='*'||!folderState)return;
      for(const folder of folderState.folders){
        if(!folder.name.toLowerCase().includes(query))continue;
        const books=projects.filter(p=>folderState.placements[p.id]===folder.id);
        const done=books.reduce((sum,p)=>sum+p.completed,0);
        const total=books.reduce((sum,p)=>sum+p.total,0);
        const tab=e('button','sp-folder-card');
        const icon=box('sp-folder-icon');
        icon.dataset.color=folder.color||'blue';
        icon.dataset.symbol=folder.symbol||'';
        for(const book of books.slice(0,3))icon.append(e('span','',book.title));
        tab.menu=()=>[['폴더 열기',()=>navigateFolder(folder.id),'folder'],
          ...(editing?folderMenu(folder):[['편집 모드',()=>tools.querySelector('.sp-pencil').click(),'edit']])];
        tab.append(icon,e('strong','',folder.name),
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
        card.title=p.title;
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
        const badge=e('small','sp-status');badge.dataset.book=p.id;
        stateLabel(badge,reviewIds.has(p.id)?'review':p.completed===p.total?'done':p.updated||p.completed?'reading':'new');
        tile.append(badge);
        if(p.default)tile.append(e('small','sp-default','기본 교재'));
        tile.menu=()=>{
          if(editing)return [['선택 전환',()=>tile.querySelector('input').click(),'check'],
            ['편집 종료',()=>tools.querySelector('.sp-pencil').click(),'edit']];
          actions.open=false;
          const items=ready?[['학습 시작',()=>openBook(p.id)],['원본 PDF 보기',()=>original({project:p},1)],
            ['종합시험',()=>window.openStudyExam(p.id),'quiz']]:[];
          if(panel.querySelector('select')){
            const move=panel.querySelector('select');
            items.push(['폴더 이동',[...move.options].filter(o=>!o.selected).map(o=>[o.text,()=>{
              move.value=o.value;move.nextElementSibling.click();
            },'folder']),'folder']);
          }
          for(const b of panel.querySelectorAll('button')){
            if(!b.previousElementSibling?.matches('select'))items.push([b.textContent,()=>b.click(),b.classList.contains('sp-danger')?'delete':'edit']);
          }
          if(!ready&&p.status==='draft')items.unshift(['가져오기 재개',pick,'add']);
          return items;
        };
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
      const focus=btn('집중 모드',()=>{
        const on=root.classList.toggle('sp-focus');
        focus.textContent=on?'집중 종료':'집중 모드';
        focus.setAttribute('aria-pressed',String(on));
      });
      const prev=e('button','','‹ 이전 단원'),next=e('button','','다음 단원 ›');
      prev.onclick=()=>choose(s,s.idx-1);next.onclick=()=>choose(s,s.idx+1);
      const complete=btn('완료 표시',()=>s.done(),'sp-white');
      s.controls=box('sp-row sp-dock',prev,complete,next,focus);
      s.controls.hidden=true;
      s.body.append(s.controls);
      api('/api/study/folders').then(state=>{
        if(!live(s))return;
        const folder=state.folders.find(f=>f.id===state.placements[id]);
        if(folder)top.firstChild.after(e('span','','›'),btn(folder.name,()=>library(folder.id)),e('span','','›'));
      }).catch(()=>{});
      s.menu=target=>{
        const unit=Number(target.closest('[data-unit]')?.dataset.unit)||s.idx;
        const u=units[unit-1];
        const prompt=getSelection().toString().trim();
        const items=[['학습 목록',()=>library(),'back'],['원본 페이지 보기',()=>original(s,u.first_page)],
          [focus.textContent,()=>focus.click(),'focus']];
        if(target.closest('.sp-review fieldset')){
          const group=target.closest('fieldset');
          return [['문제 복사',async()=>{await navigator.clipboard.writeText(group.querySelector('legend').innerText);toast('복사했어요.');},'copy']];
        }
        if(unit!==s.idx){
          items.unshift(['이 단원 열기',()=>choose(s,unit)],
            [u.done?'완료 취소':'완료 표시',async()=>{
              const done=!u.done;
              await call(s,'progress',{idx:unit,done});u.done=done;if(done)celebrate=true;
              if(live(s)){toc(s);if(s.idx===unit)complete.textContent=done?'✓ 완료 취소':'완료 표시';}
            },'check'],
            [s.reviews?.some(r=>r.unit===unit&&r.marked)?'복습 표시 해제':'복습 표시',()=>choose(s,unit,'mark'),'star'],
            ['단원 퀴즈',()=>choose(s,unit,'quiz'),'quiz']);
        }
        if(unit===s.idx&&s.actions){
          const {mark,practice,review}=s.actions;
          items.unshift([complete.textContent,()=>complete.click(),'check'],
            !mark.disabled&&[mark.textContent,()=>mark.click(),'star'],
            ['단원 퀴즈',()=>{if(!review.childElementCount)practice.click();practice.scrollIntoView({block:'center'});},'quiz']);
          if(prompt&&target.closest('.sp-textLayer,.sp-lesson')){
            const input=s.main.querySelector('.sp-ask input');
            const quote=extra=>()=>{
              const text='「'+prompt+'」 '+extra;
              if(text.length>1200)return toast('1,200자 이내로 선택해 주세요.');
              input.value=text;input.oninput();input.focus();
            };
            items.unshift(['선택한 부분 질문하기',quote(''),'ask'],['쉽게 설명하기',quote('쉽게 설명해 주세요.'),'star'],
              ['사용 예시 보기',quote('사용 예시를 보여 주세요.')],['복사',()=>navigator.clipboard.writeText(prompt),'copy']);
          }
        }
        return items;
      };
      setupReader(s,top);
      choose(s,units.some(u=>u.idx===requestedUnit)?requestedUnit:s.idx);
    }catch(err){s.body.replaceChildren(btn('‹  Study Projects',library),errorBox(err,()=>openBook(id)));}
  }
  function setupReader(s,top){
    const key='instep.reader.'+root.dataset.reader+'.'+s.project.id;
    let memory={},timer,render=0,loaded=false;
    try{memory=JSON.parse(localStorage.getItem(key))||{};}catch{}
    const events=new AbortController(),opts={signal:events.signal};
    const viewport=box('sp-pages'),counter=e('span'),prev=e('button','','‹'),next=e('button','','›');
    function turn(number){
      const covers=u=>u.first_page<=number&&number<=u.last_page;
      const target=s.units.find(covers);
      if(target&&!covers(s.units[s.idx-1])){
        memory[target.idx]={page:number,offset:0,scroll:0};
        choose(s,target.idx);
      }else show(number);
    }
    prev.onclick=()=>turn(s.pos.page-1);next.onclick=()=>turn(s.pos.page+1);
    prev.setAttribute('aria-label','이전 쪽');next.setAttribute('aria-label','다음 쪽');
    const pane=box('sp-reader',box('sp-row',prev,counter,next,btn('새 창 ↗',()=>original(s,s.pos.page))),viewport);
    const toggle=btn('분할 보기',()=>{
      save();memory.split=!memory.split;
      layout();save();
    });
    top.append(toggle,btn('종합시험 · 3문제',()=>window.openStudyExam(s.project.id),'sp-white'));
    s.main.before(pane);
    function save(){
      clearTimeout(timer);
      if(!s.pos)return;
      if(!s.restore)s.pos.scroll=root.scrollTop;
      if(loaded)s.pos.offset=viewport.scrollTop;
      try{localStorage.setItem(key,JSON.stringify(memory));}catch{}
    }
    function defer(){clearTimeout(timer);timer=setTimeout(save,150);}
    root.addEventListener('scroll',defer,opts);
    viewport.addEventListener('scroll',defer,opts);
    window.addEventListener('pagehide',save,opts);
    async function show(number,offset=0){
      const id=++render;
      loaded=false;
      s.pos.page=number;s.pos.offset=offset;
      viewport.replaceChildren(e('p','','원본을 불러오는 중…'));
      prev.disabled=next.disabled=true;
      counter.textContent=number+'쪽';
      try{
        if(!s.pdf)s.pdf=Promise.all([import('./study-pdf.js'),call(s,'read')]).then(([mod,file])=>mod.load(file.url));
        const doc=await s.pdf;
        if(id!==render)return;
        const page=await doc.getPage(number);
        if(id!==render)return;
        const scale=(viewport.clientWidth-12)/page.getViewport({scale:1}).width;
        const view=page.getViewport({scale}),ratio=Math.min(devicePixelRatio,2);
        const canvas=e('canvas'),layer=box('sp-textLayer'),host=box('sp-paper',canvas,layer);
        host.style.width=view.width+'px';host.style.height=view.height+'px';
        canvas.width=Math.ceil(view.width*ratio);canvas.height=Math.ceil(view.height*ratio);
        layer.style.setProperty('--total-scale-factor',scale);
        viewport.replaceChildren(host);
        const {TextLayer}=await import('./vendor/pdfjs/pdf.min.mjs');
        await Promise.all([page.render({canvasContext:canvas.getContext('2d'),viewport:view,transform:[ratio,0,0,ratio,0,0]}).promise,
          new TextLayer({textContentSource:page.streamTextContent(),container:layer,viewport:view}).render()]);
        if(id!==render)return;
        viewport.scrollTop=offset;loaded=true;
        counter.textContent=number+' / '+doc.numPages+'쪽';
        prev.disabled=number<=1;next.disabled=number>=doc.numPages;save();
      }catch(err){
        if(id!==render)return;
        s.pdf?.then(doc=>doc.destroy(),()=>{});s.pdf=null;
        viewport.replaceChildren(errorBox(Error('원본을 표시하지 못했어요.'),()=>show(number,offset)));
      }
    }
    function layout(){
      pane.hidden=!memory.split;
      s.body.classList.toggle('sp-split',!!memory.split);
      toggle.textContent=memory.split?'해설만 보기':'분할 보기';
      toggle.setAttribute('aria-pressed',String(!!memory.split));
      if(memory.split){
        s.side.open=false;
        show(s.pos.page,s.pos.offset);
      }else{
        render++;loaded=false;s.side.open=innerWidth>760;
      }
    }
    s.jump=n=>memory.split?show(n):original(s,n);
    s.readUnit=idx=>{
      action.hidden=true;save();s.restore=true;
      s.pos=memory[idx]??={page:s.units[idx-1].first_page,scroll:0,offset:0};
      layout();
    };
    let size=0;
    const observer=new ResizeObserver(()=>{
      if(!pane.hidden&&size&&size!==viewport.clientWidth)show(s.pos.page,loaded?viewport.scrollTop:s.pos.offset);
      size=viewport.clientWidth;
    });
    observer.observe(viewport);
    const action=btn('선택한 문장 질문하기',()=>{
      const input=s.main.querySelector('.sp-ask input');
      if(!input||input.disabled)return;
      const prompt=input.value.trim()||'이 부분을 쉬운 예시로 설명해 주세요.';
      if(prompt.length+action.quote.length+3>1200){toast('질문과 선택한 문장을 합쳐 1,200자 이내로 줄여 주세요.');return;}
      input.value='「'+action.quote+'」 '+prompt;
      input.oninput();action.hidden=true;getSelection().removeAllRanges();
      input.scrollIntoView({block:'center'});input.focus();
    },'sp-quote sp-white');
    action.hidden=true;s.body.append(action);
    document.addEventListener('selectionchange',()=>{
      const sel=getSelection(),text=sel.toString().trim();
      action.hidden=true;
      if(!text||!s.main.querySelector('.sp-ask input')||
         ![s.main,viewport.querySelector('.sp-textLayer')].some(node=>node?.contains(sel.anchorNode)&&node.contains(sel.focusNode)))return;
      const rect=sel.getRangeAt(0).getBoundingClientRect();
      action.quote=text.slice(0,950);action.hidden=false;
      action.style.left=Math.max(8,Math.min(rect.left,innerWidth-action.offsetWidth-10))+'px';
      action.style.top=Math.max(8,Math.min(rect.bottom+6,innerHeight-action.offsetHeight-10))+'px';
    },opts);
    action.onmousedown=ev=>ev.preventDefault();
    root.addEventListener('scroll',()=>action.hidden=true,opts);
    viewport.addEventListener('scroll',()=>action.hidden=true,opts);
    s.dispose=()=>{save();render++;events.abort();observer.disconnect();s.pdf?.then(doc=>doc.destroy(),()=>{});};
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
  const cite=(s,n)=>btn('PDF '+n+'쪽 ↗',()=>s.jump(n),'sp-cite');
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
      if(u.idx===s.idx)row.setAttribute('aria-current','step');
      const status=s.reviews?.some(item=>item.unit===u.idx&&(item.marked||item.wrong))?'review':u.done?'done':u.idx===s.idx||s.cache.has(u.idx)?'reading':'new';
      row.dataset.state=status;
      row.lastChild.lastChild.textContent=[u.first_page+'쪽',u.idx===s.idx?'현재 위치':'',
        {review:'복습 필요',done:'완료',reading:'학습 중',new:'미시작'}[status],
        s.working===u.idx?'준비 중':u.state==='failed'?'재시도':''].filter(Boolean).join(' · ');
      row.dataset.unit=u.idx;
      s.toc.append(row);
    }
    const here=s.toc.querySelector('.selected');
    if(here&&s.side.open){
      const bounds=s.side.getBoundingClientRect(),item=here.getBoundingClientRect();
      if(item.bottom>bounds.bottom||item.top<bounds.top)s.side.scrollTop+=item.top-bounds.top-32;
    }
  }
  async function setAuto(s,enabled){
    if(!enabled)s.auto=false;
    await call(s,'auto',{enabled});
    if(!live(s))return;
    s.auto=enabled;toc(s);if(enabled)pump(s);
  }
  function choose(s,idx,action=null){
    s.afterLoad=action;
    for(const button of [...s.controls.children].slice(0,3))button.disabled=true;
    s.actions=null;
    s.readUnit(idx);s.idx=idx;root.scrollTop=0;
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
    const done=async()=>{
      const next=!u.done;
      await call(s,'progress',{idx,done:next});if(next)celebrate=true;
      u.done=next;
      if(active())s.controls.children[1].textContent=next?'✓ 완료 취소':'완료 표시';
      toc(s);
    };
    const title=box('sp-row',e('small','','CHAPTER '+String(idx).padStart(2,'0')+'　·　PDF '+u.first_page+(u.last_page!==u.first_page?'–'+u.last_page:'')+'쪽'));
    s.done=done;
    s.controls.children[0].disabled=idx===1;
    s.controls.children[1].disabled=false;
    s.controls.children[1].textContent=u.done?'✓ 완료 취소':'완료 표시';
    s.controls.children[2].disabled=idx===s.units.length;
    s.controls.hidden=false;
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
    const afterLoad=s.afterLoad;s.afterLoad=null;
    let marked=false,markLoaded=false;
    const mark=btn('복습 표시',async button=>{
      if(!markLoaded)return;
      const {saved}=await call(s,'review-mark',{idx,saved:!marked});
      marked=saved;
      const entry=s.reviews.find(item=>item.unit===idx);
      if(entry)entry.marked=saved;else s.reviews.push({unit:idx,marked:saved});
      toc(s);
      button.textContent=marked?'복습 표시 해제':'복습 표시';
      button.setAttribute('aria-pressed',String(marked));
    });
    mark.disabled=true;
    api('/api/study/activity').then(({review})=>{
      if(!active()||!mark.isConnected)return;
      s.reviews=review.filter(item=>item.project_id===s.project.id);toc(s);
      marked=review.some(unit=>unit.project_id===s.project.id&&unit.unit===idx&&unit.marked);
      markLoaded=true;
      mark.disabled=false;
      if(afterLoad==='mark')mark.click();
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
    s.actions={mark,review,practice:actions.lastElementChild};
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
      const turn=box('sp-turn');chat.append(turn);
      turn.append(e('strong','',item.question),e('p','sp-text',item.text));
      if(item.wikiFiles){
        const refs=box('sp-refs',e('small','','search_wiki · '+(item.wikiFiles.length?'참고 문서':'검색 결과 없음')));
        for(const file of item.wikiFiles){
          const link=e('a','sp-cite',file+' ↗');
          link.href='https://github.com/juankimhaenet-max/sesac-llm-wiki/blob/main/wiki/개념/'+encodeURIComponent(file);
          link.target='_blank';link.rel='noopener noreferrer';refs.append(link);
        }
        turn.append(refs);
      }
      if(item.page)turn.append(cite(s,item.page));
      if(item.sources?.length){
        const refs=box('sp-refs',e('small','','답변 근거 · '+item.sources.length));
        item.sources.forEach((ref,i)=>{
          const detail=e('details');detail.open=i===0;
          const jump=btn('원본 PDF '+ref.page+'쪽 ↗',()=>ref.pid===s.project.id?
            s.jump(ref.page):original({project:{id:ref.pid}},ref.page),'sp-cite');
          detail.append(e('summary','',ref.title+' · 문단 '+ref.number),e('p','sp-text',ref.text),jump);
          refs.append(detail);
        });
        turn.append(refs);
      }
    };
    data.chat.forEach(message);
    const input=field('이 단원에서 궁금한 점을 질문하세요',1200);
    const scope=box('sp-rag-scope');
    if(s.project.default){
      s.scope??='book';
      for(const [key,title] of [['unit','현재 단원'],['book','교재 전체'],['library','기본 교재 전체'],['wiki','학습 위키'],['','일반 질문']]){
        const option=btn(title,()=>{
          s.scope=key;
          for(const node of scope.children)node.setAttribute('aria-pressed',String(node===option));
          input.placeholder=key==='wiki'?'개념을 질문하거나 비교해 보세요':key?'교재에서 근거를 찾을 질문을 입력하세요':'이 단원에서 궁금한 점을 질문하세요';
        });
        option.setAttribute('aria-pressed',String(s.scope===key));scope.append(option);
      }
      if(s.scope)input.placeholder=s.scope==='wiki'?'개념을 질문하거나 비교해 보세요':'교재에서 근거를 찾을 질문을 입력하세요';
    }
    input.value=s.drafts.get(idx)||'';input.oninput=()=>s.drafts.set(idx,input.value);
    const ask=btn('질문',async b=>{
      const question=input.value.trim();if(!question)return;
      input.disabled=true;b.textContent='…';
      try{
        data.chat=(await call(s,'ask',{idx,question,scope:s.scope})).chat;
        input.value='';s.drafts.delete(idx);
        if(active()){lesson(s);s.main.lastChild.scrollIntoView({block:'nearest'});}
      }finally{input.disabled=false;b.textContent='질문';}
    },'sp-white');
    input.onkeydown=ev=>{if(!ev.isComposing&&ev.key==='Enter')ask.click();};
    s.main.append(actions,practice,review,chat,scope,box('sp-row sp-ask',input,ask));
    if(s.restore){root.scrollTop=s.pos.scroll;s.restore=false;}
    if(afterLoad==='quiz'){
      s.actions.practice.click();
      s.actions.practice.scrollIntoView({block:'center'});
    }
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
