/* DataV uses GCJ-02. Stored photo coordinates and OSM use WGS-84.
 * GCJ conversion is a numerical approximation, not survey-grade geometry. */
(function(root){
  const PI=Math.PI,A=6378245,EE=0.00669342162296594323;
  const outside=(x,y)=>x<72.004||x>137.8347||y<0.8293||y>55.8271;
  function delta(x,y){let a=-100+2*x+3*y+.2*y*y+.1*x*y+.2*Math.sqrt(Math.abs(x));let b=300+x+2*y+.1*x*x+.1*x*y+.1*Math.sqrt(Math.abs(x));const s=(20*Math.sin(6*x*PI)+20*Math.sin(2*x*PI))*2/3;a+=s+(20*Math.sin(y*PI)+40*Math.sin(y/3*PI))*2/3+(160*Math.sin(y/12*PI)+320*Math.sin(y*PI/30))*2/3;b+=s+(20*Math.sin(x*PI)+40*Math.sin(x/3*PI))*2/3+(150*Math.sin(x/12*PI)+300*Math.sin(x/30*PI))*2/3;return [b,a];}
  function toGCJ(p){const [x,y]=p;if(outside(x,y))return [...p];let [dx,dy]=delta(x-105,y-35);const r=y/180*PI,m=1-EE*Math.sin(r)**2,s=Math.sqrt(m);dy=dy*180/((A*(1-EE)/(m*s))*PI);dx=dx*180/(A/s*Math.cos(r)*PI);return [x+dx,y+dy];}
  function toWGS(p){if(outside(...p))return [...p];let q=[...p];for(let i=0;i<8;i++){const t=toGCJ(q);q=[q[0]-(t[0]-p[0]),q[1]-(t[1]-p[1])];}return q;}
  function convertGeometry(coords){return typeof coords[0]==='number'?toWGS(coords):coords.map(convertGeometry);}
  function normalize(data){return {...data,features:data.features.map(f=>({...f,properties:{...f.properties,center:f.properties.center?toWGS(f.properties.center):undefined,centroid:f.properties.centroid?toWGS(f.properties.centroid):undefined},geometry:{...f.geometry,coordinates:convertGeometry(f.geometry.coordinates)}}))};}
  function polygons(f){return f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;}
  function ring(p,r){let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i],b=r[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;}
  function contains(f,p){return polygons(f).some(r=>ring(p,r[0])&&!r.slice(1).some(h=>ring(p,h)));}
  function project([lon,lat]){return [lon*10,-Math.log(Math.tan(PI/4+Math.max(-85,Math.min(85,lat))*PI/360))*180/PI*10];}
  const api={toGCJ,toWGS,normalize,polygons,contains,project};if(typeof module!=='undefined')module.exports=api;else root.Geo=api;
})(typeof window!=='undefined'?window:globalThis);
