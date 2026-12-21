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
  file.onchange=()=>{
    reset();
    const problem=fileProblem(file.files[0]);
    scan.disabled=!file.files[0]||!!problem;
    if(problem){summary.className='error';summary.textContent=problem;}
  };
  $('#forget').onclick=()=>{file.value='';reset();file.focus();};
  function present(){
    const {changes,paragraphs}=state;
    summary.textContent=state.notes.size?scanCounts(state)+' The tool checks citation form only.':
      'No footnotes found in this document, so there was nothing to check.'+(changes.length?' (The tool did find '+changes.length+' citation'+(changes.length===1?'':'s')+' in the main text.)':'');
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
      box.type='checkbox';box.checked=change.selected;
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
          else if(c.style==='smallCaps'||c.style==='smallCaps!') {span.style.fontVariant='small-caps';if(c.style==='smallCaps!')span.style.fontStyle='normal';}
          now.append(span);
        }
        span.textContent+=c.text;
      }
      // When only the typeface changes, say what changes instead of repeating the text.
      if(change.before===change.after){
        const what=({i:'Make italic: ','-i':'Make roman (not italic): ',smallCaps:'Set in small caps: ','smallCaps!':'Set in small caps: '})[change.styles[0]]||'Change typeface: ';
        pair.append(what,now);
      } else pair.append(was,' → ',now);
      const excerpt=document.createElement('small');excerpt.textContent=change.context;
      excerpt.id='ctx'+changes.indexOf(change);
      box.setAttribute('aria-label',change.where+': '+pair.textContent);
      box.setAttribute('aria-describedby',excerpt.id);
      info.append(context,pair,excerpt);row.append(box,info);choices.append(row);
    }
    counts();
  }
  function fail(e){
    meter.reset();
    summary.className='error';
    summary.textContent=(e instanceof Refusal?e.message:'We couldn’t read this file safely. Open it in Word, save a new copy as .docx, and try again. If that doesn’t help, try a current version of Chrome, Edge or Safari.');
    summary.focus();
  }
  scan.onclick=async()=>{
    const f=file.files[0];reset();if(!f)return;
    const problem=fileProblem(f);
    if(problem){summary.className='error';summary.textContent=problem;summary.focus();return;}
    scan.disabled=file.disabled=$('#forget').disabled=true;
    summary.textContent='You can switch windows. Keep this tab open.';
    try {
      await meter.step(0,'Opening manuscript…');
      state=await scanCitations(new Uint8Array(await f.arrayBuffer()),meter.step);
      present();
      await meter.step(5,'Scan complete · '+state.changes.length+' suggested fix'+(state.changes.length===1?'':'es'));
      summary.focus();
    }
    catch(e){fail(e);}
    finally {scan.disabled=file.disabled=$('#forget').disabled=false;}
  };
  apply.onclick=async()=>{
    if(!state||state.used)return;
    const n=state.changes.filter(c=>c.selected).length;
    const picks=state.changes.map(c=>c.selected);
    result.hidden=true;file.disabled=scan.disabled=$('#forget').disabled=true;
    summary.textContent='Preparing a separate copy…';
    try {
      await meter.step(0,'Preparing corrected copy…');
      const blob=await exportCitations(state,meter.step);
      saved.download=file.files[0].name.slice(0,-5)+'-citations.docx';
      saved.href=URL.createObjectURL(blob);saved.hidden=false;
      await meter.step(5,'Corrected copy ready');
      saved.click();
      // Keep the list so the user can change selections and download again.
      const f=file.files[0];
      state=await scanCitations(new Uint8Array(await f.arrayBuffer()));
      state.changes.forEach((c,i)=>{if(i<picks.length)c.selected=picks[i];});
      choices.replaceChildren();flagList.replaceChildren();present();
      summary.textContent=n+' fix'+(n===1?' was':'es were')+' applied and saved to your Downloads folder as '+saved.download+'. Your original is unchanged. To change your choices, adjust the check boxes below and download again.';
      summary.className='';
      summary.focus();
    } catch(e){fail(e);}
    finally {
      result.hidden=!state;
      file.disabled=scan.disabled=$('#forget').disabled=false;
    }
  };
}
