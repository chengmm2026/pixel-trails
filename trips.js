const Trips = (() => {
  let items = [], editing = null, originalMembers = new Set();
  const title = id => items.find(t=>t.id===id)?.name || '未归入行程';
  function options(select, selected = select.value, all = false) {
    select.replaceChildren(new Option(all?'全部行程':'暂不归入行程',all?'all':''));
    if(all) select.append(new Option('未归入行程','none'));
    items.forEach(t=>select.append(new Option(t.name,t.id)));
    if([...select.options].some(o=>o.value===selected)) select.value=selected;
  }
  async function refresh() {
    items = await TravelStore.all(db,'trips');
    options($('place-trip')); options($('filter-trip'),$('filter-trip').value,true);
    render();
  }
  function render() {
    const list=$('trip-list'); list.replaceChildren();
    for(const trip of items) {
      const places=records.filter(p=>p.tripId===trip.id);
      const card=document.createElement('button'); card.className='trip-card';
      const h=document.createElement('strong'); h.textContent=trip.name;
      const cityCount=new Set(places.filter(p=>p.province||p.city).map(p=>(p.province||'')+'/'+(p.city||''))).size;
      const meta=document.createElement('span'); meta.textContent=`${trip.start||'日期未记录'}${trip.end?' 至 '+trip.end:''} · ${cityCount||'—'} 个城市 · ${places.length} 处足迹 · ${places.reduce((n,p)=>n+p.photos.length,0)} 张照片`;
      const story=document.createElement('p');story.textContent=trip.story||'点击整理这段旅程';
      card.append(h,meta,story);card.onclick=()=>Journey.open(trip);list.append(card);
    }
    if(!items.length) list.textContent='创建一段行程，把不同地点的照片和故事收在一起。';
  }
  /* 按 省 → 市 → 地点 分层渲染勾选列表。 */
  function renderMembers(trip) {
    const root=$('trip-members');root.replaceChildren();
    const groups=Regions.group(records);
    if(!groups.length){root.textContent='还没有足迹。先在地图上记录地点，再来整理行程。';return;}
    for(const group of groups){
      const details=document.createElement('details');details.className='trip-region';details.open=true;
      const summary=document.createElement('summary');
      const count=group.cities.reduce((n,c)=>n+c.places.length,0);
      summary.textContent=Regions.label({province:group.province,city:''})+' · '+count+' 处足迹';
      details.append(summary);
      for(const cityGroup of group.cities){
        const cityBox=document.createElement('div');cityBox.className='trip-city';
        const cityLabel=document.createElement('div');cityLabel.className='trip-city-name';
        cityLabel.textContent=Regions.label({province:group.province,city:cityGroup.city})+'（'+cityGroup.places.length+'）';
        cityBox.append(cityLabel);
        for(const place of cityGroup.places){
          const label=document.createElement('label');label.className='trip-place';
          const check=document.createElement('input');check.type='checkbox';check.value=place.id;check.checked=!!trip&&place.tripId===trip.id;
          label.append(check,document.createTextNode(place.name+' · '+(place.date||'无日期')+(place.tripId&&place.tripId!==trip?.id?'（当前：'+title(place.tripId)+'）':'')));
          cityBox.append(label);
        }
        details.append(cityBox);
      }
      root.append(details);
    }
  }
  function edit(trip=null) {
    editing=trip?.id||null; $('trip-form').reset();
    $('trip-name').value=trip?.name||''; $('trip-start').value=trip?.start||''; $('trip-end').value=trip?.end||''; $('trip-story').value=trip?.story||'';
    $('trip-error').textContent=''; $('trip-delete').hidden=!trip;
    originalMembers=new Set(trip?records.filter(p=>p.tripId===editing).map(p=>p.id):[]);
    renderMembers(trip);
    updateSelectedCount();
    $('trip-editor').showModal();
  }
  function updateSelectedCount(){
    const n=$('trip-members').querySelectorAll('input:checked').length;
    $('trip-save').textContent=n?`保存行程（已选 ${n} 处）`:'保存行程';
  }
  $('trip-members').addEventListener('change',updateSelectedCount);
  $('open-trips').onclick=()=>{$('trips-dialog').showModal();render();};
  $('new-trip').onclick=()=>edit();
  $('trip-form').onsubmit=async event=>{
    event.preventDefault();$('trip-save').disabled=true;
    try {
      const trip=TravelStore.trip({id:editing||crypto.randomUUID(),name:$('trip-name').value,start:$('trip-start').value,end:$('trip-end').value,story:$('trip-story').value});
      const selected=new Set([...$('trip-members').querySelectorAll('input:checked')].map(e=>e.value));
      await TravelStore.run(db,['trips','places'],'readwrite',tx=>{
        tx.objectStore('trips').put(trip);
        TravelStore.updatePlaces(tx,p=>{
          if(selected.has(p.id)&&!originalMembers.has(p.id))return {...p,tripId:trip.id};
          if(!selected.has(p.id)&&originalMembers.has(p.id)&&p.tripId===trip.id)return {...p,tripId:null};
          return null;
        });
      });
      $('trip-editor').close();await window.refreshTravelData();notice('行程已保存');
    } catch(error){$('trip-error').textContent=error.message;}finally{$('trip-save').disabled=false;}
  };
  $('trip-delete').onclick=async()=>{
    if(!confirm('删除这个行程？其中的地点、照片和手记会保留，归为未分组。'))return;
    try {
      await TravelStore.run(db,['trips','places'],'readwrite',tx=>{
        tx.objectStore('trips').delete(editing);
        TravelStore.updatePlaces(tx,p=>p.tripId===editing?{...p,tripId:null}:null);
      });
      $('trip-editor').close();await window.refreshTravelData();notice('行程已删除，地点和照片已保留');
    }catch(error){$('trip-error').textContent=error.message;}
  };
  return {refresh,options,title,edit,get:id=>items.find(t=>t.id===id)||{}};
})();
