// Match the pixel polyline and the fitted segment by normalized travel distance.
// On each original edge the cubic-minus-line is itself a cubic. Its control
// polygon bounds its displacement over the full interval, including between nodes.
function fitTraceRange(points,lo,hi,tolerance){
  const a=points[lo],b=points[hi],chord=sub(b,a);
  if(hi===lo+1)return line(a,b);
  if(len(chord)===0)return null;
  const distances=[0];
  let total=0;
  for(let i=lo+1;i<=hi;i++){
    total+=len(sub(points[i],points[i-1]));distances.push(total);
  }
  let lineOK=true,aa=0,ab=0,bb=0,r1=[0,0],r2=[0,0];
  for(let j=1;j<distances.length-1;j++){
    const t=distances[j]/total,u=1-t,p=points[lo+j];
    const residual=sub(p,mix(a,b,t));
    if(len(residual)>tolerance)lineOK=false;
    const w1=3*u*u*t,w2=3*u*t*t;
    aa+=w1*w1;ab+=w1*w2;bb+=w2*w2;
    r1=add(r1,mul(residual,w1));r2=add(r2,mul(residual,w2));
  }
  if(lineOK)return line(a,b);
  if(hi-lo<3)return null;
  const det=aa*bb-ab*ab;
  if(det<=1e-12*aa*bb)return null;
  const h1=add(mix(a,b,1/3),mul(sub(mul(r1,bb),mul(r2,ab)),1/det));
  const h2=add(mix(a,b,2/3),mul(sub(mul(r2,aa),mul(r1,ab)),1/det));
  const curve={a,b,h:[h1,h2]};
  let remaining=curve;
  for(let j=1;j<distances.length;j++){
    let part=remaining;
    if(j<distances.length-1){
      const t=(distances[j]-distances[j-1])/(total-distances[j-1]);
      [part,remaining]=split(remaining,t);
    }
    const p=points[lo+j-1],q=points[lo+j];
    if(len(sub(part.b,q))>tolerance||len(sub(part.h[0],mix(p,q,1/3)))>tolerance||
       len(sub(part.h[1],mix(p,q,2/3)))>tolerance)return null;
  }
  return curve;
}
function fitTraceLoop(vertices,tolerance,pixelSize){
  const n=vertices.length;
  if(!tolerance||n<=4)return vertices.map((a,i)=>line(a,vertices[(i+1)%n]));
  const points=vertices.concat([vertices[0]]),anchors=[0];
  // Keep well-resolved corners, while allowing individual pixel steps to smooth.
  const leg=Math.max(2*tolerance,1.5*pixelSize);
  for(let i=1;i<n;i++){
    const u=sub(points[i],points[i-1]),v=sub(points[i+1],points[i]);
    if(Math.min(len(u),len(v))>leg&&dot(u,v)<.5*len(u)*len(v))anchors.push(i);
  }
  if(anchors.length<3)anchors.push(Math.floor(n/3),Math.floor(2*n/3));
  const stops=[...new Set(anchors)].sort((a,b)=>a-b).concat(n),spans=[];
  function fit(lo,hi){
    const segment=fitTraceRange(points,lo,hi,tolerance);
    if(segment){spans.push(segment);return}
    const middle=Math.floor((lo+hi)/2);
    fit(lo,middle);fit(middle,hi);
  }
  for(let j=1;j<stops.length;j++)fit(stops[j-1],stops[j]);
  return spans;
}
