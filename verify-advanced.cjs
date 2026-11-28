const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const context={assert};
vm.runInNewContext(['geometry.js','advanced-geometry.js'].map(f=>fs.readFileSync(__dirname+'/'+f,'utf8')).join('\n')+`
const square={closed:true,s:[[0,0],[10,0],[10,10],[0,10]].map((a,i,v)=>line(a,v[(i+1)%4]))};
const cuts=crossingCuts(square,[5,-1],[5,11]);assert.deepEqual(cuts,[.5,2.5]);
for(const closed of [false,true]){
 const out=cutPieces(square,cuts,closed);assert.equal(out.length,2);
 assert.ok(out.every(o=>o.closed===closed));
 if(closed)for(const o of out)assert.deepEqual(o.s[0].a,o.s.at(-1).b);
}
const circle=contour({c:[0,0],r:4,s:[]});
assert.equal(crossingCuts(circle,[-10,4],[10,4]).length,0);
assert.equal(crossingCuts(circle,[-10,0],[10,0]).length,2);
const cubic={closed:false,s:[{a:[0,-1],b:[10,1],h:[[2,4],[8,-4]]}]};
const roots=crossingCuts(cubic,[-1,0],[11,0]);assert.equal(roots.length,3);
const parts=cutPieces(cubic,roots,false);assert.equal(parts.length,4);
assert.ok(parts.every(o=>o.s[0].h));assert.deepEqual(parts[3].s.at(-1).b,cubic.s[0].b);
const path={closed:false,s:[line([0,0],[1,.01]),line([1,.01],[2,0]),line([2,0],[3,0])]};
assert.equal(reduceContour(path,[],.02,25).s.length,1);
assert.equal(reduceContour(path,[],.001,25).s.length,3);
const obstacle={closed:false,s:[line([1,-.005],[1,.005])]};
assert.equal(reduceContour(path,[obstacle],.02,25).s.length,3);
const copy=arrayCopies([circle,cubic],[{angle:Math.PI/2,pivot:[0,0]}]);assert.equal(copy[0].s[0].k,1);
assert.ok(len(sub(copy[1].s[0].h[0],[-4,2]))<1e-9);
`,context);
console.log('Cuts, reduction, and rigid copy checks passed');
