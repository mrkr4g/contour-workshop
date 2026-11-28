const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const context = {assert};
vm.runInNewContext(fs.readFileSync(__dirname + '/geometry.js','utf8') + `
for(const f of [1,25.4]){
 const a=[-2,4],b=[23.4,4],s=[{a,b,k:-2},{a:b,b:a,k:0.5}];
 const doc=[{closed:true,s},{c:[10,11],r:3,s:[]}];
 const {out,skip}=readDXF(writeDXF(doc,f,.01),f);
 assert.equal(skip.length,0);assert.equal(out.length,2);assert.equal(out[0].closed,true);
 assert.equal(out[0].s.length,2);assert.equal(out[0].s[0].k,-2);assert.equal(out[0].s[1].k,.5);
 assert.ok(len(sub(out[0].s[0].a,a))<1e-10);assert.ok(Math.abs(out[1].r-3)<1e-10);
}
const fil=fillet(line([0,0],[10,0]),line([10,0],[10,10]),3);
assert.ok(Math.abs(arc(fil[1]).r-3)<1e-10);
assert.ok(Math.abs(dot(sub(fil[1].a,arc(fil[1]).c),[1,0]))<1e-10);
assert.throws(()=>fillet(line([0,0],[1,0]),line([1,0],[1,1]),5));
let cubic={a:[0,0],b:[10,0],h:[[0,10],[10,10]]};
assert.ok(flatten(cubic,.01).length>16);
`,context);
console.log('Geometry and R12 checks passed');
