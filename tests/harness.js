// Loads Folio's core (same order as build.py) into Node with jsdom's XML DOM.
const fs=require('fs'),path=require('path'),vm=require('vm');
const {JSDOM}=require('jsdom');
const win=new JSDOM('').window;
for(const k of ['DOMParser','XMLSerializer','Node','Element','document'])globalThis[k]=win[k];
const src=p=>fs.readFileSync(path.join(__dirname,'..','folio',p),'utf8');
const profile=JSON.stringify(JSON.parse(src('defaults.json')));
const tables=JSON.stringify(JSON.parse(src('abbreviations.json')));
const core="'use strict';\nconst profile="+profile+";\n"+src('engine.js')+"\n"+src('recognition.js')+"\n"+src('letter.js')+"\n"+src('citation.js')+"\nconst abbreviations="+tables+";\n"+src('correct.js')+
 "\nglobalThis.__folio={formatDocx,scanCitations,exportCitations,scanCounts,unpack,parseXml,all,children,child,value,attr,W};";
vm.runInThisContext(core,{filename:'folio-core.js'});
const F=globalThis.__folio;
const bytes=f=>new Uint8Array(fs.readFileSync(f));
async function format(file,options){
  const {blob,report}=await F.formatDocx(bytes(file),undefined,undefined,options);
  const out=new Uint8Array(await blob.arrayBuffer());
  const parts=await F.unpack(out);
  const doc=F.parseXml(parts.get('word/document.xml').data);
  const notes=parts.has('word/footnotes.xml')?F.parseXml(parts.get('word/footnotes.xml').data):null;
  const desc=p=>{
    const pp=F.child(p,'pPr');const text=F.all(p,'t').map(t=>t.textContent).join('').trim();
    const runs=F.children(p,'r').filter(r=>F.all(r,'t').some(t=>t.textContent.trim()));
    const rp=r=>F.child(r,'rPr');
    const fonts=runs.map(r=>{const f=F.child(rp(r),'rFonts');return f?f.getAttributeNS(f.namespaceURI,'ascii'):null});
    const sp=F.child(pp,'spacing'),ind=F.child(pp,'ind');
    return {text,style:F.value(pp,'pStyle'),jc:F.value(pp,'jc'),before:sp&&sp.getAttributeNS(sp.namespaceURI,'before'),after:sp&&sp.getAttributeNS(sp.namespaceURI,'after'),
      first:ind&&ind.getAttributeNS(ind.namespaceURI,'firstLine'),sizes:runs.map(r=>F.value(rp(r),'sz')),fonts,
      italic:runs.length&&runs.every(r=>F.child(rp(r),'i')&&F.value(rp(r),'i')!=='0'),
      smallCaps:runs.some(r=>F.value(rp(r),'smallCaps')==='1'),caps:runs.some(r=>F.value(rp(r),'caps')==='1')};
  };
  const paras=F.all(doc,'p').filter(p=>p.parentNode.localName==='body').map(desc).filter(d=>d.text);
  const pg=F.all(doc,'pgSz')[0];
  return {report,paras,page:[pg.getAttributeNS(pg.namespaceURI,'w'),pg.getAttributeNS(pg.namespaceURI,'h')],
    noteParas:notes?F.all(notes,'footnote').filter(n=>!n.getAttributeNS(n.namespaceURI,'type')||n.getAttributeNS(n.namespaceURI,'type')==='normal').map(n=>F.all(n,'p').map(desc)[0]):[],
    xml:new TextDecoder().decode(parts.get('word/document.xml').data), settingsXml:parts.has('word/settings.xml')?new TextDecoder().decode(parts.get('word/settings.xml').data):'', out, stylesXml:new TextDecoder().decode(parts.get('word/styles.xml').data)};
}
async function scan(file){
  const st=await F.scanCitations(bytes(file));
  const note=w=>{const m=/ID (\d+)/.exec(w);return m?+m[1]:'body'};
  return {state:st,counts:F.scanCounts(st),
    changes:st.changes.map(c=>({note:note(c.where),type:c.type,before:c.before,after:c.after,style:c.styleChange?c.style:null,token:c.token})),
    flags:st.flags.map(f=>({note:note(f.where),reason:f.reason}))};
}
async function applied(file){
  const st=await F.scanCitations(bytes(file));
  const blob=await F.exportCitations(st);
  const parts=await F.unpack(new Uint8Array(await blob.arrayBuffer()));
  const notes=F.parseXml(parts.get('word/footnotes.xml').data);
  const out={};
  for(const n of F.all(notes,'footnote')){
    const id=n.getAttributeNS(n.namespaceURI,'id');if(+id<1)continue;
    out[id]=F.all(n,'r').map(r=>{const t=F.all(r,'t').map(x=>x.textContent).join('');if(!t)return '';const rp=F.child(r,'rPr');
      const f=[F.child(rp,'i')&&F.value(rp,'i')!=='0'?'i':'',F.value(rp,'smallCaps')==='1'?'sc':''].filter(Boolean).join('+');return f?'['+f+':'+t+']':t}).join('');
  }
  return out;
}
module.exports={F,format,scan,applied};
