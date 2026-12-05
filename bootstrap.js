 'use strict';
(async()=>{
  try{
    const demo=Demo.active;
    if(demo)await Demo.prepare();
    const user=demo?{name:'示例体验'}:await LocalAuth.restore();
    if(!user){location.replace('./login.html');return;}
    $('current-account').textContent=demo?'示例体验 · 独立数据':user.name+' · 本地账号';
    $('demo-start').hidden=demo;
    if(demo)$('logout').textContent='退出示例';
    $('logout').onclick=async()=>{
      $('logout').disabled=true;
      try{if(!demo)await LocalAuth.logout();if(db)db.close();location.replace('./login.html');}
      catch{notice('退出失败，请重试');$('logout').disabled=false;}
    };
    await init();
    document.documentElement.removeAttribute('data-auth-pending');
    const legacy=$('legacy-import');
    if(demo){
      $('demo-guide').hidden=false;
      $('demo-replay').onclick=()=>Journey.open(Trips.get(Demo.tripId));
      $('demo-cross-replay').onclick=()=>Journey.open(Trips.get(Demo.crossTripId));
      $('demo-wall').onclick=()=>$('open-timeline').click();
      $('demo-reset').onclick=async()=>{
        if(!confirm('重置示例的照片、足迹、行程和角色？个人账号记录不会受影响。'))return;
        $('demo-reset').disabled=true;
        try{await Demo.seed(db,true);location.reload();}catch(error){notice(error.message);$('demo-reset').disabled=false;}
      };
    }
    if(!demo&&db)try{legacy.hidden=!await LocalAuth.legacyAvailable(db);}catch{notice('旧版记录检查暂不可用，当前账号仍可使用。');}
    legacy.onclick=async()=>{
      if(!confirm('将升级前的旅行记录与角色导入当前账号？原始数据库会保留，这些记录只能由一个账号认领。建议在空账号中导入。'))return;
      legacy.disabled=true;
      try{
        await LocalAuth.migrateLegacy(db);await loadStoredProfile();await refresh();await backfillProvinces();
        legacy.hidden=true;notice('旧版旅行记录已导入当前账号，原记录仍保留');
      }catch(error){notice(error.message);}finally{legacy.disabled=false;}
    };
  }catch(error){
    document.documentElement.removeAttribute('data-auth-pending');
    document.body.replaceChildren();
    const box=document.createElement('main');box.className='auth-recovery';
    const text=document.createElement('p');text.textContent=Demo.active?'示例暂未加载成功，请检查网络与浏览器存储设置后重试。':'无法加载本地账号，请确认浏览器允许保存网站数据，然后重试。';
    const link=document.createElement('a');link.href='./login.html';link.textContent='返回登录页';
    box.append(text,link);document.body.append(box);
  }
})();
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
