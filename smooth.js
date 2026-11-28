function endpointDirection(span,end){
  const at=end?span.b:span.a;
  if(span.k)return unit(mul(normal(sub(at,arc(span).c)),Math.sign(span.k)));
  const points=span.h?(end?[span.h[1],span.h[0],span.a]:[...span.h,span.b]):[end?span.a:span.b];
  for(const point of points){
    const d=end?sub(at,point):sub(point,at);
    if(len(d)>1e-12)return unit(d);
  }
  throw Error('Choose a span with a defined tangent.');
}
function smoothReplacement(a,b,u,v,r,free,opposite){
  if(!(r>0&&Number.isFinite(r)))throw Error('Enter a positive diameter.');
  const chord=sub(b,a), length=len(chord);
  const turn=Math.abs(cross(u,v))<1e-9 && dot(u,v)<0
    ? Math.sign(cross(u,chord))*Math.PI : Math.atan2(cross(u,v),dot(u,v));
  if(free){
    if(2*r<length-1e-10)throw Error('Diameter must be at least the endpoint distance.');
    const half=length/2, height=Math.sqrt(Math.max(0,(r-half)*(r+half)));
    return [{a,b,k:(opposite?-1:1)*half/(r+height)}];
  }
  // The circle center lies on each forward tangent offset by its signed radius.
  const sign=Math.sign(turn), offset=mul(sub(normal(v),normal(u)),sign*r);
  const delta=add(chord,offset), determinant=cross(u,v);
  let lead,tail;
  if(Math.abs(determinant)<1e-9){
    if(dot(u,v)>0||Math.abs(cross(delta,u))>1e-7||!sign)
      throw Error('These tangents need another diameter or the Fixed endpoints option.');
    lead=Math.max(0,dot(delta,u));tail=Math.max(0,-dot(delta,u));
  }else{
    lead=cross(delta,v)/determinant;tail=cross(u,delta)/determinant;
  }
  if(Math.min(lead,tail)<-1e-8)throw Error('This diameter cannot join both tangents. Try a smaller diameter or Fixed endpoints.');
  const p=lead>1e-8?add(a,mul(u,lead)):a,q=tail>1e-8?sub(b,mul(v,tail)):b;
  if(len(sub(q,p))<1e-9)throw Error('The selected flanks do not define an arc.');
  return [...(p===a?[]:[line(a,p)]),{a:p,b:q,k:Math.tan(turn/4)},...(q===b?[]:[line(q,b)])];
}

