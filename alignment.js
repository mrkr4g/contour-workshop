function scanAlignment(image, [a,b,p,q]) {
  const source=sub(q,p), target=sub(b,a);
  const ratio=len(target)/len(source);
  const angle=Math.atan2(cross(source,target),dot(source,target));
  const offset=sub([image.x,image.y],p);
  const rotated=add(mul(offset,Math.cos(angle)),mul(normal(offset),Math.sin(angle)));
  const [x,y]=add(a,mul(rotated,ratio));
  return {...image,x,y,scale:image.scale*ratio,angle:image.angle+angle*180/Math.PI};
}
function pickAlignment(point,hit){
  const image=doc.image, step=scanPoints.length;
  if(!image){notice='Load a scan first.';return}
  if(step<2){
    if(!hit){notice='Click a point on a DXF outline.';return}
    point=hit.p;
  }else{
    if(!$('visible').checked){notice='Show the scan to pick its landmarks.';return}
    const offset=sub(point,[image.x,image.y]), angle=image.angle*Math.PI/180;
    const u=dot(offset,[Math.cos(angle),Math.sin(angle)])/image.scale;
    const v=dot(offset,[Math.sin(angle),-Math.cos(angle)])/image.scale;
    if(u<0||v<0||u>image.w||v>image.h){notice='Click inside the scan.';return}
  }
  if(step%2===1 && len(sub(point,scanPoints[step-1]))*scale<2){
    notice='Choose a distinct second point. Widely spaced points improve accuracy.';return
  }
  scanPoints.push(point);
  notice='';
  if(scanPoints.length===4){
    const aligned=scanAlignment(image,scanPoints);
    snapshot();doc.image=aligned;reset();$('mode').value='Object';
    notice='Scan aligned to both DXF points.';
  }
}
