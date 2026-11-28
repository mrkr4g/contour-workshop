const $=id=>document.getElementById(id), svg=$('view'), ns='http://www.w3.org/2000/svg', factor=()=>$('units').value==='in'?25.4:1, number=id=>+$ (id).value, mode=()=>$('mode').value;
const rectangle=(x,y,w,h)=>{let p=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];return {closed:true,s:p.map((a,i)=>line(a,p[(i+1)%4]))}};
let doc={objects:[rectangle(0,0,80,50),{c:[20,25],r:7,s:[]}]},sel=0,picks=[],preview=null,handles=null,history=[],future=[],scale=5,origin=[60,350],drag=null,scanPoints=[],notice='Demo drawing';
function snapshot(){history.push(structuredClone(doc));future=[]}
const smoothMode='Optimize by Smooth Arc';
let oppositeArc=false;
let allSelected=false;
function reset(){clearTrace();clearPrimitive();pendingNodeDelete=null;selectedNodes.clear();nodeGesture=null;clearAdvanced();oppositeArc=false;allSelected=false;picks=[];handles=null;preview=null;scanPoints=[]}
function node(tag,attrs,parent=svg){let el=document.createElementNS(ns,tag);for(let k in attrs)el.setAttribute(k,attrs[k]);parent.append(el);return el}
function path(s){let P=p=>p.join(' ');return 'M '+P(s.a)+(s.h?' C '+s.h.map(P).join(' ')+' '+P(s.b):s.k?' A '+arc(s).r+' '+arc(s).r+' 0 '+(Math.abs(s.k)>1?1:0)+' '+(s.k>0?1:0)+' '+P(s.b):' L '+P(s.b))}
function screen(e){let r=svg.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
function world(e){let p=sub(screen(e),origin);return [p[0]/scale,-p[1]/scale]}
function fit(){let pts=doc.objects.flatMap(o=>o.c?[sub(o.c,[o.r,o.r]),add(o.c,[o.r,o.r])]:o.s.flatMap(s=>[s.a,s.b,...s.h||[],...(s.k?[sub(arc(s).c,[arc(s).r,arc(s).r]),add(arc(s).c,[arc(s).r,arc(s).r])]:[])]));if(!pts.length){draw();return}let lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];for(let p of pts)p.forEach((v,i)=>{lo[i]=Math.min(lo[i],v);hi[i]=Math.max(hi[i],v)});scale=Math.max(.01,Math.min(svg.clientWidth/(hi[0]-lo[0]||1),svg.clientHeight/(hi[1]-lo[1]||1))*.76);origin=[svg.clientWidth/2-(lo[0]+hi[0])*scale/2,svg.clientHeight/2+(lo[1]+hi[1])*scale/2];draw()}
function candidate(){let o=doc.objects[sel],m=mode(),r=number('val')*factor();if(!o||o.c||!picks.length)return;if(m==='Round corner'){let i=picks[0].i;if(!o.closed&&i===0)throw Error('Select an interior corner.');let s=o.s.slice(),j=(i+s.length-1)%s.length,rs=fillet(s[j],s[i],r);if(i===0)return {...o,s:[...rs.slice(1),...s.slice(1,-1),rs[0]]};s.splice(j,2,...rs);return {...o,s}}
if(picks.length<2||!['Straighten','Sharpen Corner','Optimize curve','Make arc',smoothMode].includes(m))return;let [u,v]=picks.slice().sort((a,b)=>a.i+a.t-b.i-b.t),pieces=[],start,end;for(let i=0;i<o.s.length;i++){let s=o.s[i],last=0;for(let p of [u,v].filter(x=>x.i===i)){if(p.t>last){let [a,b]=split(s,(p.t-last)/(1-last));pieces.push(a);s=b;last=p.t}if(p===u)start=pieces.length;else end=pieces.length}if(last<1)pieces.push(s)}let before=pieces.slice(0,start),mid=pieces.slice(start,end),after=pieces.slice(end);if(o.closed&&$('route').checked){let rest=mid;mid=after.concat(before);before=rest;after=[]}if(!mid.length)throw Error('Choose two distinct positions.');let a=mid[0].a,b=mid.at(-1).b,d=sub(b,a),l=len(d);if(l<1e-8)throw Error('Choose distinct endpoints.');let repl=[line(a,b)],first=mid[0],last=mid.at(-1),tan=(s,t)=>unit(sub(split(s,Math.min(1,t+.0001))[0].b,split(s,Math.max(0,t-.0001))[0].b)),U=tan(first,0),V=tan(last,1);
if(m==='Sharpen Corner'&&!$('chord').checked){let left=before.at(-1)||(o.closed?after.at(-1):null),right=after[0]||(o.closed?before[0]:null);if(left)U=tan(left,1);if(right)V=tan(right,0);let t=cross(d,V)/cross(U,V),p=add(a,mul(U,t));if(!(t>0&&t<20*l&&dot(sub(b,p),V)>0&&len(sub(b,p))<20*l))throw Error('Flanks have no stable forward intersection.');repl=[line(a,p),line(p,b)]}
if(m===smoothMode){
  const left=before.at(-1)||(o.closed?after.at(-1):null),right=after[0]||(o.closed?before[0]:null);
  repl=smoothReplacement(a,b,endpointDirection(left||first,!!left),endpointDirection(right||last,!right),number('diam')*factor()/2,$('freeArc').checked,oppositeArc);
}
if(m==='Make arc'){repl=[{a,b,k:2*r/l}]}
if(m==='Optimize curve'){handles??=[add(a,mul(U,l/3)),sub(b,mul(V,l/3))];repl=[{a,b,h:handles}]}return {...o,s:before.concat(repl,after),replacement:repl}}
function draw(){svg.replaceChildren();let g=node('g',{transform:'translate('+origin+') scale('+scale+' '+(-scale)+')'}),o=doc.objects[sel],msg=notice;preview=null;try{preview=candidate()}catch(e){msg=e.message}
if(doc.image&&$('visible').checked){let im=doc.image;node('image',{href:im.url,width:im.w,height:im.h,opacity:.5,transform:'translate('+im.x+' '+im.y+') rotate('+im.angle+') scale('+im.scale+' '+(-im.scale)+')'},g)}
function stroke(s,color,w,dash=''){return node('path',{d:path(s),fill:'none',stroke:color,'stroke-width':w/scale,'stroke-dasharray':dash},g)}
const controls=document.createElementNS(ns,'g');
function dotAt(p,color){node('circle',{cx:p[0],cy:p[1],r:4/scale,fill:color,stroke:'white','stroke-width':1/scale},g)}
function controlAt(p,color,role,index){
  const el=node('circle',{cx:p[0],cy:p[1],r:8/scale,fill:color,stroke:'white','stroke-width':1.5/scale,cursor:'grab'},controls);
  el.dataset[role]=index;
}
doc.objects.forEach((obj,i)=>{obj=nodeGesture?.changes?.get(i)||obj;let color=(allSelected||i===sel)?(preview?'#bc7741':'#18735c'):'#58675f';if(obj.c)node('circle',{cx:obj.c[0],cy:obj.c[1],r:obj.r,fill:'none',stroke:color,'stroke-width':2/scale},g);else obj.s.forEach(s=>stroke(s,color,2))});
if(preview){preview.s.forEach(s=>stroke(s,'#168267',3));if(handles){let s=preview.replacement[0];handles.forEach((p,i)=>{stroke(line(i?s.b:s.a,p),'#737481',1);controlAt(p,'#7445bf','handle',i)})}}
if($('approx').checked){for(let s of (preview||nodeGesture?.changes?.get(sel)||o)?.s||[])if(s.h&&number('tol')>0)flatten(s,number('tol')).forEach(c=>stroke(c,'#5e41a1',1))}
if(mode()==='Nodes'){
  drawNodeBox(g);
  doc.objects.forEach((obj,id)=>vertexList(nodeGesture?.changes?.get(id)||obj).forEach((p,i)=>{
    if(!pendingNodeDelete&&(nodeGesture?.selection||selectedNodes).has(nodeKey(id,i)))controlAt(p,'#e25a18','node',i);
    else dotAt(p,selectedNodes.has(nodeKey(id,i))?'#e25a18':'#284f43');
  }));
  drawSelectedTangents(stroke,controlAt);
}else if(o&&!o.c&&mode()!=='Object'){o.s.forEach(s=>dotAt(s.a,'#284f43'));if(!o.closed)dotAt(o.s.at(-1).b,'#284f43')}picks.forEach((p,i)=>{if(mode()===smoothMode)controlAt(p.p,'#dd7630','endpoint',i);else dotAt(p.p,'#dd7630')});
if(mode()===smoothMode && preview){
  const s=preview.replacement.find(s=>s.k),circle=arc(s);
  stroke(line(circle.c,s.a),'#77867b',1);
  controlAt(circle.c,'#7445bf','center',1);
  msg='Diameter '+(2*circle.r/factor()).toFixed(3)+' '+$('units').value+' · '+(circle.sweep>0?'counterclockwise':'clockwise');
};scanPoints.forEach((p,i)=>{dotAt(p,i<2?'#136baa':'#aa3388');if(mode()==='Align scan to DXF')node('text',{transform:'translate('+p+') scale('+1/scale+' '+(-1/scale)+')',x:7,y:-7,'font-size':14,fill:'#21322b',stroke:'white','stroke-width':3,'paint-order':'stroke'},g).textContent=(i<2?'DXF ':'Scan ')+(i%2?'B':'A')});
$('smoothPanel').hidden=mode()!==smoothMode;$('generalRadius').hidden=mode()===smoothMode;$('msg').textContent=msg;$('nudgePanel').hidden=!['Object','Nodes'].includes(mode());for(const button of $('nudgePanel').querySelectorAll('button'))button.disabled=mode()==='Nodes'&&(!selectedNodes.size||!!pendingNodeDelete);$('nudgeUnit').textContent=$('units').value;$('info').textContent=mode()==='Nodes'?(nodeGesture?.selection||selectedNodes).size+' nodes selected':allSelected?doc.objects.length+' objects selected':doc.objects.length+' objects · '+(o?(o.c?'Circle · Ø '+(2*o.r/factor()).toFixed(3)+' '+$('units').value:o.s.length+' spans · '+(o.closed?'closed':'open')):'No selection');$('hint').textContent=({[smoothMode]:'Pick two positions on one contour. Drag the orange endpoints along the path or drag the purple center to resize. Fixed endpoints allows either arc side.','Align scan to DXF':(!doc.image?'Load a scan first.':['1 of 4 · Click landmark A on the DXF outline.','2 of 4 · Click landmark B on the DXF outline.','3 of 4 · Click matching landmark A on the scan.','4 of 4 · Click matching landmark B on the scan to align.'][scanPoints.length]),Object:'Click an outline to select it. Delete removes the selection. Scroll to zoom. Drag empty space to pan.',Nodes:'Click a span to insert a node. Drag from empty space to box-select. Shift-click or Shift-drag adds nodes. Ctrl-click or Ctrl-drag removes them. Drag orange nodes to move them or purple Bézier handles to reshape the curve. Arrow keys nudge nodes. Right-drag or middle-drag pans. Delete previews removal.', 'Round corner':'Click the vertex between two straight legs.', 'Calibrate scan':'Enter the known length, then click both ends on the scan. The first point stays fixed.'})[mode()]||'Pick two positions on one contour. Inspect the highlighted replacement and apply.';$('apply').disabled=!preview;$('undo').disabled=!history.length;$('redo').disabled=!future.length;renderAdvanced(g,stroke,dotAt);renderNodeDelete(stroke,dotAt);showHandleLink();renderPrimitive(g,stroke,dotAt);renderTrace(g);g.append(controls)}
function nearest(p){let hit=null,best=12/scale;function test(dist,h){if(dist<best){best=dist;hit=h}}doc.objects.forEach((o,oi)=>{if(o.c){const radial=sub(p,o.c);if(len(radial))test(Math.abs(len(radial)-o.r),{oi,p:add(o.c,mul(unit(radial),o.r))});return}o.s.forEach((s,i)=>{let n=s.k||s.h?48:1;for(let j=0;j<n;j++){let at=t=>t===0?s.a:t===1?s.b:split(s,t)[0].b,a=at(j/n),b=at((j+1)/n),d=sub(b,a),k=Math.max(0,Math.min(1,dot(sub(p,a),d)/(dot(d,d)||1))),t=(j+k)/n,q=at(t);if(len(sub(q,s.a))*scale<6){t=0;q=s.a}else if(len(sub(q,s.b))*scale<6){t=1;q=s.b}test(len(sub(p,q)),{oi,i,t,p:q})}})});return hit}
svg.addEventListener('contextmenu',event=>event.preventDefault());
svg.onpointerdown=e=>{
  if(e.button===1||e.button===2){
    e.preventDefault();
    drag={start:screen(e),origin:origin.slice()};
    svg.setPointerCapture(e.pointerId);
    return;
  }
  let p=world(e),m=mode(),o=doc.objects[sel];if(isPrimitive()&&e.button===0){svg.focus();primitivePick(p);return}if(m==='Nodes'&&pendingNodeDelete&&e.button!==1)return;if(m==='Nodes'&&nodeDown(e,p))return;if(m==='Trace scan'&&e.button===0)return;let hit=nearest(p);if(advancedDown(e,p,hit))return;if(m===smoothMode && (e.target.dataset.endpoint!==undefined || e.target.dataset.center)){
  if(e.target.dataset.endpoint!==undefined)drag={endpoint:+e.target.dataset.endpoint};
  else{
    const circle=arc(preview.replacement.find(s=>s.k));
    const selected=preview.replacement, circular=selected.find(s=>s.k);
    const u=endpointDirection(circular,false),v=endpointDirection(circular,true);
    const n=mul(normal(u),Math.sign(circular.k)),m=mul(normal(v),Math.sign(circular.k));
    const derivative=Math.abs(cross(u,v))>1e-9?add(n,mul(u,cross(sub(m,n),v)/cross(u,v))):n;
    drag={center:circle.c,r:circle.r,anchor:selected[0].a,derivative};
  }
  svg.setPointerCapture(e.pointerId);return;
}
if(e.target.dataset.handle!==undefined){drag={h:+e.target.dataset.handle};svg.setPointerCapture(e.pointerId);return}
if(m==='Align scan to DXF'&&e.button===0){pickAlignment(p,hit);draw();return}
if(m==='Calibrate scan'&&doc.image){scanPoints.push(p);if(scanPoints.length===2){let [a,b]=scanPoints,k=number('val')*factor()/len(sub(a,b));if(k>0&&isFinite(k)){snapshot();let im=doc.image;[im.x,im.y]=add(a,mul(sub([im.x,im.y],a),k));im.scale*=k;notice='Scan calibrated · square pixels'}scanPoints=[]}draw();return}
if(!hit){drag={start:screen(e),origin:origin.slice()};svg.setPointerCapture(e.pointerId);return}if(m==='Object')svg.focus({preventScroll:true});if(allSelected||hit.oi!==sel){reset();sel=hit.oi}o=doc.objects[sel];if(m!=='Object'&&!o.c){if(m==='Round corner'){let i=hit.i+(hit.t>.5?1:0);if(o.closed)i%=o.s.length;picks=[{i,p:i===o.s.length?o.s.at(-1).b:o.s[i].a}];if(i===o.s.length&&m==='Round corner')picks=[]}else{if(picks.length===2)reset();picks.push(hit)}}draw()};
svg.onpointermove=e=>{if(isPrimitive()&&!drag&&!primitiveReady&&primitiveMethod()!=='numeric'){primitiveHover=world(e);draw();return}if(moveNodes(e,false))return;if(cutDrag){const p=world(e);if(len(sub(p,cutDrag.start))*scale>4){cutMarks=[{p:cutDrag.start},{p}];advancedCache=null;draw()}return}if(!drag)return;
if(drag.endpoint!==undefined){const h=nearest(world(e));if(h?.oi===sel){picks[drag.endpoint]=h;draw()}return}
if(drag.center){
  const p=world(e),a=drag.anchor,b=preview?.replacement.at(-1).b;
  if($('freeArc').checked && b){
    const axis=unit(normal(sub(b,a))),height=dot(sub(p,mix(a,b,.5)),axis);
    oppositeArc=height<0;
    $('diam').value=2*Math.hypot(height,len(sub(b,a))/2)/factor();
  }else{
    const movement=dot(sub(p,drag.center),drag.derivative)/dot(drag.derivative,drag.derivative);
    $('diam').value=2*Math.max(.000001,drag.r+movement)/factor();
  }
  draw();return;
}
if(drag.h!==undefined){let i=drag.h,p=world(e),a=i?preview.replacement[0].b:preview.replacement[0].a;if($('lock').checked){let v=unit(sub(handles[i],a));p=add(a,mul(v,Math.max(.001,dot(sub(p,a),v))))}handles[i]=p}else origin=add(drag.origin,sub(screen(e),drag.start));draw()};svg.onpointerup=e=>{if(moveNodes(e,true))return;finishCut(e);drag=null};svg.onpointercancel=()=>{if(nodeGesture){nodeGesture=null;draw()}drag=null;if(cutDrag){clearAdvanced();draw()}};svg.onwheel=e=>{e.preventDefault();let p=screen(e),k=Math.max(.01,Math.min(10000,scale*Math.exp(-e.deltaY*.001)))/scale;origin=add(p,mul(sub(origin,p),k));scale*=k;draw()};
$('apply').onclick=()=>{if(mode()==='Trace scan'&&traceResult?.length){
  snapshot();const keep=$('replaceTrace').checked?[]:doc.objects;sel=keep.length;
  doc.objects=keep.concat(traceResult);reset();$('replaceTrace').checked=false;$('mode').value='Object';notice='Trace applied';draw();return;
}if(isPrimitive()&&primitiveReady){
  snapshot();sel=doc.objects.push(primitiveReady)-1;reset();$('mode').value='Object';notice='Shape created';draw();return;
}if(pendingNodeDelete){
  const count=selectedNodes.size;
  applyNodeEdits(pendingNodeDelete.changes);reset();notice='Deleted '+count+' selected nodes';draw();return;
}if(advancedModes.includes(mode())&&advancedResult){
  const reference=doc.objects[sel];snapshot();doc.objects=advancedResult.objects;sel=mode()==='Delete smaller than this'?doc.objects.indexOf(reference):Math.min(sel,doc.objects.length-1);reset();$('mode').value='Object';notice='Edit applied';draw();return
}if(preview){snapshot();delete preview.replacement;doc.objects[sel]=preview;reset();notice='Edit applied';draw()}};$('cancel').onclick=()=>{if(isPrimitive()||mode()==='Trace scan'){$('mode').value='Object';notice='Preview canceled'}if(pendingNodeDelete){pendingNodeDelete=null;notice='Deletion canceled';draw();return}drag=null;if(advancedModes.includes(mode())){$('mode').value='Object';notice='Preview canceled'}reset();draw()};$('mode').onchange=()=>{const keep=allSelected&&advancedModes.includes(mode());reset();allSelected=keep;if(isPrimitive())notice='';svg.focus();draw()};$('fit').onclick=fit;for(let id of ['units','tol','val','visible','approx','route','lock','chord'])$(id).oninput=()=>{if(id==='route')handles=null;if(id==='units')advancedCache=null;draw()};
function restore(from,to){if(from.length){to.push(doc);doc=from.pop();sel=Math.min(Math.max(0,sel),doc.objects.length-1);reset();draw()}}$('undo').onclick=()=>restore(history,future);$('redo').onclick=()=>restore(future,history);
let exportUrl=null,saveExtension='.dxf',projectName='drawing.project.json';
function closeExport(){
  $('exportPanel').hidden=true;
  if(exportUrl)URL.revokeObjectURL(exportUrl);
  exportUrl=null;
  $('saveLink').removeAttribute('href');
}
$('closeExport').onclick=closeExport;
$('exportName').oninput=()=>{
  const name=$('exportName').value.trim()||'drawing';
  $('saveLink').download=name.toLowerCase().endsWith(saveExtension)?name:name+saveExtension;
};
$('save').onclick=()=>saveDrawing(true);
$('exp').onclick=()=>saveDrawing(false);
async function saveDrawing(project){
  closeExport();
  const name=project?projectName:'drawing-'+$('units').value+'.dxf';
  const label=project?'Project':'DXF',mime=project?'application/json':'application/dxf';
  saveExtension=project?'.json':'.dxf';
  try{
    const data=project?JSON.stringify({...doc,units:$('units').value}):writeDXF(doc.objects,factor(),number('tol'));
    const blob=new Blob([data],{type:mime});
    let handle;
    if(typeof window.showSaveFilePicker==='function'){
      try{
        handle=await window.showSaveFilePicker({suggestedName:name,types:[{description:project?'Contour Workshop project':'ASCII DXF R12',accept:{[mime]:[saveExtension]}}]});
      }catch(error){
        if(error.name==='AbortError'){notice=label+' save canceled.';draw();return}
        if(!['SecurityError','NotAllowedError','NotSupportedError'].includes(error.name))throw error;
      }
    }
    if(handle){
      const stream=await handle.createWritable();
      await stream.write(blob);await stream.close();
      if(project)projectName=handle.name;
      notice='Saved '+handle.name+(project?'':' · Aspire job units '+$('units').value);
    }else{
      exportUrl=URL.createObjectURL(blob);
      $('saveFileLabel').textContent=label+' filename';$('saveLink').textContent='Save '+label+' file';
      $('exportName').value=name;$('exportName').oninput();
      $('saveLink').href=exportUrl;$('exportPanel').hidden=false;
      notice=label+' ready · choose Save link as to select a filename and folder.';
    }
  }catch(error){notice=label+' save failed · '+error.message}
  draw();
};
$('open').onclick=()=>{
  $('sourceUnits').value=$('units').value;
  $('importPanel').hidden=false;
  $('file').focus();
};
$('closeImport').onclick=()=>{$('importPanel').hidden=true};
$('file').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  const units=$('sourceUnits').value;
  notice='Opening '+file.name+'…';draw();
  try{
    const source=await file.text();
    let next,warning='';
    if(file.name.toLowerCase().endsWith('.dxf')){
      const result=readDXF(source,units==='in'?25.4:1);
      next={objects:result.out,units,image:doc.image};
      if(result.skip.length)warning=' · skipped '+result.skip.join(', ');
    }else next=JSON.parse(source);
    if(!Array.isArray(next?.objects)||(!next.objects.length&&/\.dxf$/i.test(file.name))||!next.objects.every(o=>o.c&&o.r>0||o.s?.length))
      throw Error('No supported drawing geometry.');
    snapshot();doc=next;sel=doc.objects.length?0:-1;reset();
    projectName=/\.dxf$/i.test(file.name)?file.name.slice(0,-4)+'.project.json':file.name;
    $('units').value=next.units||'mm';
    $('importPanel').hidden=true;
    notice=file.name+' · opened '+doc.objects.length+' objects'+warning;
    fit();
  }catch(error){notice='Could not open '+file.name+' · '+error.message;draw()}
};
$('scan').onclick=()=>$('img').click();$('img').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  notice='Loading '+file.name+'…';draw();
  try {await loadScan(file);clearTrace();notice=file.name+' loaded · calibrate using a known length'}
  catch(error){notice='Scan import failed · '+error.message}
  draw();
};
for(const [id,tool] of [['rect','Rectangle'],['circ','Circle']]){
  $(id).onclick=()=>{$('mode').value=tool;$('mode').onchange();svg.focus()};
}
window.onresize=draw;




function selectAllObjects(){
  reset();
  $('mode').value='Object';
  allSelected=true;
  notice='All DXF objects selected';
  draw();
}
const nudgeDirections={left:[-1,0],right:[1,0],up:[0,1],down:[0,-1]};
function nudge(direction){
  const step=number('nudgeStep');
  if(!Number.isFinite(step)||step<=0){notice='Enter a positive nudge step.';draw();return}
  const delta=mul(nudgeDirections[direction],step*factor());
  if(mode()==='Nodes'){
    if(!selectedNodes.size||nodeGesture||pendingNodeDelete)return;
    applyNodeEdits(nodeEdits(delta));notice='Nudged '+selectedNodes.size+' selected nodes';draw();return;
  }
  const shift=p=>add(p,delta);
  snapshot();
  doc.objects.forEach((object,index)=>{
    if(!allSelected&&index!==sel)return;
    if(object.c){object.c=shift(object.c);return}
    object.s=object.s.map(span=>{
      const moved={...span,a:shift(span.a),b:shift(span.b)};
      if(span.h)moved.h=span.h.map(shift);
      return moved;
    });
  });
  notice='Moved selection '+direction+' by '+step+' '+$('units').value;
  draw();
}
$('selectAll').onclick=selectAllObjects;
for(const button of document.querySelectorAll('[data-direction]')){
  button.onclick=()=>nudge(button.dataset.direction);
}
document.addEventListener('keydown',event=>{
  if(event.target.closest('input,select,textarea,[contenteditable=true]')||event.altKey)return;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='a'){
    event.preventDefault();selectAllObjects();return;
  }
  const direction=event.key.startsWith('Arrow')&&event.key.slice(5).toLowerCase();
  if(['Object','Nodes'].includes(mode())&&nudgeDirections[direction]&&!event.ctrlKey&&!event.metaKey){
    event.preventDefault();nudge(direction);
  }
});

$('diam').oninput=$('freeArc').onchange=draw;
$('flipArc').onclick=()=>{
  $('freeArc').checked=true;
  const current=preview?.replacement.find(s=>s.k);
  oppositeArc=current?current.k>0:!oppositeArc;
  if(current && picks.length===2){
    const min=len(sub(picks[1].p,picks[0].p))/factor();
    $('diam').value=Math.max(number('diam'),min);
  }
  draw();
};
svg.ondblclick=()=>{if(mode()===smoothMode && preview)$('apply').click()};

document.addEventListener('keydown',event=>{
  if(mode()===smoothMode && picks.length===2 && event.key==='Tab' && !event.shiftKey &&
     !event.target.closest('input,select,button,textarea')){
    event.preventDefault();$('flipArc').click();
  }
});


$('advancedPanel').oninput=()=>{advancedCache=null;draw()};
$('toggleScope').onclick=()=>{allSelected=!allSelected;clearAdvanced();draw()};


document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  if(event.key!=='Enter'&&event.key!=='Escape')return;
  if(!$('importPanel').hidden||!$('exportPanel').hidden)return;
  if(event.target.id!=='primitiveNumbers'&&event.target.closest('textarea,[contenteditable=true],input:not([type=number]):not([type=checkbox])'))return;
  const commit=event.key==='Enter';
  if(commit && (event.target.closest('button,a,select') || $('apply').disabled))return;
  if(!commit && (nodeGesture?.action||nodeGesture?.tangent)){event.preventDefault();nodeGesture=null;draw();return}
  if(!commit && mode()!=='Trace scan' && !isPrimitive() && !nodeGesture && !selectedNodes.size && !picks.length && !scanPoints.length && !drag && !advancedModes.includes(mode()))return;
  event.preventDefault();
  if(!event.repeat)$(commit?'apply':'cancel').click();
});


$('linkHandles').onchange=e=>setHandleLink(e.target.checked);

document.addEventListener('keydown',event=>{
  if(event.key!=='Delete'||mode()!=='Object'||event.defaultPrevented||event.repeat||event.isComposing||
     event.ctrlKey||event.shiftKey||event.altKey||event.metaKey||drag)return;
  if(!$('importPanel').hidden||!$('exportPanel').hidden||
     event.target.closest('input,select,textarea,[contenteditable=true]'))return;
  if(!doc.objects.length||(!allSelected&&!doc.objects[sel]))return;
  event.preventDefault();
  const count=allSelected?doc.objects.length:1;
  snapshot();
  doc.objects=allSelected?[]:doc.objects.filter((_,i)=>i!==sel);
  sel=Math.min(sel,doc.objects.length-1);reset();
  notice='Deleted '+count+(count===1?' object':' objects');draw();
});
const toolShortcuts=new Map([['o','Object'],['n','Nodes'],['c','Optimize curve'],['r','Round corner'],['s','Sharpen Corner']]);
document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing||event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;
  const tool=toolShortcuts.get(event.key.toLowerCase());
  if(!tool||drag||nodeGesture||cutDrag||!$('importPanel').hidden||!$('exportPanel').hidden)return;
  if(event.target.closest('input,textarea,[contenteditable=true],select:not(#mode)'))return;
  event.preventDefault();
  if(mode()!==tool){
    $('mode').value=tool;
    $('mode').dispatchEvent(new Event('change',{bubbles:true}));
  }
  svg.focus({preventScroll:true});
});

for(const id of ['circleMethod','rectangleMethod']){
  $(id).onchange=()=>{clearPrimitive();notice='';$('primitiveNumbers').value=mode()==='Circle'?'0,0,5':'0,0,25,15';svg.focus();draw()};
}
$('primitiveNumbers').oninput=draw;

