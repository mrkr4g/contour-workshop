const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mul=(a,k)=>a.map(x=>x*k), len=a=>Math.hypot(...a), unit=a=>mul(a,1/len(a)), mix=(a,b,t)=>add(a,mul(sub(b,a),t)), cross=(a,b)=>a[0]*b[1]-a[1]*b[0], dot=(a,b)=>a[0]*b[0]+a[1]*b[1], normal=a=>[-a[1],a[0]], line=(a,b)=>({a,b}), tau=2*Math.PI;
function arc(s){let d=sub(s.b,s.a),c=add(mix(s.a,s.b,.5),mul(normal(d),(1/s.k-s.k)/4));return {c,r:len(sub(s.a,c)),ang:Math.atan2(s.a[1]-c[1],s.a[0]-c[0]),sweep:4*Math.atan(s.k)}}
function split(s,t){let p=mix(s.a,s.b,t);if(s.h){let [u,v]=s.h,A=mix(s.a,u,t),B=mix(u,v,t),C=mix(v,s.b,t),D=mix(A,B,t),E=mix(B,C,t);p=mix(D,E,t);return [{a:s.a,b:p,h:[A,D],...(s.linkedStart?{linkedStart:true}:{})},{a:p,b:s.b,h:[E,C],...(s.linkedEnd?{linkedEnd:true}:{})}]}if(s.k){let {c,r,ang,sweep}=arc(s),w=ang+sweep*t;p=add(c,mul([Math.cos(w),Math.sin(w)],r));return [{a:s.a,b:p,k:Math.tan(sweep*t/4)},{a:p,b:s.b,k:Math.tan(sweep*(1-t)/4)}]}return [line(s.a,p),line(p,s.b)]}
function flatten(s,e){if(!(e>0))throw Error('Enter a positive approximation tolerance.');if(!s.h)return [s];let d=sub(s.b,s.a),dist=p=>len(sub(p,mix(s.a,s.b,Math.max(0,Math.min(1,dot(sub(p,s.a),d)/(dot(d,d)||1))))));if(s.h.every(p=>dist(p)<=e))return [line(s.a,s.b)];return split(s,.5).flatMap(x=>flatten(x,e))}
function fillet(a,b,r){if(a.k||b.k||a.h||b.h)throw Error('Pick a corner between two straight legs.');let u=unit(sub(a.b,a.a)),v=unit(sub(b.b,b.a)),turn=Math.atan2(cross(u,v),dot(u,v)),t=r*Math.tan(Math.abs(turn)/2);if(!(r>0&&t>1e-9&&t<Math.min(len(sub(a.a,a.b)),len(sub(b.a,b.b)))))throw Error('Radius cannot fit this corner.');let p=sub(a.b,mul(u,t)),q=add(b.a,mul(v,t));return [line(a.a,p),{a:p,b:q,k:Math.tan(turn/4)},line(q,b.b)]}
function readDXF(str,f){let rows=str.replace(/^\uFEFF/,'').trim().split(/\r?\n/),out=[],skip=new Set(),records=[],rec,section=false;for(let i=0;i<rows.length;i+=2){let k=+rows[i],v=rows[i+1]?.trim();if(k===0){rec={type:v,data:[]};records.push(rec)}else if(rec)rec.data.push([k,v])}for(let i=0;i<records.length;i++){let {type,data}=records[i],get=(k,d=0)=>+(data.find(x=>x[0]===k)?.[1]??d),pt=k=>[get(k)*f,get(k+10)*f],obj={layer:data.find(x=>x[0]===8)?.[1]||'0',s:[],closed:false};if(type==='SECTION'){section=data.some(x=>x[1]==='ENTITIES');continue}if(type==='ENDSEC'){section=false;continue}if(!section)continue;if(type==='CIRCLE'){obj.c=pt(10);obj.r=get(40)*f}else if(type==='LINE')obj.s=[line(pt(10),pt(11))];else if(type==='ARC'){let c=pt(10),r=get(40)*f,w=get(50)*Math.PI/180,d=((get(51)-get(50)+360)%360)*Math.PI/180,P=a=>add(c,mul([Math.cos(a),Math.sin(a)],r));obj.s=[{a:P(w),b:P(w+d),k:Math.tan(d/4)}]}else if(['POLYLINE','LWPOLYLINE'].includes(type)){obj.closed=!!(get(70)&1);let vs=[],v;if(type==='POLYLINE'){while(records[i+1]?.type==='VERTEX'){data=records[++i].data;vs.push({p:pt(10),k:get(42)})}}else for(let [k,n] of data){if(k===10){v={p:[+n*f,0]};vs.push(v)}if(k===20)v.p[1]=+n*f;if(k===42)v.k=+n}if(obj.closed&&vs.length>1&&len(sub(vs[0].p,vs.at(-1).p))<1e-10)vs.pop();obj.s=vs.slice(0,obj.closed?vs.length:-1).map((v,j)=>({a:v.p,b:vs[(j+1)%vs.length].p,k:v.k||0}))}else{if(type!=='SEQEND')skip.add(type);continue}if(obj.c||obj.s.length)out.push(obj)}return {out,skip:[...skip]}}
function writeDXF(objects, factor, tolerance) {
  if (!objects.length) throw Error('The drawing contains no objects.');
  const pairs = [];
  const emit = (...items) => pairs.push(...items);
  const point = (p) => {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))
      throw Error('An object has invalid coordinates.');
    emit(10,p[0]/factor,20,p[1]/factor,30,0);
  };
  const layers = new Set(['0', ...objects.map(o=>o.layer||'0')]);
  for(const layer of layers) {
    if(typeof layer!=='string'||/[\r\n]/.test(layer)) throw Error('Invalid layer name.');
  }
  emit(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1009',9,'$INSBASE');
  point([0,0]);
  emit(9,'$LUNITS',70,2,9,'$LUPREC',70,6,0,'ENDSEC');
  emit(0,'SECTION',2,'TABLES',0,'TABLE',2,'LTYPE',70,1,
       0,'LTYPE',2,'CONTINUOUS',70,0,3,'Solid line',72,65,73,0,40,0,0,'ENDTAB');
  emit(0,'TABLE',2,'LAYER',70,layers.size);
  for(const layer of layers) emit(0,'LAYER',2,layer,70,0,62,7,6,'CONTINUOUS');
  emit(0,'ENDTAB',0,'ENDSEC',0,'SECTION',2,'BLOCKS',0,'ENDSEC',0,'SECTION',2,'ENTITIES');
  for(const object of objects){
    const layer=object.layer||'0';
    if(object.c){
      if(!(object.r>0 && Number.isFinite(object.r))) throw Error('Invalid circle radius.');
      emit(0,'CIRCLE',8,layer);point(object.c);emit(40,object.r/factor);
      continue;
    }
    if(!object.s?.length) throw Error('An empty contour cannot be exported.');
    emit(0,'POLYLINE',8,layer,66,1);point([0,0]);emit(70,object.closed?1:0);
    function vertex(p,k){
      emit(0,'VERTEX',8,layer);point(p);emit(70,0);
      if(k)emit(42,k);
    }
    for(const span of object.s){
      if(span.k!==undefined&&!Number.isFinite(span.k))throw Error('Invalid arc bulge.');
      for(const segment of flatten(span,tolerance))vertex(segment.a,segment.k);
    }
    if(!object.closed)vertex(object.s.at(-1).b,0);
    emit(0,'SEQEND',8,layer);
  }
  emit(0,'ENDSEC',0,'EOF');
  return pairs.map((value,i)=>i%2?String(value):String(value).padStart(3)).join('\r\n')+'\r\n';
}

