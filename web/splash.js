'use strict';
// 기능 이동에만 쓰는 1초 오버레이. 기록 요청·AI 요청의 완료를 기다리지 않습니다.
(() => {
  const overlay=document.getElementById('feature-splash');
  const app=document.getElementById('app');
  const label=document.getElementById('feature-splash-label');
  let finishTimer=0,fadeTimer=0,previousFocus=null;
  function hide(){
    clearTimeout(finishTimer);clearTimeout(fadeTimer);
    if(overlay.hidden)return;
    overlay.hidden=true;overlay.classList.remove('is-leaving');
    app.inert=false;app.removeAttribute('aria-busy');
    if(previousFocus?.isConnected&&previousFocus.getClientRects().length)previousFocus.focus({preventScroll:true});
    previousFocus=null;
  }
  function show(name){
    if(overlay.hidden)previousFocus=document.activeElement;
    clearTimeout(finishTimer);clearTimeout(fadeTimer);
    label.textContent=name+' 화면으로 이동합니다.';
    overlay.classList.remove('is-leaving');overlay.hidden=false;
    app.inert=true;app.setAttribute('aria-busy','true');
    fadeTimer=setTimeout(()=>overlay.classList.add('is-leaving'),860);
    finishTimer=setTimeout(hide,1000);
  }
  window.instepSplash={show,hide};
})();
