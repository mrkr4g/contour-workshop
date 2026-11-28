const selectedNodes=new Map();
let nodeGesture=null;
function vertexList(o){
  if(o.c||!o.s.length)return [];
  const vertices=o.s.map(s=>s.a);
  if(!o.closed)vertices.push(o.s.at(-1).b);
  return vertices;
}
function nodeKey(obj,index){return obj+'/'+index}
function nodeAt(p){
  let best=null,gap=10/scale;
  doc.objects.forEach((o,obj)=>vertexList(o).forEach((v,index)=>{
    const distance=len(sub(v,p));
    if(distance<gap){gap=distance;best={obj,index}}
  }));
  return best;
}
function nodeEdits(delta){
  const changed=new Map();
  for(const {obj,index} of selectedNodes.values()){
    if(!changed.has(obj))changed.set(obj,new Map());
    changed.get(obj).set(index,true);
  }
  for(const [id,indices] of changed){
    const o=doc.objects[id];
    const spans=o.s.map((s,i)=>{
      const next=o.closed?(i+1)%o.s.length:i+1, start=indices.has(i),end=indices.has(next);
      if(!start&&!end)return s;
      const copy={...s};
      if(start)copy.a=add(s.a,delta);
      if(end)copy.b=add(s.b,delta);
      if(s.h)copy.h=[start?add(s.h[0],delta):s.h[0],end?add(s.h[1],delta):s.h[1]];
      return copy;
    });
    changed.set(id,{...o,s:spans});
  }
  return changed;
}
function applyNodeEdits(changes){
  snapshot();
  for(const [i,o] of changes)doc.objects[i]=o;
}
function nodeDown(e,p){
  if(e.button!==0)return false;
  svg.focus({preventScroll:true});
  if(e.target.dataset.nodeTangent && !e.shiftKey && !e.ctrlKey){
    const tangent=e.target.dataset.nodeTangent.split('/').map(Number);
    nodeGesture={pointer:e.pointerId,anchor:p,tangent,changes:null};
    svg.setPointerCapture(e.pointerId);
    return true;
  }
  const hit=nodeAt(p);
  if(!hit||e.shiftKey||e.ctrlKey){
    const action=e.ctrlKey?'remove':e.shiftKey?'add':'replace';
    nodeGesture={pointer:e.pointerId,anchor:p,action,hit};
    svg.setPointerCapture(e.pointerId);
    return true;
  }
  sel=hit.obj;
  const key=nodeKey(hit.obj,hit.index);
  const alreadySelected=selectedNodes.has(key);
  if(!e.shiftKey&&!alreadySelected)selectedNodes.clear();
  selectedNodes.set(key,hit);
  nodeGesture={pointer:e.pointerId,anchor:p,changes:null,single:!e.shiftKey&&alreadySelected?hit:null};
  svg.setPointerCapture(e.pointerId);draw();return true;
}
function updateBox(e,finish){
  const gesture=nodeGesture,p=world(e),anchor=gesture.anchor;
  if(!gesture.corner&&len(sub(p,anchor))*scale<3&&!finish)return;
  const next=gesture.action==='replace'?new Map():new Map(selectedNodes);
  function include(hit){
    const key=nodeKey(hit.obj,hit.index);
    if(gesture.action==='remove')next.delete(key);
    else next.set(key,hit);
  }
  if(gesture.corner||len(sub(p,anchor))*scale>=3){
    gesture.corner=p;
    const xmin=Math.min(anchor[0],p[0]),xmax=Math.max(anchor[0],p[0]);
    const ymin=Math.min(anchor[1],p[1]),ymax=Math.max(anchor[1],p[1]);
    doc.objects.forEach((o,obj)=>vertexList(o).forEach(([x,y],index)=>{
      if(x>=xmin&&x<=xmax&&y>=ymin&&y<=ymax)include({obj,index});
    }));
  }else if(gesture.hit)include(gesture.hit);
  else if(finish&&gesture.action==='replace'){
    const inserted=insertPathNode(anchor);
    if(inserted)include(inserted);
  }
  if(finish){
    selectedNodes.clear();
    for(const [key,hit] of next)selectedNodes.set(key,hit);
    nodeGesture=null;
  }else gesture.selection=next;
  draw();
}
function drawNodeBox(group){
  if(!nodeGesture?.corner)return;
  const [x,y]=nodeGesture.anchor,[u,v]=nodeGesture.corner;
  const color=nodeGesture.action==='remove'?'#ad3b68':'#18735c';
  node('rect',{x:Math.min(x,u),y:Math.min(y,v),width:Math.abs(x-u),height:Math.abs(y-v),
    fill:color,'fill-opacity':.1,stroke:color,'stroke-width':1/scale,'stroke-dasharray':4/scale,
    'pointer-events':'none'},group);
}
function moveNodes(e,finish){
  if(!nodeGesture||nodeGesture.pointer!==e.pointerId)return false;
  if(nodeGesture.action){updateBox(e,finish);return true}
  const delta=sub(world(e),nodeGesture.anchor);
  if(len(delta)*scale>=2||nodeGesture.changes){
    nodeGesture.changes=len(delta)>1e-12?(nodeGesture.tangent?tangentEdits(nodeGesture.tangent,delta):nodeEdits(delta)):null;
    nodeGesture.single=null;
  }
  if(finish){
    if(nodeGesture.changes)applyNodeEdits(nodeGesture.changes);
    else if(nodeGesture.single){
      const hit=nodeGesture.single;
      selectedNodes.clear();selectedNodes.set(nodeKey(hit.obj,hit.index),hit);
    }
    nodeGesture=null;
  }
  draw();return true;
}

let pendingNodeDelete=null;
function planNodeDelete(objects,selection){
  const groups=new Map(),changes=new Map(),removed=[],bridges=[],ends=[];
  for(const {obj,index} of selection.values()){
    if(!groups.has(obj))groups.set(obj,new Set());
    groups.get(obj).add(index);
  }
  for(const [id,indices] of groups){
    const object=objects[id],vertices=vertexList(object);
    const kept=vertices.map((_,i)=>i).filter(i=>!indices.has(i));
    if(kept.length<2)throw Error('Keep at least two nodes on each path. No nodes were deleted.');
    const spans=[];
    const count=object.closed?kept.length:kept.length-1;
    for(let j=0;j<count;j++){
      const from=kept[j],to=kept[(j+1)%kept.length];
      if((from+1)%vertices.length===to){spans.push(object.s[from]);continue}
      const bridge=line(vertices[from],vertices[to]);
      if(len(sub(bridge.a,bridge.b))<1e-10)throw Error('This deletion would connect coincident nodes. Adjust the selection.');
      spans.push(bridge);bridges.push(bridge);
    }
    if(object.closed&&spans.length===2&&spans.every(s=>!s.h&&!s.k))
      throw Error('Keep another node on this closed path to avoid a doubled straight line.');
    object.s.forEach((s,i)=>{
      if(indices.has(i)||indices.has((i+1)%vertices.length))removed.push(s);
    });
    if(!object.closed){
      if(indices.has(0))ends.push(vertices[kept[0]]);
      if(indices.has(vertices.length-1))ends.push(vertices[kept.at(-1)]);
    }
    changes.set(id,{...object,s:spans});
  }
  return {changes,removed,bridges,ends};
}
function renderNodeDelete(stroke,dotAt){
  if(!pendingNodeDelete)return;
  for(const s of pendingNodeDelete.removed)stroke(s,'#b24638',4,(6/scale)+' '+(4/scale));
  for(const s of pendingNodeDelete.bridges)stroke(s,'#007a60',3);
  for(const p of pendingNodeDelete.ends)dotAt(p,'#007a60');
  $('apply').disabled=false;
  $('hint').textContent='Dashed red spans will be removed. Solid green lines show new connections. Green dots mark trimmed endpoints.';
  $('msg').textContent='Previewing deletion of '+selectedNodes.size+' nodes · Enter to apply or Esc to cancel';
}
document.addEventListener('keydown',event=>{
  if(event.key!=='Delete'||mode()!=='Nodes'||event.defaultPrevented||event.isComposing||
    event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||nodeGesture||!selectedNodes.size)return;
  if(!$('importPanel').hidden||!$('exportPanel').hidden||
    event.target.closest('input,textarea,select,[contenteditable=true]'))return;
  event.preventDefault();
  if(event.repeat||pendingNodeDelete)return;
  try{pendingNodeDelete=planNodeDelete(doc.objects,selectedNodes)}
  catch(error){notice=error.message}
  draw();
});
function insertPathNode(point){
  const hit=nearest(point);
  if(!hit)return null;
  const object=doc.objects[hit.oi];
  let edited,index;
  if(object.c){
    const a=hit.p,b=sub(object.c,sub(a,object.c));
    const {c,r,...metadata}=object;
    edited={...metadata,closed:true,s:[{a,b,k:1},{a:b,b:a,k:1}]};
    index=0;
  }else{
    if(!(hit.t>0&&hit.t<1))return null;
    const spans=object.s.slice();
    spans.splice(hit.i,1,...split(spans[hit.i],hit.t));
    edited={...object,s:spans};
    index=hit.i+1;
  }
  applyNodeEdits(new Map([[hit.oi,edited]]));
  sel=hit.oi;
  notice='Node inserted · drag or use arrow keys to move it';
  return {obj:hit.oi,index};
}

function drawSelectedTangents(stroke,controlAt){
  if(pendingNodeDelete)return;
  for(const {obj,index} of (nodeGesture?.selection||selectedNodes).values()){
    const path=nodeGesture?.changes?.get(obj)||doc.objects[obj];
    const incoming=index===0&&path.closed?path.s.length-1:index-1;
    for(const [span,side] of [[incoming,1],[index,0]]){
      const segment=path.s[span];
      if(!segment?.h)continue;
      const anchor=side?segment.b:segment.a,point=segment.h[side];
      stroke(line(anchor,point),'#7445bf',1);
      controlAt(point,'#7445bf','nodeTangent',[obj,span,side].join('/'));
    }
  }
}
function tangentEdits(tangent,delta){
  const [id,index,side]=tangent,object=doc.objects[id],spans=object.s.slice();
  const span=spans[index],h=span.h.slice();
  h[side]=add(h[side],delta);
  spans[index]={...span,h};
  const join=bezierJoin(object,side?index+1:index);
  if(join?.linked)alignOpposite(spans,side?join.after:join.before,1-side,side?span.b:span.a,h[side]);
  return new Map([[id,{...object,s:spans}]]);
}
function bezierJoin(object,index){
  const count=object.s.length;
  if(!object.closed&&(index===0||index===count))return null;
  const before=(index+count-1)%count,after=index%count;
  if(!object.s[before]?.h||!object.s[after]?.h)return null;
  return {before,after,linked:!!(object.s[before].linkedEnd&&object.s[after].linkedStart)};
}
function handleSelection(){
  if(mode()!=='Nodes'||selectedNodes.size!==1||pendingNodeDelete)return null;
  const {obj,index}=selectedNodes.values().next().value;
  const join=bezierJoin(doc.objects[obj],index);
  return join?{obj,...join}:null;
}
function showHandleLink(){
  const join=handleSelection();
  $('linkRow').hidden=!join;
  $('linkHandles').checked=!!join?.linked;
  $('linkHandles').disabled=!!nodeGesture;
}
function alignOpposite(spans,index,side,anchor,driven){
  const direction=sub(driven,anchor),length=len(direction);
  if(!length)return;
  const other=spans[index],h=other.h.slice();
  h[side]=sub(anchor,mul(direction,len(sub(h[side],anchor))/length));
  spans[index]={...other,h};
}
function setHandleLink(enabled){
  const join=handleSelection();
  if(!join||join.linked===enabled)return;
  const {obj,before,after}=join,object=doc.objects[obj],spans=object.s.slice();
  if(enabled)alignOpposite(spans,before,1,spans[after].a,spans[after].h[0]);
  spans[before]={...spans[before],linkedEnd:enabled};
  spans[after]={...spans[after],linkedStart:enabled};
  applyNodeEdits(new Map([[obj,{...object,s:spans}]]));
  notice=enabled?'Bézier handles linked':'Bézier handles unlinked';
  draw();
}
