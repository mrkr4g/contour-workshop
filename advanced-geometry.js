const cutEps=1e-9;
function contour(o){
  if(!o.c)return o;
  const a=add(o.c,[o.r,0]),b=sub(o.c,[o.r,0]);
  const {c,r,...meta}=o;
  return {...meta,closed:true,s:[{a,b,k:1},{a:b,b:a,k:1}]};
}
function valueAt(s,t){return t<=0?s.a:t>=1?s.b:split(s,t)[0].b}
function roots01(coeff){
  const a=coeff.slice();
  while(a.length>1&&Math.abs(a.at(-1))<1e-12)a.pop();
  if(a.length===1)return [];
  if(a.length===2){const t=-a[0]/a[1];return t>=0&&t<=1?[t]:[]}
  const stops=[0,...roots01(a.slice(1).map((v,i)=>v*(i+1))),1], roots=[];
  const f=t=>a.reduceRight((sum,v)=>sum*t+v,0);
  for(let i=0;i<stops.length;i++){
    let lo=stops[i],hi=stops[i+1],v=f(lo);
    if(Math.abs(v)<1e-9)roots.push(lo);
    if(hi===undefined||v*f(hi)>=0)continue;
    for(let j=0;j<54;j++){const mid=(lo+hi)/2;if(v*f(mid)>0)lo=mid;else hi=mid}
    roots.push((lo+hi)/2);
  }
  return roots;
}
function lineHits(s,a,b){
  const d=sub(b,a),L=len(d),u=unit(d),side=p=>cross(u,sub(p,a));
  let roots;
  if(s.k){
    const circle=arc(s),h=side(circle.c),along=dot(sub(circle.c,a),u);
    if(Math.abs(h)>circle.r+cutEps)return [];
    const half=Math.sqrt(Math.max(0,circle.r*circle.r-h*h));
    roots=[along-half,along+half].map(x=>{
      const v=sub(add(a,mul(u,x)),circle.c),w=Math.atan2(v[1],v[0])-circle.ang;
      const travel=((w*Math.sign(circle.sweep)%tau)+tau)%tau;
      return travel/Math.abs(circle.sweep);
    });
  }else{
    const z=[s.a,...(s.h||[]),s.b].map(side);
    if(z.every(v=>Math.abs(v)<cutEps)){
      const x=[s.a,...(s.h||[]),s.b].map(p=>dot(sub(p,a),u));
      if(Math.min(...x)<L&&Math.max(...x)>0)throw Error('Cut overlaps an edge. Move the cut line slightly.');
      return [];
    }
    roots=roots01(s.h?[z[0],3*(z[1]-z[0]),3*(z[2]-2*z[1]+z[0]),z[3]-3*z[2]+3*z[1]-z[0]]:[z[0],z[1]-z[0]]);
  }
  return roots.filter(t=>t>=-cutEps&&t<=1+cutEps).filter(t=>{
    const x=dot(sub(valueAt(s,t),a),u);return x>=-cutEps&&x<=L+cutEps;
  });
}
function crossingCuts(o,a,b){
  const n=o.s.length,hits=[],d=unit(sub(b,a));
  for(let i=0;i<n;i++)for(let t of lineHits(o.s[i],a,b)){
    if(t<1e-8)t=0;if(t>1-1e-8)t=1;
    let pos=i+t;if(o.closed&&pos===n)pos=0;
    if(!o.closed&&(pos===0||pos===n))continue;
    const point=valueAt(o.s[i],t);
    function near(step){
      const z=(pos+step+n)%n,index=Math.floor(z);
      return cross(d,sub(valueAt(o.s[index],z-index),point));
    }
    const tiny=Math.min(.00001,...(!o.closed?[pos/2,(n-pos)/2]:[]));
    if(near(-tiny)*near(tiny)<0)hits.push(pos);
  }
  return hits.sort((x,y)=>x-y).filter((x,i,list)=>!i||x-list[i-1]>1e-8);
}
function cutPieces(o,positions,close){
  const groups=[[]],push=s=>groups.at(-1).push(s);
  for(let i=0;i<o.s.length;i++){
    if(i&&positions.includes(i))groups.push([]);
    let s=o.s[i],last=0;
    for(const pos of positions.filter(p=>p>i&&p<i+1)){
      const t=pos-i,[left,right]=split(s,(t-last)/(1-last));
      push(left);groups.push([]);s=right;last=t;
    }
    push(s);
  }
  if(o.closed&&!positions.includes(0)&&groups.length>1)groups[0]=groups.pop().concat(groups[0]);
  return groups.map(spans=>{
    if(close)spans.push(line(spans.at(-1).b,spans[0].a));
    return {...o,s:spans,closed:close};
  });
}
function spanBox(s){
  const pts=[s.a,s.b,...(s.h||[])];if(s.k){const {c,r}=arc(s);pts.push(sub(c,[r,r]),add(c,[r,r]))}
  return [0,1].flatMap(i=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))]);
}
const boxesTouch=(a,b)=>a[0]<=b[1]&&a[1]>=b[0]&&a[2]<=b[3]&&a[3]>=b[2];
function reduceContour(o,others,tol,corner){
  if(o.c)return o;
  const external=others.flatMap(ob=>contour(ob).s.map(spanBox));
  const runs=o.s.map(s=>({s,pts:[s.a,s.b]}));
  for(let i=0;i<runs.length-1;){
    const A=runs[i],B=runs[i+1],a=A.s.a,b=B.s.b,m=A.s.b;
    if(A.s.h||B.s.h||A.s.k||B.s.k||o.closed&&runs.length<=3){i++;continue}
    const incoming=unit(sub(m,A.pts.at(-2))),outgoing=unit(sub(B.pts[1],m));
    const points=A.pts.concat(B.pts.slice(1)),axis=sub(b,a),L=len(axis),u=unit(axis);
    let last=-Infinity;
    const safe=points.every(p=>{
      const x=dot(sub(p,a),u),ok=x>=last-1e-12&&Math.abs(cross(u,sub(p,a)))<=tol;
      last=x;return ok;
    });
    if(!(L>cutEps&&safe&&dot(incoming,outgoing)>Math.cos(corner*Math.PI/180))){i++;continue}
    // The changed region is the triangle between the old legs and new chord.
    const box=spanBox({a,b,h:[m]});
    const blocked=external.some(other=>boxesTouch(box,other))||runs.some(({s},j)=>{
      if(j===i||j===i+1)return false;
      if(!boxesTouch(box,spanBox(s)))return false;
      const prev=j===i-1||(o.closed&&i===0&&j===runs.length-1);
      const next=j===i+2||(o.closed&&i+2===runs.length&&j===0);
      if((prev||next)&&!s.h&&!s.k){
        const far=prev?s.a:s.b,vertex=prev?a:b,adj=sub(far,vertex);
        const edges=[sub(m,vertex),sub(prev?b:a,vertex)];
        if(edges.every(v=>dot(v,adj)<0))return false;
      }
      return true;
    });
    if(blocked){i++;continue}
    runs.splice(i,2,{s:line(a,b),pts:points});
  }
  return {...o,s:runs.map(run=>run.s)};
}
function arrayCopies(sources,transforms){
  return transforms.flatMap(({angle=0,pivot=[0,0],delta=[0,0]})=>{
    const c=Math.cos(angle),s=Math.sin(angle);
    const move=p=>{const [x,y]=sub(p,pivot);return add(add(pivot,delta),[c*x-s*y,s*x+c*y])};
    return sources.map(o=>o.c?{...o,c:move(o.c)}:{...o,s:o.s.map(span=>{
      const copy={...span,a:move(span.a),b:move(span.b)};
      if(span.h)copy.h=span.h.map(move);return copy;
    })});
  });
}
function cleaveClosed(o,hits,a,b,others){
  if(hits.length%2)throw Error('Extend the cut line completely across the contour.');
  const runs=cutPieces(o,hits,false),direction=unit(sub(b,a));
  const ordered=runs.map((run,i)=>({i,p:run.s[0].a})).sort((x,y)=>dot(sub(x.p,y.p),direction));
  const mate=[];
  for(let j=0;j<ordered.length;j+=2){
    const left=ordered[j],right=ordered[j+1];
    if(len(sub(left.p,right.p))<cutEps)throw Error('Ambiguous coincident crossings.');
    for(const other of others)if(contour(other).s.some(s=>lineHits(s,left.p,right.p).length))
      throw Error('Closing edge crosses another contour. Move the cut clear of nested boundaries.');
    mate[left.i]=right.i;mate[right.i]=left.i;
  }
  const used=new Set(),pieces=[],edges=[];
  for(let i=0;i<runs.length;i++){
    if(used.has(i))continue;
    const spans=[];let j=i;
    do{
      used.add(j);
      const run=runs[j].s;for(const s of run)spans.push(s);
      j=mate[(j+1)%runs.length];
      const edge=line(run.at(-1).b,runs[j].s[0].a);
      spans.push(edge);edges.push(edge);
    }while(j!==i);
    pieces.push({...o,s:spans,closed:true});
  }
  return {pieces,edges};
}
function exactSpanBox(s){
  const pts=[s.a,s.b];
  if(s.k){
    const c=arc(s);
    for(let i=0;i<4;i++){
      const w=i*Math.PI/2;
      const travel=((w-c.ang)*Math.sign(c.sweep)%tau+tau)%tau;
      if(travel<=Math.abs(c.sweep))pts.push(add(c.c,mul([Math.cos(w),Math.sin(w)],c.r)));
    }
  }else if(s.h){
    for(let axis=0;axis<2;axis++){
      const [a,b,c,d]=[s.a,...s.h,s.b].map(p=>p[axis]);
      for(const t of roots01([b-a,2*(a-2*b+c),-a+3*b-3*c+d]))pts.push(valueAt(s,t));
    }
  }
  return [0,1].flatMap(i=>[Math.min(...pts.map(p=>p[i])),Math.max(...pts.map(p=>p[i]))]);
}
