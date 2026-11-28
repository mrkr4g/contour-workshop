let primitivePoints=[],primitiveHover=null,primitiveReady=null;
const isPrimitive=()=>mode()==='Rectangle'||mode()==='Circle';
function clearPrimitive(){primitivePoints=[];primitiveHover=null;primitiveReady=null}
function primitiveMethod(){return $(mode()==='Rectangle'?'rectangleMethod':'circleMethod').value}
function pointCircle(a,b,c){
  const u=sub(b,a),v=sub(c,a),det=2*cross(u,v);
  if(Math.abs(det)<=1e-10*Math.max(dot(u,u),dot(v,v),dot(sub(b,c),sub(b,c))))
    throw Error('Choose three distinct circumference points away from a straight line.');
  const uu=dot(u,u),vv=dot(v,v);
  const offset=[(uu*v[1]-vv*u[1])/det,(u[0]*vv-v[0]*uu)/det];
  return {c:add(a,offset),r:len(offset),s:[]};
}
function primitiveCount(method){return ['centerAxes','three'].includes(method)?3:2}
function constructPrimitive(method,points){
  const [a,b,c]=points;
  if(method==='three')return pointCircle(a,b,c);
  if(method==='radius'){
    const r=len(sub(a,b));
    if(!r)throw Error('Pick a point away from the center.');
    return {c:a,r,s:[]};
  }
  const w=Math.abs(b[0]-a[0]),h=Math.abs((c||b)[1]-a[1]);
  if(!w||!h)throw Error('Choose a nonzero width and height.');
  return method==='centerAxes'?rectangle(a[0]-w,a[1]-h,2*w,2*h):
    rectangle(Math.min(a[0],b[0]),Math.min(a[1],b[1]),w,h);
}
function primitivePick(p){
  if(primitiveReady)return;
  const method=primitiveMethod();
  if(method==='numeric')return;
  p=constructionSnap(p)?.point||p;
  if(method==='centerAxes'&&primitivePoints.length===1){
    if(p[0]===primitivePoints[0][0]){notice='Choose a nonzero horizontal extent.';draw();return}
    p=[p[0],primitivePoints[0][1]];
  }
  if(method==='three'&&primitivePoints.length===1&&!len(sub(p,primitivePoints[0]))){
    notice='Choose a distinct second circumference point.';draw();return;
  }
  if(primitivePoints.length+1===primitiveCount(method)){
    try{primitiveReady=constructPrimitive(method,[...primitivePoints,p])}
    catch(error){notice=error.message;draw();return}
  }
  primitivePoints.push(p);primitiveHover=null;notice='';draw();
}
function numericPrimitive(){
  const values=$('primitiveNumbers').value.split(',').map(n=>n.trim()?Number(n)*factor():NaN);
  if(values.length!==(mode()==='Circle'?3:4)||!values.every(Number.isFinite)||!values.slice(2).every(n=>n>0))return null;
  return mode()==='Circle'?{c:values.slice(0,2),r:values[2],s:[]}:rectangle(...values);
}
function renderPrimitive(g,stroke,dotAt){
  const active=isPrimitive();$('primitivePanel').hidden=!active;if(!active)return;
  const rect=mode()==='Rectangle',method=primitiveMethod();
  $('rectangleChoice').hidden=!rect;$('circleChoice').hidden=rect;
  $('numericChoice').hidden=method!=='numeric';
  $('numericCaption').textContent=(rect?'X, Y, width, height':'Center X, center Y, radius')+' ('+$('units').value+')';
  if(method==='numeric')primitiveReady=numericPrimitive();
  const prompts={corners:['Pick the first corner.','Pick the opposite corner.'],
    centerAxes:['Pick the rectangle center.','Pick the horizontal half-width.','Pick the vertical half-height.'],
    radius:['Pick the circle center.','Pick a point on the circumference.'],
    three:['Pick the first circumference point.','Pick the second circumference point.','Pick the third circumference point.']};
  $('hint').textContent=primitiveReady?'Apply to create the shape, or cancel.':method==='numeric'?'Enter coordinates and positive dimensions.':prompts[method][primitivePoints.length];
  $('apply').disabled=!primitiveReady;
  $('generalRadius').hidden=true;
  const snap=!primitiveReady&&primitiveHover&&method!=='numeric'?constructionSnap(primitiveHover):null;
  const hover=snap?.point||primitiveHover;
  let shape=primitiveReady;
  if(!shape&&primitiveHover&&primitivePoints.length){
    const pts=[...primitivePoints,hover];
    if(pts.length===primitiveCount(method)){try{shape=constructPrimitive(method,pts)}catch{}}
    else if(method==='centerAxes')stroke(line([2*pts[0][0]-pts[1][0],pts[0][1]],[pts[1][0],pts[0][1]]),'#168267',2);
    else stroke(line(pts[0],pts[1]),'#168267',1);
  }
  if(shape?.c)node('circle',{cx:shape.c[0],cy:shape.c[1],r:shape.r,fill:'none',stroke:'#168267','stroke-width':3/scale},g);
  else if(shape)shape.s.forEach(s=>stroke(s,'#168267',3));
  primitivePoints.forEach(p=>dotAt(p,'#dd7630'));
  if(snap)renderSnap(g,snap);
}
let spaceHeld=false,spacePan=null;
function endSpacePan(){
  spaceHeld=false;
  if(spacePan&&svg.hasPointerCapture(spacePan.id))svg.releasePointerCapture(spacePan.id);
  spacePan=null;svg.style.cursor='';
}
window.addEventListener('blur',endSpacePan);
document.addEventListener('keydown',event=>{
  if(event.code!=='Space'||event.isComposing||event.ctrlKey||event.altKey||event.metaKey||
     event.target.closest('input,textarea,select,button,a,[contenteditable=true]')||
     !$('importPanel').hidden||!$('exportPanel').hidden)return;
  event.preventDefault();spaceHeld=true;svg.style.cursor=spacePan?'grabbing':'grab';
});
document.addEventListener('keyup',event=>{if(event.code==='Space'&&spaceHeld){event.preventDefault();endSpacePan()}});
svg.addEventListener('pointerdown',event=>{
  if(!spaceHeld||event.button!==0)return;
  event.preventDefault();event.stopImmediatePropagation();
  spacePan={id:event.pointerId,start:screen(event),origin:origin.slice()};
  svg.setPointerCapture(event.pointerId);svg.style.cursor='grabbing';
},true);
for(const type of ['pointermove','pointerup','pointercancel']){
  svg.addEventListener(type,event=>{
    if(spacePan?.id!==event.pointerId)return;
    event.stopImmediatePropagation();
    if(type!=='pointercancel')origin=add(spacePan.origin,sub(screen(event),spacePan.start));
    if(type!=='pointermove'){spacePan=null;svg.style.cursor=spaceHeld?'grab':''}
    draw();
  },true);
}
fit();
function constructionSnap(p){
  if(!$('snapConstruction').checked)return null;
  let best=null,distance=10/scale;
  function consider(point,label){
    const d=len(sub(point,p));
    if(d<distance){best={point,label};distance=d}
  }
  for(const object of doc.objects){
    if(object.c){consider(object.c,'Circle center');continue}
    for(const point of vertexList(object))consider(point,'Node');
    if(object.closed&&object.s.length>=2&&object.s.every(s=>s.k)){
      const first=arc(object.s[0]),eps=first.r*1e-9;
      const arcs=object.s.map(arc);
      if(arcs.every(a=>len(sub(a.c,first.c))<=eps&&Math.abs(a.r-first.r)<=eps)&&
         Math.abs(Math.abs(arcs.reduce((s,a)=>s+a.sweep,0))-tau)<1e-8)consider(first.c,'Circle center');
    }
  }
  return best;
}
function renderSnap(g,target){
  const constrained=primitiveMethod()==='centerAxes'&&primitivePoints.length;
  const label=target.label+(constrained?(primitivePoints.length===1?' · X':' · Y'):'');
  const marker=node('g',{transform:'translate('+target.point+') scale('+1/scale+' '+(-1/scale)+')','pointer-events':'none','data-snap':label},g);
  node('circle',{cx:0,cy:0,r:8,fill:'none',stroke:'#8737a3','stroke-width':2},marker);
  node('text',{x:12,y:-8,'font-size':13,fill:'#612072',stroke:'white','stroke-width':3,'paint-order':'stroke'},marker).textContent=label;
}
$('snapConstruction').oninput=draw;
svg.addEventListener('pointerleave',()=>{
  if(isPrimitive()&&primitiveHover){primitiveHover=null;draw()}
});
