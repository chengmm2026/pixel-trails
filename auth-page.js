(() => {
  const el=id=>document.getElementById(id);let registering=false,busy=false;
  function mode(value){
    if(busy)return;registering=value;
    el('login-tab').setAttribute('aria-selected',String(!value));el('register-tab').setAttribute('aria-selected',String(value));
    el('auth-title').textContent=value?'创建你的旅行者账号':'欢迎回到你的旅行地图';
    el('auth-description').textContent=value?'每个账号拥有独立的地图、照片、行程和角色。':'输入本地账号，继续整理沿途的回忆。';
    el('confirm-row').hidden=!value;el('account-confirm').disabled=!value;el('account-confirm').required=value;
    el('account-password').autocomplete=value?'new-password':'current-password';
    el('account-password').value='';el('account-confirm').value='';el('auth-error').textContent='';
    el('auth-submit').textContent=value?'注册，开始收藏回忆':'登录，打开旅行地图';
  }
  el('login-tab').onclick=()=>mode(false);el('register-tab').onclick=()=>mode(true);
  el('auth-form').onsubmit=async event=>{
    event.preventDefault();if(busy)return;
    el('auth-error').textContent='';
    if(registering&&el('account-password').value!==el('account-confirm').value){el('auth-error').textContent='两次输入的密码不一致';return;}
    busy=true;el('auth-submit').disabled=true;el('login-tab').disabled=true;el('register-tab').disabled=true;
    el('auth-submit').textContent=registering?'正在创建账号…':'正在登录…';
    try{
      const action=registering?LocalAuth.register:LocalAuth.login;
      await action(el('account-name').value,el('account-password').value);location.replace('./index.html');
    }catch(error){el('auth-error').textContent=error.name==='QuotaExceededError'?'浏览器存储空间不足，请先备份已有记录。':error.message||'账号操作失败，请重试';}
    finally{busy=false;el('auth-submit').disabled=false;el('login-tab').disabled=false;el('register-tab').disabled=false;el('auth-submit').textContent=registering?'注册，开始收藏回忆':'登录，打开旅行地图';}
  };
  LocalAuth.restore().then(user=>{if(user)location.replace('./index.html');}).catch(()=>{el('auth-error').textContent='无法读取账号，请确认浏览器允许保存网站数据。';});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
})();
