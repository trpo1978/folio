function setupCorrection() {
  const file=$('#draft'),scan=$('#scan'),apply=$('#apply'),result=$('#review'),saved=$('#saved');
  const summary=$('#summary'),choices=$('#choices'),flags=$('#flags'),flagList=$('#flagList');
  const meter=progressPanel('citeMeter');
  let state;
  const logLink=$('#logLink');
  function updateLog(){
    if(logLink.hasAttribute('href')) URL.revokeObjectURL(logLink.href);
    logLink.hidden=false;
    logLink.download=file.files[0].name.slice(0,-5)+'-citation-review.txt';
    logLink.href=URL.createObjectURL(new Blob([citationLog(state)],{type:'text/plain;charset=utf-8'}));
  }
  function reset(){
    meter.reset();
    if(saved.hasAttribute('href')) URL.revokeObjectURL(saved.href);
    if(logLink.hasAttribute('href')) URL.revokeObjectURL(logLink.href);
    logLink.removeAttribute('href');logLink.hidden=true;
    saved.removeAttribute('href');saved.hidden=true;
    state=null;result.hidden=true;choices.replaceChildren();flagList.replaceChildren();summary.textContent='';summary.className='';
    scan.disabled=!file.files.length;
  }
  function counts(){
    updateLog();
    const n=state.changes.filter(c=>c.selected).length;
    apply.disabled=n===0;
    apply.textContent='Apply '+n+' fix'+(n===1?'':'es')+' and download';
    $('#counts').textContent=n+' of '+state.changes.length+' selected';
  }
  function setAll(value){
    state.changes.forEach(c=>c.selected=value);
    choices.querySelectorAll('input').forEach(el=>el.checked=value);
    counts();
  }
  $('#every').onclick=()=>setAll(true);
  $('#none').onclick=()=>setAll(false);
  file.onchange=reset;
  $('#forget').onclick=()=>{file.value='';reset();file.focus();};
  function present(){
    const {changes,paragraphs}=state;
    summary.textContent=scanCounts(state)+' Folio checks citation form only. It does not confirm that sources exist or say what they are cited for, and it does not check footnotes it doesn\'t recognize.';
    result.hidden=false;flags.hidden=!state.flags.length;
    flags.open=state.flags.length>0&&state.flags.length<=5;
    $('#flagCount').textContent='Review separately ('+state.flags.length+')';
    for(const item of state.flags) {
      const li=document.createElement('li');
      li.textContent=item.where+' — '+item.reason+' · '+item.excerpt;
      flagList.append(li);
    }
    $('#selection').hidden=!changes.length;
    for(const change of changes){
      const row=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.checked=true;
      box.onchange=()=>{change.selected=box.checked;counts();};
      const info=document.createElement('span'),context=document.createElement('small');
      context.textContent=change.where+' · '+change.type+(change.styleChange?' · '+change.styles.map(typefaceName).join(', '):'');
      const pair=document.createElement('span'),was=document.createElement('span'),now=document.createElement('span');
      was.textContent=change.before;was.className='was';now.className='now';
      // Preview each character with the typeface it will have.
      let last=null,span=null;
      for(const c of change.replacement){
        const key=c.style||'';
        if(!span||key!==last){
          span=document.createElement('span');last=key;
          if(c.style==='i') span.style.fontStyle='italic';
          else if(c.style==='-i') span.style.fontStyle='normal';
          else if(c.style==='smallCaps') span.style.fontVariant='small-caps';
          now.append(span);
        }
        span.textContent+=c.text;
      }
      pair.append(was,' → ',now);
      const excerpt=document.createElement('small');excerpt.textContent=change.context;
      info.append(context,pair,excerpt);row.append(box,info);choices.append(row);
    }
    counts();
  }
  function fail(e){
    meter.reset();
    summary.className='error';
    summary.textContent='Citation processing stopped. No download. '+(e instanceof Refusal?e.message:'Check the file in Word and try a current Chrome or Edge browser.');
    summary.scrollIntoView({block:'nearest'});
  }
  scan.onclick=async()=>{
    const f=file.files[0];reset();if(!f)return;
    if(!/\.docx$/i.test(f.name)||!f.size||f.size>20*MB){summary.textContent='Choose a .docx up to 20 MiB.';return;}
    scan.disabled=file.disabled=$('#forget').disabled=true;
    summary.textContent='You can switch windows. Keep this tab open.';
    try {
      await meter.step(0,'Opening manuscript…');
      state=await scanCitations(new Uint8Array(await f.arrayBuffer()),meter.step);
      present();
      await meter.step(5,'Scan complete · '+state.changes.length+' suggested fix'+(state.changes.length===1?'':'es'));
    }
    catch(e){fail(e);}
    finally {scan.disabled=file.disabled=$('#forget').disabled=false;}
  };
  apply.onclick=async()=>{
    if(!state||state.used)return;
    const n=state.changes.filter(c=>c.selected).length;
    result.hidden=true;file.disabled=scan.disabled=$('#forget').disabled=true;
    summary.textContent='Preparing a separate copy…';
    try {
      await meter.step(0,'Preparing corrected copy…');
      const blob=await exportCitations(state,meter.step);
      saved.download=file.files[0].name.slice(0,-5)+'-citations.docx';
      saved.href=URL.createObjectURL(blob);saved.hidden=false;
      summary.textContent=n+' corrections applied to '+saved.download+'. Compare the copy in Word. Review notes are below.';
      await meter.step(5,'Corrected copy ready');
      saved.click();
    } catch(e){fail(e);}
    finally {
      state=null;choices.replaceChildren();result.hidden=false;$('#selection').hidden=true;
      file.disabled=scan.disabled=$('#forget').disabled=false;
    }
  };
}
