// Network tuples are [name, source unit, metres, next ID or terminal, xy, source rows].
// Coordinates are rounded to 1/100000 degree, with longitude first.
export const stops = {
  coast: 'mapped coast', outlet:'mapped watershed outlet',
  fork:'unresolved branch', end:'last mapped point'
};
export const km=m=> (m/1000).toLocaleString('en-CA',{minimumFractionDigits:1,maximumFractionDigits:2})+' km';
export const coordinates=([x,y])=> (y/1e5).toFixed(4)+'° N · '+(-x/1e5).toFixed(4)+'° W';
export const normal = value=> value.normalize('NFD').replace(/\p{Diacritic}/gu,'').trim().toLowerCase();
export function trace(data,id){
  const edges=[], seen=new Set();
  let total=0;
  while(Object.hasOwn(data.legs,id)){
    if(seen.has(id)) throw new Error('Loop in network');
    seen.add(id);
    const [name,unit,metres,next,xy,count]=data.legs[id];
    if(!(metres>0) || xy.length<4) throw new Error('Incomplete geometry');
    edges.push({id,name:name || 'Unnamed reach',unit,metres,xy,count,from:total});
    total+=metres;
    id=next;
  }
  if(!edges.length || !Object.hasOwn(stops,id)) throw new Error('Unknown reach');
  return {edges,total,stop:stops[id],start:edges[0],end:edges.at(-1)};
}
export function meeting(a,b){
  const onB=new Map(b.edges.map(e=>[e.id,e]));
  const first=a.edges.find(e=>onB.has(e.id));
  if(!first) return null;
  return {id:first.id,name:first.name,xy:first.xy.slice(0,2),a:first.from,b:onB.get(first.id).from,shared:a.total-first.from};
}
export function locate(path,fraction){
  const position=Math.max(0,Math.min(1,fraction))*path.total;
  const edge=path.edges.find(e=>e.from+e.metres>position)||path.end;
  const t=(position-edge.from)/edge.metres;
  const p=edge.xy, lengths=[0];
  const aspect=Math.cos(p[1]*Math.PI/18000000);
  for(let i=2;i<p.length;i+=2){
    lengths.push(lengths.at(-1)+Math.hypot((p[i]-p[i-2])*aspect,p[i+1]-p[i-1]));
  }
  const target=lengths.at(-1)*t;
  let j=1;
  while(j<lengths.length-1&&lengths[j]<target) j++;
  const part=(target-lengths[j-1])/(lengths[j]-lengths[j-1]||1);
  const xy=[0,1].map(i=>p[2*j+i-2]+part*(p[2*j+i]-p[2*j+i-2]));
  return {xy,edge,position};
}
export function exportRows(paths){
  const records=[['path','waterway','source_unit','from_metres','reach_metres','first_source_id','source_rows','start_lat','start_lon','end_lat','end_lon','termination']];
  for(const [key,path] of paths) {
    for(const e of path.edges){
      const [lng,lat]=e.xy,[x,y]=e.xy.slice(-2);
      records.push([key,e.name,e.unit,e.from.toFixed(2),e.metres,e.id,e.count,lat/1e5,lng/1e5,y/1e5,x/1e5,e===path.end?path.stop:'']);
    }
  }
  return records.map(row=>row.map(x=>{
    const str=(typeof x==='string'&&/^[=+@-]/.test(x)?"'":"")+x;
    return '"'+str.replaceAll('"','""')+'"';
  }).join(',')).join('\r\n');
}
