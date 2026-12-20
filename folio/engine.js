'use strict';
// ZIP32 with stored or raw DEFLATE parts. Validate before any edits.
const MB = 1048576, encoder = new TextEncoder(), decoder = new TextDecoder('utf-8',{fatal:true});
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const STRICT='http://purl.oclc.org/ooxml/wordprocessingml/main';
const wordSpace=ns=>ns===W||ns===STRICT;
const saveAdvice='In Word, save a separate copy as Word Document (.docx) and try that copy.';
function validateWordPart(root,kind,space) {
  const label=({document:'main text',styles:'styles',footnotes:'footnotes',endnotes:'endnotes',numbering:'numbering'})[kind];
  check(root.localName===kind&&wordSpace(root.namespaceURI),'Unrecognized Word format in the '+label+'. '+saveAdvice);
  check(!space||root.namespaceURI===space,'The '+label+' and other parts use different Word formats. '+saveAdvice);
  const other=root.namespaceURI===STRICT?W:STRICT;
  for(const e of all(root.ownerDocument,'*')) {
    check(e.namespaceURI!==other&&!Array.from(e.attributes).some(a=>a.namespaceURI===other),
      'Mixed Strict and standard Word formats in the '+label+'. '+saveAdvice);
  }
  return root.namespaceURI;
}
const DOC='word/document.xml', STY='word/styles.xml', FX='word/stylesWithEffects.xml';
const MIME='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
class Refusal extends Error {}
function check(ok, reason='Unsupported or damaged Word file. No copy created.') {
  if (!ok) throw new Refusal(reason);
}
const table=Uint32Array.from({length:256},(_,i)=>{
  for(let k=0;k<8;k++) i=(i>>>1)^((i&1)?0xedb88320:0);
  return i;
});
function crc(data) {
  let c=-1;
  for(const byte of data) c=(c>>>8)^table[(c^byte)&255];
  return (c^-1)>>>0;
}
async function inflate(raw,size) {
  const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const data=new Uint8Array(size);
  let offset=0;
  try {
    while(true) {
      const {value,done}=await reader.read();
      if(done) break;
      check(offset+value.length<=size);
      data.set(value,offset);
      offset+=value.length;
    }
    check(offset===size);
    return data;
  } finally { await reader.cancel().catch(()=>{}); }
}
async function unpack(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const u=i=>view.getUint16(i,true), l=i=>view.getUint32(i,true);
  const end=bytes.length-22;
  check(end>=0 && end<20*MB && l(end)===0x06054b50 && !l(end+4) && !u(end+20),
    'Folio couldn\'t open this file. Open it in Word, choose File › Save As › Word Document (.docx), and try again.');
  let pos=l(end+16), total=0;
  const count=u(end+10), start=pos, parts=new Map(), names=new Set();
  check(count<=1500 && count===u(end+8) && pos+l(end+12)===end);
  for(let i=0;i<count;i++) {
    check(l(pos)===0x02014b50 && !u(pos+34));
    const flags=u(pos+8), method=u(pos+10), sum=l(pos+16), len=l(pos+20), size=l(pos+24);
    const n=u(pos+28), at=l(pos+42);
    check(!(flags & ~0x80e) && [0,8].includes(method) && l(at)===0x04034b50 &&
          u(at+6)===flags && u(at+8)===method && u(at+26)===n);
    const name=decoder.decode(bytes.subarray(pos+46,pos+46+n)), key=name.toLowerCase();
    check(name && !names.has(key) && !/[\\\x00-\x1f]|^\/|(^|\/)\.\.?(\/|$)/.test(name)
      && decoder.decode(bytes.subarray(at+30,at+30+n))===name);
    names.add(key);
    total+=size;
    check(total<=64*MB && (!/\.(xml|rels)$/.test(key)||size<=8*MB),'Document is too large when expanded.');
    const offset=at+30+n+u(at+28);
    check(offset+len<=start);
    const raw=bytes.subarray(offset,offset+len);
    const data=method===8?await inflate(raw,size):raw;
    check(data.length===size && crc(data)===sum);
    parts.set(name,{data,raw,method,sum});
    pos+=46+n+u(pos+30)+u(pos+32);
  }
  check(pos===end);
  return parts;
}
async function replacePart(parts,name,data) {
  const compressed=new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const raw=new Uint8Array(await new Response(compressed).arrayBuffer());
  parts.set(name,{data,raw,method:8,sum:crc(data)});
}
function pack(parts) {
  const files=[], directory=[];
  let offset=0, length=0;
  for(const [name,{data,raw,method,sum}] of parts) {
    const id=encoder.encode(name);
    for(const central of [false,true]) {
      const head=new Uint8Array(central?46:30), view=new DataView(head.buffer);
      const u=(i,v)=>view.setUint16(i,v,true), l=(i,v)=>view.setUint32(i,v,true);
      const b=central?6:4;
      l(0,central?0x02014b50:0x04034b50);
      u(4,20); u(b,20); u(b+2,2048); u(b+4,method); u(b+8,33);
      l(b+10,sum); l(b+14,raw.length); l(b+18,data.length); u(b+22,id.length);
      if(central) {
        l(42,offset);
        directory.push(head,id);
        length+=46+id.length;
      } else files.push(head,id,raw);
    }
    offset+=30+id.length+raw.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,parts.size,true); end.setUint16(10,parts.size,true);
  end.setUint32(12,length,true); end.setUint32(16,offset,true);
  return new Blob([...files,...directory,end],{type:MIME});
}

function parseXml(data) {
  const text=decoder.decode(data);
  check(!/<!DOCTYPE|<\?xml-stylesheet|\x00/i.test(text) &&
    !/^<\?xml\s[^?]*encoding\s*=\s*["'](?!utf-8["'])/i.test(text),'Use UTF-8 Word XML without DTDs or linked stylesheets.');
  const tree=new DOMParser().parseFromString(text,'application/xml');
  check(!tree.getElementsByTagNameNS('*','parsererror').length);
  return tree;
}
const all=(root,name)=>Array.from(root.getElementsByTagNameNS('*',name));
const children=(node,name)=>Array.from(node.children).filter(e=>e.namespaceURI===node.namespaceURI && e.localName===name);
const attr=(node,key)=>node.getAttributeNS(node.namespaceURI,key);
function inspect(path,tree) {
  if(path==='[Content_Types].xml') {
    check(all(tree,'Override').some(n=>n.getAttribute('PartName')==='/'+DOC &&
      n.getAttribute('ContentType')===MIME+'.main+xml'),'Choose a standard Word .docx.');
    check(!all(tree,'*').some(n=>/signature|macroenabled|vbaProject|activex/i.test(n.getAttribute('ContentType'))));
  }
  for(const e of tree.getElementsByTagName('*')) {
    const name=e.localName;
    if(name==='Relationship') {
      const kind=e.getAttribute('Type')||'';
      check(!kind.includes('digital-signature') && (e.getAttribute('TargetMode')!=='External'||kind.endsWith('/hyperlink')),
        'Signed documents and external resources other than hyperlinks are unsupported.');
    }
    if(!wordSpace(e.namespaceURI) && !/wordml/.test(e.namespaceURI)) continue;
    if(name==='trackRevisions' && ['false','0','off'].includes(attr(e,'val'))) continue;
    check(!/^(ins|del|delText|delInstrText|trackRevisions|cellIns|cellDel|cellMerge|conflictIns|conflictDel)$|^(moveFrom|moveTo|customXml(Ins|Del|Move|Conflict))|Change$/.test(name),
      'This draft has tracked changes, or Track Changes is turned on. Accept or reject the changes and turn tracking off, then try again.');
    check(!['documentProtection','writeProtection','altChunk'].includes(name),'Protected files and imported chunks are unsupported.');
  }
}
// Apply local properties only. Editing Normal globally would also reflow unrelated
// styles, lists, headers, tables and comments through inheritance.
const NOTES='word/footnotes.xml', ENDNOTES='word/endnotes.xml';
const order={
  styles:'docDefaults latentStyles style',docDefaults:'rPrDefault pPrDefault',rPrDefault:'rPr',
  sectPr:'headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings sectPrChange',
  p:'pPr', r:'rPr',
  pPr:'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange',
  rPr:'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange',
  pBdr:'top left bottom right between bar'
};
function borders(node) {
  return node.namespaceURI===STRICT?'top start bottom end between bar':order.pBdr;
}
function prop(parent,name) {
  const W=parent.namespaceURI;
  check(wordSpace(W));
  const found=children(parent,name);
  check(found.length<2,'Duplicate formatting property. Check this file in Word.');
  if(found.length) return found[0];
  const keys=(parent.localName==='pBdr'?borders(parent):order[parent.localName]).split(' ');
  check(keys.includes(name));
  const next=Array.from(parent.children).find(e=>e.namespaceURI!==W || !keys.includes(e.localName) || keys.indexOf(e.localName)>keys.indexOf(name));
  return parent.insertBefore(parent.ownerDocument.createElementNS(W,parent.prefix?parent.prefix+':'+name:name),next||null);
}
function set(node,attrs) {
  const W=node.namespaceURI;
  check(wordSpace(W));
  // A default namespace covers elements only. Use an in-scope prefix for attributes.
  let prefix=node.prefix||node.lookupPrefix(W);
  if(!prefix) {
    prefix='folioWord';
    while(node.lookupNamespaceURI(prefix)) prefix+='X';
    node.setAttributeNS('http://www.w3.org/2000/xmlns/','xmlns:'+prefix,W);
  }
  for(const [k,v] of Object.entries(attrs)) {
    if(v===null) node.removeAttributeNS(W,k);
    else node.setAttributeNS(W,(node.getAttributeNodeNS(W,k)?.prefix||prefix)+':'+k,String(v));
  }
}
const child=(e,key)=>e && children(e,key)[0];
const value=(e,key)=>child(e,key)?.getAttributeNS(e.namespaceURI,'val');
const val=(e,key,v)=>set(prop(e,key),{val:v});
const twips=inches=>Math.round(1440*(inches||0));
function styleIndex(tree) {
  const index=new Map();
  let standard;
  for(const s of children(tree.documentElement,'style')) {
    const id=attr(s,'styleId');
    if(!id) continue;
    check(!index.has(id),'Duplicate styles found.');
    index.set(id,s);
    if(attr(s,'type')==='paragraph' && ['1','true','on'].includes(attr(s,'default'))) standard=id;
  }
  return {index,standard:standard||'Normal'};
}
function chain(index,id) {
  const list=[];
  while(id && index.has(id)) {
    const s=index.get(id);
    check(!list.includes(s),'Circular style inheritance.');
    list.push(s);
    id=value(s,'basedOn');
  }
  return list;
}
function applyParagraph(pp,rule,display) {
  const W=pp.namespaceURI;
  if(display) {
    val(pp,'keepNext',1);
    val(pp,'keepLines',1);
    const border=prop(pp,'pBdr');
    for(const side of borders(pp).split(' ')) {
      const edge=prop(border,side);
      for(const k of ['color','themeColor','themeTint','themeShade','sz','space','shadow','frame'])
        edge.removeAttributeNS(W,k);
      set(edge,{val:'nil'});
    }
  }
  set(prop(pp,'spacing'),{line:240,lineRule:'auto',before:(rule.before||0)*20,after:(rule.after||0)*20,
    beforeLines:null,afterLines:null,beforeAutospacing:0,afterAutospacing:0});
  const inset=twips(rule.inset);
  set(prop(pp,'ind'),{left:W===STRICT?null:inset,right:W===STRICT?null:inset,firstLine:twips(rule.first),hanging:null,
    leftChars:null,rightChars:null,firstLineChars:null,hangingChars:null,start:W===STRICT?inset:null,end:W===STRICT?inset:null,startChars:null,endChars:null});
  val(pp,'contextualSpacing',0);
  val(pp,'jc',W===STRICT&&rule.alignment==='left'?'start':rule.alignment);
}
function applyText(rp,rule,display,font) {
  set(prop(rp,'rFonts'),{ascii:font,hAnsi:font,asciiTheme:null,hAnsiTheme:null});
  val(rp,'sz',rule.points*2);
  if(display) {
    set(prop(rp,'color'),{val:'000000',themeColor:null,themeTint:null,themeShade:null});
    val(rp,'spacing',0);
    if(!child(rp,'b')) val(rp,'b',0);
    if(rule.italic) val(rp,'i',1);
    if(rule.caps || rule.smallCaps) {
      if(rule.caps) val(rp,'caps',1);
      else child(rp,'caps')?.remove();
      val(rp,'smallCaps',rule.smallCaps?1:0);
    }
  }
}
// A complex field can span several paragraphs. Treat all its runs as opaque,
// including results, even when they look like ordinary prose.
function fieldRuns(root) {
  const protectedRuns=new Set();
  let depth=0;
  for(const r of root.getElementsByTagNameNS(root.namespaceURI,'r')) {
    if(depth) protectedRuns.add(r);
    for(const marker of children(r,'fldChar')) {
      protectedRuns.add(r);
      const type=attr(marker,'fldCharType');
      if(type==='begin') depth++;
      else if(type==='end') depth--;
      else check(type==='separate' && depth>0,'Malformed field markers.');
      check(depth>=0,'Unbalanced fields. Review the document in Word.');
    }
  }
  check(depth===0,'Unbalanced fields. Review the document in Word.');
  return protectedRuns;
}
async function formatStory(root,styles,notes,report,font,step) {
  const W=root.namespaceURI;
  const fields=fieldRuns(root);
  const plan=notes?new Map():directLayout(root,styles,fields);
  const letters=notes?new Map():letterHeadings(root,styles,fields,plan);
  const paragraphs=children(root,'p');
  for(const [i,p] of paragraphs.entries()) {
    if(step && i && i%32===0) await step(2,'Formatting paragraphs…',i,paragraphs.length);
    const letter=letters.get(p);
    const pp=child(p,'pPr');
    const id=value(pp,'pStyle')||styles.standard;
    let role=notes?'note':roleFor(p,styles,id);
    if(role==='preserve'){report.skipped++;continue;}
    if(plan.get(p)==='preserve') {report.centered++;continue;}
    if(plan.has(p)) role=plan.get(p);
    const ancestors=chain(styles.index,id);
    const props=[pp,...ancestors.map(s=>child(s,'pPr'))];
    const display=['title','subtitle','author','abstract','h1','h2','h3'].includes(role);
    // Word's built-in Subtitle can carry just an ilvl without a list ID.
    // Exempt that style-only hint, never direct or linked list numbering.
    const numbered=props.some((q,i)=>{
      const num=child(q,'numPr');
      return num && !(role==='subtitle' && i>0 && !styles.linked.has(id) &&
        num.children.length===1 && child(num,'ilvl'));
    });
    if(!role || (numbered && !letter?.automatic && !/^h[123]$/.test(plan.get(p)||roleFor(p,styles,id))) || props.some(q=>child(q,'framePr')||child(q,'bidi')) ||
       (!display && props.some(q=>['hanging','hangingChars'].some(k=>child(q,'ind')?.hasAttributeNS(W,k)))) ||
       !ancestors.length || attr(ancestors[0],'type')!=='paragraph') {
      report.skipped++; continue;
    }
    const rule=profile.layout[role];
    const runs=[...children(p,'r'),...children(p,'hyperlink').flatMap(h=>children(h,'r'))].filter(r=>!fields.has(r) && children(r,'t').some(t=>t.textContent.trim()) &&
      Array.from(r.children).every(e=>e.namespaceURI===W && ['rPr','t','tab','br','cr','softHyphen','noBreakHyphen','lastRenderedPageBreak'].includes(e.localName)));
    if(!runs.length) {report.skipped++;continue;}
    if(plan.has(p)) report.detected++;
    if(/^h[123]$/.test(role)) report[role]++;
    const paragraph=prop(p,'pPr');
    applyParagraph(paragraph,rule,display);
    const mark=prop(paragraph,'rPr');
    applyText(mark,rule,display,font);
    if(letter) {
      report[letter.automatic?'automatic':'manual']++;
      if(letter.uniformBold) val(mark,'b',0);
    }
    report[notes?'notes':'paragraphs']++;
    if(!notes) report.order.push({p,role});
    for(const r of runs) {
      const rp=child(r,'rPr');
      const character=value(rp,'rStyle');
      const face=child(rp,'rFonts');
      if((character && !['DefaultParagraphFont','Emphasis','Strong','TitleChar','SubtitleChar','Heading1Char','Heading2Char','Heading3Char','Hyperlink','FollowedHyperlink'].includes(character)) ||
         child(rp,'vertAlign') || child(rp,'position') || child(rp,'vanish') ||
         (face && ['ascii','hAnsi'].some(key=>/symbol|ding|math|icon/i.test(attr(face,key)||'')))) {
        report.special++;continue;
      }
      const local=prop(r,'rPr');
      applyText(local,rule,display,font);
      // Word's built-in Quote style is italic; block quotations are set roman
      // unless the author italicized the words themselves.
      if(role==='quote'&&!child(rp,'i')&&ancestors.some(st=>{const i=child(child(st,'rPr'),'i');return i&&!['0','false','off'].includes(attr(i,'val'));}))val(local,'i',0);
      if(letter?.uniformBold) val(local,'b',0);
      report.runs++;
    }
  }
}
// Table of contents: a Word TOC field placed after the front matter (title, author,
// abstract). Its entries are filled in now so the copy reads correctly before Word
// updates the field; Word adds page numbers when it updates fields on opening.
const SETTINGS='word/settings.xml';
function frontMatterEnd(order){
  const abs=order.findIndex(o=>o.role==='abstract');
  if(abs>=0){
    let k=abs+1,n=0;
    while(k<order.length&&order[k].role==='body'&&n<4){k++;n++;}
    // A long untitled introduction can follow the abstract. Without a heading to
    // mark the end, treat only the first paragraph as the abstract.
    const used=k<order.length&&/^h[123]$/.test(order[k].role)?n:Math.min(1,n);
    return abs+used;
  }
  let k=0;
  while(k<order.length&&['title','subtitle','author'].includes(order[k].role))k++;
  // A title set in a heading style and followed by a byline is front matter too.
  if(!k&&/^h[123]$/.test(order[0]?.role||'')&&order[1]?.role==='author')k=2;
  return k-1;
}
function addContents(body,order,font){
  const W=body.namespaceURI,doc=body.ownerDocument;
  const text=p=>all(p,'t').map(t=>t.textContent).join('').trim().replace(/\s+/gu,' ');
  const existing=all(body,'instrText').some(n=>/(^|\s)TOC\b/.test(n.textContent))||
    all(body,'fldSimple').some(n=>/(^|\s)TOC\b/.test(attr(n,'instr')||''))||
    children(body,'p').some(p=>/^(table of )?contents$/i.test(text(p)));
  if(existing)return {added:false,reason:'existing'};
  const end=frontMatterEnd(order);
  const entries=order.slice(end+1).filter(o=>/^h[123]$/.test(o.role));
  if(!entries.length)return {added:false,reason:'no headings'};
  // Headings before the contents (e.g. a title in Heading 1) must not appear in it.
  for(const o of order.slice(0,end+1))if(/^h[123]$/.test(o.role))val(prop(o.p,'pPr'),'outlineLvl',9);
  for(const o of entries)val(prop(o.p,'pPr'),'outlineLvl',+o.role[1]-1);
  const el=name=>doc.createElementNS(W,body.prefix?body.prefix+':'+name:name);
  const run=(content,rule,display)=>{
    const r=el('r'),rp=el('rPr');r.append(rp);applyText(rp,rule,display,font);
    if(content!=null){const t=el('t');t.textContent=content;if(/^\s|\s$/.test(content))t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');r.append(t);}
    return r;
  };
  const field=(type)=>{const r=run(null,profile.layout.body,false),f=el('fldChar');set(f,{fldCharType:type});r.append(f);return r;};
  const label=el('p'),lp=el('pPr');label.append(lp);
  applyParagraph(lp,profile.layout.abstract,true);
  applyText(prop(lp,'rPr'),profile.layout.abstract,true,font);
  const heading=run('Table of Contents',profile.layout.abstract,true);
  // Match the abstract label's weight so the two front-matter labels look alike.
  const abstractRun=children(order.find(o=>o.role==='abstract')?.p||el('p'),'r').find(r=>all(r,'t').some(t=>t.textContent.trim()));
  const b=child(child(abstractRun,'rPr'),'b');
  if(b&&!['0','false','off'].includes(attr(b,'val')))val(child(heading,'rPr'),'b',1);
  label.append(heading);
  const rule={points:12,alignment:'left'};
  const paras=entries.map((o,i)=>{
    const p=el('p'),pp=el('pPr');p.append(pp);
    applyParagraph(pp,{...rule,inset:0,first:0},false);
    set(prop(pp,'ind'),{left:twips(0.3*(+o.role[1]-1))});
    if(i===entries.length-1)set(prop(pp,'spacing'),{after:240});
    if(i===0){
      p.append(field('begin'));
      const r=run(null,profile.layout.body,false),it=el('instrText');
      it.textContent=' TOC \\h \\z \\u ';it.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
      r.append(it);p.append(r,field('separate'));
    }
    p.append(run(text(o.p),rule,false));
    if(i===entries.length-1)p.append(field('end'));
    return p;
  });
  const anchor=end>=0?order[end].p:null;
  const before=anchor?anchor.nextSibling:order[0].p;
  for(const n of [label,...paras])body.insertBefore(n,before);
  return {added:true,count:entries.length};
}
function askToUpdateFields(settings){
  const root=settings.documentElement,W=root.namespaceURI;
  if(children(root,'updateFields').length)return;
  // Keep schema order: updateFields comes before these settings.
  const later=['hdrShapeDefaults','footnotePr','endnotePr','compat','docVars','rsids','mathPr','attachedSchema','themeFontLang','clrSchemeMapping',
    'doNotIncludeSubdocsInStats','doNotAutoCompressPictures','forceUpgrade','captions','readModeInkLockDown','smartTagType','schemaLibrary',
    'shapeDefaults','doNotEmbedSmartTags','decimalSymbol','listSeparator'];
  const next=Array.from(root.children).find(e=>later.includes(e.localName));
  const u=root.ownerDocument.createElementNS(W,root.prefix?root.prefix+':updateFields':'updateFields');
  root.insertBefore(u,next||null);
  set(u,{val:'true'});
}
async function formatDocx(bytes,font=profile.font,step,options={}) {
  try {new DecompressionStream('deflate-raw');new CompressionStream('deflate-raw');}
  catch {throw new Refusal('Use a current desktop version of Chrome or Edge.');}
  const parts=await unpack(bytes), trees=new Map(), linked=new Set();
  await step?.(1,'Checking document structure…');
  let numbering,space;
  for(const name of [DOC,STY,'[Content_Types].xml','_rels/.rels','word/_rels/document.xml.rels'])
    check(parts.has(name),'Missing standard Word document or styles parts.');
  for(const [name,{data}] of parts) {
    check(!/_xmlsignatures|vbaproject|\/activex\//i.test(name),'Macros, signatures and ActiveX are unsupported.');
    if(!/\.(xml|rels)$/i.test(name)) continue;
    const tree=parseXml(data);
    inspect(name,tree);
    const kind=({[DOC]:'document',[STY]:'styles',[NOTES]:'footnotes',[ENDNOTES]:'endnotes','word/numbering.xml':'numbering'})[name];
    if(kind) space=validateWordPart(tree.documentElement,kind,space);
    if(name==='word/numbering.xml') numbering=tree.documentElement;
    if(name==='word/numbering.xml') for(const ref of tree.getElementsByTagNameNS(space,'pStyle')) linked.add(attr(ref,'val'));
    if([DOC,STY,NOTES,ENDNOTES].includes(name)||(name===SETTINGS&&options.contents)) {
      trees.set(name,tree);
    }
  }
  const doc=trees.get(DOC), body=child(doc.documentElement,'body');
  const sections=doc.getElementsByTagNameNS(space,'sectPr');
  check(body && sections.length===1 && sections[0].parentNode===body,'This draft has section breaks. Remove them (page breaks are fine) and try again.');
  const margins=children(sections[0],'pgMar');
  check(margins.length===1,'Missing or ambiguous page margins.');
  const x=twips(profile.side), y=twips(profile.vertical);
  set(margins[0],{left:x,right:x,top:y,bottom:y});
  const page=prop(sections[0],'pgSz');
  check(!attr(page,'orient')||attr(page,'orient')==='portrait','Landscape layouts need manual review. No copy created.');
  set(page,{w:12240,h:15840,code:null});
  const defaults=prop(prop(prop(trees.get(STY).documentElement,'docDefaults'),'rPrDefault'),'rPr');
  const fonts=prop(defaults,'rFonts');
  set(fonts,{ascii:font,hAnsi:font,asciiTheme:null,hAnsiTheme:null});
  // Text Folio leaves alone (lists, tables) still matches the 12-point body.
  val(defaults,'sz',profile.layout.body.points*2);val(defaults,'szCs',profile.layout.body.points*2);
  for(const k of ['cs','eastAsia']) if(/^(Calibri|Aptos)$/i.test(attr(fonts,k)||'')) set(fonts,{[k]:font});
  const styles=styleIndex(trees.get(STY));
  styles.linked=linked;
  styles.numbering=numbering;
  const report={order:[],contents:null,h1:0,h2:0,h3:0,paragraphs:0,notes:0,runs:0,skipped:0,special:0,centered:0,detected:0,manual:0,automatic:0};
  await step?.(2,'Formatting paragraphs…');
  await formatStory(body,styles,false,report,font,step);
  check(report.paragraphs,'No supported prose or heading paragraphs found. Check paragraph styles in Word.');
  if(options.contents){
    report.contents=addContents(body,report.order,font);
    if(report.contents.added&&trees.has(SETTINGS))askToUpdateFields(trees.get(SETTINGS));
    else trees.delete(SETTINGS);
  }
  delete report.order;
  await step?.(3,'Processing footnotes…');
  const notes=[...(trees.has(NOTES)?children(trees.get(NOTES).documentElement,'footnote'):[]),
    ...(trees.has(ENDNOTES)?children(trees.get(ENDNOTES).documentElement,'endnote'):[])];
  for(const [i,note] of notes.entries()) {
    if(step && i && i%16===0) await step(3,'Processing notes…',i,notes.length);
    if(!attr(note,'type') || attr(note,'type')==='normal') await formatStory(note,styles,true,report,font);
  }
  await step?.(4,'Verifying and packaging copy…');
  for(const [name,tree] of trees) {
    if((name===NOTES||name===ENDNOTES) && !report.notes) continue;
    const data=encoder.encode(new XMLSerializer().serializeToString(tree));
    check(tree.isEqualNode(parseXml(data)),'Could not preserve XML safely. No copy created.');
    await replacePart(parts,name,data);
  }
  return {blob:pack(parts),report};
}
