// Read the original layout before any edits. Roles never change pStyle or text.
// Resolve explicit semantic styles before visual heuristics. Outline 9 means body.
function roleFor(p,styles,id) {
  const lineage=chain(styles.index,id);
  const labels=lineage.flatMap(s=>[attr(s,'styleId'),value(s,'name')]).filter(Boolean).map(s=>s.toLowerCase().replace(/[ _-]/g,''));
  for(const key of labels) {
    if(/^heading[1-9]$/.test(key)) return 'h'+Math.min(3,+key.at(-1));
    if(['author','yourname','byline'].includes(key))return 'author';
    if(['title','articletitle','subtitle','quote','blockquote'].includes(key))return key==='articletitle'?'title':key==='blockquote'?'quote':key;
    if(/^(caption|toc|index|bibliography|header|footer|list|tableof|footnotetext|endnotetext|code|verbatim)/.test(key))return 'preserve';
  }
  const level=[child(p,'pPr'),...lineage.map(s=>child(s,'pPr'))].map(q=>value(q,'outlineLvl')).find(v=>v!=null);
  if(/^[0-8]$/.test(level))return 'h'+Math.min(3,1+Number(level));
  return Object.hasOwn(profile.roles,id)?profile.roles[id]:'body';
}
function directLayout(root,styles,fields) {
  const rows=children(root,'p').map(p=>{
    const pp=child(p,'pPr');
    const id=value(pp,'pStyle')||styles.standard;
    const runs=children(p,'r').filter(r=>children(r,'t').some(t=>t.textContent.trim()));
    const text=all(p,'*').filter(n=>n.namespaceURI===root.namespaceURI && ['t','br','cr'].includes(n.localName))
      .map(n=>n.localName==='t'?n.textContent:' ').join('').trim().replace(/\s+/gu,' ');
    const centered=value(pp,'jc')==='center';
    const isBold=r=>{
      const rp=child(r,'rPr'), b=child(rp,'b');
      return b?!['0','false','off'].includes(attr(b,'val')):value(rp,'rStyle')==='Strong';
    };
    const bold=runs.length>0 && runs.every(isBold);
    // A subtitle may switch to a lighter weight after the title separator.
    let boldPrefix='';
    for(const r of runs) {
      if(!isBold(r)) break;
      boldPrefix+=children(r,'t').map(n=>n.textContent).join('');
    }
    const prominent=bold || /[:—–]\s*$/.test(boldPrefix);
    const simple=!all(p,'*').some(n=>['hyperlink','fldSimple','fldChar','instrText','drawing','object','pict','sdt','tab','vanish','sym','numPr','framePr','bidi'].includes(n.localName) || fields.has(n))
      && !['hanging','hangingChars'].some(k=>child(pp,'ind')?.hasAttributeNS(root.namespaceURI,k));
    const plain=simple && !all(p,'br').length && !all(p,'cr').length;
    const titleSafe=simple && all(p,'br').every(n=>!attr(n,'type')||attr(n,'type')==='textWrapping');
    return {p,id,text,centered,bold,prominent,plain,titleSafe};
  }).filter(row=>row.text);
  const plan=new Map();
  const label=/^abstract\s*[:.]?$/i;
  const section=/^(?:(?:[IVXLCDM]+|\d{1,2})[.)]\s+)?(?:introduction|conclusion)\s*[:.]?$/i;
  const front=rows.slice(1,9).some(r=>r.plain && (r.bold||r.centered) && (label.test(r.text)||section.test(r.text)));
  const titleLike=text=>{
    if(text.length>130 || /[.!?;:]$/.test(text) || /[,;=]/.test(text)) return false;
    const words=text.split(' ');
    return words.length<=14 && words.every(w=>/^[“‘"'(]?[\p{Lu}\d]/u.test(w) ||
      /^(a|an|and|as|at|by|for|from|in|into|of|on|or|the|to|under|v\.|with|&)$/.test(w));
  };
  rows.forEach(({p,id,text,centered,bold,prominent,plain,titleSafe},i)=>{
    const explicit=roleFor(p,styles,id);
    if(explicit!=='body') return;
    // Do not force ambiguous centered material (e.g. bylines or epigraphs)
    // through the body layout. Never split a mixed label and sentence.
    let role=centered?'preserve':null;
    if(plain && (bold || centered) && i<12 && label.test(text)) role='abstract';
    else if(plain && (bold || centered) && section.test(text)) role='h1';
    else if(i===0 && titleSafe && centered && prominent && front && text.length<=200 &&
            !/[.!;]$/.test(text) && !/^(draft|confidential|working paper|by)\b/i.test(text) &&
            (titleLike(text)||text.includes(':')||text===text.toUpperCase()||!plain)) role='title';
    else if(i===1 && plain && centered && (bold||titleLike(text)) &&
            (plan.get(rows[0].p)==='title'||profile.roles[rows[0].id]==='title') &&
            /[:—–]$/.test(rows[0].text) && !/^(by|draft)\b/i.test(text)) role='subtitle';
    else if(i<=2 && i>0 && centered && plain && /^(?:By )?(?:\p{Lu}[\p{L}’'.-]* ){1,4}\p{Lu}[\p{L}’'.-]*$/u.test(text) &&
            (['title','subtitle'].includes(plan.get(rows[i-1].p))||['title','subtitle'].includes(roleFor(rows[i-1].p,styles,rows[i-1].id))) &&
            label.test(rows[i+1]?.text||'')) role='author';
    // Converter output often leaves the byline as an ordinary left-aligned paragraph
    // directly under the title. Treat a short name there as the author line.
    else if(i===1 && plain && /^(?:By )?(?:\p{Lu}[\p{L}’'.-]* ){1,4}\p{Lu}[\p{L}’'.-]*$/u.test(text) &&
            (['title','subtitle'].includes(plan.get(rows[0].p))||['title','subtitle','h1'].includes(roleFor(rows[0].p,styles,rows[0].id))) &&
            (label.test(rows[2]?.text||'')||/^h[123]$/.test(roleFor(rows[2]?.p,styles,rows[2]?.id))||rows[2]?.text.split(' ').length>=12)) role='author';
    else if(plain && (bold || centered) && titleLike(text) && !/\bv\. /.test(text) &&
            child(child(p,'pPr'),'keepNext') && rows[i+1]?.text.split(' ').length>=6 && !/^[A-Z]\./.test(text)) role='h1';
    else if(plain && (bold||centered)) {
      const numbered=text.match(/^([IVXLCDM]+|[A-Z]|\d{1,2})[.)]\s+(.+)$/);
      if(numbered && titleLike(numbered[2])) {
        role=/^[IVXLCDM]+$/.test(numbered[1])?'h1':/^\d/.test(numbered[1])?'h3':'h2';
      }
    }
    if(role) plan.set(p,role);
  });
  return plan;
}
