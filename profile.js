async function loadStoredProfile() {
  const settings=await TravelStore.all(db,'settings');
  let entry=settings.find(s=>s.id==='avatar');
  if(!entry) {
    let value={name:'小小旅行者',hair:0,color:0,skin:0,clothes:0,accessory:0};
    try { const legacy=typeof LocalAuth==='undefined'?JSON.parse(localStorage.getItem('pixel-trails-avatar')):null;if(legacy)value=TravelStore.avatar(legacy); }catch{}
    entry={id:'avatar',value};await TravelStore.put(db,'settings',entry);
  }
  document.dispatchEvent(new CustomEvent('profile-loaded',{detail:entry.value}));
}
document.addEventListener('profile-reload',()=>loadStoredProfile().catch(()=>notice('角色加载失败')));
'use strict';
(() => {
  const modal=document.createElement('dialog');modal.id='wardrobe';
  modal.innerHTML=`<div class="section-head"><h2>准备好出发了吗？</h2><button id="close-wardrobe">关闭</button></div><div class="wardrobe-body"><canvas id="avatar-preview" width="80" height="90"></canvas><form id="avatar-form"><label>旅行者昵称<input id="avatar-name" maxlength="16" value="小小旅行者"></label><label>发型<select id="avatar-hair"><option>短发</option><option>齐肩发</option><option>马尾</option><option>卷发</option></select></label><label>发色<select id="avatar-color"><option>栗棕</option><option>墨黑</option><option>麦金</option><option>莓紫</option></select></label><label>肤色<select id="avatar-skin"><option>浅杏</option><option>暖蜜</option><option>小麦</option><option>深棕</option></select></label><label>服装<select id="avatar-clothes"><option>蓝色背带裤</option><option>绿色休闲装</option><option>砖红旅行外套</option></select></label><label>配饰<select id="avatar-accessory"><option>无配饰</option><option>草帽</option><option>小背包</option></select></label><div class="album-actions"><button type="button" id="random-avatar">随机搭配</button><button class="primary">就这样出发</button></div></form></div>`;
  document.body.append(modal);
  let avatar={name:'小小旅行者',hair:0,color:0,skin:0,clothes:0,accessory:0};
  try{const a=typeof LocalAuth==='undefined'?JSON.parse(localStorage.getItem('pixel-trails-avatar')):null;if(a){for(const key of ['hair','color','skin','clothes','accessory'])if(Number.isInteger(a[key])&&a[key]>=0&&a[key]<(key==='clothes'||key==='accessory'?3:4))avatar[key]=a[key];if(typeof a.name==='string')avatar.name=a.name.slice(0,16);}}catch{}
  const hairColors=['#73482f','#303231','#d8a34c','#824c70'],skins=['#f4c99a','#dda771','#b77d50','#82563e'];

  function rect(g,color,x,y,w,h){g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h);}
  function drawAvatar(g,x,y,a,step=0,dir='down'){x=Math.round(x);y=Math.round(y);rect(g,'#34533766',x-7,y+1,15,3);const leg=step?1:0;rect(g,'#433e35',x-5,y-5+leg,4,7);rect(g,'#433e35',x+2,y-5-leg,4,7);rect(g,['#538ab5','#558349','#bd6245'][a.clothes],x-6,y-16,13,12);if(a.clothes===0){rect(g,'#e8cd8c',x-5,y-16,3,5);rect(g,'#e8cd8c',x+3,y-16,3,5);}rect(g,skins[a.skin],x-8,y-14+leg,3,8);rect(g,skins[a.skin],x+7,y-14-leg,3,8);rect(g,hairColors[a.color],x-6,y-29,13,14);rect(g,skins[a.skin],x-5,y-25,11,10);rect(g,hairColors[a.color],x-6,y-29,13,5);rect(g,hairColors[a.color],x-7,y-25,3,a.hair===1?13:6);if(a.hair===2)rect(g,hairColors[a.color],x+6,y-24,4,10);if(a.hair===3){rect(g,hairColors[a.color],x-8,y-27,4,7);rect(g,hairColors[a.color],x+5,y-28,4,8);}if(dir==='up')rect(g,hairColors[a.color],x-5,y-25,11,10);else{rect(g,'#342f2c',x+(dir==='left'?-4:dir==='right'?3:-3),y-22,2,2);if(dir==='down')rect(g,'#342f2c',x+3,y-22,2,2);}if(a.accessory===1){rect(g,'#b7843f',x-10,y-29,21,3);rect(g,'#edc66d',x-6,y-35,13,6);rect(g,'#8f6639',x-6,y-30,13,2);}if(a.accessory===2&&dir==='up'){rect(g,'#815336',x-5,y-15,11,10);rect(g,'#d6a15b',x-4,y-14,9,3);}}
  function preview(){const g=$('avatar-preview').getContext('2d');g.clearRect(0,0,80,90);g.save();g.scale(2,2);drawAvatar(g,20,37,avatar);g.restore();$('traveler-name').textContent=avatar.name;const home=$('home-avatar').getContext('2d');home.clearRect(0,0,80,90);home.save();home.scale(2,2);drawAvatar(home,20,37,avatar);home.restore();}
  function fillAvatar(){$('avatar-name').value=avatar.name;for(const k of ['hair','color','skin','clothes','accessory'])$('avatar-'+k).selectedIndex=avatar[k];preview();}
  /* 行程回放复用左上角同一形象：两帧行走 + 朝向，缓存 data URL 避免重复绘制。 */
  let frameCache = {};
  window.PixelAvatar = {
    width: 64, height: 70, anchorY: 59,
    frame(step = 0, dir = 'down') {
      const key = (step ? 1 : 0) + '-' + dir;
      if (!frameCache[key]) {
        const c = document.createElement('canvas');
        c.width = 40; c.height = 44;
        drawAvatar(c.getContext('2d'), 20, 36, avatar, step ? 1 : 0, dir);
        frameCache[key] = c.toDataURL();
      }
      return frameCache[key];
    }
  };
  let savedAvatar;
  $('wardrobe-button').onclick=()=>{savedAvatar={...avatar};fillAvatar();modal.showModal();};$('close-wardrobe').onclick=()=>modal.close();modal.addEventListener('close',()=>{if(savedAvatar){avatar=savedAvatar;savedAvatar=null;preview();}});
  $('avatar-form').oninput=()=>{avatar.name=$('avatar-name').value.trim()||'小小旅行者';for(const k of ['hair','color','skin','clothes','accessory'])avatar[k]=$('avatar-'+k).selectedIndex;preview();};
  $('random-avatar').onclick=()=>{for(const k of ['hair','color','skin','clothes','accessory'])avatar[k]=Math.floor(Math.random()*(k==='clothes'||k==='accessory'?3:4));fillAvatar();};
  $('avatar-form').onsubmit=async e=>{e.preventDefault();try{await TravelStore.put(db,'settings',{id:'avatar',value:TravelStore.avatar(avatar)});savedAvatar=null;frameCache={};modal.close();notice('旅行者形象已保存');}catch{notice('形象保存失败，请检查浏览器存储权限');}};

  document.addEventListener('profile-loaded',e=>{avatar=TravelStore.avatar(e.detail);savedAvatar=null;frameCache={};fillAvatar();});
  preview();
})();
