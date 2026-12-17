const fs=require('fs');eval(fs.readFileSync(__dirname+'/sim.js','utf8')+`
const assert=require('assert');
const g=simulate(buildPlan());console.log('grid',g.stats);
assert.equal(g.stats.cuts,0);assert.equal(g.stats.blocked,0);
const check=(r,lap)=>{let min=99,bad=0;for(const w of r.walls)for(let c=0;c<COURSES;c++){
 const len=w.courses[c].reduce((s,u)=>s+u.b-u.a,0),want=solids(w,c).reduce((s,[a,b])=>s+b-a,0);assert(Math.abs(len-want)<1e-6,w.id+c);
 for(const u of w.courses[c]){if(u.b-u.a>17.5)bad++;}
 if(c){const ends=c=>new Set(solids(w,c).flat());const j=c=>w.courses[c].slice(1).map(u=>u.a).filter(x=>!ends(c).has(x));
 for(const x of j(c))for(const y of j(c-1))min=Math.min(min,Math.abs(x-y));}}return{min,bad}};
console.log(check(g));

const pct=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor(p*(a.length-1))];
const run=(make,flex,n=1000)=>{const rs=[];let m=99,b=0;for(let s=1;s<=n;s++){const r=simulate(make(s),flex),k=check(r);m=Math.min(m,k.min);b+=k.bad;rs.push({seed:s,...r.stats})}console.log('lap',m,'oversize',b);return rs};
const zero=()=>0,sum=rs=>Object.fromEntries(['cuts','wasteTossed','wasteReused','bought','units','half'].map(k=>[k,[0,.05,.5,.95,1].map(p=>+pct(rs.map(r=>r[k]),p).toFixed(1))]));
const main=run(offGrid,0.125);const S=sum(main);
const extra={strict:sum(run(offGrid,0,50)),wallsOnly:sum(run(s=>buildPlan(nudger(s),zero),0.125)),openingsOnly:sum(run(s=>buildPlan(zero,nudger(s)),0.125))};
const typical=main.filter(r=>r.cuts===S.cuts[2]).sort((a,b)=>Math.abs(a.wasteTossed-S.wasteTossed[2])-Math.abs(b.wasteTossed-S.wasteTossed[2]))[0];
console.log(S,extra,typical);
fs.writeFileSync(__dirname+'/results.json',JSON.stringify({summary:S,extra,typical,cuts:main.map(r=>r.cuts),counts:main.map(r=>countsOf(r).map(n=>+n.toFixed(2)))}));
`)
