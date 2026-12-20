'use strict';
const $ = s => document.querySelector(s);
const file = $('#file'), button = $('#manuscript button'), statusBox = $('#status'), link = $('#download');
{
  const p = profile;
  for (const [name,value] of [['Body','12 pt · single spaced'],['Footnotes','10 pt · single spaced'],
    ['Title & subtitle','Centered · all caps'],['Abstract label','Centered · 8 pt after'],['Heading 1','Centered · small caps'],['Heading 2','Centered · italic'],
    ['Margins',p.side+'″ sides · '+p.vertical+'″ vertical']]) {
    const row = document.createElement('div');
    for (const [tag,text] of [['dt',name],['dd',value]]) {
      const cell = document.createElement(tag);
      cell.textContent = text;
      row.append(cell);
    }
    $('#profile').append(row);
  }
}
function message(text,error=false) {
  statusBox.className = error ? 'error' : '';
  statusBox.textContent = text;
}
const meter=progressPanel('formatMeter');
function clearLink() {
  meter.reset();
  if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
  link.removeAttribute('href');
  link.hidden = true;
}
file.onchange = () => {
  clearLink();
  const f = file.files[0];
  const valid = f && /\.docx$/i.test(f.name) && f.size && f.size <= 20971520;
  button.disabled = !valid;
  message(!f || valid ? '' : 'Choose a nonempty .docx up to 20 MiB.', !valid);
};
$('#manuscript form').onsubmit = async event => {
  event.preventDefault();
  const f = file.files[0];
  if (!f || button.disabled) return;
  clearLink();
  button.disabled = file.disabled = $('#cg').disabled = $('#toc').disabled = true;
  message('You can switch windows. Keep this tab open.');
  try {
    await meter.step(0,'Opening manuscript…');
    const font=$('#cg').checked?profile.referenceFont:profile.font;
    const {blob,report:r}=await formatDocx(new Uint8Array(await f.arrayBuffer()),font,meter.step,{contents:$('#toc').checked});
    link.download = f.name.slice(0,-5) + '-formatted.docx';
    link.href = URL.createObjectURL(blob);
    link.hidden = false;
    await meter.step(5,'Formatting complete');
    const toc=!r.contents?'':r.contents.added?' Table of contents added with '+r.contents.count+' headings. When Word asks to update fields, choose Yes to add page numbers.':
      r.contents.reason==='existing'?' Your draft already has a table of contents, so Folio left it alone.':' No headings found after the abstract, so no table of contents was added.';
    message('Copy ready — '+link.download+'. Headings found — '+r.h1+' level 1, '+r.h2+' level 2, '+r.h3+' level 3.'+toc+' Review headings, numbering and notes in Word. '+r.skipped+' paragraphs skipped.');
    link.click();
  } catch (error) {
    meter.reset();
    message('Formatting stopped. No download. '+(error instanceof Refusal ? error.message : 'Could not safely read this file. Check it in Word or try a current Chrome or Edge browser.'),true);
    statusBox.scrollIntoView({block:'nearest'});
  } finally {
    file.disabled = button.disabled = $('#cg').disabled = $('#toc').disabled = false;
  }
};

// Switch between the two tools.
for(const btn of document.querySelectorAll('nav button')) btn.onclick=()=>{
  for(const other of document.querySelectorAll('nav button')) {
    const active=other===btn;
    other.setAttribute('aria-pressed',String(active));
    document.getElementById(other.getAttribute('aria-controls')).hidden=!active;
  }
};

setupCorrection();
