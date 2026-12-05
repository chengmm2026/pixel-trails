/* IndexedDB v3: places carry province/city; upgrades retain existing places and photo blobs. */
const TravelStore = (() => {
  function open(name) {
    if(!name&&typeof Demo!=='undefined'&&Demo.active)name=Demo.database;
    if(!name)name=typeof LocalAuth!=='undefined'?LocalAuth.databaseName():'pixel-trails';
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 3);
      request.onupgradeneeded = event => {
        const db = request.result;
        if (event.oldVersion < 1) db.createObjectStore('places', {keyPath:'id'});
        if (event.oldVersion < 2) {
          db.createObjectStore('trips', {keyPath:'id'});
          db.createObjectStore('settings', {keyPath:'id'});
          request.transaction.objectStore('places').createIndex('tripId', 'tripId', {unique:false});
        }
        /* 单一游标补齐所有缺失字段：v1→v3 跨版本升级不会并发覆盖。 */
        const oldVersion = event.oldVersion;
        if (oldVersion > 0 && oldVersion < 3) {
          const store = request.transaction.objectStore('places');
          store.openCursor().onsuccess = event => {
            const cursor = event.target.result;
            if (!cursor) return;
            const value = {...cursor.value};
            if (oldVersion < 2 && !Object.hasOwn(value,'tripId')) value.tripId = null;
            if (typeof value.province !== 'string') value.province = '';
            if (typeof value.city !== 'string') value.city = '';
            cursor.update(value);
            cursor.continue();
          };
        }
      };
      request.onblocked = () => document.dispatchEvent(new CustomEvent('storage-blocked'));
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
    });
  }
  function run(db, names, mode, work) {
    return new Promise((resolve,reject) => {
      const tx = db.transaction(names, mode);
      let result;
      try { result = work(tx); } catch (error) { tx.abort(); reject(error); return; }
      tx.oncomplete = () => resolve(result?.result);
      tx.onerror = tx.onabort = () => reject(tx.error || Error('存储事务已取消'));
    });
  }
  const all = (db,name) => run(db,[name],'readonly',tx=>tx.objectStore(name).getAll());
  const put = (db,name,value) => run(db,[name],'readwrite',tx=>tx.objectStore(name).put(value));
  // 游标读取事务中的最新记录，修改关联时不会写回旧照片或复活已删地点。
  function updatePlaces(tx, change) {
    tx.objectStore('places').openCursor().onsuccess = event => {
      const cursor=event.target.result;
      if(!cursor)return;
      const value=change(cursor.value);
      if(value)cursor.update(value);
      cursor.continue();
    };
  }
  function snapshot(db) {
    let places,trips,settings;
    return run(db,['places','trips','settings'],'readonly',tx=>{
      tx.objectStore('places').getAll().onsuccess=e=>{places=e.target.result;};
      tx.objectStore('trips').getAll().onsuccess=e=>{trips=e.target.result;};
      tx.objectStore('settings').getAll().onsuccess=e=>{settings=e.target.result;};
    }).then(()=>({places,trips,settings}));
  }
  function avatar(value) {
    if (!value || typeof value.name !== 'string' || value.name.length > 16) throw Error('角色资料无效');
    const out = {name:value.name.trim() || '小小旅行者'};
    for (const key of ['hair','color','skin','clothes','accessory']) {
      const max = key === 'clothes' || key === 'accessory' ? 3 : 4;
      if (!Number.isInteger(value[key]) || value[key] < 0 || value[key] >= max) throw Error('角色选项无效');
      out[key] = value[key];
    }
    return out;
  }
  function region(province, city) {
    const p = typeof province === 'string' ? province.trim() : '';
    const c = typeof city === 'string' ? city.trim() : '';
    if (p && !Regions.PROVINCES.includes(p)) throw Error('省份不在可选范围内');
    if (c && !Regions.citiesOf(p).includes(c)) throw Error('城市不属于所选省份');
    return {province:p, city:c};
  }
  function trip(value) {
    if (!value || typeof value.id !== 'string' || !value.id || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 60) throw Error('行程资料无效');
    const start = date(value.start), end = date(value.end);
    if (start && end && start > end) throw Error('结束日期不能早于开始日期');
    return {id:value.id,name:value.name.trim(),start,end,story:String(value.story || '').slice(0,2000)};
  }
  function date(value) {
    if (!value) return '';
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10)!==value) throw Error('日期格式无效');
    return value;
  }
  return {open,run,all,put,updatePlaces,snapshot,avatar,trip,date,region};
})();
if(typeof module!=='undefined') module.exports=TravelStore;
