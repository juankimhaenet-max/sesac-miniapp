import test from 'node:test';
import assert from 'node:assert/strict';
import {readStudyPdf,lines} from '../web/study-pdf.js';
const file=new File(['%PDF-123'],'test.pdf');
const item=(str,x=10,y=50)=>({str,transform:[12,0,0,12,x,y],width:str.length*6});
const pdf=(numPages,blank=0,outline=null)=>async()=>({
  numPages,getOutline:async()=>outline,getPage:async n=>({getTextContent:async()=>({
    items:n===blank?[]:[item('page '+n)]})})
});
test('크기와 페이지 제한',async()=>{
  assert.equal((await readStudyPdf(file,pdf(300))).pageCount,300);
  await assert.rejects(readStudyPdf({size:20971521}),/20MB/);
  await assert.rejects(readStudyPdf(file,pdf(301)),/300/);
});
test('누락, 목차, 스캔과 암호',async()=>{
  const result=await readStudyPdf(file,pdf(4,2,[{title:'단원',dest:[2]}]));
  assert.ok(result.warnings.length);
  assert.equal(result.units[1].title,'단원');
  assert.equal(result.units[1].source[0].page,3);
  await assert.rejects(readStudyPdf(file,pdf(1,1)),/텍스트/);
  await assert.rejects(readStudyPdf(file,async()=>{throw {name:'PasswordException'}}),/암호/);
  await assert.rejects(readStudyPdf(new File([],'empty.pdf')),/비어/);
});
test('코드 들여쓰기',()=>{
  assert.equal(lines([item('if x:'),item('print(x)',34,38)]),'if x:\n    print(x)');
});
