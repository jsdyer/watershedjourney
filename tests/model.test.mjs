import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {trace,meeting,locate,exportRows,normal,stops} from '../web/model.mjs';

function load(path){
  return JSON.parse(readFileSync(new URL('../web/'+path+'.json',import.meta.url),'utf-8'));
}
const regions=load('regions');
for(const [key,region] of Object.entries(regions)){
  const data=load('network/'+region.file);
  test(key+' has connected, directed, acyclic paths for every start',()=>{
    const ids=new Set(data.starts),all=new Set();
    assert.equal(data.starts.length,ids.size);
    for(const id of ids){
      const path=trace(data,id);
      assert.ok(data.legs[id][0].trim());
      assert.ok(Number.isFinite(path.total));
      for(const e of path.edges){
        all.add(e.id);
        const next=data.legs[e.id][3];
        if(Object.hasOwn(stops,next))continue;
        assert.deepEqual(e.xy.slice(-2),data.legs[next][4].slice(0,2));
      }
    }
    assert.equal(all.size,Object.keys(data.legs).length);
    for(const [,unit,m,,xy,n] of Object.values(data.legs)){
      assert.ok(unit&&m>0&&n>=1);
      assert.equal(xy.length%2,0);
      assert.ok(xy.every((v,i)=>Number.isInteger(v)&&(i%2?v>4000000&&v<6100000:v< -5800000&&v> -14000000)));
    }
  });
  test(key+' examples and unlisted waterways have comparable distances',()=>{
    const pairs=region.pairs.map(([,a,b])=>[a,b]);
    const other=data.starts.find(id=>!pairs.flat().includes(id));
    pairs.push([other,other]);
    for(const [a,b] of pairs){
      const first=trace(data,a),second=trace(data,b);
      const meet=meeting(first,second);
      if(meet){
        assert.ok(Math.abs(meet.b+meet.shared-second.total)<.001);
        assert.ok(Math.abs(meet.shared-meeting(second,first).shared)<.001);
      }
      assert.deepEqual(locate(first,0).xy,first.start.xy.slice(0,2));
      assert.deepEqual(locate(first,1).xy.map(Math.round), first.end.xy.slice(-2));
    }
    const same=trace(data,other);
    assert.equal(meeting(same,same).shared,same.total);
  });
}
test('Langley pair uses Bedford Channel and the Fraser main channel',()=>{
  const data=load('network/bc');
  const yorkson=trace(data,'701648499'),salmon=trace(data,'701653412');
  const result=meeting(yorkson,salmon);
  assert.equal(Math.round(result.shared),45730);
  assert.equal(result.name,'Fraser River');
  assert.equal(meeting(yorkson,trace(data,'701652073')),null);
  assert.match(exportRows([['B',salmon]]),/Bedford Channel/);
});
test('repeated names alone and geometric crossings cannot establish a meeting',()=>{
  const data={legs:{a:['River','X',4,'end',[0,0,2,2],1],b:['River','X',4,'end',[2,0,0,2],1]}};
  assert.equal(meeting(trace(data,'a'),trace(data,'b')),null);
  data.legs.a[3]='b';data.legs.b[3]='a';
  assert.throws(()=>trace(data,'a'),/Loop/);
  assert.throws(()=>trace(data,'__proto__'),/Unknown/);
  assert.equal(normal("  Rivière  "),'riviere');
});
