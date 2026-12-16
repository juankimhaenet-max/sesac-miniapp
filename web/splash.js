'use strict';
// 기존 답변 영역의 대기 그래픽. 별도 화면이나 모달을 만들지 않습니다.
window.instepSplash={
  create(label){
    const wrapper=document.createElement('div');wrapper.className='inline-splash';
    const image=document.createElement('img');image.src='/assets/instep-splash.gif';image.alt='INSTEP 고양이 오비탈';image.width=600;image.height=641;
    wrapper.append(image);
    if(label){const caption=document.createElement('p');caption.textContent=label;wrapper.append(caption);}
    return wrapper;
  }
};
