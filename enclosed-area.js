// Split curves into y-monotone branches. Within each horizontal strip, alternating
// intersections bound the filled intervals, including on self-crossing paths.
function areaBranches(span){
  const cuts=[0,1];
  let at;
  if(span.k){
    const c=arc(span);
    at=t=>{const w=c.ang+c.sweep*t;return add(c.c,mul([Math.cos(w),Math.sin(w)],c.r))};
    for(const w of [Math.PI/2,3*Math.PI/2]){
      const t=(((w-c.ang)*Math.sign(c.sweep)%tau+tau)%tau)/Math.abs(c.sweep);
      if(t>0&&t<1)cuts.push(t);
    }
  }else if(span.h){
    const [a,b,c,d]=[span.a,...span.h,span.b].map(v=>v[1]);
    cuts.push(...roots01([b-a,2*(c-2*b+a),d-3*c+3*b-a]).filter(t=>t>0&&t<1));
    at=t=>{const u=1-t;return [0,1].map(i=>u*u*u*span.a[i]+3*u*u*t*span.h[0][i]+3*u*t*t*span.h[1][i]+t*t*t*span.b[i])};
  }else at=t=>mix(span.a,span.b,t);
  cuts.sort((a,b)=>a-b);
  const parts=[];
  for(let j=1;j<cuts.length;j++){
    const lo=cuts[j-1],hi=cuts[j],a=lo===0?span.a:at(lo),b=hi===1?span.b:at(hi);
    if(a[1]===b[1])continue;
    parts.push({min:Math.min(a[1],b[1]),max:Math.max(a[1],b[1]),x(y){
      if(y===a[1])return a[0];if(y===b[1])return b[0];
      if(!span.k&&!span.h)return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);
      let l=lo,r=hi;
      for(let n=0;n<48;n++){const m=(l+r)/2;if((at(m)[1]<y)===(a[1]<b[1]))l=m;else r=m}
      return at((l+r)/2)[0];
    }});
  }
  return parts;
}
function enclosedArea(o){
  if(o.c)return Math.PI*o.r*o.r;
  if(!o.closed||!o.s.length)return null;
  const parts=o.s.flatMap(areaBranches), levels=[...new Set(parts.flatMap(p=>[p.min,p.max]))].sort((a,b)=>a-b);
  let total=0;
  for(let i=1;i<levels.length;i++){
    const bottom=levels[i-1],top=levels[i],height=top-bottom;
    const active=parts.filter(p=>p.min<=bottom&&p.max>=top);
    const width=y=>{
      const x=active.map(p=>p.x(y)).sort((a,b)=>a-b);
      let sum=0;for(let j=1;j<x.length;j+=2)sum+=x[j]-x[j-1];return sum;
    };
    // A cosine substitution removes the square-root singularity at circle extrema.
    function density(t){
      if(t===0||t===1)return 0;
      const a=Math.PI*t;return width(bottom+height*Math.sin(a/2)**2)*height*Math.PI*Math.sin(a)/2;
    }
    function integrate(a,b,fa,fm,fb,estimate,eps,depth){
      const m=(a+b)/2,l=density((a+m)/2),r=density((m+b)/2);
      const left=(m-a)*(fa+4*l+fm)/6,right=(b-m)*(fm+4*r+fb)/6,delta=left+right-estimate;
      if(!depth||Math.abs(delta)<=15*eps)return left+right+delta/15;
      return integrate(a,m,fa,l,fm,left,eps/2,depth-1)+integrate(m,b,fm,r,fb,right,eps/2,depth-1);
    }
    const mid=density(.5),est=4*mid/6;
    total+=integrate(0,1,0,mid,0,est,Math.max(1e-16,Math.abs(est)*1e-10),19);
  }
  return total;
}
function smallerPlan(){
  const reference=doc.objects[sel];
  if(!reference||allSelected)throw Error('Pick one closed reference object.');
  const area=enclosedArea(reference);
  if(!(area>0))throw Error('The reference needs a positive enclosed area. Pick a closed contour or circle.');
  const show=[],objects=[];
  for(const o of doc.objects){
    const size=o===reference?area:enclosedArea(o);
    if(size!==null&&area-size>area*1e-9)show.push(o);else objects.push(o);
  }
  const label=(area/factor()**2).toLocaleString(undefined,{maximumSignificantDigits:8})+' '+$('units').value+'²';
  return {objects,show,message:'Reference '+label+' · '+show.length+' smaller closed objects marked for deletion'};
}
