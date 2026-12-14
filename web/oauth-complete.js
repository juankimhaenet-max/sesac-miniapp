'use strict';
const switched=document.body.dataset.status==='success';
document.getElementById('switch-message').textContent=switched?'계정 전환을 완료했어요. 원래 앱으로 돌아갑니다.':'계정 전환을 마치지 않았어요. 기존 계정은 그대로 유지됩니다.';
if(window.opener){
  window.opener.postMessage({type:'instep-account-switch',status:switched?'success':'cancelled'},document.body.dataset.origin);
  window.close();
}
