import {trace,meeting,locate,exportRows,normal,km,coordinates} from './model.mjs';
import {createMap} from './map.mjs';
const $=id=>document.getElementById(id);
function el(tag,txt,cls){
  const e=document.createElement(tag);
  if(txt!==undefined)e.textContent=txt;
  if(cls)e.className=cls;
  return e;
}
const region=$('region'),one=$('one'),two=$('two'),slider=$('progress');
let regions,area,network,list,first,second,animation,stamp=0;
const files=new Map();
const map=createMap($('map'),id=>{
  if(!id){$('position').textContent='Select a mapped line or choose a waterway above.';return}
  select(one,id);
  update();
});
$('plus').onclick=()=>map.zoom(1.7);
$('minus').onclick=()=>map.zoom(1/1.7);
$('fit').onclick=()=>map.fit();
async function file(path){
  if(!files.has(path)){
    const r=await fetch(path);
    if(!r.ok)throw new Error('File unavailable');
    files.set(path,await r.json());
  }
  return files.get(path);
}
function label(id){
  const [name,unit,,,xy]=network.legs[id];
  return (name||'Unnamed reach')+' · '+unit+' · '+coordinates(xy);
}
function select(field,id){
  if(id && !Object.hasOwn(network.legs,id))throw new Error('Unknown ID');
  field.value=id;
  if(field.value!==id){
    field.add(new Option('Map · '+label(id),id),0);
    field.value=id;
  }
}
function card(letter,path,cls){
  const div=el('div');
  div.append(el('strong',letter+' · '+path.start.name,cls),el('b',km(path.total)),
    el('small',coordinates(path.start.xy)+' → '+path.end.name+' · '+path.stop));
  const names=path.edges.map(e=>e.name).filter((v,i,a)=>i===0||v!==a[i-1]);
  if(names.length>1)div.append(el('p',names.join(' → '),'minor'));
  return div;
}
function pause(){
  cancelAnimationFrame(animation);
  animation=undefined;
  $('play').textContent='Play A';
}
function progress(value){
  slider.value=Math.round(1000*value);
  const pos=locate(first,value);
  map.travel(pos.xy);
  $('km').textContent=km(pos.position);
  $('position').textContent=pos.edge.name+' · '+coordinates(pos.xy)+' · '+km(first.total-pos.position)+' left on A';
  slider.setAttribute('aria-valuetext',$('km').textContent+' along A, '+pos.edge.name);
}
$('play').onclick=()=>{
  if(animation){pause();return}
  const start=performance.now()-(+slider.value===1000?0:+slider.value*14);
  $('play').textContent='Pause';
  function tick(time){
    const t=Math.max(0,Math.min(1,(time-start)/14000));
    progress(t);
    if(t<1)animation=requestAnimationFrame(tick);
    else pause();
  }
  animation=requestAnimationFrame(tick);
};
slider.oninput=()=>{pause();progress(+slider.value/1000)};
function ledger(){
  $('ledger').replaceChildren();
  for(const [key,path] of [['A',first],['B',second]]){
    if(!path)continue;
    const t=el('table'), head=el('tr');
    const cap=el('caption',key+' · Select a reach to begin A there.');
    for(const name of ['Waterway','From start','Length','First ID · unit'])head.append(el('th',name));
    t.append(cap,head);
    for(const e of path.edges){
      const tr=el('tr'),cell=el('td'),button=el('button',e.name);
      button.onclick=()=>{select(one,e.id);update();$('one').focus()};
      cell.append(button);
      tr.append(cell,el('td',km(e.from)),el('td',km(e.metres)),el('td',e.id+' · '+e.unit));
      t.append(tr);
    }
    $('ledger').append(t);
  }
}
$('table').ontoggle=()=>{if($('table').open)ledger()};
function update(){
  pause();
  first=trace(network,one.value);second=two.value?trace(network,two.value):null;
  const join=second?meeting(first,second):null;
  $('feedback').textContent='';
  $('cards').replaceChildren(card('A',first,'a'));
  if(second)$('cards').append(card('B',second,'b'));
  $('swap').disabled=!second;
  $('confluence').textContent=join?km(join.shared)+' together':second?'No shared reach':km(first.total)+' downstream';
  $('story').textContent=join?
    'The paths meet after '+km(join.a)+' on A and '+km(join.b)+' on B. First shared stretch · '+join.name+' · '+coordinates(join.xy)+'.':
    second?'The two traces do not share a mapped reach in this edition. Connections beyond these endpoints are unknown.':
    'Follow the white dot from the named start to the '+first.stop+'. Choose a second stream to compare paths.';
  $('caption').textContent=area.caption+' · '+list.length.toLocaleString('en-CA')+' named starts. Tap a line to start A at its upstream end. Drag to pan. Distances are approximate.';
  $('map').setAttribute('aria-description',$('story').textContent);
  map.routes(first,second,join);
  progress(0);
  if($('table').open)ledger();
  const hash=new URLSearchParams({area:region.value,a:one.value,b:two.value});
  history.replaceState(null,'','#'+hash);
}
function preset(a,b){select(one,a);select(two,b);hideSearch();update()}
one.onchange=two.onchange=update;
$('swap').onclick=()=>preset(two.value,one.value);
$('sample').onclick=()=>{
  const id=list[Math.floor(Math.random()*list.length)].id;
  const path=trace(network,id);
  // Try to find a neighbour on the same river, while keeping every name available.
  const neighbours=list.filter(item=>item.id!==id&&network.legs[item.id][1]===path.start.unit);
  const match=neighbours.find(item=>meeting(path,trace(network,item.id)))||neighbours[0];
  preset(id,match?.id||'');
};
$('save').onclick=()=>{
  const url=URL.createObjectURL(new Blob([exportRows(second?[['A',first],['B',second]]:[['A',first]])],{type:'text/csv'}));
  const a=el('a');a.href=url;a.download='watershed-'+region.value+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
};
$('share').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);$('feedback').textContent='Link copied.'}
  catch{$('feedback').textContent=location.href}
};
function hideSearch(){$('matches').hidden=true;$('search').value=''}
function search(){
  const term=normal($('search').value);
  const matches=list.filter(item=>item.key.includes(term));
  $('matches').hidden=false;
  $('count').textContent=matches.length?matches.length+' matching starts. Select one and choose A or B.':'No matching start here. Try a shorter spelling or switch networks.';
  $('results').replaceChildren(...matches.map(row=>new Option(row.label,row.id)));
  $('results').selectedIndex=0;
  $('results').hidden=$('useA').disabled=$('useB').disabled=!matches.length;
}
$('search').oninput=()=>{if($('search').value.trim())search();else hideSearch()};
$('search').onkeydown=e=>{if(e.key==='Enter')$('match').click()};
$('match').onclick=()=>{search();if(!$('results').hidden)$('results').focus()};
$('clear').onclick=()=>{hideSearch();$('search').focus()};
for(const [id,field] of [['useA',one],['useB',two]]){
  $(id).onclick=()=>{select(field,$('results').value);hideSearch();update();field.focus()};
}
async function load(params){
  const revision=++stamp;
  pause();hideSearch();
  $('choose').hidden=true;$('loading').hidden=false;$('loading').textContent='Loading the network…';
  for(const id of ['sample','match','search'])$(id).disabled=true;
  try{
    const key=params?.get('area')||region.value;
    region.value=Object.hasOwn(regions,key)?key:Object.keys(regions)[0];
    area=regions[region.value];
    const data=await file('./network/'+area.file+'.json');
    if(revision!==stamp)return;
    network=data;map.load(data);
    list=data.starts.map(id=>({id,label:label(id),key:normal(label(id))})).sort((a,b)=>a.key.localeCompare(b.key,'en-CA'));
    one.replaceChildren(...list.map(r=>new Option(r.label,r.id)));
    two.replaceChildren(new Option('No comparison',''),...list.map(r=>new Option(r.label,r.id)));
    const examples=Object.entries(regions).map(([k,v])=>{
      const btn=el('button',v.pairs[0][0]);
      btn.onclick=()=>{if(k===region.value)preset(...v.pairs[0].slice(1));else{region.value=k;load()}};
      return btn;
    });
    for(const [title,a,b] of area.pairs.slice(1)){
      const btn=el('button',title);btn.onclick=()=>preset(a,b);examples.push(btn);
    }
    $('presets').replaceChildren(el('span','Try'),...examples);
    $('choose').hidden=false;
    const a=params?.get('a')??area.pairs[0][1],b=params?.get('b')??area.pairs[0][2];
    const invalid=!Object.hasOwn(data.legs,a)||(b&&!Object.hasOwn(data.legs,b))||key!==region.value;
    if(invalid){
      $('loading').textContent='This shared selection is missing from the current edition. Showing the regional example.';
      preset(...area.pairs[0].slice(1));
    }else{
      $('loading').hidden=true;
      preset(a,b);
    }
    for(const id of ['sample','match','search'])$(id).disabled=false;
  }catch(err){
    if(revision===stamp){
      $('loading').hidden=false;
      $('loading').textContent='The network could not load. Try a different region or reload this page.';
      console.error(err);
    }
  }
}
region.onchange=()=>load();
function restore(){load(new URLSearchParams(location.hash.slice(1)))}
try{
  regions=await file('./regions.json');
  region.replaceChildren(...Object.entries(regions).map(([id,area])=>new Option(area.name,id)));
  addEventListener('hashchange',restore);
  restore();
}catch{$('loading').textContent='The region list could not load. Reload this page to try again.'}
