/* Versioned backup: validate everything before one atomic database write. */
$('export').onclick=async()=>{
  $('export').disabled=true;
  try {
    const {places,trips,settings}=await TravelStore.snapshot(db);
    const profile=settings.find(s=>s.id==='avatar')?.value||null;
    for(const p of places) p.photos=await Promise.all(p.photos.map(async photo=>({name:photo.name,data:await blobData(photo.blob)})));
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:3,places,trips,avatar:profile})],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='像素足迹备份-v3.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    notice('地点、照片、行程和角色已导出');
  }catch(error){notice('导出失败：'+error.message);}finally{$('export').disabled=false;}
};
$('import').onchange=async event=>{
  try {
    const file=event.target.files[0];if(!file)return;
    const data=JSON.parse(await file.text());
    if(![1,2,3].includes(data.version)||!Array.isArray(data.places))throw Error('备份版本或格式不支持');
    if(data.version>=2&&(!Array.isArray(data.trips)))throw Error('行程列表无效');
    const trips=(data.version>=2?data.trips:[]).map(TravelStore.trip);
    if(new Set(trips.map(t=>t.id)).size!==trips.length)throw Error('行程编号重复');
    const tripIds=new Set(trips.map(t=>t.id));
    const avatar=data.version>=2&&data.avatar!==null?TravelStore.avatar(data.avatar):null;
    const prepared=[],ids=new Set();
    for(const p of data.places){
      if(p.crs&&p.crs!=='WGS84')throw Error('坐标系必须为 WGS84');
      if(typeof p.id!=='string'||!p.id||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>60||!Number.isFinite(p.lat)||Math.abs(p.lat)>90||!Number.isFinite(p.lng)||Math.abs(p.lng)>180||!Object.hasOwn(symbols,p.icon)||!Array.isArray(p.photos)||p.photos.length>9)throw Error('地点资料无效或编号重复');
      ids.add(p.id);
      const tripId=data.version>=2?(p.tripId||null):null;
      if(tripId&&!tripIds.has(tripId))throw Error('地点引用了不存在的行程');
      const photos=[];
      for(const photo of p.photos){
        if(typeof photo.data!=='string'||!/^data:image\/(jpeg|png|webp);base64,/.test(photo.data))throw Error('图片格式无效');
        const [header,body]=photo.data.split(',');const bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));
        const blob=new Blob([bytes],{type:header.slice(5,header.indexOf(';'))});
        const bitmap=await createImageBitmap(blob);bitmap.close();
        photos.push({name:String(photo.name||'旅行照片'),blob});
      }
      /* v3 校验省市；v1/v2 老备份留空，由启动时按坐标自动补省份。 */
      const region=data.version>=3?TravelStore.region(p.province,p.city):{province:'',city:''};
      prepared.push({id:p.id,name:p.name,lat:p.lat,lng:p.lng,icon:p.icon,date:TravelStore.date(p.date),story:String(p.story||'').slice(0,2000),tags:Memories.tags(p.tags),photos,crs:'WGS84',tripId,...region});
    }
    const oldNote=data.version<3?'旧版备份不含省份与城市，导入后将按坐标自动补省份，城市可在足迹中补选。':'';
    if(!confirm(`导入 ${prepared.length} 个地点、${trips.length} 段行程${avatar?'和角色形象':''}？相同编号的记录将覆盖；其他记录保留。${data.version===1?'旧版备份不含行程，导入地点归为未分组，角色不变。':''}${oldNote}`))return;
    await TravelStore.run(db,['places','trips','settings'],'readwrite',tx=>{
      prepared.forEach(p=>tx.objectStore('places').put(p));
      trips.forEach(t=>tx.objectStore('trips').put(t));
      if(avatar)tx.objectStore('settings').put({id:'avatar',value:avatar});
    });
    await refresh();if(window.backfillProvinces)await window.backfillProvinces();document.dispatchEvent(new CustomEvent('profile-reload'));notice('备份导入成功');
  }catch(error){notice('导入失败：'+error.message);}finally{event.target.value='';}
};
