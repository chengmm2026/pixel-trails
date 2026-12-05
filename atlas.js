'use strict';
(() => {
 const svg=$('province-map'),NS='http://www.w3.org/2000/svg',cache=new Map();
 let provinces=[],decoration=null,province=null,city=null,children=[],streetMode=false,request=0,pendingAdd=false;
 const code=f=>String(f.properties.adcode),name=f=>f.properties.name;
 const short=f=>name(f).replace(/维吾尔自治区|壮族自治区|回族自治区|特别行政区|自治区|省|市/g,'');
 let membershipCache = new WeakMap();
 const pathCache = new WeakMap();
 const inRegion = feature => {
   if (!membershipCache.has(feature)) {
     membershipCache.set(feature, records.filter(p => Geo.contains(feature, [p.lng, p.lat])));
   }
   return membershipCache.get(feature);
 };
 const stat=f=>{const items=inRegion(f);return {places:items.length,photos:items.reduce((n,p)=>n+p.photos.length,0)};};
 function element(tag,attrs={}){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
 function pathData(feature) {
   if (!pathCache.has(feature)) {
     const path = Geo.polygons(feature).map(poly => poly.map(ring =>
       ring.map((point, index) => (index ? 'L' : 'M') +
         Geo.project(point).map(n => n.toFixed(3)).join(',')).join('') + 'Z'
     ).join('')).join('');
     pathCache.set(feature, path);
   }
   return pathCache.get(feature);
 }
 function bounds(list){let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity;for(const f of list)for(const poly of Geo.polygons(f))for(const r of poly)for(const p of r){const [a,b]=Geo.project(p);x=Math.min(x,a);X=Math.max(X,a);y=Math.min(y,b);Y=Math.max(Y,b);}return [x,y,Math.max(1,X-x),Math.max(1,Y-y)];}
 function showTip(f){const s=stat(f);$('province-tip').textContent=`${name(f)} · ${s.places?'已点亮':'待探索'} · ${s.places} 个地点 · ${s.photos} 张照片`;$('province-tip').hidden=false;}
 function breadcrumbs(){const el=$('region-breadcrumb');el.replaceChildren();if(province){el.append(' / ');const b=document.createElement('button');b.textContent=name(province);b.onclick=()=>openProvince(province);el.append(b);}if(city){el.append(' / ');const b=document.createElement('button');b.textContent=name(city);b.onclick=()=>openCity(city);el.append(b);}}
 function renderStats(){const visited=provinces.filter(f=>stat(f).places>0);$('lit-count').textContent=visited.length;$('all-photos').textContent=records.reduce((n,p)=>n+p.photos.length,0);$('progress-text').textContent=`${visited.length} / ${provinces.length}`;$('visited-list').replaceChildren();for(const f of visited){const b=document.createElement('button');b.className='visited-entry';const t=document.createElement('strong');t.textContent=name(f);const s=document.createElement('small');s.textContent=`${stat(f).places} 个地点 · ${stat(f).photos} 张照片`;b.append(t,s);b.onclick=()=>openProvince(f);$('visited-list').append(b);}if(!visited.length){const p=document.createElement('p');p.className='muted';p.textContent='还没有点亮的地区，选一座城市开始记录吧。';$('visited-list').append(p);}}
 function details(){const f=city||province;$('region-details').hidden=!f;if(!f)return;const s=stat(f);$('region-summary').textContent=`${s.places} 个地点 · ${s.photos} 张照片`;$('region-note').textContent=streetMode?'在街道地图上选点，照片保存在当前浏览器。':'点击城市或区进入街道地图，记录具体景点。';let list=$('region-records');if(!list){list=document.createElement('div');list.id='region-records';$('region-details').append(list);}list.replaceChildren();for(const p of inRegion(f)){const b=document.createElement('button');b.textContent=p.name;b.onclick=()=>showAlbum(p.id);list.append(b);}}
 let visibleRegions = [];

 function setActiveRegion(feature) {
   for (const group of svg.querySelectorAll('.province')) {
     group.classList.toggle('is-active', feature && group.dataset.region === code(feature));
   }
   if (feature) showTip(feature);
   else $('province-tip').hidden = true;
 }

 function enterRegion(feature) {
   if (province) openCity(feature);
   else openProvince(feature);
 }

 function renderRegionList() {
   const query = $('region-search').value.trim();
   $('region-picker-title').textContent = province ? '选择城市或区' : '选择省份';
   const list = $('region-buttons');
   list.replaceChildren();
   for (const feature of visibleRegions) {
     if (query && !name(feature).includes(query)) continue;
     const button = document.createElement('button');
     const counts = stat(feature);
     button.textContent = name(feature);
     button.classList.toggle('is-lit', counts.places > 0);
     if (counts.places) {
       const count = document.createElement('small');
       count.textContent = counts.places + ' 个地点';
       button.append(count);
     }
     button.onpointerenter = button.onfocus = () => setActiveRegion(feature);
     button.onpointerleave = button.onblur = () => setActiveRegion(null);
     button.onclick = () => enterRegion(feature);
     list.append(button);
   }
   if (!list.childElementCount) {
     const empty = document.createElement('p');
     empty.className = 'empty';
     empty.textContent = '没有匹配的地区';
     list.append(empty);
   }
 }
 $('region-search').addEventListener('input', renderRegionList);

 function renderLabels() {
   svg.querySelector('.map-label-layer')?.remove();
   if (streetMode || !visibleRegions.length || !svg.clientWidth || !svg.clientHeight) return;
   const [x, y, width, height] = svg.getAttribute('viewBox').split(' ').map(Number);
   const scale = Math.min(svg.clientWidth / width, svg.clientHeight / height);
   const fontSize = 14 / scale;
   const layer = element('g', { class: 'map-label-layer', 'aria-hidden': 'true' });
   svg.append(layer);
   const labels = [];

   for (const feature of visibleRegions) {
     const center = feature.properties.centroid || feature.properties.center;
     if (!center) continue;
     const [anchorX, anchorY] = Geo.project(center);
     const text = element('text', { class: 'province-label', 'text-anchor': 'middle' });
     text.style.fontSize = fontSize + 'px';
     text.style.strokeWidth = 2 / scale + 'px';
     text.textContent = province ? name(feature) : short(feature);
     layer.append(text);
     const box = text.getBBox();
     const regionBounds = bounds([feature]);
     labels.push({
       text, feature, anchorX, anchorY,
       width: box.width + 4 / scale,
       height: Math.max(box.height, fontSize) + 2 / scale,
       priority: regionBounds[2] * regionBounds[3]
     });
     text.remove();
   }

   const layout = MapLabels.arrange(labels, { x, y, width, height }, 3 / scale);
   for (const label of layout.placed) {
     const centerX = label.x + label.width / 2;
     const centerY = label.y + label.height / 2;
     if (label.shifted) {
       layer.append(element('line', {
         x1: label.anchorX, y1: label.anchorY,
         x2: centerX, y2: centerY, class: 'label-leader'
       }));
     }
     label.text.setAttribute('x', centerX);
     label.text.setAttribute('y', centerY);
     layer.append(label.text);
   }
 }

 let resizeFrame = 0;
 new ResizeObserver(() => {
   cancelAnimationFrame(resizeFrame);
   resizeFrame = requestAnimationFrame(renderLabels);
 }).observe(svg);

 function draw() {
   svg.replaceChildren();
   $('province-tip').hidden = true;
   visibleRegions = province ? (children.length ? children : [province]) : provinces;
   if (!visibleRegions.length) return;
   const [x, y, width, height] = bounds(visibleRegions);
   const padding = Math.max(width, height) * .03;
   svg.setAttribute('viewBox', [x - padding, y - padding,
     width + padding * 2, height + padding * 2].join(' '));
   svg.setAttribute('aria-label', province ? name(province) + '下一级行政区地图' : '中国省份地图');

   for (const feature of visibleRegions) {
     const counts = stat(feature);
     const group = element('g', {
       class: 'province ' + (counts.places ? 'is-lit' : ''),
       'data-region': code(feature)
     });
     const path = element('path', {
       d: pathData(feature), 'fill-rule': 'evenodd', tabindex: 0, role: 'button',
       'aria-label': name(feature) + '，' + (counts.places ? '已点亮' : '未点亮') + '，' + counts.photos + '张照片'
     });
     path.onpointerenter = path.onfocus = () => setActiveRegion(feature);
     path.onpointerleave = path.onblur = () => setActiveRegion(null);
     path.onclick = () => enterRegion(feature);
     path.onkeydown = event => {
       if (event.key === 'Enter' || event.key === ' ') {
         event.preventDefault();
         enterRegion(feature);
       }
     };
     group.append(path);
     svg.append(group);
   }
   if (!province && decoration) {
     svg.append(element('path', { d: pathData(decoration), class: 'maritime-outline' }));
   }
   renderLabels();
   renderRegionList();
 }
 function mapVisibility(show){streetMode=show;$('region-picker').hidden=show;svg.toggleAttribute('hidden',show);$('street-panel').hidden=!show;$('province-tip').hidden=true;}
 function reset(){request++;pendingAdd=false;province=null;city=null;children=[];$('region-search').value='';stopSelect();mapVisibility(false);$('map-loading').hidden=true;$('atlas-title').textContent='我的中国足迹';$('atlas-subtitle').textContent='悬停看足迹，点击省份探索城市';breadcrumbs();details();draw();}
 async function openProvince(f){const token=++request;stopSelect();city=null;province=f;children=[];$('region-search').value='';$('region-buttons').replaceChildren();svg.replaceChildren();mapVisibility(false);$('atlas-title').textContent=name(f);$('atlas-subtitle').textContent='正在展开城市边界……';breadcrumbs();$('map-loading').textContent='正在加载下一级行政区';$('map-loading').hidden=false;
  try{let data=cache.get(code(f));if(!data){if(f.properties.childrenNum){const r=await fetch(`assets/regions/${code(f)}.json`);if(!r.ok)throw Error();data=Geo.normalize(await r.json()).features.filter(c=>c.properties.name);}else data=[];cache.set(code(f),data);}if(token!==request)return;children=data;$('map-loading').hidden=true;$('atlas-subtitle').textContent=data.length?`选择城市或区继续探索 · 共 ${data.length} 个区域`:'暂无下一级边界，点击区域可打开街道地图';draw();details();}catch{if(token!==request)return;$('map-loading').hidden=true;$('atlas-subtitle').textContent='下一级边界加载失败，点击省份导航重试';draw();details();notice('城市边界加载失败，请刷新或重试');}}
 function openCity(f){request++;city=f;mapVisibility(true);breadcrumbs();$('map-loading').hidden=true;$('atlas-title').textContent=name(f);$('atlas-subtitle').textContent='拖动、缩放寻找景点；点击“留下足迹”放置标记';details();if(!map){notice('街道地图未加载，请检查网络后刷新');return;}const center=f.properties.center||f.properties.centroid;requestAnimationFrame(()=>{window.activateStreet?.();if(center)map.setView([center[1],center[0]],12);if(pendingAdd){pendingAdd=false;startSelect('add');}});}
 function add(){if(streetMode){if(map)startSelect('add');return;}pendingAdd=true;notice(province?'请先点击要记录的城市或区，再在地图上选点。':'请先选择省份，再选择城市，定位到具体景点。');}
 window.refreshAtlas=()=>{membershipCache=new WeakMap();if(!provinces.length)return;renderStats();if(!streetMode)draw();details();};
 /* 把逐级下钻时已选好的省份/城市交给编辑表单，避免用户重复填写。 */
 window.atlasRegion=()=>({province:province?name(province):'',city:city?name(city):''});
 window.moveOnAtlas=id=>{const p=records.find(p=>p.id===id);if(!p||!map)return;pendingAdd=false;mapVisibility(true);$('atlas-title').textContent='调整地点位置';$('atlas-subtitle').textContent='点击地图选择新位置';requestAnimationFrame(()=>{window.activateStreet?.();map.setView([p.lat,p.lng],15);startSelect('move',id);});};
 $('home-add').onclick=add;$('add').onclick=add;$('region-add').onclick=add;$('national-home').onclick=reset;$('manage-data').onclick=()=>{$('records-dialog').showModal();};
 fetch('assets/china.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{const d=Geo.normalize(data);provinces=d.features.filter(f=>f.properties.name);decoration=d.features.find(f=>!f.properties.name);$('map-loading').hidden=true;renderStats();reset();}).catch(()=>{$('map-loading').textContent='省份地图加载失败，请通过 localhost 打开并刷新。';});
})();

