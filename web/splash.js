'use strict';
// 기존 답변 영역의 대기 그래픽. 별도 화면이나 모달을 만들지 않습니다.
let splashFaceId=0;
window.instepSplash={
  create(label){
    const wrapper=document.createElement('div');wrapper.className='inline-splash';
    const image=document.createElement('img');image.src='/assets/instep-splash.gif';image.alt='INSTEP 고양이 오비탈';image.width=600;image.height=641;
    // 원본 오비탈과 같은 좌표계에서 얼굴만 덮어, 화면 크기가 바뀌어도 함께 축소한다.
    const art=document.createElement('div');
    art.className='splash-art';
    const shade='splash-face-'+(++splashFaceId);
    art.innerHTML=`<svg aria-hidden="true" viewBox="0 0 640 684">
      <defs>
        <radialGradient id="${shade}" cx=".28" cy=".1" r=".87">
          <stop stop-color="#fff"/><stop offset=".36" stop-color="#f1f1f1"/>
          <stop offset=".78" stop-color="#d2d2d2"/><stop offset="1" stop-color="#bababa"/>
        </radialGradient>
        <radialGradient id="${shade}-fade">
          <stop offset=".87" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/>
        </radialGradient>
        <mask id="${shade}-mask"><ellipse cx="294" cy="238" rx="46" ry="31" fill="url(#${shade}-fade)"/></mask>
      </defs>
      <ellipse transform="rotate(18 294 238)" cx="294" cy="238" rx="46" ry="31" mask="url(#${shade}-mask)" fill="url(#${shade})"/>
      <path fill="#24252a" d="M248 253 C259 278 311 286 342 245 L335 243 L353 235 L351 255 L347 249 C317 294 262 282 248 253Z"/>
    </svg>`;
    art.prepend(image);
    wrapper.append(art);
    if(label){const caption=document.createElement('p');caption.textContent=label;wrapper.append(caption);}
    return wrapper;
  }
};
