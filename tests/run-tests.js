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
  ok(has(r,1,'Case citation','5 U.S. (1 Cranch) 137, 177 (1803)'),'cite 1 Cranch');
  ok(has(r,2,'Id.','Id. at 178','i'),'cite 2 Id.');
  ok(has(r,3,'Article title',null,'i')&&has(r,3,'Law journal','101 Yale L.J. 1193, 1197 (1992)','smallCaps'),'cite 3 article + journal');
  ok(has(r,4,'Signal','See, e.g.,','i')&&has(r,4,'Case citation','60 U.S. (19 How.) 393 (1857)')&&has(r,4,'Case name','Ex parte McCardle, ')&&has(r,4,'Case citation','74 U.S. (7 Wall.) 506 (1869)'),'cite 4 signal, parallels, Ex parte');
  ok(has(r,5,'U.S. Code','42 U.S.C. § 1983'),'cite 5 U.S.C.');
  ok(has(r,6,'Constitution','U.S. Const. amend. XIV, § 1','smallCaps'),'cite 6 Constitution');
  ok(has(r,7,'Congressional Globe','Cong. Globe, 39th Cong., 1st Sess. 1088 (1866)'),'cite 7 Cong. Globe');
  ok(flagged(r,8,/court/i),'cite 8 court flag');
  ok(has(r,9,'Case name','Brown v. Bd. of Educ., ')&&has(r,9,'Case citation','347 U.S. 483, 493–95 (1954)'),'cite 9 Brown + range');
  ok(has(r,10,'Id.','Id.','i')&&flagged(r,10,/Id\./),'cite 10 ibid');
  ok(has(r,11,'Book author and title',null,'smallCaps!')||flagged(r,11,/Book/),'cite 11 book');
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
  for(const n of ['folio-test-manuscript.docx','converter-styles.docx','real-world-runs.docx','after-unrecognized-clause.docx','case-typeface.docx','books.docx','coverage.docx','web-magazines.docx']){
    try{const a=await applied(fx(n));ok(Object.keys(a).length>0,'apply '+n);}catch(e){ok(false,'apply '+n+': '+e.message);}
  }
  const a=await applied(fx('folio-test-manuscript.docx'));
  ok(/\[sc:Yale L\.J\.\]/.test(a[3])&&/\[i:See, e\.g\.,\]/.test(a[4])&&/\[i:supra\]/.test(a[12]),'applied formatting lands on the right words');
  // Books (Bluebook rule 15)
  r=await scan(fx('books.docx'));
  const bk=(n,t)=>r.state.changes.filter(c=>c.where==='Footnote '+n&&c.type===t);
  const sc=(n,a)=>bk(n,'Book author and title').some(c=>c.after===a&&c.styles.join()==='smallCaps!');
  ok(sc(1,'Michael R. Smith, Advanced Legal Writing: Theories and Strategies in Persuasive Writing')&&bk(1,'Book edition')[0]?.after==='(3d ed. 2013)','book 1: title with colon, 3rd ed. -> 3d ed.');
  ok(sc(2,'J.L. Austin, How to Do Things with Words'),'book 2: no pinpoint');
  ok(sc(3,'Clifford Winston, Robert W. Crandall & Vikram Maheshri, First Thing We Do, Let’s Deregulate All the Lawyers')&&sc(3,'Deborah L. Rhode, Access to Justice')&&bk(3,'Book pinpoint')[0]?.after==='45','book 3: several authors, comma in title, second book, p. removed');
  ok(sc(4,'Aristotle, On Rhetoric: A Theory of Civic Discourse'),'book 4: bk./ch. pinpoint, translator, parenthetical');
  ok(flagged(r,5,/Multivolume/)&&!r.changes.some(c=>c.note===5),'book 5: multivolume flagged, not changed');
  ok(sc(6,'Cicero, De Oratore'),'book 6: section pinpoint');
  ok(quiet(r,7)&&quiet(r,8),'book 7-8: prose and Restatement untouched');
  ok(!bk(9,'Book author and title').length,'book 9: journal article not treated as a book');
  ok(quiet(r,10),'book 10: already small caps');
  ok(sc(11,'Wayne C. Booth, The Rhetoric of Fiction')&&bk(11,'Book edition')[0]?.after==='(2d ed. 1983)','book 11: 2nd edition -> 2d ed.');
  ok(r.changes.some(c=>c.note===12&&c.type==='Short form'),'book 12: supra with n. pinpoint');
  // Regression tests from the AI testers (Dec 2026)
  const T=n=>fx('testers/'+n);
  for(const name of ['s01d_title_comma','s16a_two_authors_and','s16c_author_star','s20_no_abstract_no_intro_label']){
    f=await format(T(name+'.docx'),{contents:true});
    ok(f.paras[0].caps&&f.paras[0].jc==='center'&&f.paras[1].italic&&f.paras[1].jc==='center',name+': title in caps and byline centered italic');
  }
  f=await format(T('s19_heading_variants.docx'),{contents:true});
  ok(f.paras.some(p=>p.text.startsWith('II. Congress, the Court')&&p.smallCaps&&p.jc==='center'),'heading with commas recognized');
  f=await format(T('s17_heading_footnote.docx'),{contents:true});
  ok(f.report.h2===1&&f.paras.some(p=>p.text==='A. The Record'&&p.jc==='center'&&p.italic),'heading with a footnote recognized');
  f=await format(T('s02b_autonumber_normal_bold.docx'),{contents:true});
  ok(f.report.h1>=3&&f.paras.findIndex(p=>p.text==='Table of Contents')<f.paras.findIndex(p=>p.text==='Introduction'&&p.smallCaps),'auto-numbered headings recognized; TOC before the Introduction');
  f=await format(T('s06_block_quotes.docx'),{contents:true});
  ok(f.paras.some(p=>p.text.startsWith('No State shall')&&p.sizes[0]==='21'),'indented block quotation kept as a quotation');
  f=await format(T('s09_endnotes.docx'));
  ok(f.report.notes>0,'endnotes formatted');
  r=await scan(T('cites-secondary.docx'));
  const art=(n)=>r.state.changes.find(c=>c.where==='Footnote '+n&&c.type==='Article title');
  ok(art(5)?.after==='Rethinking Standing'&&art(6)?.after==='Rethinking Standing','Note/Comment designation stays roman');
  ok(!r.flags.some(x=>/journal abbreviation/.test(x.reason)),'no false journal-abbreviation flags');
  r=await scan(T('cites-jr.docx'));
  ok(r.state.changes.find(c=>c.where==='Footnote 1'&&c.type==='Article title')?.after==='Judicial Supremacy','"Jr." is not part of the title');
  r=await scan(T('cites-more.docx'));
  const jr=n=>r.state.changes.find(c=>c.where==='Footnote '+n&&c.type==='Law journal')?.after||'';
  ok(jr(1).includes('U. Chi. L. Rev.')&&jr(2).includes('N.Y.U. L. Rev.')&&jr(7).includes('Yale J.L. & Tech.'),'T13 abbreviations close up correctly');
  r=await scan(T('cites-statutes.docx'));
  ok(!r.state.changes.some(c=>c.where==='Footnote 32'),'correct Congressional Globe cite left alone');
  ok(r.state.changes.some(c=>c.where==='Footnote 20'&&c.after==='U.S. Const. amend. XIV'),'amend. 14 -> amend. XIV');
  r=await scan(T('cites-short.docx'));
  ok(!r.flags.some(x=>/didn.t recognize|couldn.t read/.test(x.reason)),'no noisy "couldn\'t read" flags on Id. forms');
  ok(r.state.changes.some(c=>c.where==='Footnote 26'&&c.after==='with'),'Compare ... with ... recognized');
  r=await scan(T('cites-misc.docx'));
  ok(!r.flags.some(x=>x.note<=2&&/first page/.test(x.reason)),'briefs and transcripts not flagged as journals');
  r=await scan(T('cites-edge.docx'));
  ok(r.state.changes.some(c=>c.where==='Footnote 4'&&c.type==='Case citation'&&c.styles.includes('-i')),'italic reporter and date set roman');
  r=await scan(T('cites-prose.docx'));
  ok(!r.flags.some(x=>/first page/.test(x.reason)),'prose not flagged as journal');
  r=await scan(T('cites-usc2.docx'));
  ok(![1,2,3].some(n=>r.state.changes.some(c=>c.where==='Footnote '+n&&/§§/.test(c.after))),'hyphenated U.S.C. section is not a range');
  ok(r.state.changes.some(c=>c.where==='Footnote 4'&&c.after==='42 U.S.C. §§ 1981–1983'),'U.S.C. range gets §§ and an en dash');
  r=await scan(T('cites-more.docx'));
  ok(r.state.changes.some(c=>c.where==='Footnote 6'&&c.after.includes('Am. U. L. Rev.'))&&r.state.changes.some(c=>c.where==='Footnote 14'&&c.after.startsWith('Regents of the Univ. of Cal.')),'Am. U. L. Rev.; state names abbreviated inside party names');
  // State and regional reporters, Westlaw, C.F.R., Federal Register, subsequent history, newspapers, websites
  r=await scan(fx('coverage.docx'));
  const cv=await applied(fx('coverage.docx'));
  ok(cv[1].includes('700 N.W.2d 500')&&cv[2].includes('50 So. 2d 100'),'regional reporter spacing (N.W.2d, So. 2d)');
  ok(quiet(r,3)&&r.state.cleanNotes>=3,'correct Cal. Rptr. 3d citation left alone');
  ok(flagged(r,4,/court/),'regional reporter missing the court is flagged');
  ok(cv[5].includes('(D. Minn. Jan. 5, 2023)')&&flagged(r,6,/exact date/)&&!r.changes.some(c=>c.note===19&&c.type!=='Signal'),'Westlaw months abbreviated; missing date flagged; correct WL cite unchanged');
  ok(cv[7]==='40 C.F.R. § 51.100 (2024).'&&cv[8].startsWith('29 C.F.R. pt. 1630')&&flagged(r,8,/year/),'C.F.R. form and missing year');
  ok(cv[9].includes('88 Fed. Reg. 12,345 (Mar. 1, 2023)')&&flagged(r,10,/date of publication/),'Federal Register form and missing date');
  ok(cv[11].includes("[i:aff'd], 550 U.S. 1")&&cv[12].includes('(1973), [i:overruled by] Dobbs')&&quiet(r,13)&&quiet(r,20),'subsequent history italic, commas only where Bluebook puts them');
  ok(cv[14].startsWith('Adam Liptak, [i:Justices Weigh Case], [sc:N.Y. Times], Jan. 5, 2023, at A1')&&cv[15].startsWith('[i:Court Rules on Map], [sc:Star Trib.]'),'newspapers: title italic, paper abbreviated in small caps, month abbreviated');
  ok(flagged(r,16,/Website/)&&cv[17].includes('(last visited Jan. 5, 2024)')&&quiet(r,18),'websites: missing date flagged, last visited fixed, prose untouched');
  // Second AI test pass on the new areas
  let lk=await applied(T('cites2-look.docx'));
  ok(lk[3].startsWith('Critics disagreed. Jane Doe, Court Rules')&&lk[4].startsWith('For the backstory, [i:see] Jane Doe, [i:Court Rules]'),'prose before a newspaper citation is never italicized');
  ok(lk[1].includes('Editorial, [i:Court Rules]')&&lk[2].includes('Opinion, [i:Court Rules]'),'Editorial/Opinion labels stay roman');
  lk=await applied(T('cites2-news.docx'));
  ok(lk[22].startsWith('The Wall Street Journal editorial board disagreed. [i:See] Editorial, [i:Court Rules]'),'newspaper after a prose sentence');
  ok(lk[3].includes('[sc:N.Y. Times], June 1, 2023, at A1, A15')&&lk[7].includes('[sc:N.Y. Times] (June 1, 2023), https://'),'newspaper with several pages, and online form');
  lk=await applied(T('cites-cases.docx'));
  ok(lk[21].startsWith('Missouri')&&lk[26].includes('City of New York')&&lk[35].includes('Se. Pa.'),'a place that is the party is not abbreviated; Southeastern -> Se.');
  lk=await applied(T('cites2-history.docx'));
  ok(lk[12].includes('[i:overruled by] Brown')&&lk[15].includes('[i:superseded by statute]'),'history phrase italic before unrecognized citations');
  lk=await applied(T('cites2-reporters.docx'));
  ok(lk[20].includes("200 F. App'x 100")&&lk[28].includes('at *3 (')&&lk[29].includes('at *3–4 ('),"Fed. Appx. -> F. App'x; Westlaw star pages");
  // Magazines by month and websites (Bluebook 16.6, 18.2.2)
  r=await scan(fx('web-magazines.docx'));
  const wm=await applied(fx('web-magazines.docx'));
  ok(wm[1].includes('[i:The Robots Are Coming], [sc:New Yorker], Mar. 4, 2019')&&wm[2].includes("[sc:Harper's Mag.], May 2022, at 40"),'magazines with a day or a month only');
  ok(wm[3].includes('[i:Opinion Analysis: Court Refuses to Resurrect Nondelegation Doctrine], [sc:SCOTUSblog] (June 20, 2019, 4:41 PM)')&&wm[4].includes('[sc:Volokh Conspiracy] (Jan. 5, 2024)'),'blog posts: title italic, blog name small caps, month abbreviated');
  ok(wm[5].includes('[sc:Mitchell Hamline Sch. of L.]')&&quiet(r,6),'website names keep small words; two-part web cites left alone');
  ok(wm[7].startsWith('For background, [i:see] Jane Doe, [i:Title of Post]'),'prose before a website citation is not italicized');
  ok(quiet(r,8)&&quiet(r,9)&&quiet(r,11),'prose with a URL, quoted URL, and a case with a URL are left alone');
  ok(flagged(r,10,/Website/),'undated website still flagged');
  // Faculty-facing labels use printed footnote numbers
  r=await scan(fx('folio-test-manuscript.docx'));
  ok(r.state.changes.every(c=>/^(Footnote \d+|Main text, paragraph \d+)( |$|,)/.test(c.where)),'labels use footnote numbers');
  console.log(pass+' passed, '+fail+' failed');
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
