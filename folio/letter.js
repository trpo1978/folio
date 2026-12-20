// Resolve Word list semantics without changing counters, definitions or labels.
function listLevel(tree,props) {
  const nums=props.map(q=>child(q,'numPr')).filter(Boolean);
  if(!nums.length) return null;
  const unknown={letter:false};
  const inherited=key=>nums.map(n=>value(n,key)).find(v=>v!=null);
  const id=inherited('numId'), level=inherited('ilvl')??'0';
  if(!tree || !/^[1-9]\d*$/.test(id) || !/^[0-8]$/.test(level)) return unknown;
  const one=(el,name,k,v)=>{
    const hits=children(el,name).filter(n=>attr(n,k)===v);
    return hits.length===1?hits[0]:null;
  };
  const num=one(tree,'num','numId',id);
  if(!num) return unknown;
  const base=one(tree,'abstractNum','abstractNumId',value(num,'abstractNumId'));
  if(!base || child(base,'numStyleLink')) return unknown;
  const overrides=children(num,'lvlOverride').filter(n=>attr(n,'ilvl')===level);
  if(overrides.length>1) return unknown;
  const def=child(overrides[0],'lvl') || one(base,'lvl','ilvl',level);
  if(!def || attr(def,'ilvl')!==level || child(def,'isLgl')) return unknown;
  const pattern=value(def,'lvlText')||'';
  const format=value(def,'numFmt');
  const plainLabel=['%'+(+level+1)+'.','%'+(+level+1)+')'].includes(pattern);
  return {letter:format==='upperLetter' && plainLabel,format:plainLabel?format:null,level:+level};
}

function letterHeadings(root,styles,fields,plan) {
  const candidates=new Map();
  const on=(rp,key)=>{
    const n=child(rp,key);
    return n && !['0','false','off'].includes(attr(n,'val'));
  };
  const rows=children(root,'p').map(p=>{
    const pp=child(p,'pPr'), id=value(pp,'pStyle')||styles.standard;
    const props=[pp,...chain(styles.index,id).map(s=>child(s,'pPr'))];
    const list=listLevel(styles.numbering,props);
    const text=all(p,'*').filter(n=>n.namespaceURI===root.namespaceURI && ['t','tab'].includes(n.localName))
      .map(n=>n.localName==='tab'?'\t':n.textContent).join('');
    return {p,pp,id,list,text};
  }).filter(row=>row.text.trim()||row.list);
  rows.forEach(({p,pp,id,list,text},i)=>{
    const styled=roleFor(p,styles,id)==='h2';
    if(!styled && roleFor(p,styles,id)!=='body') return;
    if(list && !list.letter) return;
    const prefix=list?null:/^\s*([A-Z])[.)]\s+/u.exec(text);
    if(!list && !prefix) return;
    if(!list && styled) return;
    // Recheck v3 letter guesses so declined cases cannot fall back to
    // title-case matching (e.g. a case name with no terminal period).
    const previous=plan.get(p)==='h2';
    if(previous) {
      if(value(pp,'jc')==='center') plan.set(p,'preserve');
      else plan.delete(p);
    }
    const title=text.slice(prefix?.[0].length||0).trim().replace(/\s+/gu,' ');
    const runs=children(p,'r');
    if(runs.some(r=>fields.has(r)) || all(p,'*').some(n=>['hyperlink','fldSimple','fldChar','instrText','drawing','object','pict','sdt','vanish','sym','br','cr','framePr','bidi'].includes(n.localName))) return;
    if(text.slice(prefix?.[0].length||0).includes('\t')) return;
    // A typed label can be plain, or broken into several runs before a tab.
    let offset=0;
    const body=runs.filter(r=>{
      const part=Array.from(r.children).map(n=>n.localName==='t'?n.textContent:n.localName==='tab'?'\t':'').join('');
      const rest=part.slice(Math.max(0,(prefix?.[0].length||0)-offset));
      offset+=part.length;
      return rest.trim();
    });
    if(!body.length || offset!==text.length) return;
    const uniform=key=>body.every(r=>on(child(r,'rPr'),key));
    const bold=uniform('b'), italic=uniform('i');
    const repeat=!bold && value(pp,'jc')==='center' && on(pp,'keepNext') && italic;
    if(!styled && !repeat && !(bold && italic) && !(bold && !list && previous)) return;
    if(!styled) {
      if(title.length>140 || title.split(' ').length>16 ||
         !/^[“"'‘(]?[\p{Lu}\d]/u.test(title) || /[.!?;:,]["”’')]*$|[;=§]|\bv\.\s|\b\d+\s+(U\.S\.|F\.)/u.test(title)) return;
      const outline=value(pp,'outlineLvl')==='1' || on(pp,'keepNext');
      const next=rows[i+1];
      const prose=next && !next.list && roleFor(next.p,styles,next.id)==='body' &&
        next.text.trim().split(/\s+/).length>=6 && !/^\s*[A-Z][.)]\s/.test(next.text);
      const adjacent=rows[i-1]?.list || next?.list;
      const capitals=title.split(' ').filter(w=>/^\p{Lu}/u.test(w)).length;
      if(list && (adjacent || (!outline && !prose))) return;
      if(!outline && capitals<2 && !(prose && (repeat||bold&&italic) && /^[A-Z][a-z]{2,}$/.test(title)) && !(prose && /^(How|Why|What|When|Whether|The|A|An|Limits|Scope|Effects)\b/.test(title))) return;
      if(!list && !outline && !prose && !previous) return;
      if(!list && /^[IVXLCDM]$/.test(prefix[1]) && !italic) return;
    }
    plan.set(p,'h2');
    candidates.set(p,{automatic:!!list,uniformBold:bold});
  });
  return candidates;
}
