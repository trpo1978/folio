// Folio acceptance tests. Run: node tests/run-tests.js
const {format,scan,applied}=require('./harness');
const fx=n=>__dirname+'/fixtures/'+n;
let pass=0,fail=0;
function ok(cond,name){if(cond){pass++;}else{fail++;console.log('FAIL',name);}}
const has=(r,note,type,after,style)=>r.changes.some(c=>c.note===note&&c.type===type&&(after==null||c.after===after)&&(style===undefined||c.style===style));
const flagged=(r,note,re)=>r.flags.some(f=>f.note===note&&re.test(f.reason));
const quiet=(r,note)=>!r.changes.some(c=>c.note===note)&&!r.flags.some(f=>f.note===note);
const body=p=>p.jc==='both'&&p.first==='360'&&p.before==='0'&&p.after==='0'&&p.sizes.every(s=>s==='24');
(async()=>{
  // Formatter: test manuscript
  let f=await format(fx('folio-test-manuscript.docx'));
  const P=t=>f.paras.find(p=>p.text.startsWith(t));
  ok(f.report.h1===2&&f.report.h2===2,'manuscript: 2 h1 + 2 h2');
  ok(P('I. Introduction').smallCaps&&!P('I. Introduction').caps,'manuscript: Heading 1 small caps, not all caps');
  ok(P('A. Modern').italic&&P('B. Doctrine').italic&&P('B. Doctrine').jc==='center','manuscript: both Heading 2s centered italic');
  ok(P('Tammy').jc==='center','manuscript: author centered');
  ok(f.page[0]==='12240'&&f.page[1]==='15840','manuscript: US Letter');
  ok(!/Calibri|Aptos/.test(f.stylesXml.match(/<w:docDefaults>[\s\S]*?<\/w:docDefaults>/)[0]),'manuscript: default font not Calibri/Aptos');
  ok(f.noteParas.every(n=>n.sizes.every(s=>s==='20')),'manuscript: footnotes 10 pt');
  // Formatter: converter styles, and the same with Word page-break markers
  for(const name of ['converter-styles.docx','page-break-markers.docx']){
    f=await format(fx(name));
    const bodies=f.paras.filter(p=>['FirstParagraph','BodyText','Compact','Normal'].includes(p.style)&&!/^(Author Name|Abstract)$/.test(p.text));
    ok(f.report.h2===4,name+': 4 Heading 2s found');
    ok(f.report.skipped===0,name+': 0 paragraphs skipped');
    ok(bodies.length===8&&bodies.every(body),name+': every body paragraph formatted identically');
    ok(f.paras.find(p=>p.text==='Author Name').jc==='center',name+': author line centered');
    ok(f.noteParas.every(n=>n.sizes.every(s=>s==='20')),name+': footnotes 10 pt');
  }
  // Table of contents
  for(const [name,count,after] of [['folio-test-manuscript.docx',4,'This test manuscript'],['converter-styles.docx',4,'This fixture uses'],['page-break-markers.docx',4,'This fixture uses']]){
    f=await format(fx(name),{contents:true});
    const i=f.paras.findIndex(p=>p.text==='Table of Contents');
    ok(f.report.contents.added&&f.report.contents.count===count,name+': contents lists '+count+' headings');
    ok(i>0&&f.paras[i-1].text.startsWith(after)&&f.paras[i].jc==='center','TOC placed right after the abstract in '+name);
    ok(/<w:instrText[^>]*> TOC \\h \\z \\u <\/w:instrText>/.test(f.xml)&&/updateFields/.test(f.settingsXml),name+': TOC field and update-on-open set');
  }
  f=await format(fx('folio-test-manuscript.docx'),{contents:false});
  ok(!f.paras.some(p=>p.text==='Table of Contents')&&!/updateFields/.test(f.settingsXml),'no TOC when the option is off');
  // Citations: test manuscript
  let r=await scan(fx('folio-test-manuscript.docx'));
  ok(has(r,1,'Reported case','5 U.S. (1 Cranch) 137, 177 (1803)'),'cite 1 Cranch');
  ok(has(r,2,'Id. reference','Id. at 178','i'),'cite 2 Id.');
  ok(has(r,3,'Article title',null,'i')&&has(r,3,'Law journal','101 Yale L.J. 1193, 1197 (1992)','smallCaps'),'cite 3 article + journal');
  ok(has(r,4,'Signal','See, e.g.,','i')&&has(r,4,'Reported case','60 U.S. (19 How.) 393 (1857)')&&has(r,4,'Case name','Ex parte McCardle, ')&&has(r,4,'Reported case','74 U.S. (7 Wall.) 506 (1869)'),'cite 4 signal, parallels, Ex parte');
  ok(has(r,5,'U.S. Code','42 U.S.C. § 1983'),'cite 5 U.S.C.');
  ok(has(r,6,'Constitution','U.S. Const. amend. XIV, § 1','smallCaps'),'cite 6 Constitution');
  ok(has(r,7,'Congressional Globe','Cong. Globe, 39th Cong., 1st Sess. 1088 (1866)'),'cite 7 Cong. Globe');
  ok(flagged(r,8,/court/i),'cite 8 court flag');
  ok(has(r,9,'Case name','Brown v. Bd. of Educ., ')&&has(r,9,'Reported case','347 U.S. 483, 493–95 (1954)'),'cite 9 Brown + range');
  ok(has(r,10,'Id. reference','Id.','i')&&flagged(r,10,/Id\./),'cite 10 ibid');
  ok(has(r,11,'Book author and title',null,'smallCaps')||flagged(r,11,/Book/),'cite 11 book');
  ok(r.changes.filter(c=>c.note===12).every(c=>c.type==='Short form'&&c.style==='i')&&!r.flags.some(f=>f.note===12),'cite 12 supra (italic only)');
  ok(quiet(r,13),'cite 13 untouched');
  ok(has(r,14,'Case pinpoint','Brown, 347 U.S. at 494'),'cite 14 at p.');
  ok(r.changes.some(c=>c.note===15&&/III, The/.test(c.after)),'cite 15 spacing');
  ok(!r.flags.some(f=>f.note==='body'),'body text not flagged');
  // Citations: converter styles
  r=await scan(fx('converter-styles.docx'));
  ok(quiet(r,1)&&quiet(r,6),'converter 1 & 6 quiet');
  ok(has(r,2,'Law journal',null,'smallCaps'),'converter 2 journal small caps');
  ok(has(r,3,'Federal rule',null,'smallCaps'),'converter 3 rule');
  ok(has(r,4,'Law journal',"5 Written Commc'n 251 (1988)"),'converter 4 Commc\'n');
  ok(!r.flags.some(f=>f.note===5),'converter 5 supra not flagged');
  ok(flagged(r,7,/cited in full in note 2/)&&flagged(r,7,/first page/)&&has(r,7,'Signal','see also','i'),'converter 7 flags + see also');
  ok(has(r,8,'Constitution','U.S. Const. art. III, § 2','smallCaps'),'converter 8 Constitution');
  // Citations: round 2 fixtures
  r=await scan(fx('after-unrecognized-clause.docx'));
  ok(quiet(r,1)&&r.state.cleanNotes===1,'after-unrecognized 1 counted as matched');
  ok(has(r,2,'Law journal',null,'smallCaps'),'after-unrecognized 2 Benoit reached');
  ok(has(r,3,'Federal rule',null,'smallCaps'),'after-unrecognized 3 rule');
  r=await scan(fx('real-world-runs.docx'));
  ok(has(r,1,'Law journal','40 Rhetoric Soc’y Q. 251, 257 (2010)','smallCaps')&&!flagged(r,1,/abbreviation/),'runs 1 curly apostrophe');
  ok(has(r,5,'Federal rule',null,'smallCaps')&&has(r,6,'Federal rule',null,'smallCaps')&&!r.changes.some(c=>c.note===5&&/Escott/.test(c.before)),'runs 5-6 advisory note');
  ok(flagged(r,7,/first page/),'runs 7 missing first page');
  // Case-name typeface in footnotes (Bluebook 2.1(a)): full citations roman, procedural
  // phrases italic, one-party short forms italic, textual sentences untouched.
  r=await scan(fx('case-typeface.docx'));
  const sty=(n,t)=>r.state.changes.find(c=>/^Footnote (\d+)/.exec(c.where)?.[1]==n&&c.type===t)?.styles||[];
  ok(sty(1,'Case name').join()==='-i','case 1 italic full-cite name -> roman');
  ok(quiet(r,2),'case 2 Mata (comma in party name) recognized, already correct');
  ok(sty(3,'Case pinpoint').join()==='i','case 3 one-party short form -> italic');
  ok(sty(4,'Case name').join()==='-i','case 4 Ex parte stays italic, party -> roman');
  ok(quiet(r,5)&&quiet(r,6),'case 5 textual sentence and 6 italic short form untouched');
  const ct=await applied(fx('case-typeface.docx'));
  ok(ct[1].startsWith('Escott v. BarChris')&&ct[4].startsWith('[i:Ex parte ]McCardle')&&ct[3].startsWith('[i:Brown]'),'case typeface applied correctly');
  // Applying corrections produces a valid file
  for(const n of ['folio-test-manuscript.docx','converter-styles.docx','real-world-runs.docx','after-unrecognized-clause.docx','case-typeface.docx']){
    try{const a=await applied(fx(n));ok(Object.keys(a).length>0,'apply '+n);}catch(e){ok(false,'apply '+n+': '+e.message);}
  }
  const a=await applied(fx('folio-test-manuscript.docx'));
  ok(/\[sc:Yale L\.J\.\]/.test(a[3])&&/\[i:See, e\.g\.,\]/.test(a[4])&&/\[i:supra\]/.test(a[12]),'applied formatting lands on the right words');
  // Faculty-facing labels use printed footnote numbers
  r=await scan(fx('folio-test-manuscript.docx'));
  ok(r.state.changes.every(c=>/^(Footnote \d+|Main text, paragraph \d+)( |$|,)/.test(c.where)),'labels use footnote numbers');
  console.log(pass+' passed, '+fail+' failed');
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
