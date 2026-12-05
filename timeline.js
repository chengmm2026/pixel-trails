(() => {
  let urls=[],opened=false;
  function options(id,entries){const el=$(id),old=el.value;el.replaceChildren(new Option('全部','all'));entries.forEach(([key,label])=>el.append(new Option(label,key)));if([...el.options].some(o=>o.value===old))el.value=old;}
  function filters(){
    const provinces=[...new Set(records.map(p=>p.province).filter(Boolean))].sort((a,b)=>Regions.PROVINCES.indexOf(a)-Regions.PROVINCES.indexOf(b));
    options('filter-province',provinces.map(p=>[p,Regions.short(p)]));
    const chosen=$('filter-province').value;
    const cities=[...new Set(records.filter(p=>chosen==='all'||p.province===chosen).map(p=>p.city).filter(Boolean))].sort();
    options('filter-city',cities.map(c=>[c,c]));
    const scoped=records.filter(p=>(chosen==='all'||p.province===chosen)&&($('filter-city').value==='all'||p.city===$('filter-city').value));
    options('filter-place',scoped.map(p=>[p.id,p.name]));
    options('filter-year',[...new Set(records.map(p=>p.date?.slice(0,4)).filter(Boolean))].sort().reverse().map(y=>[y,y+' 年']));
    options('filter-tag',[...new Set(records.flatMap(p=>Memories.tags(p.tags)))].sort().map(t=>[t,t]));
  }
  function render(){
    revoke(urls);const root=$('timeline-content');root.replaceChildren();
    const chosen=records.filter(p=>{
      const trip=$('filter-trip').value,place=$('filter-place').value,year=$('filter-year').value;
      const province=$('filter-province').value,city=$('filter-city').value;
      return (trip==='all'||(trip==='none'?!p.tripId:p.tripId===trip))&&(province==='all'||p.province===province)&&(city==='all'||p.city===city)&&(place==='all'||p.id===place)&&(year==='all'||p.date?.startsWith(year))&&Memories.matches(p,{query:$('memory-search').value,month:$('filter-month').value,tag:$('filter-tag').value==='all'?'':$('filter-tag').value},Trips.get(p.tripId));
    }).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    /* 全部照片平铺成拍立得墙，不再按地点/行程分组。 */
    const shots=[];
    chosen.forEach(p=>p.photos.forEach((photo,pi)=>shots.push({photo,p,pi})));
    $('timeline-count').textContent=`${shots.length} 张照片 · ${chosen.length} 段回忆`;
    $('timeline-empty').hidden=!!chosen.length;
    $('timeline-empty').textContent=records.length?'没有符合条件的回忆，试试清空筛选。':'还没有回忆。回到地图，记录照片或手记吧。';
    const flat=shots.map(s=>s.photo);
    const board=document.createElement('div');board.className='felt-board';
    shots.forEach((s,i)=>{
      const card=document.createElement('article');card.className='polaroid';
      card.style.setProperty('--tilt',(((i%7)-3)*0.9).toFixed(1)+'deg');
      const pin=document.createElement('span');pin.className='pin';
      const photo=document.createElement('button');photo.className='polaroid-photo';photo.title='放大查看';
      const img=document.createElement('img');img.src=URL.createObjectURL(s.photo.blob);urls.push(img.src);img.alt=s.photo.name;img.loading='lazy';
      photo.append(img);photo.onclick=()=>window.openPhotosLightbox(flat,i);
      const cap=document.createElement('div');cap.className='polaroid-cap';
      const place=document.createElement('button');place.className='polaroid-place';place.textContent=s.p.name;place.title='打开这段回忆';place.onclick=()=>showAlbum(s.p.id);
      const date=document.createElement('span');date.className='polaroid-date';date.textContent=(s.p.date||'日期未记录').replaceAll('-',' · ');
      cap.append(place,date);
      // 每处地点只显示一次手记，避免多张照片重复同一个故事。
      if(s.pi===0&&s.p.story) {
        const story=document.createElement('p');story.className='polaroid-story';
        story.textContent=s.p.story.length>100?s.p.story.slice(0,100)+'…':s.p.story;
        cap.append(story);
      }
      card.append(pin,photo,cap);board.append(card);
    });
    chosen.filter(p=>!p.photos.length).forEach(p=>{
      const card=document.createElement('article');card.className='polaroid memory-note';
      const pin=document.createElement('span');pin.className='pin';
      const title=document.createElement('button');title.className='polaroid-place';
      title.textContent=p.name;title.onclick=()=>showAlbum(p.id);
      const date=document.createElement('small');date.textContent=p.date||'日期未记录';
      const story=document.createElement('p');story.className='polaroid-story';story.textContent=p.story||'这处足迹还没有手记。';
      card.append(pin,title,date,story);board.append(card);
    });
    root.append(board);
  }
  $('open-timeline').onclick=()=>{opened=true;filters();render();$('atlas-home').hidden=true;$('timeline-view').hidden=false;window.scrollTo(0,0);};
  $('timeline-back').onclick=()=>{opened=false;revoke(urls);$('timeline-view').hidden=true;$('atlas-home').hidden=false;};
  ['filter-place','filter-year','filter-trip','filter-month','filter-tag'].forEach(id=>$(id).onchange=render);
  $('filter-province').onchange=()=>{$('filter-city').value='all';$('filter-place').value='all';filters();render();};
  $('filter-city').onchange=()=>{$('filter-place').value='all';filters();render();};
  $('memory-search').oninput=render;
  $('clear-filters').onclick=()=>{['filter-province','filter-city','filter-place','filter-year','filter-trip','filter-tag'].forEach(id=>$(id).value='all');$('filter-month').value='';$('memory-search').value='';filters();render();};
  window.refreshTimeline=()=>{if(opened){filters();render();}};
})();
