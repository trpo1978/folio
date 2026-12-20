// Construct DOM nodes from plain fields. No source lookup or manuscript access.
function citation(kind,d,law=true) {
  const out=document.createElement('span');
  function add(text,style='') {
    const n=document.createElement(style==='italic'?'i':'span');
    n.textContent=text;
    if(style==='caps') n.style.fontVariant='small-caps';
    out.append(n);
  }
  const pin=d.pin?', '+d.pin.replace(/(\d)-(\d)/g,'$1–$2'):'';
  if(kind==='case') {
    add(d.name,law?'':'italic');
    add(', '+d.volume+' '+d.reporter+' '+d.page+pin+' ('+(d.court?d.court+' ':'')+d.year+').');
  } else if(kind==='article') {
    add(d.author+', ');
    add(d.title,'italic');
    add(', '+d.volume+' ');
    add(d.journal,law?'caps':'');
    add(' '+d.page+pin+' ('+d.year+').');
  } else {
    add(d.number+' U.S.C. § '+d.section.replace(/^§\s*/,'')+(d.year?' ('+d.year+')':'')+'.');
  }
  return out;
}
function setupCitations() {
  const get=id=>document.getElementById(id);
  const form=get('builder'),kind=get('kind'),fields=get('inputs'),preview=get('preview'),copy=get('copy');
  const types={
    case:['name','volume','reporter','page','pin','court','year'],
    article:['author','title','volume','journal','page','pin','year'],
    statute:['number','section','year']
  };
  const examples={
    case:{name:'Brown v. Bd. of Educ.',volume:'347',reporter:'U.S.',page:'483',pin:'495',year:'1954'},
    article:{author:'Alex Reed',title:'The Price of Notice',volume:'42',journal:'Example L. Rev.',page:'101',pin:'109-10',year:'2024'},
    statute:{number:'42',section:'1983'}
  };
  const labels={name:'Abbreviated case name',volume:'Volume',reporter:'Reporter abbreviation',page:'First page',
    pin:'Pinpoint page or range',court:'Court abbreviation',year:'Year',author:'Author as cited',title:'Article title',
    journal:'Journal abbreviation',number:'U.S. Code title number',section:'One section and subsections'};
  function clear() {
    copy.disabled=true;
    preview.textContent='Enter the source details and select Format citation.';
    get('feedback').textContent='';
  }
  function draw() {
    fields.replaceChildren();
    clear();
    for(const key of types[kind.value]) {
      const item=document.createElement('label'), input=document.createElement('input');
      input.name=key;
      input.required=!(key==='pin'||key==='court'||(key==='year'&&kind.value==='statute'));
      input.placeholder=examples[kind.value][key]|| (key==='court'?'Omit for U.S. Supreme Court':'Edition year');
      input.maxLength=320;
      if(['volume','number','page'].includes(key)) input.pattern='[0-9]+';
      if(key==='year') input.pattern='[0-9]{4}';
      if(key==='pin') input.pattern='[0-9]+([–\\x2D][0-9]+)?';
      if(key==='section') input.pattern='(§\\s*)?[0-9][a-zA-Z0-9.\\x2D]*(\\([a-zA-Z0-9]+\\))*';
      item.textContent=labels[key]+(input.required?'':' (optional)');
      item.append(input);
      fields.append(item);
    }
    get('hintCite').textContent={
      case:'Use one published reporter. Leave court blank for a U.S. Supreme Court decision. Include the court for other reporters.',
      article:'For consecutively paginated law journals. Use the published author order and abbreviated journal name. The example is fictional.',
      statute:'For one provision of the official U.S. Code. Omit the edition year for the current code or enter a historical edition year.'
    }[kind.value];
  }
  kind.onchange=draw;
  form.oninput=e=>{e.target.setCustomValidity('');clear();};
  form.onsubmit=e=>{
    e.preventDefault();
    const d=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
    for(const field of fields.querySelectorAll('input')) {
      if(field.required&&!d[field.name]) {
        field.setCustomValidity('Enter a value.');field.reportValidity();return;
      }
    }
    preview.replaceChildren(citation(kind.value,d,get('mode').value==='law'));
    copy.disabled=false;
    get('feedback').textContent='Check abbreviations, pincites and typography against your journal’s rules.';
  };
  get('example').onclick=()=>{
    draw();
    for(const [key,v] of Object.entries(examples[kind.value])) form.elements.namedItem(key).value=v;
    form.requestSubmit();
  };
  get('resetCite').onclick=draw;
  copy.onclick=async()=>{
    const selection=window.getSelection(), range=document.createRange();
    range.selectNodeContents(preview); selection.removeAllRanges();selection.addRange(range);
    let ok=false;
    try {
      if(navigator.clipboard?.write && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({
          'text/html':new Blob([preview.innerHTML],{type:'text/html'}),
          'text/plain':new Blob([preview.textContent],{type:'text/plain'})
        })]);
        ok=true;
      }
    } catch {}
    if(!ok) try {ok=document.execCommand('copy');} catch {}
    get('feedback').textContent=ok?'Copied. Check italics and small caps after pasting into Word.':'Citation selected. Press Command+C or Ctrl+C to copy.';
  };
  draw();
  for(const btn of document.querySelectorAll('nav button')) btn.onclick=()=>{
    for(const other of document.querySelectorAll('nav button')) {
      const active=other===btn;
      other.setAttribute('aria-pressed',String(active));
      get(other.getAttribute('aria-controls')).hidden=!active;
    }
  };
}
