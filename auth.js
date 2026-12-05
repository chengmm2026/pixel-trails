/* Local demonstration accounts. Browser storage is not a server security boundary. */
function createLocalAuth({registryName='pixel-trails-accounts',sessionKey='pixel-trails-session',legacyName='pixel-trails'}={}) {
  let registryPromise, current=null;
  const iterations=210000;
  function registry(){
    if(!registryPromise)registryPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open(registryName,1);
      request.onupgradeneeded=()=>{
        const db=request.result;
        db.createObjectStore('users',{keyPath:'username'}).createIndex('id','id',{unique:true});
        db.createObjectStore('sessions',{keyPath:'token'});
        db.createObjectStore('meta',{keyPath:'id'});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>{registryPromise=null;reject(request.error);};
      request.onblocked=()=>{registryPromise=null;reject(Error('请关闭其他页面后重试'));};
    });
    return registryPromise;
  }
  async function run(stores,mode,work){
    const db=await registry();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,mode);let request;
      try{request=work(tx);}catch(error){tx.abort();reject(error);return;}
      tx.oncomplete=()=>resolve(request?.result);
      tx.onabort=tx.onerror=()=>reject(tx.error||Error('账号存储失败'));
    });
  }
  const get=(store,key)=>run([store],'readonly',tx=>tx.objectStore(store).get(key));
  function username(value){
    const name=String(value||'').normalize('NFKC').trim();
    if(!/^[\p{L}\p{N}_]{3,20}$/u.test(name))throw Error('账号名需为3–20个字，支持中文、字母、数字和下划线');
    return {name,key:name.toLowerCase()};
  }
  const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  function random(bytes){return hex(crypto.getRandomValues(new Uint8Array(bytes)));}
  async function hash(password,salt){
    if(!crypto.subtle)throw Error('请通过 localhost 或 HTTPS 打开网站');
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:Uint8Array.from(salt.match(/../g),s=>parseInt(s,16)),iterations,hash:'SHA-256'},key,256);
    return hex(new Uint8Array(bits));
  }
  function passwordValid(password){
    if(typeof password!=='string'||password.length<8||password.length>72||!password.trim())throw Error('密码需为8–72个字符');
  }
  const publicUser=user=>({id:user.id,name:user.name});
  async function issue(user){
    const session={token:random(32),userId:user.id,expires:Date.now()+12*60*60*1000};
    await run(['sessions'],'readwrite',tx=>tx.objectStore('sessions').put(session));
    try{sessionStorage.setItem(sessionKey,session.token);}catch(error){
      await run(['sessions'],'readwrite',tx=>tx.objectStore('sessions').delete(session.token));throw error;
    }
    current=publicUser(user);return {...current};
  }
  async function register(name,password){
    const value=username(name);passwordValid(password);
    const salt=random(16),user={id:crypto.randomUUID(),username:value.key,name:value.name,salt,passwordHash:await hash(password,salt),iterations};
    try{await run(['users'],'readwrite',tx=>tx.objectStore('users').add(user));}
    catch(error){if(error.name==='ConstraintError')throw Error('该账号已存在，请直接登录或换一个账号名');throw error;}
    return issue(user);
  }
  async function login(name,password){
    const value=username(name);passwordValid(password);
    const user=await get('users',value.key);
    if(!user||await hash(password,user.salt)!==user.passwordHash)throw Error('账号或密码不正确');
    return issue(user);
  }
  async function restore(){
    current=null;const token=sessionStorage.getItem(sessionKey);if(!token)return null;
    const session=await get('sessions',token);
    if(!session||session.expires<=Date.now()){
      if(session)await run(['sessions'],'readwrite',tx=>tx.objectStore('sessions').delete(token));
      sessionStorage.removeItem(sessionKey);return null;
    }
    const user=await run(['users'],'readonly',tx=>tx.objectStore('users').index('id').get(session.userId));
    if(!user){sessionStorage.removeItem(sessionKey);return null;}
    current=publicUser(user);return {...current};
  }
  async function logout(){
    const token=sessionStorage.getItem(sessionKey);
    if(token)await run(['sessions'],'readwrite',tx=>tx.objectStore('sessions').delete(token));
    sessionStorage.removeItem(sessionKey);current=null;
  }
  function databaseName(){if(!current)throw Error('请先登录');return 'pixel-trails-user-'+current.id;}
  function existingLegacy(){
    return new Promise((resolve,reject)=>{
      let missing=false;const request=indexedDB.open(legacyName);
      request.onupgradeneeded=()=>{missing=true;request.transaction.abort();};
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>missing?resolve(null):reject(request.error);
    });
  }
  async function legacySnapshot(){
    const source=await existingLegacy();if(!source)return null;
    try{
      const names=['places','trips','settings'].filter(n=>source.objectStoreNames.contains(n));
      if(!names.length)return null;
      return await new Promise((resolve,reject)=>{
        const tx=source.transaction(names,'readonly'),data={places:[],trips:[],settings:[]};
        names.forEach(n=>{tx.objectStore(n).getAll().onsuccess=e=>data[n]=e.target.result;});
        tx.oncomplete=()=>resolve(data);tx.onabort=tx.onerror=()=>reject(tx.error);
      });
    }finally{source.close();}
  }
  async function legacyAvailable(target){
    if(!current)return false;
    const owner=await get('meta','legacy-owner');
    if(owner&&owner.value!==current.id)return false;
    if((await TravelStore.all(target,'settings')).some(s=>s.id==='legacy-imported'))return false;
    const data=await legacySnapshot();return !!data&&(data.places.length+data.trips.length+data.settings.length>0);
  }
  async function migrateLegacy(target){
    if(!current)throw Error('请先登录');
    const userId=current.id;
    if(target.name!==databaseName())throw Error('账号数据库不匹配');
    const data=await legacySnapshot();if(!data)throw Error('没有找到旧版记录');
    if(!data.settings.some(s=>s.id==='avatar'))try{
      const legacyAvatar=JSON.parse(localStorage.getItem('pixel-trails-avatar'));
      if(legacyAvatar)data.settings.push({id:'avatar',value:TravelStore.avatar(legacyAvatar)});
    }catch{}
    // 单次认领跨账号互斥；旧库保留，失败可由同一账号重试。
    const registryDb=await registry();
    await new Promise((resolve,reject)=>{
      const tx=registryDb.transaction('meta','readwrite'),store=tx.objectStore('meta');let denied=false;
      store.get('legacy-owner').onsuccess=e=>{
        if(e.target.result&&e.target.result.value!==userId){denied=true;tx.abort();return;}
        store.put({id:'legacy-owner',value:userId});
      };
      tx.oncomplete=resolve;tx.onabort=()=>reject(Error(denied?'旧版记录已由另一账号认领':'旧记录认领失败'));
    });
    await new Promise((resolve,reject)=>{
      const tx=target.transaction(['places','trips','settings'],'readwrite');let blocked=false;
      tx.objectStore('settings').get('legacy-imported').onsuccess=e=>{
        if(e.target.result){blocked=true;tx.abort();return;}
        for(const name of ['places','trips','settings'])for(const item of data[name]){
          const value=name==='places'?{...item,province:item.province||'',city:item.city||'',tripId:item.tripId||null}:item;
          if(name==='settings')tx.objectStore(name).put(value);else tx.objectStore(name).add(value);
        }
        tx.objectStore('settings').put({id:'legacy-imported',value:true});
      };
      tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(Error(blocked?'旧版记录已经导入':'导入未完成，当前账号可能已有相同编号的记录；原记录保持不变'));
    });
  }
  return {register,login,restore,logout,databaseName,legacyAvailable,migrateLegacy,user:()=>current?{...current}:null};
}
const LocalAuth=createLocalAuth();
