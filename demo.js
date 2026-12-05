const Demo = (()=>{
  const active=new URLSearchParams(location.search).get('demo')==='1';
  const database='pixel-trails-demo-v1',tripId='demo-tianjin',crossTripId='demo-xinjiang-shanghai';
  async function seed(target,reset=false){
    if(target.name!==database)throw Error('只能重置示例数据库');
    const settings=await TravelStore.all(target,'settings');
    const ready=settings.find(s=>s.id==='demo-ready');
    if(!reset&&ready?.value===2)return;
    const fresh=reset||!ready;
    const files=['jiefang-bridge','porcelain-house','tianjin-eye','xinjiang-tianchi','shanghai-skyline'];
    // 下载与校验全部成功后才写入；失败不清空已有示例。
    const photos=await Promise.all(files.map(async file=>{
      const response=await fetch('./assets/demo/'+file+'.jpg');if(!response.ok)throw Error('示例照片加载失败，请重试');
      const blob=await response.blob(),bitmap=await createImageBitmap(blob);bitmap.close();return {name:file+'.jpg',blob};
    }));
    const places=[
      {id:'demo-bridge',name:'解放桥',lat:39.131389,lng:117.2000,date:'2026-10-01',icon:'camera',tags:['海河','建筑'],story:'从桥头开始这段旅行。把河水和桥梁一起收进画面，也记下出发时的期待。',photos:[photos[0]]},
      {id:'demo-house',name:'瓷房子',lat:39.1169,lng:117.1994,date:'2026-10-02',icon:'house',tags:['建筑','城市漫步'],story:'停下来观察瓷片拼成的纹理。旅行里值得收藏的，常常是慢下来以后才看到的细节。',photos:[photos[1]]},
      {id:'demo-eye',name:'天津之眼',lat:39.1536,lng:117.1790,date:'2026-10-03',icon:'flag',tags:['夜景','海河'],story:'在河边等到灯光亮起。用这一张夜景，为示例旅程留一个温柔的结尾。',photos:[photos[2]]},
      {id:'demo-note',name:'旅行结束后的手记',lat:39.152,lng:117.18,date:'2026-10-04',icon:'tree',tags:['手记'],story:'没有照片也可以保存回忆。试试在照片墙搜索“慢下来”，或打开行程按站点回放。以上日期、故事与行程均为虚构演示，照片作者及许可见素材来源。',photos:[]}
    ].map((p,index)=>({...p,story:p.story+(index<3?'\n\n照片来源：'+['David290 · CC BY-SA 4.0 · https://commons.wikimedia.org/wiki/File:2019_Jiefang_Bridge,_Tianjin.jpg · 许可：https://creativecommons.org/licenses/by-sa/4.0/；原图未修改。', 'xiquinhosilva · CC BY 2.0 · https://commons.wikimedia.org/wiki/File:Porcelain_House_21647-Tianjin_(48747269281).jpg · 许可：https://creativecommons.org/licenses/by/2.0/；原图未修改。', 'H2v5o68z · CC0 1.0 · https://commons.wikimedia.org/wiki/File:Tianjin_Eye_1.jpg · 许可：https://creativecommons.org/publicdomain/zero/1.0/；原图未修改。'][index]:'' ),province:'天津市',city:'天津市',crs:'WGS84',tripId}));
    const crossPlaces=[
      {id:'demo-xinjiang',name:'天山天池',province:'新疆维吾尔自治区',city:'昌吉回族自治州',lat:43.886667,lng:88.129444,date:'2026-09-10',icon:'tree',tags:['新疆','自然','湖泊'],story:'在天池边慢下来，记住山色映在湖面的样子。旅程从西北的山湖开始。\n\n照片：Bernard Gagnon · CC BY-SA 3.0 · https://commons.wikimedia.org/wiki/File:Tianchi_Lake.jpg · https://creativecommons.org/licenses/by-sa/3.0/ · 下载的原图未修改。',photos:[photos[3]]},
      {id:'demo-shanghai',name:'外滩 · 眺望陆家嘴',province:'上海市',city:'上海市',lat:31.240,lng:121.490,date:'2026-09-15',icon:'camera',tags:['上海','夜景','城市'],story:'从山湖来到黄浦江边，远处的灯光组成另一种风景。跨越东西的两站，收在同一本手记里。\n\n照片：Gankbank789 · CC0 1.0 · https://commons.wikimedia.org/wiki/File:Shanghai_Skyline_2025.jpg · https://creativecommons.org/publicdomain/zero/1.0/ · 原图未修改。',photos:[photos[4]]}
    ].map(p=>({...p,crs:'WGS84',tripId:crossTripId}));
    const crossTrip={id:crossTripId,name:'从天山到黄浦江 · 新疆 → 上海',start:'2026-09-10',end:'2026-09-15',story:'新疆和上海属于同一段示例行程：天山天池 → 上海外滩。日期、故事及交通过程为虚构演示；地图直线只表示站点先后，不是实际交通路线。公开照片来源见各站手记。'};
    await TravelStore.run(target,['places','trips','settings'],'readwrite',tx=>{
      if(fresh)['places','trips','settings'].forEach(n=>tx.objectStore(n).clear());
      if(fresh)places.forEach(p=>tx.objectStore('places').put(p));
      const insertMissing=(name,item)=>{const store=tx.objectStore(name);store.get(item.id).onsuccess=e=>{if(!e.target.result)store.put(item);};};
      crossPlaces.forEach(p=>fresh?tx.objectStore('places').put(p):insertMissing('places',p));
      if(fresh)tx.objectStore('trips').put(crossTrip);else insertMissing('trips',crossTrip);
      if(fresh)tx.objectStore('trips').put({id:tripId,name:'天津慢游 · 示例旅程',start:'2026-10-01',end:'2026-10-04',story:'从解放桥到瓷房子，再到天津之眼。此行程、日期与手记为演示编写，景点位置仅作示意；照片来自公开授权素材。'});
      if(fresh)tx.objectStore('settings').put({id:'avatar',value:{name:'示例旅行者',hair:1,color:0,skin:0,clothes:1,accessory:2}});
      tx.objectStore('settings').put({id:'demo-ready',value:2});
    });
  }
  async function prepare(){const target=await TravelStore.open(database);try{await seed(target);}finally{target.close();}}
  return {active,database,prepare,seed,tripId,crossTripId};
})();
