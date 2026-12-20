'use strict';
const $ = s => document.querySelector(s);
const file = $('#file'), button = $('#manuscript button'), statusBox = $('#status'), link = $('#download');
{
  const p = profile;
  for (const [name,value] of [['Body','12 pt · single spaced'],['Footnotes','10 pt · single spaced'],
    ['Title & subtitle','Centered · all caps'],['Author','Centered · italic'],['Abstract label','Centered · all caps'],['Heading 1','Centered · small caps'],['Heading 2','Centered · italic'],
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
  message(!f || valid ? '' : 'Choose a Word document (.docx) up to 20 MB.', !valid);
};
$('#manuscript form').onsubmit = async event => {
  event.preventDefault();
  const f = file.files[0];
  if (!f || button.disabled) return;
  clearLink();
  button.disabled = file.disabled = $('#toc').disabled = true;
  message('You can switch windows. Keep this tab open.');
  try {
    await meter.step(0,'Opening manuscript…');
    const {blob,report:r}=await formatDocx(new Uint8Array(await f.arrayBuffer()),profile.font,meter.step,{contents:$('#toc').checked});
    link.download = f.name.slice(0,-5) + '-formatted.docx';
    link.href = URL.createObjectURL(blob);
    link.hidden = false;
    await meter.step(5,'Formatting complete');
    const toc=!r.contents?'':r.contents.added?' Table of contents added with '+r.contents.count+' headings. When Word asks to update fields, choose Yes to add page numbers.':
      r.contents.reason==='existing'?' Your draft already has a table of contents, so Folio left it alone.':' No headings found after the abstract, so no table of contents was added.';
    const n=(k,one,many)=>k+' '+(k===1?one:many);
    const found=[r.h1&&n(r.h1,'main heading','main headings'),r.h2&&n(r.h2,'subheading','subheadings'),r.h3&&n(r.h3,'third-level heading','third-level headings')].filter(Boolean);
    message('Your formatted copy is ready: '+link.download+'. Folio found '+(found.length?found.join(', '):'no headings')+'.'+toc+
      (r.skipped?' '+n(r.skipped,'paragraph was','paragraphs were')+' left as is (lists, tables or special formatting).':'')+' Look it over in Word before you send it.');
    link.click();
  } catch (error) {
    meter.reset();
    message('Formatting stopped. No download. '+(error instanceof Refusal ? error.message : 'Could not safely read this file. Check it in Word or try a current Chrome or Edge browser.'),true);
    statusBox.scrollIntoView({block:'nearest'});
  } finally {
    file.disabled = button.disabled = $('#toc').disabled = false;
  }
};

// Feedback goes to the address in defaults.json; the link stays hidden until one is set.
if(profile.feedbackEmail){
  const f=$('#feedback');
  f.href='mailto:'+profile.feedbackEmail+'?subject='+encodeURIComponent('Folio feedback')+'&body='+encodeURIComponent(
    'What I was doing (formatting or checking citations):\n\nWhat happened:\n\nWhat I expected:\n\nBrowser and computer (for example, Chrome on a Mac):\n\nPlease don\'t attach a manuscript unless you\'re comfortable sharing it.\n');
  f.hidden=false;
}
// Switch between the two tools.
for(const btn of document.querySelectorAll('nav button')) btn.onclick=()=>{
  for(const other of document.querySelectorAll('nav button')) {
    const active=other===btn;
    other.setAttribute('aria-pressed',String(active));
    document.getElementById(other.getAttribute('aria-controls')).hidden=!active;
  }
};

setupCorrection();
