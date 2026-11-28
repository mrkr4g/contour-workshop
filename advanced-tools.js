const layouts=['Rectangular array','Linear array','Polar array'];
const advancedModes=['Delete smaller than this','Break path','Scissors','Cleaver','Reduce points','Reverse direction','Change start point',...layouts];
let cutMarks=[],advancedCache=null,advancedResult=null,cutDrag=null;
function clearAdvanced(){cutMarks=[];advancedCache=null;advancedResult=null;cutDrag=null}
function advancedField(id){
  const input=$(id),v=input.valueAsNumber;
  if(!Number.isFinite(v))throw Error('Enter a number for '+input.parentElement.textContent.trim()+'.');
  return v;
}
function layoutPlan(m,source){
  const f=factor(),n=id=>advancedField(id),distance=id=>n(id)*f;
  const count=id=>{const v=n(id);if(!Number.isSafeInteger(v)||v<1)throw Error('Counts must be positive whole numbers.');return v};
  const transforms=[];
  const rows=m===layouts[0]?count('rows'):1,cols=count(m===layouts[0]?'columns':'copies');
  if(rows*cols*source.length>4000)throw Error('Preview supports up to 4,000 objects per array.');
  if(rows*cols*source.reduce((n,o)=>n+(o.s?.length||1),0)>150000)throw Error('Reduce the count or selection to preview at most 150,000 spans.');
  if(rows*cols===1)throw Error('Increase the count to add copies.');
  if(m===layouts[0]){
    const dx=distance('pitchX'),dy=distance('pitchY');
    if(cols>1&&!dx||rows>1&&!dy)throw Error('Enter nonzero pitch on each repeating axis.');
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(x||y)transforms.push({delta:[x*dx,y*dy]});
  }else if(m===layouts[1]){
    const polar=$('linearStyle').value==='Distance and angle',theta=n('linearAngle')*Math.PI/180;
    const delta=polar?mul([Math.cos(theta),Math.sin(theta)],distance('spacing')):[distance('stepX'),distance('stepY')];
    if(!len(delta))throw Error('Enter nonzero spacing.');
    for(let i=1;i<cols;i++)transforms.push({delta:mul(delta,i)});
  }else{
    const pivot=[distance('centerX'),distance('centerY')],sweep=n('sweep');
    if(!sweep||Math.abs(sweep)>360)throw Error('Sweep must be between −360° and 360° and nonzero.');
    const divisor=Math.abs(sweep)===360?cols:cols-1;
    // With rotation disabled the selection rotates around the pivot as one rigid group, then its orientation is restored.
    const boxes=source.flatMap(o=>contour(o).s.map(exactSpanBox));
    const anchor=[0,2].map(i=>(boxes.reduce((v,b)=>Math.min(v,b[i]),Infinity)+boxes.reduce((v,b)=>Math.max(v,b[i+1]),-Infinity))/2);
    for(let i=1;i<cols;i++){
      const angle=i*sweep*Math.PI/(180*divisor);
      if($('rotateCopies').checked)transforms.push({angle,pivot});
      else{
        const d=sub(anchor,pivot),c=Math.cos(angle),s=Math.sin(angle);
        transforms.push({delta:sub([c*d[0]-s*d[1],s*d[0]+c*d[1]],d)});
      }
    }
  }
  const added=arrayCopies(source,transforms);
  return {objects:doc.objects.concat(added),show:added,message:added.length+' copies · count includes source'};
}
function advancedPlan(){
  const m=mode(),source=allSelected?doc.objects:[doc.objects[sel]],out=[],show=[],marks=[],edges=[];
  if(m==='Delete smaller than this')return smallerPlan();
  if(layouts.includes(m))return layoutPlan(m,source);
  let removed=0,changed=0;
  for(const obj of doc.objects){
    if(!source.includes(obj)){out.push(obj);continue}
    let pieces;
    if(m==='Reduce points'){
      const tolerance=advancedField('reduceTol')*factor(),angle=advancedField('protectAngle');
      if(tolerance<0||angle<=0||angle>180)throw Error('Use a nonnegative tolerance and a corner angle from 0 to 180° (exclusive of 0).');
      let reduced;
      const others=out.concat(doc.objects.slice(out.length+1));
      if($('limitReduce').checked){
        if(cutMarks.length!==2)return null;
        if(obj.c||cutMarks.some(h=>h.obj!==obj))throw Error('Choose two nodes on one traced contour.');
        const [lo,hi]=cutMarks.map(h=>h.pos).sort((a,b)=>a-b);
        if(lo===hi)throw Error('Choose two distinct nodes.');
        const wrap=obj.closed&&$('wrapReduce').checked;
        const active=wrap?obj.s.slice(hi).concat(obj.s.slice(0,lo)):obj.s.slice(lo,hi);
        const retained=wrap?obj.s.slice(lo,hi):obj.s.slice(hi).concat(obj.s.slice(0,lo));
        const section=reduceContour({s:active,closed:false},others.concat([{s:retained}]),tolerance,angle);
        reduced={...obj,s:wrap?retained.concat(section.s):obj.s.slice(0,lo).concat(section.s,obj.s.slice(hi))};
        if(obj.closed&&reduced.s.length<3)throw Error('Reduction would collapse this closed contour.');
      }else reduced=reduceContour(obj,others,tolerance,angle);
      removed+=obj.s.length-reduced.s.length;
      if(reduced.s.length!==obj.s.length)pieces=[reduced];
    }else if(m==='Reverse direction'){
      if(!obj.c)pieces=[{...obj,s:obj.s.slice().reverse().map(s=>({...s,a:s.b,b:s.a,...(s.h?{h:[...s.h].reverse(),linkedStart:s.linkedEnd,linkedEnd:s.linkedStart}:{}),...(s.k?{k:-s.k}:{})}))}];
    }else{
      if(!cutMarks.length)return null;
      const o=contour(obj);
      const byPoint=m==='Break path'||m==='Change start point'||m==='Scissors'&&cutMarks.length===1&&cutMarks[0].pos!==undefined;
      let hits;
      if(byPoint){
        if(cutMarks[0].obj!==obj){out.push(obj);continue}
        let pos=cutMarks[0].pos;
        if(m==='Change start point'&&!o.closed){
          if(pos!==o.s.length)throw Error('Pick the last endpoint to reverse this open path.');
          pieces=[{...o,s:o.s.slice().reverse().map(s=>({...s,a:s.b,b:s.a,...(s.k?{k:-s.k}:{}),...(s.h?{h:[...s.h].reverse(),linkedStart:s.linkedEnd,linkedEnd:s.linkedStart}: {})}))}];
        }else{
          if(o.closed&&pos===o.s.length)pos=0;
          if(!o.closed&&(pos===0||pos===o.s.length))throw Error('Choose an interior position to break an open path.');
          hits=m==='Break path'?[...new Set(cutMarks.map(h=>o.closed&&h.pos===o.s.length?0:h.pos))].sort((a,b)=>a-b):[pos];
          if(!o.closed&&hits.some(t=>t===0||t===o.s.length))throw Error('Choose interior break positions.');
        }
      }else{
        if(cutMarks.length<2)return null;
        const [a,b]=cutMarks.map(h=>h.p);
        if(len(sub(a,b))<cutEps)throw Error('Choose distinct cut-line endpoints.');
        hits=crossingCuts(o,a,b);
      }
      if(hits?.length){
        if(m==='Cleaver'&&o.closed){
          const result=cleaveClosed(o,hits,cutMarks[0].p,cutMarks[1].p,doc.objects.filter(other=>other!==obj));
          edges.push(...result.edges);pieces=result.pieces;
        }else pieces=cutPieces(o,hits,false);
        if(m==='Change start point')pieces[0].closed=true;
        for(const pos of hits)marks.push(valueAt(o.s[Math.min(Math.floor(pos),o.s.length-1)],pos%1));
      }
    }
    if(pieces){changed++;out.push(...pieces);show.push(...pieces)}else out.push(obj);
  }
  if(!changed)throw Error(m==='Reduce points'?'No removable points within these constraints.':'No eligible crossing or contour in this selection.');
  return {objects:out,show,marks,edges,message:m==='Reduce points'?removed+' redundant nodes removed in preview':changed+' source contours → '+show.length+' result contours'};
}
function renderAdvanced(group,stroke,dotAt){
  const m=mode(),active=advancedModes.includes(m);
  $('advancedPanel').hidden=!active;
  for(const el of document.querySelectorAll('[data-modes]'))el.hidden=!el.dataset.modes.split('|').includes(m);
  if(!active)return;
  $('angleFields').hidden=$('linearStyle').value!=='Distance and angle';$('vectorFields').hidden=!$('angleFields').hidden;
  $('generalRadius').hidden=true;
  $('toggleScope').hidden=m==='Delete smaller than this';
  $('advancedTarget').textContent=allSelected?'All objects':'Selected object';
  $('hint').textContent=m==='Delete smaller than this'?'Pick the reference outline. Red outlines have a smaller enclosed area. Open paths and equal-area objects are kept.':layouts.includes(m)?'Set spacing in display units. Count includes the source. Fit drawing after applying to see distant copies.':
    m==='Reduce points'&&$('limitReduce').checked?'Pick two boundary nodes on the same contour. Both endpoints are protected.':m==='Reduce points'?'Reduce straight trace segments within tolerance. Endpoints, curves, sharp corners and the closed seam are protected.':
    m==='Reverse direction'?'Reverse the traversal of the selected contours.':
    m==='Cleaver'?'Drag a cut line or click its two ends. Closed contours receive closing edges.':
    m==='Scissors'?'Click an outline to cut at one point, or drag a line across the selection. Results are open paths.':
    m==='Break path'?'Click one or more break positions on the same contour. Apply creates independent open ends.':'Click the desired start position on the contour.';
  if(!advancedCache){
    try{advancedCache={result:advancedPlan()}}catch(e){advancedCache={error:e.message}}
  }
  advancedResult=advancedCache.result;
  if(['Cleaver','Scissors'].includes(m)&&cutMarks.length===2)stroke(line(cutMarks[0].p,cutMarks[1].p),'#b34b67',1.5);
  for(const mark of cutMarks)dotAt(mark.p,'#b34b67');
  if(advancedResult){
    for(const obj of advancedResult.show)for(const s of contour(obj).s)stroke(s,m==='Delete smaller than this'?'#bd4135':'#008778',3);
    for(const p of advancedResult.marks||[])dotAt(p,'#ad3b68');
    for(const edge of advancedResult.edges||[])stroke(edge,'#ad3b68',3);
  }
  $('msg').textContent=advancedCache.error||advancedResult?.message||'Choose cut positions';
  $('apply').disabled=!advancedResult||(m==='Delete smaller than this'&&!advancedResult.show.length);
}
function pointMark(hit){
  const obj=doc.objects[hit.oi];
  if(!obj.c)return {p:hit.p,pos:hit.i+hit.t,obj};
  const d=sub(hit.p,obj.c);
  return {p:hit.p,pos:((Math.atan2(d[1],d[0])+tau)%tau)/Math.PI,obj};
}
function advancedDown(e,p,hit){
  if(e.button!==0||!advancedModes.includes(mode()))return false;
  const m=mode();
  if(m==='Cleaver'||m==='Scissors'){
    if(cutMarks.length===1&&cutMarks[0].pos===undefined){cutMarks.push({p});cutDrag=null}
    else{cutMarks=[{p}];cutDrag={start:p,hit};svg.setPointerCapture(e.pointerId)}
  }else if(hit&&m==='Reduce points'&&$('limitReduce').checked){
    const obj=doc.objects[hit.oi];
    if(obj.c)return true;
    if(cutMarks.length===2||cutMarks[0]?.obj!==obj)cutMarks=[];
    let i=hit.i+(hit.t>.5?1:0);
    if(obj.closed)i%=obj.s.length;
    cutMarks.push({obj,pos:i,p:i===obj.s.length?obj.s.at(-1).b:obj.s[i].a});
    sel=hit.oi;allSelected=false;
  }else if(hit){
    sel=hit.oi;allSelected=false;
    if(m==='Break path'){
      const mark=pointMark(hit);
      if(cutMarks[0]?.obj!==mark.obj)cutMarks=[];
      if(!cutMarks.some(h=>Math.abs(h.pos-mark.pos)<1e-8))cutMarks.push(mark);
    }else cutMarks=m==='Change start point'?[pointMark(hit)]:[];
  }
  advancedCache=null;draw();return true;
}
function finishCut(e){
  if(!cutDrag)return;
  const p=world(e),{start,hit}=cutDrag;cutDrag=null;
  if(len(sub(p,start))*scale>4)cutMarks=[{p:start},{p}];
  else if(mode()==='Scissors'&&hit){cutMarks=[pointMark(hit)];if(!allSelected)sel=hit.oi}
  else cutMarks=[{p:start}];
  advancedCache=null;draw();
}

