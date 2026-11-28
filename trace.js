
let pickedHue=null,waitingForHue=false;
function pixelHue(r,g,b){
  const max=Math.max(r,g,b),diff=max-Math.min(r,g,b);
  if(diff<5||diff<max*.1)return null;
  const sector=max===r?(g-b)/diff:max===g?2+(b-r)/diff:4+(r-g)/diff;
  return (sector*60+360)%360;
}
// Follow exposed pixel edges with foreground on the right. At a diagonal
// contact turn right first to keep four-connected components independent.
function tracePixels(data,w,h,threshold,invert,minArea,color=null){
  const mask=new Uint8Array(w*h),hist=new Float64Array(256);
  if(color){
    for(let i=0;i<mask.length;i++){
      mask[i]=Number(includeHuePixel(hueDistance(data,4*i,color.hue),color.tolerance,color.backing));
    }
  }else{
  let count=0,sum=0;
  for(let i=0;i<mask.length;i++){
    const j=4*i;
    if(data[j+3]<128)continue;
    const level=Math.round((54*data[j]+183*data[j+1]+19*data[j+2])/256);
    mask[i]=level;hist[level]++;count++;sum+=level;
  }
  if(threshold===null){
    threshold=127;
    let weight=0,partial=0,best=-1;
    for(let v=0;v<255;v++){
      weight+=hist[v];partial+=v*hist[v];
      if(!weight||weight===count)continue;
      const delta=partial/weight-(sum-partial)/(count-weight);
      const score=weight*(count-weight)*delta*delta;
      if(score>best){best=score;threshold=v}
    }
  }
  for(let i=0;i<mask.length;i++)mask[i]=data[i*4+3]>=128&&(invert?mask[i]>threshold:mask[i]<=threshold)?1:0;
  }
  const stride=w+1,edges=new Uint8Array(stride*(h+1)),delta=[1,stride,-1,-stride];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;if(!mask[i])continue;
    const a=y*stride+x;
    if(!y||!mask[i-w])edges[a]|=1;
    if(x===w-1||!mask[i+1])edges[a+1]|=2;
    if(y===h-1||!mask[i+w])edges[a+stride+1]|=4;
    if(!x||!mask[i-1])edges[a+stride]|=8;
  }
  const loops=[];let nodes=0;
  for(let start=0;start<edges.length;start++)while(edges[start]){
    const pts=[];let v=start,dir=0,prev=-1,twiceArea=0;
    while(!(edges[start]&(1<<dir)))dir++;
    const first=dir;
    do{
      const x=v%stride,y=Math.floor(v/stride);
      if(prev!==dir)pts.push([x,y]);
      twiceArea+=dir===1?x:dir===3?-x:dir===0?-y:y;
      edges[v]&=~(1<<dir);v+=delta[dir];prev=dir;
      if(v===start)break;
      const options=edges[v];if(!options)throw Error('Could not close a traced boundary.');
      for(const offset of [1,0,3,2]){dir=(prev+offset)%4;if(options&(1<<dir))break}
    }while(true);
    if(prev===first)pts.shift();
    if(Math.abs(twiceArea)/2<minArea)continue;
    nodes+=pts.length;
    if(nodes>100000||loops.length>=5000)throw Error('Too many trace segments to edit interactively. Increase the minimum area or adjust the threshold.');
    loops.push(pts);
  }
  return {loops,threshold,nodes};
}
let traceResult=null,traceSerial=0,traceMessage='';
let rawTrace=null,traceUnitFactor=1;
function clearTrace(){waitingForHue=false;rawTrace=null;traceSerial++;traceResult=null;traceMessage=''}
async function previewTrace(){
  clearTrace();const serial=traceSerial,im=doc.image;
  if(!im){traceMessage='Load a scan first.';draw();return}
  traceMessage='Reading scan…';draw();
  try{
    const img=new Image();img.src=im.url;await img.decode();
    if(serial!==traceSerial)return;
    const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
    const threshold=$('autoTrace').checked?null:$('traceLevel').valueAsNumber,min=$('traceMin').valueAsNumber;
    if(!(min>=0&&Number.isFinite(min))||($('traceBy').value==='brightness'&&threshold!==null&&!(Number.isInteger(threshold)&&threshold>=0&&threshold<=255)))throw Error('Enter a threshold from 0 to 255 and a nonnegative minimum area.');
    let color=null;
    if($('traceBy').value!=='brightness'){
      if(!pickedHue||pickedHue.url!==im.url)throw Error('Pick a colored area on this scan first.');
      const tolerance=$('hueTolerance').valueAsNumber;
      if(!(tolerance>=0&&tolerance<=180))throw Error('Choose a hue tolerance between 0 and 180 degrees.');
      color={hue:pickedHue.hue,tolerance,backing:$('traceBy').value==='backing'};
    }
    const result=tracePixels(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,threshold,$('lightTrace').checked,min,color);
    const angle=im.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    rawTrace={loops:result.loops.map(loop=>loop.map(([px,py])=>{
      const x=px*im.w/canvas.width*im.scale,y=-py*im.h/canvas.height*im.scale;
      return [im.x+c*x-s*y,im.y+s*x+c*y];
    })),nodes:result.nodes,method:color?'hue '+Math.round(color.hue)+'° ± '+color.tolerance+'°':'threshold '+result.threshold,pixelSize:im.scale*im.w/canvas.width};
    updateTraceFit();
  }catch(error){traceMessage=error.message}
  if(serial===traceSerial)draw();
}
function updateTraceFit(){
  const tolerance=$('traceTolerance').valueAsNumber*factor();
  traceResult=null;
  if(!(tolerance>=0&&Number.isFinite(tolerance))){traceMessage='Enter a nonnegative smoothing tolerance.';return}
  if(!rawTrace)return;
  let segments=0,curves=0;
  traceResult=rawTrace.loops.map(points=>{
    const s=fitTraceLoop(points,tolerance,rawTrace.pixelSize);
    segments+=s.length;curves+=s.filter(span=>span.h).length;
    return {layer:'TRACE',closed:true,s};
  });
  traceMessage=traceResult.length+' contours · '+rawTrace.nodes+' pixel-edge nodes → '+segments+' spans ('+curves+' Béziers) · '+rawTrace.method;
}
function renderTrace(g){
  renderHuePixels(g);
  const active=mode()==='Trace scan';$('tracePanel').hidden=!active;if(!active)return;
  if(traceUnitFactor!==factor()){
    if(Number.isFinite($('traceTolerance').valueAsNumber))$('traceTolerance').value=Number(($('traceTolerance').valueAsNumber*traceUnitFactor/factor()).toPrecision(14));
    traceUnitFactor=factor();
  }
  const usingHue=$('traceBy').value!=='brightness';
  $('hueTools').hidden=!usingHue;$('brightnessTools').hidden=usingHue;
  $('hueReadout').textContent=pickedHue&&pickedHue.url===doc.image?.url?Math.round(pickedHue.hue)+'°':'No sample';
  $('traceUnit').textContent=$('units').value;
  $('traceLevel').disabled=$('autoTrace').checked;$('generalRadius').hidden=true;
  $('hint').textContent='Calibrate the scan for physical dimensions. Preview the trace, inspect its edges, then apply.';
  $('apply').disabled=!traceResult?.length;
  $('msg').textContent=traceMessage||'Choose trace settings and preview.';
  if(traceResult?.length){
    const d=traceResult.map(o=>'M '+o.s[0].a.join(' ')+o.s.map(s=>s.h?' C '+s.h[0].join(' ')+' '+s.h[1].join(' ')+' '+s.b.join(' '):' L '+s.b.join(' ')).join('')+' Z').join(' ');
    node('path',{d,fill:'none',stroke:'#00876e','stroke-width':2/scale},g);
  }
}
$('previewTrace').onclick=previewTrace;
$('tracePanel').oninput=e=>{
  if(e.target.id==='hueSlider')$('hueTolerance').value=e.target.value;
  if(e.target.id==='hueTolerance'&&e.target.validity.valid)$('hueSlider').value=e.target.value;
  if(e.target.id==='showHuePixels'){draw();return}
  if(e.target.id==='traceTolerance')updateTraceFit();else if(e.target.id!=='replaceTrace')clearTrace();draw()};

$('sampleHue').onclick=()=>{
  clearTrace();
  if(doc.image){waitingForHue=true;$('visible').checked=true;traceMessage='Click a representative colored patch on the scan.'}
  else traceMessage='Load a color scan first.';
  draw();
};
svg.addEventListener('pointerdown',async e=>{
  if(!waitingForHue||mode()!=='Trace scan'||e.button!==0||spaceHeld)return;
  e.stopImmediatePropagation();
  const im=doc.image,p=world(e),a=im.angle*Math.PI/180,dx=p[0]-im.x,dy=p[1]-im.y;
  const u=(dx*Math.cos(a)+dy*Math.sin(a))/(im.scale*im.w);
  const v=(dx*Math.sin(a)-dy*Math.cos(a))/(im.scale*im.h);
  if(!(u>=0&&u<1&&v>=0&&v<1)){traceMessage='Click inside the scan.';draw();return}
  const serial=++traceSerial;
  try{
    const img=new Image();img.src=im.url;await img.decode();
    if(serial!==traceSerial||!waitingForHue)return;
    const tile=document.createElement('canvas');tile.width=tile.height=1;
    const ctx=tile.getContext('2d');
    ctx.drawImage(img,Math.floor(u*img.naturalWidth),Math.floor(v*img.naturalHeight),1,1,0,0,1,1);
    const [r,g,b,alpha]=ctx.getImageData(0,0,1,1).data,hue=pixelHue(r,g,b);
    if(alpha<128||hue===null)throw Error('That point has too little color. Pick a colored patch, or use brightness tracing.');
    pickedHue={url:im.url,hue};waitingForHue=false;traceMessage='Color sampled. Choose Preview trace.';
  }catch(error){if(serial!==traceSerial)return;traceMessage=error.message}
  draw();
},true);

function hueDistance(data,j,hue){
  if(data[j+3]<128)return -1;
  const h=pixelHue(data[j],data[j+1],data[j+2]);
  if(h===null)return Infinity;
  const diff=Math.abs(h-hue);
  return Math.min(diff,360-diff);
}
function includeHuePixel(distance,tolerance,backing){
  return distance>=0 && (backing?distance>tolerance:distance<=tolerance);
}
let overlayCache=null,overlayFrame=0;
async function prepareHueOverlay(cache){
  try{
    const img=new Image();img.src=cache.url;await img.decode();
    if(cache!==overlayCache)return;
    const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
    canvas.style.cssText='display:block;width:100%;height:100%;image-rendering:pixelated';
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    ctx.drawImage(img,0,0);const pixels=ctx.getImageData(0,0,w,h);
    const distances=new Float64Array(w*h);
    for(let i=0;i<distances.length;i++){
      const j=4*i;distances[i]=hueDistance(pixels.data,j,cache.hue);
      pixels.data[j]=255;pixels.data[j+1]=45;pixels.data[j+2]=160;
    }
    Object.assign(cache,{canvas,ctx,pixels,distances});
  }catch(error){cache.error='Pixel preview unavailable · '+error.message}
  if(cache===overlayCache)draw();
}
function renderHuePixels(group){
  const im=doc.image,by=$('traceBy').value,tolerance=$('hueTolerance').valueAsNumber;
  const legend=$('maskLegend');
  if(mode()!=='Trace scan'||by==='brightness'||!$('showHuePixels').checked||!im||
      pickedHue?.url!==im.url||waitingForHue||!(tolerance>=0&&tolerance<=180)){
    overlayCache=null;legend.textContent='';return;
  }
  if(!overlayCache||overlayCache.url!==im.url||overlayCache.hue!==pickedHue.hue){
    overlayCache={url:im.url,hue:pickedHue.hue};
    prepareHueOverlay(overlayCache);
  }
  const cache=overlayCache;
  if(!cache.canvas){legend.textContent=cache.error||'Preparing pixel preview…';return}
  const backing=by==='backing';
  if(cache.tolerance!==tolerance||cache.backing!==backing){
    legend.textContent='Updating pixel preview…';
    if(!overlayFrame)overlayFrame=requestAnimationFrame(()=>{
      overlayFrame=0;
      if(cache!==overlayCache){draw();return}
      const tol=$('hueTolerance').valueAsNumber,bg=$('traceBy').value==='backing';
      let count=0;
      for(let i=0;i<cache.distances.length;i++){
        const keep=includeHuePixel(cache.distances[i],tol,bg);
        cache.pixels.data[4*i+3]=keep?135:0;if(keep)count++;
      }
      cache.ctx.putImageData(cache.pixels,0,0);
      Object.assign(cache,{tolerance:tol,backing:bg,count});draw();
    });
    return;
  }
  legend.textContent='Pink = included · '+cache.count.toLocaleString()+' pixels before minimum-area filtering.';
  const box=node('foreignObject',{width:im.w,height:im.h,transform:'translate('+im.x+' '+im.y+') rotate('+im.angle+') scale('+im.scale+' '+(-im.scale)+')','pointer-events':'none'},group);
  box.append(cache.canvas);
}
