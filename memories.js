const Memories = (()=>{
  const short=name=>typeof Regions!=='undefined'?Regions.short(name):String(name||'');
  const tags=value=>[...new Set((Array.isArray(value)?value:String(value||'').split(/[,，、\n]/)).map(x=>String(x).trim().slice(0,20)).filter(Boolean))].slice(0,12);
  function matches(p,f,trip={}) {
    const text=[p.name,p.story,trip.name,trip.story,p.province,p.city,short(p.province),short(p.city),...tags(p.tags)].join(' ').toLocaleLowerCase();
    return (!f.query||f.query.toLocaleLowerCase().trim().split(/\s+/).every(q=>text.includes(q))) &&
      (!f.tag||tags(p.tags).includes(f.tag)) && (!f.month||p.date?.slice(5,7)===f.month);
  }
  const ordered=items=>[...items].sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  // 只合并时间上连续的同城站点，往返同一城市仍保留真实顺序。
  function segments(items) {
    const result=[];
    for(const place of ordered(items)) {
      const key=JSON.stringify([place.province||'',place.city||'']);
      let segment=result[result.length-1];
      if(!segment||segment.key!==key) {
        segment={key,label:Regions.label(place),items:[]};result.push(segment);
      }
      segment.items.push({place,label:segment.label});
    }
    return result;
  }
  return {tags,matches,ordered,segments};
})();
if(typeof module!=='undefined')module.exports=Memories;
