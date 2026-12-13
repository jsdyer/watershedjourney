// A local north-up equirectangular drawing. No map tiles or geocoding.
const tint=['#69ecea','#ffc167','#d4ff94'];
export function createMap(canvas,pick) {
  let a,b,join,extent,zoom=1,w,h,dpr,scale,midX,midY,aspect,drag,marker,background=[];
  const base=document.createElement('canvas');
  const line=base.getContext('2d'),front=canvas.getContext('2d');
  function pt(x,y){ return [w/2+(x-midX)*scale*aspect,h/2-(y-midY)*scale]; }
  function follows(xy){
    line.moveTo(...pt(xy[0],xy[1]));
    for(let i=2;i<xy.length;i+=2) line.lineTo(...pt(xy[i],xy[i+1]));
  }
  function bounds(xy){
    const box=[Infinity,Infinity,-Infinity,-Infinity];
    for(let i=0;i<xy.length;i+=2){
      box[0]=Math.min(box[0],xy[i]);box[1]=Math.min(box[1],xy[i+1]);
      box[2]=Math.max(box[2],xy[i]);box[3]=Math.max(box[3],xy[i+1]);
    }
    return box;
  }
  function visible({box}){
    return box[2]>midX-w/(2*scale*aspect)&&box[0]<midX+w/(2*scale*aspect)&&
           box[3]>midY-h/(2*scale)&&box[1]<midY+h/(2*scale);
  }
  function render(){
    if(!a||canvas.clientWidth<126||canvas.clientHeight<120)return;
    w=canvas.clientWidth;h=canvas.clientHeight;
    dpr=Math.min(2,window.devicePixelRatio||1);
    base.width=canvas.width=w*dpr; base.height=canvas.height=h*dpr;
    line.setTransform(dpr,0,0,dpr,0,0);
    scale=zoom*Math.min((w-118)/(Math.max(2,extent[2]-extent[0])*aspect),
                         (h-110)/Math.max(2,extent[3]-extent[1]));
    if(scale<=0)return;
    line.lineCap='round';line.lineJoin='round';
    // A one-two-five scale bar and matching grid use the central latitude.
    const pixelsPerKm=scale*1e5/111.2;
    const goal=w*.17/pixelsPerKm, exponent=10**Math.floor(Math.log10(goal));
    const step=(goal>=5*exponent?5:goal>=2*exponent?2:1)*exponent;
    const span=step*pixelsPerKm;
    line.beginPath();
    const [x0,y0]=pt(0,0);
    for(let x=(x0%span+span)%span;x<w;x+=span){line.moveTo(x,0);line.lineTo(x,h)}
    for(let y=(y0%span+span)%span;y<h;y+=span){line.moveTo(0,y);line.lineTo(w,y)}
    line.lineWidth=.7;line.strokeStyle='#48758955';line.stroke();
    const shown=background.filter(visible);
    line.beginPath();
    for(const reach of shown) follows(reach.xy);
    line.lineWidth=w<450?.95:1.25;line.strokeStyle='#5798acaa';line.stroke();
    const drawn=new Set(),labels=[];
    function stroke(path,key,stop) {
      line.beginPath();
      for(const e of path.edges) if(e.from<stop){ follows(e.xy);drawn.add(e.id); }
      line.strokeStyle='#071f2c';line.lineWidth=7;line.stroke();
      if(key===1)line.setLineDash([9,4]);
      line.lineWidth=4; line.strokeStyle=tint[key];line.stroke();line.setLineDash([]);
    }
    if(join)stroke({edges:a.edges.filter(e=>e.from>=join.a)},2,Infinity);
    if(b) stroke(b,1,join?.b??Infinity);
    stroke(a,0,join?.a??Infinity);
    function label(x,y,txt,color,size=12,important=false){
      line.font='600 '+size+'px system-ui';
      const width=line.measureText(txt).width+8;
      const u=Math.min(w-width-8,Math.max(8,x+10));
      if(!important && (u<10||Math.abs(u-x)>24||y<27||y>h-42 || u+width>w-56))return;
      if(labels.some(([l,t,r])=>l<u+width&&r>u&&Math.abs(t-y)<20))return;
      labels.push([u,y,u+width]);
      line.lineWidth=4;line.strokeStyle='#082636';line.strokeText(txt,u,y+4);line.fillStyle=color;line.fillText(txt,u,y+4);
    }
    function dot(xy,key,txt){
      const [x,y]=pt(...xy);if(x<0||y<0||x>w||y>h)return;
      line.fillStyle=key<0?'#f8fbfc':tint[key];line.lineWidth=2;line.strokeStyle='#06151e';
      line.beginPath();
      if(key===1){line.moveTo(x-8,y);line.lineTo(x,y+8);line.lineTo(x+8,y);line.lineTo(x,y-8);line.closePath()}
      else if(key<0)line.rect(x-5,y-5,10,10);
      else line.arc(x,y,6,0,Math.PI*2);
      line.fill();line.stroke();
      label(x,y+(key===0?-10:9),txt,line.fillStyle,12,true);
    }
    dot(a.start.xy,0,'A');
    if(b)dot(b.start.xy,1,'B');
    if(join)dot(join.xy,2,'Meet');
    dot(a.end.xy.slice(-2),-1,'End');
    if(b&&!join) dot(b.end.xy.slice(-2),-1,'End B');
    const names=new Set();
    for(const e of [...a.edges,...(b?.edges||[]),...shown]){
      if(names.has(e.name)||!e.name||e.name==='Unnamed reach')continue;
      const i=Math.floor(e.xy.length/4)*2,[x,y]=pt(e.xy[i],e.xy[i+1]);
      if(x<0||x>w||y<0||y>h) continue;
      const highlight=drawn.has(e.id);
      if(!highlight && (w<450 ? labels.length>7:labels.length>15)) continue;
      const n=labels.length;
      label(x,y,e.name,highlight?'#fff':'#acd2dd',highlight?13:11);
      if(n!==labels.length)names.add(e.name);
    }
    line.fillStyle='#ddf4fc';line.font='bold 12px system-ui';line.fillText('↑ N',13,21);
    line.fillRect(12,41,span,2);
    line.fillText(step<1?Math.round(step*1000)+' m':step+' km',13,37);
    travel(marker);
  }
  function travel(xy){
    marker=xy;
    front.setTransform(1,0,0,1,0,0); front.clearRect(0,0,canvas.width,canvas.height);
    front.drawImage(base,0,0);
    if(!xy)return;
    front.setTransform(dpr,0,0,dpr,0,0);
    const [x,y]=pt(...xy);
    front.beginPath();front.arc(x,y,9,0,Math.PI*2);
    front.lineWidth=4;front.strokeStyle='#fff';front.stroke();
    front.beginPath();front.arc(x,y,5,0,Math.PI*2);front.fillStyle='#087782';front.fill();
  }
  function nearest(x,y){
    let best,minimum=14;
    for(const {xy,id} of background.filter(visible)){
      for(let i=2;i<xy.length;i+=2){
        const [x1,y1]=pt(xy[i-2],xy[i-1]),[x2,y2]=pt(xy[i],xy[i+1]);
        const dx=x2-x1,dy=y2-y1;
        const t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy||1)));
        const d=Math.hypot(x-x1-t*dx,y-y1-t*dy);
        if(d<minimum){best=id;minimum=d}
      }
    }
    return best;
  }
  canvas.onpointerdown=e=>{
    if(!a||!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,midX,midY];
  };
  canvas.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    midX=drag[2]-(e.clientX-drag[0])/(scale*aspect);midY=drag[3]+(e.clientY-drag[1])/scale;
    render();
  };
  canvas.onpointercancel=()=>{ drag=null };
  canvas.onpointerup=e=>{
    if(!drag||!e.isPrimary)return;
    const moved=Math.hypot(e.clientX-drag[0],e.clientY-drag[1]);drag=null;
    if(moved<5)pick(nearest(e.offsetX,e.offsetY));
  };
  function fit(){
    zoom=1;midX=(extent[0]+extent[2])/2;midY=(extent[1]+extent[3])/2;
    aspect=Math.cos(midY*Math.PI/18000000);render();
  }
  new ResizeObserver(render).observe(canvas);
  return {
    load(data){background=Object.entries(data.legs).map(([id,[name,,,next,xy]])=>({id,name,xy,box:bounds(xy)}))},
    routes(first,second,common){
      a=first;b=second;join=common;marker=null;
      extent=bounds([...a.edges,...(b?.edges||[])].flatMap(e=>e.xy));fit();
    },
    fit,travel,
    zoom(by){zoom=Math.min(128,Math.max(.3,zoom*by));render()}
  };
}
