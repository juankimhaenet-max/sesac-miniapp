// PDF.js 5.4.624, worker and packed CMaps are served from this origin.
export async function load(data){
  const pdf=await import('./vendor/pdfjs/pdf.min.mjs');
  pdf.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;
  return pdf.getDocument({...(typeof data==='string'?{url:data}:{data}),isEvalSupported:false,cMapPacked:true,
    cMapUrl:new URL('./vendor/pdfjs/cmaps/',import.meta.url).href}).promise;
}

export function lines(items){
  const text=items.filter(x=>x.str?.trim());
  if(!text.length)return '';
  const left=text.reduce((a,b)=>Math.min(a,b.transform[4]),Infinity);
  let last,output='';
  for(const item of text){
    const [size,,,,x,y]=item.transform;
    const newline=!last||last.hasEOL||Math.abs(y-last.transform[5])>3;
    const gap=x-(newline?left:last.transform[4]+last.width);
    if(newline&&last)output+='\n';
    if(gap>1)output+=' '.repeat(Math.min(40,Math.max(1,Math.round(gap/Math.max(3,Math.abs(size)/2)))));
    output+=item.str.replace(/\0/g,'').replace(/\ue093/g,',').replace(/\ue094/g,'.').replace(/\ue095/g,':');
    last=item;
  }
  return output.trimEnd();
}

async function headings(pdf){
  const titles=new Map();
  async function visit(nodes){
    for(const node of nodes||[]){
      try{
        const dest=typeof node.dest==='string'?await pdf.getDestination(node.dest):node.dest;
        const page=1+(Number.isInteger(dest[0])?dest[0]:await pdf.getPageIndex(dest[0]));
        if(node.title?.trim()&&!titles.has(page))titles.set(page,node.title.trim().slice(0,95));
      }catch{/* 잘못된 책갈피는 본문으로 대체 */}
      await visit(node.items);
    }
  }
  await visit(await pdf.getOutline().catch(()=>null));
  return titles;
}

function splitPages(pages,titles){
  const repeats=new Map(), units=[];
  for(const {text} of pages){
    const rows=text.split('\n');
    if(rows.length>3)for(const row of new Set([rows[0],rows.at(-1)]))repeats.set(row,(repeats.get(row)||0)+1);
  }
  let unit,length=0,heading='',part=0;
  for(const {page,text,large} of pages){
    if(titles.has(page)){heading=titles.get(page);part=0;unit=null;}
    const rows=text.split('\n');
    const repeated=row=>repeats.get(row)>=Math.max(3,pages.length*.6);
    if(rows.length>3){
      if(repeated(rows[0]))rows.shift();
      if(repeated(rows.at(-1)))rows.pop();
    }
    let rest=rows.join('\n');
    if(!rest.trim())continue;
    if(!titles.size&&!/^저작권 안내/.test(rows[0])&&(large||/^(chapter\s+\d+|제\s*\d+\s*장|\d+\.\s+\S)/i.test(rows[0].trim()))){
      heading=rows[0].trim().slice(0,95);part=0;unit=null;
    }
    while(rest.trim()){
      if(!unit||unit.source.length>=6||length+rest.length>7500){
        part++;
        const name=heading||rest.trim().split('\n')[0].slice(0,52);
        unit={title:name+(heading&&part>1?' · '+part:''),source:[]};
        units.push(unit);length=0;
        if(units.length>900)throw Error('단원이 너무 많아요. PDF를 나눠 올려 주세요.');
      }
      let end=Math.min(rest.length,7500);
      if(rest.length>end){
        const cut=rest.lastIndexOf('\n',end-1);
        if(cut>3750)end=cut+1;
        if(/[\ud800-\udbff]/.test(rest[end-1]))end--;
      }
      if(rest.slice(0,end).trim()){
        unit.source.push({page,text:rest.slice(0,end)});
        length+=end;
      }
      rest=rest.slice(end);
    }
  }
  return units;
}

export async function readStudyPdf(file,loader=load,progress=()=>{}){
  if(!file.size)throw Error('PDF가 비어 있어요.');
  if(file.size>20*1024**2)throw Error('20MB 이하의 PDF를 선택하세요.');
  const data=new Uint8Array(await file.arrayBuffer());
  if(!new TextDecoder().decode(data.slice(0,1024)).includes('%PDF-'))throw Error('올바른 PDF 파일을 선택하세요.');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
  let pdf;
  try{pdf=await loader(data);}catch(e){
    throw Error(e.name==='PasswordException'?'암호를 해제한 PDF를 올려 주세요.':'손상되었거나 읽을 수 없는 PDF예요.');
  }
  try{
    const pageCount=pdf.numPages, pages=[], missing=[], warnings=[];
    if(pageCount>300)throw Error('300쪽 이하로 나눠 주세요.');
    const titles=await headings(pdf);
    for(let page=1;page<=pageCount;page++){
      progress(page,pageCount);
      let text='',large=false;
      try{
        const p=await pdf.getPage(page);
        const {items}=await p.getTextContent();
        text=lines(items);
        const sizes=items.filter(i=>i.str?.trim()).map(i=>Math.abs(i.transform[0]));
        large=sizes.length>1&&sizes[0]>1.25*sizes[Math.floor(sizes.length/2)];
        p.cleanup?.();
      }catch{/* 일부 페이지를 읽지 못해도 나머지는 유지 */}
      if(!text.trim())missing.push(page);
      pages.push({page,text,large});
    }
    if(missing.length)warnings.push('텍스트를 읽지 못한 쪽 · '+missing.join(', '));
    const units=splitPages(pages,titles);
    if(!units.length)throw Error('선택 가능한 텍스트가 없어요. 스캔본은 문자 인식 후 올려 주세요.');
    return {hash,pageCount,units,warnings};
  }finally{await pdf.destroy?.();}
}

export async function importStudy(file,parsed,title,copy,post,progress){
  const {hash,pageCount,units,warnings}=parsed;
  const row=await post('create',{digest:hash,pages:pageCount,size:file.size,total:units.length,
    title,warnings:warnings.join(' '),copy});
  if(row.duplicate&&row.status!=='draft')return row;
  const id=row.duplicate||row.id;
  const done=new Set();
  if(row.duplicate){
    const saved=await post(id+'/detail');
    if(saved.project.total!==units.length)throw Error('단원 구성이 바뀌었어요. 미완료 프로젝트를 삭제하고 다시 시도하세요.');
    saved.units.forEach(u=>done.add(u.idx));
  }
  progress('원본 보관 중…');
  const {url}=await post(id+'/upload');
  const result=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/pdf','x-upsert':'false'},body:file});
  if(!result.ok&&!(row.duplicate&&[400,409].includes(result.status)))
    throw Error('원본 저장에 실패했어요. 저장 공간을 확인하고 같은 파일로 다시 시도하세요.');
  for(const [i,unit] of units.entries()){
    if(done.has(i+1))continue;
    progress('목차 저장 중 · '+(i+1)+' / '+units.length);
    await post(id+'/unit',{idx:i+1,...unit});
  }
  await post(id+'/finish');
  return {id};
}
