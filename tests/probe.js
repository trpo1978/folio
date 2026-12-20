const {format,scan}=require('./harness');
(async()=>{for(const f of process.argv.slice(2)){const r=await scan(f);console.log(f,r.counts);for(const c of r.changes)console.log(' ',c.note,c.type,'|',c.before,'→',c.after,c.style||'');for(const x of r.flags)console.log('  FLAG',x.note,x.reason);}})().catch(e=>{console.error(e);process.exit(1)});
