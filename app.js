'use strict';
const $ = id => document.getElementById(id);
const symbols = {flag:'⚑',tree:'♠',house:'⌂',camera:'▣'};
let db, map, layer, records = [], activeId = null, editingId = null, pendingPoint = null, pendingPhotos = [], mode = null, movingId = null, largeIndex = 0;
let previewUrls = [], albumUrls = [], galleryUrls = [], galleryIndex = 0, galleryPalette = null, pendingMarker;
function notice(message) { $('toast').textContent=message; $('toast').hidden=false; clearTimeout(notice.timer); notice.timer=setTimeout(()=>$('toast').hidden=true,4500); }
function openDB(){return TravelStore.open();}
document.addEventListener('storage-blocked',()=>notice('请关闭其他打开此网站的标签页，完成数据升级。'));
function transact(method,value){return new Promise((resolve,reject)=>{const tx=db.transaction('places',method==='getAll'?'readonly':'readwrite'); const req=tx.objectStore('places')[method](value);tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function icon(kind){return L.divIcon({className:'pixel-marker',html:`<div class="pin">${PixelIcons.markup(kind)}</div>`,iconSize:[38,48],iconAnchor:[19,48]});}
async function refresh(){records=await transact('getAll');await Trips.refresh();render();if(window.refreshAtlas)window.refreshAtlas();if(window.refreshTimeline)window.refreshTimeline();}
function render() {
  if (layer) layer.clearLayers();
  $('places').replaceChildren();
  $('places-count').textContent = records.length;
  $('photos-count').textContent = records.reduce((n, p) => n + p.photos.length, 0);
  for (const place of records) {
    if (layer) {
      const tooltip = document.createElement('span');
      tooltip.textContent = place.name;
      L.marker([place.lat, place.lng], { icon: icon(place.icon), title: place.name })
        .addTo(layer).bindTooltip(tooltip).on('click', () => showAlbum(place.id));
    }
    const button = document.createElement('button');
    button.className = 'place-item';
    const copy = document.createElement('span');
    copy.className = 'place-copy';
    const title = document.createElement('strong');
    title.textContent = place.name;
    const meta = document.createElement('small');
    meta.textContent = (place.date || '未填写日期') + ' · ' + place.photos.length + ' 张照片';
    copy.append(title, meta);
    button.append(PixelIcons.create(place.icon), copy);
    button.onclick = () => showAlbum(place.id);
    $('places').append(button);
  }
  if (!records.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '还没有旅行记录。选择城市，留下第一枚足迹。';
    $('places').append(empty);
  }
}

function updateIconPreview() {
  const kind = $('place-icon').value;
  $('icon-choice-preview').replaceChildren(PixelIcons.create(kind));
  $('icon-choice-preview').append('地图上使用：' + PixelIcons.names[kind]);
}
$('place-icon').addEventListener('change', updateIconPreview);

/* 省份下拉固定 34 项；城市下拉随省份级联。 */
function fillProvinces() {
  const select = $('place-province');
  select.replaceChildren(new Option('未填写', ''));
  Regions.PROVINCES.forEach(name => select.append(new Option(name, name)));
}
function fillCities(province, selected = '') {
  const select = $('place-city');
  const cities = Regions.citiesOf(province);
  select.replaceChildren(new Option(cities.length ? '未填写' : '请先选省份', ''));
  cities.forEach(name => select.append(new Option(name, name)));
  if (cities.includes(selected)) select.value = selected;
}
$('place-province').addEventListener('change', () => fillCities($('place-province').value));
fillProvinces();

function updateEditorViewport() {
  const viewport = window.visualViewport;
  const height = viewport ? viewport.height : window.innerHeight;
  $('editor').style.setProperty('--editor-viewport', height + 'px');
}
window.visualViewport?.addEventListener('resize', updateEditorViewport);
window.addEventListener('resize', updateEditorViewport);
updateEditorViewport();

function startSelect(type,id=null){mode=type;movingId=id;document.body.classList.add('selecting');$('cancel-add').hidden=false;$('map-tip').textContent=type==='move'?'点击地图，选择这个地点的新位置':'先缩放到景点，再点击地图放置足迹';}
function stopSelect(){mode=null;movingId=null;document.body.classList.remove('selecting');$('cancel-add').hidden=true;$('map-tip').textContent='拖动探索地图 · 点击足迹打开相册';if(pendingMarker){pendingMarker.remove();pendingMarker=null;}}
function revoke(urls){urls.forEach(u=>URL.revokeObjectURL(u));urls.length=0;}
function photoPreview(){revoke(previewUrls);$('photo-preview').replaceChildren();pendingPhotos.forEach((photo,i)=>{const fig=document.createElement('figure');const img=document.createElement('img');img.src=URL.createObjectURL(photo.blob);previewUrls.push(img.src);img.alt=photo.name;const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','移除照片 '+photo.name);remove.onclick=()=>{pendingPhotos.splice(i,1);photoPreview();};fig.append(img,remove);$('photo-preview').append(fig);});}
/* 新建足迹时，把地图上已点好的省份/城市带进表单；编辑已有记录仍用记录本身的值。
 * 直辖市/特别行政区的地图下级是“区”，下拉框只有一个同名市选项，取该唯一选项。 */
function atlasRegionForForm(){
  const region=window.atlasRegion?.()||{};
  const province=Regions.PROVINCES.includes(region.province)?region.province:'';
  if(!province)return {province:'',city:''};
  const cities=Regions.citiesOf(province);
  let city='';
  if(cities.includes(region.city))city=region.city;
  else if(cities.length===1)city=cities[0];
  else city=cities.find(c=>Regions.short(c)===Regions.short(region.city))||'';
  return {province,city};
}
function editForm(p=null){editingId=p?.id||null;pendingPhotos=p?[...p.photos]:[];$('place-form').reset();$('place-name').value=p?.name||'';$('place-date').value=p?.date||'';$('place-icon').value=p?.icon||'flag';$('place-story').value=p?.story||'';$('place-tags').value=Memories.tags(p?.tags).join('，');const region=p?{province:p.province||'',city:p.city||''}:atlasRegionForForm();$('place-province').value=region.province;fillCities(region.province,region.city);$('editor-title').textContent=p?'编辑这段回忆':'留下一枚足迹';$('coordinates').textContent=`位置 ${pendingPoint.lat.toFixed(5)}, ${pendingPoint.lng.toFixed(5)}`;$('form-error').textContent='';photoPreview();updateIconPreview();updateEditorViewport();Trips.options($('place-trip'),p?.tripId||'');$('editor').showModal();$('editor').querySelector('.editor-body').scrollTop=0;}
async function compress(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('请选择 JPG、PNG 或 WebP 图片。');if(file.size>25*1024*1024)throw Error('单张原图不能超过 25 MB。');const bitmap=await createImageBitmap(file);try{const ratio=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*ratio));c.height=Math.max(1,Math.round(bitmap.height*ratio));c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.82));if(!blob)throw Error('图片处理失败');return {name:file.name,blob};}finally{bitmap.close();}}
$('photo-input').onchange=async e=>{const files=[...e.target.files];$('save').disabled=true;e.target.disabled=true;try{if(files.length+pendingPhotos.length>9)throw Error('每个地点最多保存 9 张照片。');const added=[];for(const file of files)added.push(await compress(file));pendingPhotos.push(...added);photoPreview();$('form-error').textContent='';}catch(err){$('form-error').textContent=err.message;}finally{e.target.value='';e.target.disabled=false;$('save').disabled=false;}};
$('place-form').onsubmit=async e=>{e.preventDefault();const name=$('place-name').value.trim();if(!name){$('form-error').textContent='请填写地点名称。';return;}$('save').disabled=true;try{await transact('put',{id:editingId||crypto.randomUUID(),name,date:$('place-date').value,icon:$('place-icon').value,story:$('place-story').value.trim(),lat:pendingPoint.lat,lng:pendingPoint.lng,tags:Memories.tags($('place-tags').value),photos:pendingPhotos,crs:'WGS84',tripId:$('place-trip').value||null,...TravelStore.region($('place-province').value,$('place-city').value)});$('editor').close();stopSelect();await refresh();notice('足迹已保存到当前浏览器');}catch(err){$('form-error').textContent='保存失败，可能是浏览器存储空间不足。请导出备份后重试。';}finally{$('save').disabled=false;}};
/* ---- 旅行相册：左侧地点介绍 + 右侧瀑布流封面 / 单张详情页 ---- */
const coverNo=i=>'*'+String(i+1).padStart(2,'0');
/* 从照片采样主色：小画布取像素，按亮度分桶取最常见的 5 色，用于详情页背景与色板。 */
function paletteFromBlob(blob){
  return new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>{
      try{
        const size=40,c=document.createElement('canvas');c.width=size;c.height=size;
        const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,size,size);
        const data=ctx.getImageData(0,0,size,size).data,buckets=new Map();
        for(let i=0;i<data.length;i+=4){
          if(data[i+3]<125)continue;
          const r=data[i],g=data[i+1],b=data[i+2];
          const key=(r>>5)+','+(g>>5)+','+(b>>5);
          const e=buckets.get(key)||{n:0,r:0,g:0,b:0};e.n++;e.r+=r;e.g+=g;e.b+=b;buckets.set(key,e);
        }
        const groups=[...buckets.values()].sort((a,b)=>b.n-a.n).slice(0,5)
          .map(e=>[Math.round(e.r/e.n),Math.round(e.g/e.n),Math.round(e.b/e.n)]);
        const colors=groups.length?groups:[[230,220,195]];
        const main=colors[0];
        const lum=(.299*main[0]+.587*main[1]+.114*main[2])/255;
        resolve({colors,main,lum});
      }catch{resolve(null);}
    };
    img.onerror=()=>resolve(null);
    img.src=URL.createObjectURL(blob);
  });
}
function rgb(c){return `rgb(${c[0]},${c[1]},${c[2]})`;}
/* 详情页背景跟随照片主色；保证文字对比：亮色底用深木字，暗色底用浅米字。 */
function paintDetailTheme(pal){
  const detail=$('gallery-detail'),info=detail.querySelector('.detail-info');
  if(!pal){detail.style.backgroundColor='#efe9d2';detail.style.color='#5a3618';info.style.background='#fff8e4e6';info.style.color='#5a3618';return;}
  const dark=pal.lum<.5;
  detail.style.backgroundColor=rgb(pal.main);
  detail.style.color=dark?'#fff6df':'#5a3618';
  info.style.background=dark?'#2f2a1ccc':'#fff8e4e6';
  info.style.color=dark?'#fff6df':'#5a3618';
  info.querySelectorAll('.detail-no,.detail-meta,.detail-title').forEach(el=>el.style.color=dark?'#fff6df':'#5a3618');
  $('detail-palette').replaceChildren(...pal.colors.map(c=>{const s=document.createElement('span');s.style.background=rgb(c);s.title=rgb(c);return s;}));
}
function showAlbum(id){
  if(mode)return;activeId=id;const p=records.find(p=>p.id===id);if(!p)return;
  revoke(albumUrls);revoke(galleryUrls);
  $('album-title').textContent=p.name;
  $('album-date').textContent=(p.date||'日期未记录')+' · '+Trips.title(p.tripId);
  $('album-story').textContent=p.story||'还没有写下这段旅行的故事。';
  $('album-region').textContent=p.province?Regions.label(p):(Trips.title(p.tripId)||'一段旅行');
  const tags=$('album-tags');tags.replaceChildren();Memories.tags(p.tags).forEach(t=>{const s=document.createElement('span');s.textContent='#'+t;tags.append(s);});
  const avatar=$('album-avatar');if(window.PixelAvatar?.frame)avatar.src=PixelAvatar.frame(0,'down');
  const year=(p.date||'').slice(0,4)||'我的';
  $('cover-year').textContent=(p.date?year:'我的旅行')+' / '+p.photos.length+' 张照片';
  $('cover-count').textContent='封面 · '+p.photos.length+' 帧';
  p.photos.forEach(photo=>galleryUrls.push(URL.createObjectURL(photo.blob)));
  const grid=$('album-photos');grid.replaceChildren();grid.classList.toggle('cover-empty',!p.photos.length);
  if(!p.photos.length){const em=document.createElement('p');em.className='empty';em.textContent='这里还没有照片。编辑足迹，加入你的真实旅行照片。';grid.append(em);}
  else p.photos.forEach((photo,i)=>{
    const btn=document.createElement('button');btn.className='cover-item';btn.type='button';
    const img=document.createElement('img');img.src=galleryUrls[i];img.alt=photo.name;img.loading='lazy';
    const cap=document.createElement('span');cap.className='cover-cap';
    const no=document.createElement('span');no.className='cover-no';no.textContent=coverNo(i);
    const name=document.createElement('span');name.className='cover-name';name.textContent=photo.name.replace(/\.[^.]+$/,'');
    cap.append(no,name);btn.append(img,cap);btn.onclick=()=>openGalleryDetail(p,i);
    grid.append(btn);
  });
  closeGalleryDetail();
  if(!$('album').open)$('album').showModal();
}
function openGalleryDetail(p,i){
  galleryIndex=(i+galleryUrls.length)%galleryUrls.length;
  $('gallery-cover').hidden=true;$('gallery-detail').hidden=false;$('gallery-back').hidden=false;
  $('gallery-count').textContent=`${galleryIndex+1} / ${galleryUrls.length}`;
  $('detail-no').textContent=coverNo(galleryIndex);
  $('detail-title').textContent=(p.photos[galleryIndex]?.name||p.name).replace(/\.[^.]+$/,'');
  $('detail-region').textContent=p.province?Regions.label(p):'一段旅行';
  $('detail-date').textContent=p.date||'日期未记录';
  const img=$('detail-photo');img.classList.add('fading');img.src=galleryUrls[galleryIndex];
  img.onload=()=>img.classList.remove('fading');
  paintDetailTheme(null);
  const photo=p.photos[galleryIndex];
  if(photo)paletteFromBlob(photo.blob).then(pal=>{if($('gallery-detail').hidden)return;galleryPalette=pal;paintDetailTheme(pal);});
}
function closeGalleryDetail(){
  $('gallery-detail').hidden=true;$('gallery-cover').hidden=false;$('gallery-back').hidden=true;
  $('gallery-count').textContent='';galleryPalette=null;
}
function turnGalleryPage(step){
  const p=records.find(r=>r.id===activeId);if(!p||!galleryUrls.length)return;
  openGalleryDetail(p,galleryIndex+step);
}
function showLarge(){if(!albumUrls.length)return;largeIndex=(largeIndex+albumUrls.length)%albumUrls.length;$('large-photo').src=albumUrls[largeIndex];$('photo-number').textContent=`${largeIndex+1} / ${albumUrls.length}`;}
window.openPhotosLightbox=(photos,index=0)=>{revoke(albumUrls);for(const photo of photos)albumUrls.push(URL.createObjectURL(photo.blob));largeIndex=index;showLarge();$('lightbox').showModal();};
$('previous').onclick=()=>{largeIndex--;showLarge();};$('next').onclick=()=>{largeIndex++;showLarge();};$('lightbox').onkeydown=e=>{if(e.key==='ArrowLeft')$('previous').click();if(e.key==='ArrowRight')$('next').click();};
$('gallery-back').onclick=closeGalleryDetail;
$('detail-prev').onclick=()=>turnGalleryPage(-1);
$('detail-next').onclick=()=>turnGalleryPage(1);
$('album').onkeydown=e=>{
  if($('gallery-detail').hidden)return;
  if(e.key==='ArrowLeft'){e.preventDefault();turnGalleryPage(-1);}
  if(e.key==='ArrowRight'){e.preventDefault();turnGalleryPage(1);}
  if(e.key==='Escape'){e.preventDefault();closeGalleryDetail();}
};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>$(b.dataset.close).close());
$('editor').addEventListener('close',()=>{revoke(previewUrls);stopSelect();});
$('album').addEventListener('close',()=>{revoke(galleryUrls);closeGalleryDetail();});
$('edit').onclick=()=>{const p=records.find(p=>p.id===activeId);pendingPoint={lat:p.lat,lng:p.lng};$('album').close();editForm(p);};
$('move').onclick=()=>{$('album').close();$('records-dialog').close();if(window.moveOnAtlas)window.moveOnAtlas(activeId);};
$('delete').onclick=async()=>{if(!confirm('删除这个地点和其中的照片？此操作不能撤销。'))return;try{await transact('delete',activeId);$('album').close();await refresh();notice('足迹已删除');}catch{notice('删除失败，请重试');}};
$('add').onclick=()=>startSelect('add');$('cancel-add').onclick=stopSelect;
function blobData(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob);});}
// 按新坐标识别省市；读取失败时留空，避免沿用旧位置的行政归属。
async function regionAt(point){
  let province='',city='';
  try{
    const response=await fetch('assets/china.json');if(!response.ok)throw Error();
    const features=Geo.normalize(await response.json()).features;
    province=Regions.inferProvince(point.lng,point.lat,features);
    const feature=features.find(f=>f.properties.name===province);
    if(province&&Regions.citiesOf(province).length===1)city=Regions.citiesOf(province)[0];
    else if(feature){
      const response=await fetch('assets/regions/'+feature.properties.adcode+'.json');
      if(response.ok){
        const child=Geo.normalize(await response.json()).features.find(f=>Geo.contains(f,[point.lng,point.lat]));
        const name=child?.properties.name||'';
        if(Regions.citiesOf(province).includes(name))city=name;
      }
    }
  }catch{}
  return {province,city};
}
/* 省份为空的足迹按坐标推断并写回；导入 v1/v2 备份或旧数据升级后调用。 */
async function backfillProvinces(){
  const pending=records.filter(p=>!p.province&&Number.isFinite(p.lat)&&Number.isFinite(p.lng));
  if(!pending.length)return;
  let features;
  try{const response=await fetch('assets/china.json');if(!response.ok)return;features=Geo.normalize(await response.json()).features;}catch{return;}
  const changed=pending.map(p=>({...p,province:Regions.inferProvince(p.lng,p.lat,features)})).filter(p=>p.province);
  if(!changed.length)return;
  const inferred=new Map(changed.map(p=>[p.id,p]));
  await TravelStore.run(db,['places'],'readwrite',tx=>TravelStore.updatePlaces(tx,p=>{const value=inferred.get(p.id);return value&&!p.province&&p.lat===value.lat&&p.lng===value.lng?{...p,province:value.province}:null;}));
  records=await transact('getAll');render();if(window.refreshAtlas)window.refreshAtlas();if(window.refreshTimeline)window.refreshTimeline();
}
async function init(){try{db=await openDB();await loadStoredProfile();records=await transact('getAll');if(window.refreshAtlas)window.refreshAtlas();if(!window.L){$('map-tip').textContent='街道地图暂不可用，省份地图与本地记录仍可浏览。';notice('街道地图暂不可用，省份地图与本地记录仍可浏览。');await refresh();await backfillProvinces();return;}map=L.map('map',{zoomControl:false}).setView([39.136,117.205],13);L.control.zoom({position:'topright'}).addTo(map);const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'});window.activateStreet=()=>{map.invalidateSize();if(!map.hasLayer(tiles))tiles.addTo(map);};let warned=false;tiles.on('tileerror',()=>{if(!warned){warned=true;notice('部分地图未能加载，请检查网络。已有足迹仍保存在本地。');}});layer=L.layerGroup().addTo(map);map.on('click',async e=>{if(!mode)return;pendingPoint=e.latlng;if(mode==='move'){try{const id=movingId;
const region=await regionAt(e.latlng);
await TravelStore.run(db,['places'],'readwrite',tx=>TravelStore.updatePlaces(tx,p=>p.id===id?{...p,lat:e.latlng.lat,lng:e.latlng.lng,crs:'WGS84',...region}:null));
stopSelect();await refresh();notice('地点位置已更新，省市已重新识别；请在编辑中核对归属。');}catch{notice('移动失败，请重试');}}else{if(pendingMarker)pendingMarker.remove();pendingMarker=L.marker(e.latlng,{icon:icon('flag')}).addTo(map);editForm();}});records=await transact('getAll');await refresh();await backfillProvinces();}catch(err){$('map-tip').textContent=err.message;$('add').disabled=true;notice(err.message);}}
window.refreshTravelData=refresh;
window.backfillProvinces=backfillProvinces;

