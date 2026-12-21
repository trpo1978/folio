// Offline law-review citation cleanup. All offsets refer to the original text.

const space='[ \\u00a0\\u202f]';
const page='\\d{1,6}', dash='[-–—]';
const range=page+'(?:'+space+'*'+dash+space+'*'+page+')?';
const tail='('+page+')(?:'+space+'*,'+space+'*('+range+'))?'+space+'*\\(('+space+'*(?:[A-Za-z0-9. &]{1,32} )?\\d{4}'+space+'*)\\)';
const reporterNames={
  us:'U.S.',sct:'S. Ct.',f2d:'F.2d',f3d:'F.3d',f4th:'F.4th',
  fsupp:'F. Supp.',fsupp2d:'F. Supp. 2d',fsupp3d:'F. Supp. 3d',
  // Regional and state reporters (Bluebook table T1). Adjacent single capitals close up
  // ("N.W.2d"); "So. 2d" and "Cal. Rptr. 3d" keep their space.
  a:'A.',a2d:'A.2d',a3d:'A.3d',ne:'N.E.',ne2d:'N.E.2d',ne3d:'N.E.3d',nw:'N.W.',nw2d:'N.W.2d',
  se:'S.E.',se2d:'S.E.2d',sw:'S.W.',sw2d:'S.W.2d',sw3d:'S.W.3d',p:'P.',p2d:'P.2d',p3d:'P.3d',
  so:'So.',so2d:'So. 2d',so3d:'So. 3d',calrptr:'Cal. Rptr.',calrptr2d:'Cal. Rptr. 2d',calrptr3d:'Cal. Rptr. 3d',
  fedappx:"F. App'x",nys:'N.Y.S.',nys2d:'N.Y.S.2d',nys3d:'N.Y.S.3d',"fapp'x":"F. App'x","fapp’x":"F. App'x",br:'B.R.',led:'L. Ed.',led2d:'L. Ed. 2d'
};
// Reporters whose citations need the court in the date parenthetical (all but the Supreme Court's).
const needsCourt=c=>!['U.S.','S. Ct.','L. Ed.','L. Ed. 2d'].includes(c);
// Months in citations (Bluebook table T12).
function months(s){
  return s.replace(/\b(January|February|March|April|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?/g,
    w=>abbreviations.months[w]||abbreviations.months[w.replace(/\.$/,'')]||w);
}
// Subsequent history (Bluebook 10.7). The phrase is italic; a comma sets it off.
const HISTORY=String.raw`(?:aff[’']d|rev[’']d|cert\. (?:denied|granted|dismissed)|vacated(?: and remanded)?|overruled(?: in part)? by|abrogated by|superseded by statute(?:,? as stated in)?|appeal dismissed|reh[’']g(?: en banc)? (?:denied|granted)|modified|withdrawn)(?: in part| mem\.| on other grounds| per curiam| sub nom\.)*`;
const normalized=s=>s.replace(/[.\s,–—-]/gu,'');
const straight=s=>s.replace(/[’‘]/g,"'");
// Inline markers that carry no text and must not split a citation.
const markers=new Set(['proofErr','bookmarkStart','bookmarkEnd','permStart','permEnd','commentRangeStart','commentRangeEnd']);
// A short excerpt around a change that starts and ends on whole words.
function excerpt(text,start,end){
  let a=Math.max(0,start-45),b=Math.min(text.length,end+45);
  if(a>0){const s=text.indexOf(' ',a);a=s>=0&&s<start?s+1:a;}
  if(b<text.length){const s=text.lastIndexOf(' ',b);b=s>end?s:b;}
  return (a>0?'…':'')+text.slice(a,b).trim()+(b<text.length?'…':'');
}
function within(node,names){
  for(let n=node.parentElement;n;n=n.parentElement) if(names.includes(n.localName)) return true;
  return false;
}
// Quotations and URLs are never edited. Return their [start,end) spans.
function protectedSpans(text){
  const spans=[];
  for(const re of [/“[^”]*”?/gu,/‘[^’]*’(?![\p{L}])/gu,/"[^"]*"?/gu,/(?:https?:\/\/|www\.)\S+/giu])
    for(const m of text.matchAll(re)) spans.push([m.index,m.index+m[0].length]);
  return spans;
}
// Start of the next citation clause after `from`: past a semicolon, or before a
// signal that opens a new sentence or follows a comma. Skips parentheses and quotations.
const opener=/^(?:See(?: also| generally|, e\.g\.,)?|But see|But cf\.|Cf\.|Compare|Accord|Contra|E\.g\.,|Id\.)\s/u;
function nextClause(text,from){
  let depth=0,quote=false;
  for(let i=from;i<text.length;i++){
    const c=text[i];
    if(c==='“'||(c==='"'&&!quote)){quote=true;continue;}
    if(c==='”'||(c==='"'&&quote)){quote=false;continue;}
    if(quote)continue;
    if(c==='(')depth++;
    else if(c===')')depth=Math.max(0,depth-1);
    else if(depth)continue;
    else if(c===';'){let j=i+1;while(/\s/.test(text[j]||''))j++;return j<text.length?j:-1;}
    else if((c==='.'||c===',')&&/\s/.test(text[i+1]||'')){
      let j=i+1;while(/\s/.test(text[j]||''))j++;
      const rest=text.slice(j);
      if(c==='.'&&opener.test(rest))return j;
      if(c===','&&/^(?:see(?:,? e\.g\.,| also| generally)?|with)\s/.test(rest))return j;
      if(c===','&&new RegExp('^'+HISTORY,'u').test(rest))return j;
    } else if(c===' '&&text[i-1]===')'&&depth===0){
      let j=i;while(/\s/.test(text[j]||''))j++;
      if(new RegExp('^'+HISTORY,'u').test(text.slice(j)))return j;
    }
  }
  return -1;
}
const cue=/\b(?:supra note|infra note|ibid\.|id\.?\s+at|U\.?\s*S\.?\s*C\b|Fed\. R\.|F\.\s*(?:Supp|[234])|L\.\s*(?:Rev|J)\b)|§|\d\s+U\.?\s*S\.?\s+\d/iu;
function pinRange(s){
  return s.replace(/(\d+)\s*[-–—]\s*(\d+)/g,(_,a,b)=>{
    if(a.length===b.length&&+b>+a){
      let i=0;
      while(i<b.length-2&&a[i]===b[i]) i++;
      b=b.slice(i);
    }
    return a+'–'+b;
  });
}
function historical(volume){
  let prior=0;
  for(const [limit,name] of abbreviations.reporters){
    if(+volume>0&&+volume<=limit)return ' ('+(volume-prior)+' '+name+')';
    prior=limit;
  }
  return '';
}
// Periodical names (Bluebook table T13): abbreviate listed words, use "&" for "and",
// omit "a", "at", "in", "of" and "the", and close up adjacent single capitals
// ("N.Y. U." -> "N.Y.U.", "J. L." -> "J.L."). Proper names not in the table stay as written.
function journalName(name,keepSmallWords=false){
  const dict=abbreviations.journals;
  let text=name;
  for(const [phrase,abbr] of Object.entries(abbreviations.journalPhrases||{}))text=text.split(phrase).join(abbr);
  const known=new Set(Object.values(dict).map(straight));
  const out=[];
  for(const w of text.split(/\s+/)){
    if(!keepSmallWords){
      if(/^(?:a|at|in|of|the|The)$/.test(w)&&out.length)continue;
      if(/^The$/.test(w))continue;
    } else if(/^(?:a|at|in|of|the|on|for)$/.test(w)){out.push(w);continue;}
    const key=straight(w);
    if(Object.hasOwn(dict,key))out.push(dict[key]);
    else if(known.has(key)||/^\p{Lu}/u.test(w)||/^(?:&|\d+d|\d+th)$/u.test(w))out.push(w);
    else return null;
  }
  const single=w=>/^(?:\p{Lu}\.)+$/u.test(w);
  const merged=[];
  for(const w of out){
    const prev=merged.at(-1);
    // "U." for an institution stays set off ("Am. U. L. Rev.", "N.Y.U. L. Rev."), but "J.L." closes up.
    if(merged.length&&single(w)&&single(prev)&&!(w==='L.'&&(prev.length>2||prev==='U.')))merged[merged.length-1]+=w;
    else merged.push(w);
  }
  return merged.join(' ');
}
// Books (Bluebook rule 15): [vol] AUTHOR, TITLE [pinpoint] (editor/translator, edition year).
// Returns the parts of a book citation at the start of x, or null.
const bookName=/^(?:\p{Lu}[\p{L}’'.-]*|\p{Lu}\.|de|del|da|di|du|van|von|der|den|la|le|St\.|III|II|IV|Jr\.|Sr\.)$/u;
function parseBook(x,ends){
  const paren=/\(([^()]*?\b(?:1[4-9]|20)\d\d)\)/gu;
  for(const m of x.matchAll(paren)){
    const end=m.index+m[0].length;
    if(!ends(end))continue;
    const inside=m[1];
    // A court and year belongs to a case, not a book.
    if(/\b(?:Cir\.|App\.|Ct\.|Sup\.|Bankr\.|D\.[A-Z]|[A-Z]\.D\.|Fed\. Cl\.)/u.test(inside))return null;
    let head=x.slice(0,m.index).replace(/\s+$/u,'');
    // "Author, Volume 1, at 78" is a multivolume work cited in the wrong order.
    const mv=/^([^,;()\d]{2,80}),\s*Vol(?:ume|\.)\s*(\d+)(?:,?\s+(?:at\s+)?([\d–—-]+))?$/u.exec(head);
    if(mv)return {end,multivolume:true,author:mv[1],volume:mv[2],pin:mv[3]||''};
    // A pinpoint is one or more parts separated by commas: bk. II, ch. 2, § 3, 182–84, 41 n.7.
    const part=String.raw`(?:(?:bk\.|ch\.|pt\.|art\.|vol\.)\s*[\dIVXLC]+|§§?\s*[\d.]+(?:\s*[-–—]\s*[\d.]+)?|(?:at\s+)?(?:pp?\.\s*)?\d+[a-z]?(?:\s*[-–—]\s*\d+[a-z]?)?(?:\s*nn?\.\s*\d+)?)`;
    const pinRe=new RegExp(String.raw`(?:,?\s+)(${part}(?:,\s*${part})*)$`,'u');
    const pin=pinRe.exec(head);
    const pinText=pin?pin[1]:'';
    const pinStart=pin?pin.index+pin[0].length-pinText.length:head.length;
    if(pin)head=head.slice(0,pin.index);
    const vol=/^(\d{1,3})\s+/u.exec(head);
    const lead=vol?vol[0].length:0;
    const rest=head.slice(lead);
    // Authors end at the first comma, or at the comma after "& Last Name".
    const amp=rest.lastIndexOf(' & ');
    const cut=rest.indexOf(',',amp>=0?amp:0);
    if(cut<0)return null;
    const gap=/^,\s*/u.exec(rest.slice(cut))[0].length;
    const author=rest.slice(0,cut),title=rest.slice(cut+gap);
    const names=author.split(/,\s+|\s+&\s+/u);
    if(!names.every(n=>{const w=n.split(/\s+/u);return w.length<=6&&w.every(t=>bookName.test(t));}))return null;
    if(!/^[\p{Lu}\d“"‘]/u.test(title)||title.length<2||title.length>250)return null;
    if(/[()]|\breprinted in\b|,\s+\d{1,4}\s+\p{Lu}|\b\d{1,4}\s+(?:The\s+)?\p{Lu}[\p{L}.’' &-]*\s+\d+\b|,\s+in\s+\p{Lu}|\b\d{1,4}\s+\p{Lu}[\p{L}.’' &-]+\s+\d+$|\b(?:Rev\.|J\.|L\.J\.|Q\.|Journal|Review)$/u.test(title))return null;
    return {end,authorStart:lead,author,titleStart:lead+cut+gap,title,gap,pin:pinText,pinStart,paren:m[0],parenStart:m.index,volume:vol?.[1]};
  }
  return null;
}
// Newspapers and magazines (Bluebook 16.6). Returns the parts of the citation at the start of x, or null.
function newspaper(x,ends){
  const names=Object.keys(abbreviations.newspapers).sort((a,b)=>b.length-a.length).map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const month='(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\\.?';
  const page='[A-Z]?\\d+[A-Z]?(?:\\s*[-–]\\s*[A-Z]?\\d+[A-Z]?)?';
  const re=new RegExp('^(.{3,300}?),\\s+('+names.join('|')+')(?:,\\s+|\\s+\\()((?:'+month+'\\s+(?:\\d{1,2},\\s+)?|(?:Spring|Summer|Fall|Autumn|Winter)\\s+)\\d{4})\\)?(?:,\\s+at\\s+'+page+'(?:,\\s*'+page+')*)?(?:,\\s+(?:https?:\\/\\/|www\\.)\\S+?)?(?=$|;|\\.(?:\\s|$)|\\s+\\()','u');
  const m=re.exec(x);
  if(!m||!ends(m[0].length))return null;
  const prefix=m[1];
  // The match must be a single citation: no sentence break or signal inside the author and title.
  if(/\p{Ll}{2,}[.!?]\s+\p{Lu}|(?:^|,\s+|\.\s+)(?:see|See|cf\.|Cf\.|accord|But see)\s/u.test(prefix))return null;
  // Split "Author, Title" when the first part reads as names; otherwise it is all title.
  const cut=prefix.indexOf(', ');
  const names_=cut>0?prefix.slice(0,cut).split(/\s+(?:&|and)\s+|,\s+/u):[];
  const isAuthor=cut>0&&names_.every(n=>{const w=n.split(/\s+/u);return w.length>=2&&w.length<=5&&w.every(t=>bookName.test(t));});
  let titleStart=isAuthor?cut+2:0;
  // Labels such as "Editorial," stay roman (Bluebook 16.6).
  const label=/^(?:Editorial|Opinion|Op-Ed|Letter to the Editor|Commentary|Obituary),\s+/.exec(prefix.slice(titleStart));
  if(label)titleStart+=label[0].length;
  const title=prefix.slice(titleStart);
  if(!/^[\p{Lu}\d“"‘]/u.test(title))return null;
  const paperStart=m[0].indexOf(m[2],prefix.length);
  return {end:m[0].length,title,titleStart,paper:m[2],abbr:abbreviations.newspapers[m[2]],paperStart,date:m[3],dateStart:m[0].indexOf(m[3],paperStart+m[2].length)};
}
// Websites and blogs (Bluebook 18.2.2): Author, Title of Page, WEBSITE NAME (date), URL.
// The page title is italic and the website's name is in small caps (law review footnotes).
function website(x,ends){
  const url=String.raw`(?:https?:\/\/|www\.)\S+?`;
  const a=new RegExp(String.raw`^(.{3,300}?),\s+([^,;()]{2,80}?)\s+\(([^()]*\b(?:1[5-9]|20)\d\d\b[^()]*)\),\s+(${url})(?=$|;|\.(?:\s|$)|\s+\()`,'u').exec(x);
  const b=a?null:new RegExp(String.raw`^(.{3,300}?),\s+([^,;()]{2,80}?),\s+(${url})(?:\s+\((?:last visited|Last visited)[^()]*\))?(?=$|;|\.(?:\s|$))`,'u').exec(x);
  const m=a||b;
  if(!m||!ends(m[0].length))return null;
  const prefix=m[1],site=m[2];
  if(/\p{Ll}{2,}[.!?]\s+\p{Lu}|(?:^|,\s+|\.\s+)(?:see|See|cf\.|Cf\.|accord|But see)\s|\d{1,4}\s+\p{Lu}[\p{L}.]*\s+\d/u.test(prefix))return null;
  if(!/^\p{Lu}/u.test(site)||site.split(/\s+/).length>8||/\b(?:at|ed\.|trans\.)\b|\d{3,}/u.test(site))return null;
  // "Author, Title": the part before the first comma is the author or institutional owner.
  // Only "Author, Title, Site": with two parts Folio can't tell an author from a title or site.
  const cut=prefix.indexOf(', ');
  if(cut<1)return null;
  const titleStart=cut+2, title=prefix.slice(titleStart);
  if(!/^[\p{Lu}\d“"‘]/u.test(title)||/^(?:Note|Comment|Recent Cases?|Book Review|Essay|Editorial|Op-Ed|Letter to the Editor)$/u.test(title.trim()))return null;
  const siteStart=m[0].indexOf(site,prefix.length);
  return {end:m[0].length,title,titleStart,site,abbr:journalName(site,true)||site,siteStart,date:a?m[3]:null,dateStart:a?m[0].indexOf('('+m[3]+')',siteStart)+1:-1};
}
function caseMarks(name){
  const phrase=/^(?:Ex parte|In re)\b|\bex rel\./.exec(name);
  if(!phrase)return [[name,'-i']];
  const before=name.slice(0,phrase.index).trim(),after=name.slice(phrase.index+phrase[0].length).trim();
  return [[before,'-i'],[phrase[0],'i'],[after,'-i']];
}
function party(s){
  // Bluebook 10.2.2 abbreviates table T6 words even when they begin a party's name.
  if(/^United States$/.test(s))return s;
  const initials={'National Labor Relations Board':'NLRB','Federal Trade Commission':'FTC','Securities and Exchange Commission':'SEC',
    'Federal Communications Commission':'FCC','Environmental Protection Agency':'EPA','Equal Employment Opportunity Commission':'EEOC',
    'Internal Revenue Service':'IRS','Immigration and Naturalization Service':'INS','Federal Energy Regulatory Commission':'FERC'};
  if(Object.hasOwn(initials,s))return initials[s];
  let name=s;
  // A state is abbreviated when it is part of a party's name, not when it is the party.
  const place=Object.keys(abbreviations.states).join('|');
  if(!new RegExp('^(?:(?:City|County|State|Commonwealth|Town|Village|Borough|Parish|People of the State) of )?(?:'+place+')(?: ex rel\\..*)?$').test(s))
    for(const [state,abbr] of Object.entries(abbreviations.states))name=name.replace(new RegExp('\\b'+state+'\\b','g'),abbr);
  return name.split(' ').map(word=>Object.hasOwn(abbreviations.parties,word)?abbreviations.parties[word]:word).join(' ');
}
// Only enter clauses at a paragraph boundary, or after a recognized citation.
// Never restart matching inside parentheses, a quotation, a URL or free prose.
function proposals(text,note=false,warn=()=>{},source=()=>{}){
  const hits=[];
  hits.recognized=false;
  const shielded=protectedSpans(text);
  const pages=String.raw`\*?\d{1,6}(?:\s*[-–—]\s*\d{1,6})?(?:\s*(?:&\s*)?nn?\.\s*\d+(?:\s*[-–]\s*\d+)?)?(?:,\s*\*?\d{1,6}(?:\s*[-–—]\s*\d{1,6})?(?:\s*(?:&\s*)?nn?\.\s*\d+)?)*`;
  const reporter=String.raw`(?:U\.?\s*S\.?|S\.?\s*Ct\.?|F\.\s*App[’']x|Fed\.\s*Appx\.?|F\.?\s*(?:Supp\.?(?:\s*[23]d)?|[23]d|4th)|F\.|L\.\s*Ed\.(?:\s*2d)?|B\.\s*R\.|Cal\.\s*Rptr\.(?:\s*[23]d)?|N\.\s*Y\.\s*S\.(?:\s*[23]d)?|So\.(?:\s*[23]d)?|(?:N\.\s*[EW]|S\.\s*[EW])\.(?:\s*[23]d)?|A\.(?:\s*[23]d)?|P\.(?:\s*[23]d)?)`;
  const reporting=new RegExp('^(\\d{1,4})\\s+('+reporter+')(?:\\s+(\\(\\d+ (?:Dall\\.|Cranch|Wheat\\.|Pet\\.|How\\.|Black|Wall\\.)\\)))?\\s+'+tail,'u');
  const short=new RegExp('^([A-Z][\\w.\u2019\x27-]*(?: [A-Z][\\w.-]*){0,4}),\\s*(\\d{1,4} '+reporter+') at (?:pp?\\. *)?('+pages+')','u');
  const proper=/^[\p{Lu}][\p{L}.’'&-]*(?: (?:[\p{Lu}][\p{L}.’'&-]*|of|the|and|&|in|on|for|ex|rel\.)){0,15}$/u;
  function add(start,before,after,type,style,token=after){
    check(before&&text.slice(start,start+before.length)===before,'Could not isolate a citation.');
    // Never propose a change that only swaps a non-breaking space for a plain one.
    const plain=x=>x.replace(/[\u00a0\u202f]/gu,' ');
    if(plain(before)===plain(after))after=before;
    if(token&&!after.includes(token))token=after.slice(plain(after).indexOf(plain(token)),plain(after).indexOf(plain(token))+token.length);
    const marks=Array.isArray(style)?style.filter(([t])=>t):style?[[token,style]]:[];
    hits.push({start,end:start+before.length,before,after,type,marks,style:marks[0]?.[1]||null,token:marks[0]?.[0]});
  }
  // A subsequent-history phrase is italicized even when the citation after it is a form Folio doesn't know.
  function parse(s,at){
    const n=parse0(s,at);
    if(n||!note)return n;
    const h=new RegExp('^('+HISTORY+')(,?)\\s+','u').exec(s);
    if(!h)return 0;
    add(at,h[1],h[1],'Subsequent history','i');
    return h[0].length;
  }
  function parse0(s,at){
    const hist=new RegExp('^('+HISTORY+')(,?)\\s+','u').exec(s);
    const sig=hist?null:/^((?:But see|But cf\.|See also|See generally|See|Compare|Accord|Contra|Cf\.|E\.g\.)(?:,? e\.g\.,?)?,?|with)\s+/i.exec(s);
    const skip=hist?hist[0].length:sig?.[0].length||0;
    const x=s.slice(skip), pos=at+skip;
    let m,book,paper,site,used=0;
    const put=(before,after,type,style,token)=>add(pos,before,after,type,style,token);
    const ends=len=>new RegExp('^(?:$|;|\\.(?:$|\\s)|\\s+\\(|,\\s+with\\s|,?\\s+'+HISTORY+')','u').test(x.slice(len));
    const hit=(re)=>{m=re.exec(x);return m&&ends(m[0].length)};
    if(hit(new RegExp('^(Id|id|Ibid|ibid)\\.?(?:\\s+at\\s*(?:pp?\\.\\s*)?('+pages+'))?(?![\\w])','u')) && (m[2]||m[0].endsWith('.'))){
      // After a signal, "id." is lowercase (Bluebook 4.1).
      const ibid=/ibid/i.test(m[1]), name=sig?'id.':ibid?'Id.':m[1]+'.';
      if(ibid)warn('Confirm that Id. refers to the immediately preceding source.');
      put(m[0],name+(m[2]?' at '+pinRange(m[2]):''),'Id.','i',name);
    } else if(hit(/^([A-Z][\p{L}.’'-]*(?: [A-Z][\p{L}.’'-]*){0,3}),\s*supra note (\d+)(?:,\s*at (?:pp?\.\s*)?(\*?\d+(?:\s*[-–—]\s*\d+)?(?:\s*(?:&\s*)?nn?\.\s*\d+(?:[-–]\d+)?)?(?:,\s*\d+(?:\s*[-–—]\s*\d+)?)*))?/u)){
      put(m[0],m[1]+', supra note '+m[2]+(m[3]?', at '+pinRange(m[3]):''),'Short form','i','supra');
    } else if(hit(short)){
      // A short form naming one party is italicized (Bluebook 2.1(a)).
      put(m[0],m[1]+', '+m[2]+' at '+pinRange(m[3]),'Case pinpoint','i',m[1]);
    } else if(hit(/^infra (?:notes? \d+(?:\s*[-–—]\s*\d+)?(?: and accompanying text)?|Parts? [IVXLC]+(?:\.[A-Z](?:\.\d+)?)?)/)){
      put(m[0],m[0],'Short form','i','infra');
    } else if(hit(/^(\d{1,2})\s+U\.S\.C\.A\.\s*§§?\s*[\w.()-]+(?:\s*[-–—]\s*[\w.()-]+)?/)){
      put(m[0],m[0],'U.S. Code');
    } else if(hit(/^(\d{1,2})\s+U\.?\s*S\.?\s*C\.?\s*(§§?|secs?\.|sections?)\s*(\d+[A-Za-z0-9-]*(?:\([A-Za-z0-9]+\))*(?:\s*[-–—]\s*\d+[A-Za-z0-9-]*(?:\([A-Za-z0-9]+\))*)?)/i)){
      // A hyphen inside a section number is part of it (§ 2000e-5). Only a dash, a spaced
      // hyphen, or a hyphen between two plain numbers (1981-1983) marks a range (Bluebook 3.3(b)).
      let sec=m[3];
      const range=/^(\d+)-(\d+)$/.exec(sec);
      if(range&&range[1].length===range[2].length&&+range[2]>+range[1])sec=range[1]+'–'+range[2];
      sec=sec.replace(/\s+-\s+|\s*[–—]\s*/g,'–');
      const many=/^(§§|secs\.|sections)$/i.test(m[2])||sec.includes('–');
      put(m[0],m[1]+' U.S.C. '+(many?'§§':'§')+' '+sec,'U.S. Code');
    } else if(hit(/^Cong\. Globe,\s*\d+(?:st|nd|rd|th|d) Cong\.,\s*\d+(?:st|nd|rd|th|d) Sess\.\s*\d+(?:\s*[-–—]\s*\d+)?(?:,\s*\d+)*(?:\s*\(\d{4}\))?/)){
      put(m[0],m[0],'Congressional Globe');
    } else if(hit(/^((?:U\.S\.|Ala\.|Alaska|Ariz\.|Ark\.|Cal\.|Colo\.|Conn\.|Del\.|Fla\.|Ga\.|Haw\.|Idaho|Ill\.|Ind\.|Iowa|Kan\.|Ky\.|La\.|Me\.|Md\.|Mass\.|Mich\.|Minn\.|Miss\.|Mo\.|Mont\.|Neb\.|Nev\.|N\.H\.|N\.J\.|N\.M\.|N\.Y\.|N\.C\.|N\.D\.|Ohio|Okla\.|Or\.|Pa\.|R\.I\.|S\.C\.|S\.D\.|Tenn\.|Tex\.|Utah|Vt\.|Va\.|Wash\.|W\. Va\.|Wis\.|Wyo\.) Const\.) (amend\.|art\.|pmbl\.)\s*([IVXLCDM]+|\d{1,2})?(?:,\s*(sections?|secs?\.|§§?)\s*(\d+))?(?:,\s*cl\.\s*(\d+))?/i)){
      // Bluebook 11: "art." and "amend." in lowercase, Roman numerals, "§" for sections.
      const roman=n=>/^\d+$/.test(n)?[[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']].reduce((acc,[v,r])=>{while(n>=v){acc+=r;n-=v;}return acc;},''):n.toUpperCase();
      const kind=m[2].toLowerCase(), num=m[3]?' '+roman(m[3]):'';
      put(m[0],m[1]+' '+kind+num+(m[4]?', '+(/^(§§|secs\.|sections)$/i.test(m[4])?'§§':'§')+' '+m[5]:'')+(m[6]?', cl. '+m[6]:''),'Constitution','smallCaps',m[1]);
    } else if(hit(/^((?:[A-Z][\w.']*\s){1,3}Stat\.(?: Ann\.)?)\s*(secs?\.|sections?)\s*([\d.:-]+[A-Za-z0-9()]*)/)){
      put(m[0],m[1].trimEnd()+' '+(/^(secs\.|sections)$/i.test(m[2])?'§§':'§')+' '+m[3],'State statute');
    } else if(hit(/^(Fed\. R\. (?:(?:Civ|Crim|App)\. P\.|Evid\.)) \d+(?:\(\w+\))*(?: advisory committee[’']s note(?: to (?:\d{4} )?amendments?)?(?: (?:to )?\d{4} amendments?)?)?/)){
      put(m[0],m[0],'Federal rule','smallCaps',m[1]);
    } else if(hit(/^(\d{1,2})\s+(?:C\.?\s*F\.?\s*R\.?|CFR)\s*(§§?|secs?\.|sections?|pts?\.|parts?)?\s*(\d+(?:\.\d+)*[a-z]?(?:\([a-z0-9]+\))*(?:\s*[-–—]\s*\d+(?:\.\d+)*[a-z]?)?)(?:\s*\((\d{4})\))?/i)){
      // Code of Federal Regulations (Bluebook 14.2): TITLE C.F.R. § SECTION (YEAR).
      const sec=m[3].replace(/\s*[-–—]\s*/,'–');
      const kind=/^p/i.test(m[2]||'')?(/s/i.test(m[2].replace(/\.$/,'').slice(2))?'pts.':'pt.'):(/^(§§|secs\.|sections)$/i.test(m[2]||'')||sec.includes('–')?'§§':'§');
      put(m[0],m[1]+' C.F.R. '+kind+' '+sec+(m[4]?' ('+m[4]+')':''),'Regulation');
      if(!m[4])warn('Add the year of the C.F.R. edition, e.g., (2024) (Bluebook 14.2).');
    } else if(hit(/^(?:([^;()]{3,250}?),\s+)?(\d{1,3})\s+(?:Fed\.?\s*Reg\.?|FR)\s+(\d[\d,]*)(?:,\s*(\d[\d,]*))?(?:\s*\(([^()]{4,60})\))?/)){
      // Federal Register (Bluebook 14.2): VOL Fed. Reg. PAGE (Month Day, Year), with commas in five-digit numbers (6.2(a)).
      const num=n=>{const d=n.replace(/,/g,'');return d.length>=5?d.replace(/\B(?=(\d{3})+(?!\d))/g,','):d;};
      const start=m[1]?m[0].indexOf(m[2]+' ',m[1].length):0;
      const piece=m[0].slice(start);
      put(m[0].slice(0,start)+piece,m[0].slice(0,start)+m[2]+' Fed. Reg. '+num(m[3])+(m[4]?', '+num(m[4]):'')+(m[5]?' ('+months(m[5].trim())+')':''),'Federal Register');
      if(!m[5])warn('Add the date of publication, e.g., (Mar. 1, 2023) (Bluebook 14.2).');
    } else if(note&&(paper=newspaper(x,ends))){
      // Newspapers (Bluebook 16.6): Author, Title, NEWSPAPER, Month Day, Year, at PAGE.
      const n=paper;
      if(n.title)add(pos+n.titleStart,n.title,n.title,'Article title','i');
      add(pos+n.paperStart,n.paper,n.abbr,'Newspaper','smallCaps',n.abbr);
      const date=months(n.date);
      if(date!==n.date)add(pos+n.dateStart,n.date,date,'Date');
      used=n.end;
    } else if(note&&(site=website(x,ends))){
      const w=site;
      add(pos+w.titleStart,w.title,w.title,'Web page title','i');
      add(pos+w.siteStart,w.site,w.abbr,'Website name','smallCaps!',w.abbr);
      if(w.date){const date=months(w.date);if(date!==w.date)add(pos+w.dateStart,w.date,date,'Date');}
      used=w.end;
    } else if(hit(/^Congressional Globe,\s*(\d+(?:st|nd|rd|th)) Congress,\s*(\d+(?:st|nd|rd|th)) Session,\s*p\.\s*(\d+) (\(\d{4}\))/)){
      put(m[0],'Cong. Globe, '+m[1]+' Cong., '+m[2]+' Sess. '+m[3]+' '+m[4],'Congressional Globe');
    } else {
      // A party name may end in a business suffix set off by a comma ("Avianca, Inc.").
      const lead=/^\d/.test(x)?null:/^([^,;()]{2,160}?(?:,\s+(?:Inc|Ltd|Co|Corp|L\.L\.C|L\.P|N\.A|S\.A)\.)?),\s*(?=\d)/u.exec(x);
      const body=x.slice(lead?.[0].length||0);
      const report=reporting.exec(body);
      const wl=report?null:/^(\d{4})\s+WL\s+(\d+)(?:,\s*(?:at\s*)?\*\s*(\d+(?:\s*[-–—]\s*\*?\d+)?))?\s*\(([^()]{2,80})\)/.exec(body);
      if((report&&ends((lead?.[0].length||0)+report[0].length))||(wl&&ends((lead?.[0].length||0)+wl[0].length))){
        const [,vol,rep,parallel,first,pin,date]=report||[];
        const canonical=report?reporterNames[rep.replace(/[.\s]/g,'').toLowerCase()]||rep:'WL';
        const parallelText=!report?'':parallel?' '+parallel:canonical==='U.S.'?historical(vol):'';
        if(lead){
          const name=lead[1],parties=name.split(' v. ');
          let replacement;
          const bare=p=>p.replace(/,\s+(?:Inc|Ltd|Co|Corp|L\.L\.C|L\.P|N\.A|S\.A)\.$/,'');
          if(parties.length===2&&parties.every(p=>proper.test(bare(p)))){
            replacement=parties.map(party).join(' v. ');
            if(name==='Brown v. Board of Education'&&canonical==='U.S.'&&vol==='347'&&first==='483')replacement='Brown v. Bd. of Educ.';
          } else if(/^(Ex [Pp]arte|In [Rr]e) /.test(name)&&proper.test(name.split(' ').slice(2).join(' '))){
            replacement=name.replace(/^Ex Parte /,'Ex parte ').replace(/^In Re /,'In re ');
          } else return 0;
          // Law review footnotes: case names in full citations are roman (Bluebook 2.1(a));
          // procedural phrases stay italic.
          if(note)add(pos,lead[0],replacement+', ','Case name',[...caseMarks(replacement),[', ','-i']]);
        }
        if(wl){
          // Westlaw (Bluebook 10.8.1): YEAR WL NUMBER, at *PAGE (COURT Month Day, Year).
          const paren=months(wl[4].trim());
          if(!/(?:Jan|Feb|Mar|Apr|May|June|July|Aug|Sept|Oct|Nov|Dec)\.? \d{1,2}, \d{4}$/.test(paren))
            warn('Westlaw citations need the court and exact date, e.g., (D. Minn. Jan. 5, 2023) (Bluebook 10.8.1).');
          const cite=wl[1]+' WL '+wl[2]+(wl[3]?', at *'+wl[3].replace(/\s*[-–—]\s*\*?/,'–'):'')+' ('+paren+')';
          const start=pos+(lead?.[0].length||0);
          add(start,wl[0],cite,'Westlaw citation',note?'-i':null,cite);
          used=start-pos+wl[0].length;
        } else {
        if(needsCourt(canonical)&&/^\d{4}$/.test(date.trim()))
          warn('Add the court to the date parenthetical, e.g., '+(canonical.startsWith('F.')?'(D.C. Cir. 2010)':canonical==='B.R.'?'(Bankr. D. Minn. 2010)':'(Minn. 2005)')+' (Bluebook 10.4).');
        const start=pos+(lead?.[0].length||0);
        const cite=vol+' '+canonical+parallelText+' '+first+(pin?', '+pinRange(pin):'')+' ('+date.trim()+')';
        add(start,report[0],cite,'Case citation',note?'-i':null,cite);
        used=start-pos+report[0].length;
        }
      } else {
        // Author[, Jr.], [Note,] Title, VOL JOURNAL PAGE (YEAR). The designation stays roman (Bluebook 16.7.1).
        const article=/^([^,;()]{3,80}?(?:,\s+(?:Jr\.|Sr\.|II|III|IV))?),\s*(?:(Note|Comment|Recent Case|Recent Development|Book Review|Book Note|Essay|Symposium(?: Foreword| Introduction| Afterword)?|Foreword|Afterword|Introduction|Response|Reply|Tribute|Lecture|Article|Commentary),\s+)?([^;()]{2,200}?),\s*(?=\d{1,4}\s+\p{Lu})/u.exec(x);
        if(article){article.splice(2,1);}
        const part=x.slice(article?.[0].length||0);
        const j=/^(\d{1,4})\s+((?:[A-Z&][A-Za-z'’.&:-]*,?|of|and|the|in|on|for|at|\d+d)(?: +(?:[A-Z&][A-Za-z'’.&:-]*,?|of|and|the|in|on|for|at|\d+d)){1,12})\s+(\d{1,6})(?:,\s*(\d{1,6}(?:\s*[-–—]\s*\d{1,6})?))?\s*\((\d{4})\)/.exec(part);
        if(j&&ends(x.length-part.length+j[0].length)){
          if(article&&(!proper.test(article[1].replace(/,\s+(?:Jr\.|Sr\.|II|III|IV)$/,''))||!/^\p{Lu}/u.test(article[2])))return 0;
          const name=journalName(j[2]);
          if(!article&&!/(?:Review|Journal|L\.? ?(?:Rev|J)\.?|Q\.|Communication|Commc'n)$/.test(j[2]))return 0;
          if(!name)warn('Check the journal abbreviation (Bluebook table T13).');
          const abbrev=name||j[2].replace(/L\.?\s*(Rev|J)\.?$/u,'L. $1.');
          if(article){
            const title=article[2],i=article[0].lastIndexOf(title);
            add(pos+i,title,title,'Article title','i');
            for(const comma of article[0].matchAll(/,(?!\s)/g))add(pos+comma.index,',',', ','Citation spacing');
          }
          const data=j[1]+' '+abbrev+' '+j[3]+(j[4]?', '+pinRange(j[4]):'')+' ('+j[5]+')';
          add(pos+x.length-part.length,j[0],data,'Law journal','smallCaps',abbrev);
          source('journal '+j[1]+' '+abbrev+' '+j[3],article&&article[1]+', '+article[2]);
          used=x.length-part.length+j[0].length;
        } else if(article&&proper.test(article[1].replace(/,\s+(?:Jr\.|Sr\.|II|III|IV)$/,''))&&/^\p{Lu}/u.test(article[2])&&
                  /^\d{1,4} \p{Lu}[\p{L}.'’ &:,-]{1,80}[\p{L}.]\s*\(\d{4}\)/u.test(part)){
          warn('Journal citation is missing its first page.');
          used=x.length;
        } else if(note&&(book=parseBook(x,ends))){
          const b=book;
          if(b.multivolume){
            warn('Multivolume work: put the volume number before the author, as in '+b.volume+' '+b.author+', Title '+(b.pin||'page')+' (year) (Bluebook rule 3.1).');
          } else {
            const span=x.slice(b.authorStart,b.titleStart+b.title.length);
            add(pos+b.authorStart,span,b.author+', '+b.title,'Book author and title',[[b.author,'smallCaps!'],[b.title,'smallCaps!']]);
            source('book '+b.author+', '+b.title);
            // Bluebook pinpoints take no "p." and editions are "2d", "3d", "ed.".
            const page=/^(?:at\s+)?pp?\.\s*/u.exec(b.pin);
            if(page)add(pos+b.pinStart,b.pin,b.pin.slice(page[0].length),'Book pinpoint');
            const edition=b.paren.replace(/\b(\d+)(?:nd|rd)\s+(?=ed\.|edition)/gu,'$1d ').replace(/\bedition\b/gu,'ed.');
            if(edition!==b.paren)add(pos+b.parenStart,b.paren,edition,'Book edition');
          }
          used=b.end;
        } else return 0;
      }
    }
    if(hist&&note){
      add(at,hist[1],hist[1],'Subsequent history','i');
      // The history phrase is set off by a comma: "aff'd, 400 U.S. 1".
      // A comma follows the phrase only before a bare citation ("aff'd, 550 U.S. 1"),
      // not before a case name ("overruled by Dobbs v. …").
      if(!hist[2]&&/^\d/.test(x))add(at+hist[1].length,hist[0].slice(hist[1].length),', ','Citation punctuation');
      if(hist[2]&&!/^\d/.test(x))add(at+hist[1].length,hist[0].slice(hist[1].length),' ','Citation punctuation');
      if(/\)\s$/.test(text.slice(0,at)))add(at-1,text[at-1],', ','Citation punctuation');
    }
    if(sig&&note){
      const after=sig[1].replace(/,? e\.g\.,?$/i,', e.g.,');
      add(at,sig[1],after,'Signal','i');
    }
    return pos-at+(used||m[0].length);
  }
  // Evaluate every clause on its own. An unrecognized clause never stops the scan.
  let offset=text.match(/^\s*/)[0].length;
  while(offset>=0&&offset<text.length){
    const consumed=parse(text.slice(offset),offset);
    if(consumed){
      hits.recognized=true;
      if(offset&&text[offset-1]===';')add(offset-1,';','; ','Citation spacing');
    }
    offset=nextClause(text,offset+Math.max(consumed,1));
  }
  // Websites (Bluebook 18.2.2): a "(last visited …)" parenthetical is lowercase with abbreviated months;
  // a URL citation with no date needs one.
  if(note){
    for(const v of text.matchAll(/\((last visited|Last visited|Last Visited|Last visited on|last visited on)\s+([^()]{6,40})\)/g)){
      const fixed='(last visited '+months(v[2].trim())+')';
      if(fixed!==v[0]&&!hits.some(h=>h.start<v.index+v[0].length&&h.end>v.index))add(v.index,v[0],fixed,'Website date');
      hits.recognized=true;
    }
    // Check each citation (split at semicolons) that has a web address for a date of its own.
    for(const clause of text.split(/;\s+/)){
      if(/(?:https?:\/\/|www\.)\S+/.test(clause)&&!/last visited/i.test(clause)&&
         !/\b(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.? \d{1,2}, \d{4}\b|\([^()]*\b(?:1[5-9]|20)\d\d\)/.test(clause)){
        warn('Website citation: add the date the page was posted or updated, or "(last visited Month Day, Year)" (Bluebook 18.2.2(c)).');
        break;
      }
    }
  }
  const safe=hits.filter(h=>!shielded.some(([a,b])=>h.start<b&&h.end>a));
  safe.recognized=hits.recognized;
  return safe.sort((a,b)=>a.start-b.start);
}
// Align individual characters within bounded edits. Equal characters keep
// their original run properties. New characters inherit adjacent properties.
function project(hit,owners) {
  const {before:a,after:b}=hit;
  check(a.length<=640&&b.length<=768,'Citation too long for safe comparison.');
  const matched=[];
  if(a===b)for(let i=0;i<a.length;i++)matched[i]=i;
  else {
    const lcs=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
    for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)
      lcs[i][j]=a[i]===b[j]?1+lcs[i+1][j+1]:Math.max(lcs[i+1][j],lcs[i][j+1]);
    for(let i=0,j=0;i<a.length&&j<b.length;){
      if(a[i]===b[j])matched[j++]=i++;
      else if(lcs[i+1][j]>=lcs[i][j+1])i++;
      else j++;
    }
  }
  const output=[],wanted=new Array(b.length).fill(null);
  let from=0;
  for(const [token,style] of hit.marks){
    const start=b.indexOf(token,from);
    check(start>=0);
    for(let j=start;j<start+token.length;j++)wanted[j]=style;
    from=start+token.length;
  }
  const on=(run,key)=>{const e=child(child(run,'rPr'),key);return !!e&&!['0','false','off'].includes(attr(e,'val'));};
  let owner=0;
  for(let j=0;j<b.length;j++){
    owner=matched[j]??owner;
    const run=owners[hit.start+owner].run;
    const style=wanted[j];
    // Only record a change when the run's current typeface differs.
    const needed=style==='-i'?on(run,'i'):style==='smallCaps!'?(!on(run,'smallCaps')||on(run,'i')):style?!on(run,style):false;
    output.push({run,text:b[j],style:needed?style:null});
  }
  if(a===b&&!output.some(c=>c.style&&/[\p{L}\d]/u.test(c.text)))for(const c of output)c.style=null;
  return output;
}
function scanParagraph(p,where,fields,state,path,story) {
  const W=p.namespaceURI;
  const visible=all(p,'t').map(t=>t.textContent).join('');
  const flag=(reason,excerpt=visible)=>{
    state.flags.push({where,reason,excerpt:excerpt.slice(0,200)});
    if(path===NOTES)state.touched.add(story);
  };
  const source=(...keys)=>{
    if(path!==NOTES)return;
    const id=attr(story,'id');
    const names=keys.filter(Boolean).map(k=>k.toLowerCase().replace(/[^a-z0-9]/g,''));
    const prior=names.map(k=>state.sources.get(k)).find(n=>n&&n!==id);
    if(prior)flag('Source was cited in full in note '+prior+'; consider a short form or supra.');
    for(const key of names)if(!state.sources.has(key))state.sources.set(key,id);
  };
  if(!visible.trim()) return;
  state.paragraphs++;
  if(visible.length>32000) {flag('Long paragraph not checked. Review its citations yourself.');return;}
  if(/quote|quotation|extract/i.test(value(child(p,'pPr'),'pStyle')||'')||all(p,'*').some(n=>['txbxContent','sdt','fldSimple','fldChar','instrText','hyperlink','drawing','object','pict','sym','vanish','del','moveFrom','altChunk'].includes(n.localName)||fields.has(n)) ||
    within(p,['sdt','txbxContent','hyperlink'])) {
    if(cue.test(visible)) flag('Not checked: this paragraph contains a field, link, text box or other special content.');
    return;
  }
  let group=[];
  function analyze() {
    if(!group.length) return;
    const rs=group;group=[];
    const text=rs.map(r=>child(r,'t').textContent).join('');
    // A fragment following a special run is not a fresh citation boundary.
    if(text.trim()!==visible.trim()) {
      if(cue.test(text))flag('Not checked: this citation runs across special formatting, such as a link or character style. Review it yourself.');
      return;
    }
    const hits=proposals(text,path!==DOC,flag,source);
    if(hits.recognized){
      state.matched++;
      if(path===NOTES)state.unknown.delete(story);
    } else if(path!==DOC&&/^\s*(?:See |Cf\.|But see |\d+ (?:U\.|F\.)|Id\. at )/.test(text)&&cue.test(text)){
      flag('The tool didn\'t recognize this citation\'s form, so it wasn\'t checked.');
    }
    const owners=[];
    if(hits.length) for(const run of rs) {
      const t=child(run,'t').textContent;
      for(let i=0;i<t.length;i++) owners.push({run,text:t[i]});
    }
    const edits=[];
    for(const h of hits) {

      const replacement=project(h,owners);
      const styleChange=replacement.some(c=>c.style);
      if(h.before===h.after&&!styleChange) {state.clean++;continue;}
      if(state.changes.length>=3000) throw new Refusal('More than 3,000 changes. Review this document in smaller sections.');
      const styles=[...new Set(replacement.map(c=>c.style).filter(Boolean))];
      const item={...h,where,path,replacement,styleChange,styles,selected:true,
        context:excerpt(text,h.start,h.end)};
      edits.push(item);state.changes.push(item);
    }

    if(edits.length){
      state.groups.push({owners,edits});
      if(path===NOTES)state.touched.add(story);
    }
  }
  for(const node of p.children) {
    if(node.namespaceURI===W&&(node.localName==='pPr'||markers.has(node.localName))) continue;
    const rp=child(node,'rPr');
    if(node.namespaceURI!==W||node.localName!=='r'||children(node,'t').length!==1||
       Array.from(node.children).some(n=>n.namespaceURI!==W||!['t','rPr','lastRenderedPageBreak'].includes(n.localName))||
       ['rStyle','vertAlign','position','webHidden'].some(key=>child(rp,key))) {
      analyze();
      if(cue.test(node.textContent)) flag('Some specially formatted text in this paragraph was not checked.',node.textContent);
    } else group.push(node);
  }
  analyze();
}

async function scanCitations(bytes,step) {
  const parts=await unpack(bytes);
  await step?.(1,'Checking document structure…');
  const jobs=[];
  let space;
  for(const n of [DOC,'[Content_Types].xml','_rels/.rels']) check(parts.has(n),'Select a standard .docx file.');
  const state={parts,trees:new Map(),groups:[],changes:[],flags:[],clean:0,paragraphs:0,matched:0,unknown:new Set(),notes:new Set(),touched:new Set(),sources:new Map()};
  for(const [path,{data}] of parts) {
    check(!/_xmlsignatures|vbaproject|\/activex\//i.test(path),'Signed, macro-enabled or ActiveX files are unsupported.');
    if(!/\.(xml|rels)$/i.test(path)) continue;
    const tree=parseXml(data);
    inspect(path,tree);
    const kind=({[DOC]:'document',[NOTES]:'footnotes',[ENDNOTES]:'endnotes'})[path];
    if(!kind) continue;
    const root=tree.documentElement;
    space=validateWordPart(root,kind,space);
    state.trees.set(path,tree);
    jobs.push({path,root,kind});
  }
  await step?.(2,'Finding paragraphs and notes…');
  // Label notes by the number the reader sees. Word's internal IDs can drift from
  // the printed numbers after notes are added, moved or deleted.
  const shown=new Map();
  {
    const doc=state.trees.get(DOC);
    for(const kind of ['footnoteReference','endnoteReference']){
      let n=0;
      for(const ref of doc?all(doc,kind):[]){
        const custom=['1','true','on'].includes(attr(ref,'customMarkFollows')||'');
        const mark=custom?(all(ref.parentNode.nextElementSibling||ref,'t')[0]?.textContent||'*'):String(++n);
        shown.set(kind[0]+attr(ref,'id'),mark);
      }
    }
  }
  const tasks=[];
  for(const {path,root,kind} of jobs) {
    const roots=path===DOC?children(root,'body'):children(root,kind.slice(0,-1)).filter(n=>!attr(n,'type')||attr(n,'type')==='normal');
    if(path===DOC) check(roots.length===1);
    for(const story of roots) {
      if(path===NOTES){state.unknown.add(story);state.notes.add(story);}
      const fields=fieldRuns(story);
      const id=attr(story,'id'),mark=path===DOC?'':shown.get((path===NOTES?'f':'e')+id);
      const label=path===DOC?'Main text':(path===NOTES?'Footnote ':'Endnote ')+(mark??'(unnumbered, Word ID '+id+')');
      const paras=Array.from(story.getElementsByTagNameNS(space,'p'));
      paras.forEach((p,i)=>tasks.push([p,label+(path===DOC||paras.length>1?', paragraph '+(i+1):''),fields,state,path,story]));
    }
  }
  await step?.(3,'Scanning paragraphs for citations…');
  for(const [i,args] of tasks.entries()) {
    if(step && i && i%32===0) await step(3,'Scanning paragraphs for citations…',i,tasks.length);
    scanParagraph(...args);
  }
  await step?.(4,'Preparing review…');
  state.unrecognized=[...state.unknown].filter(n=>!state.touched.has(n)).length;
  state.cleanNotes=[...state.notes].filter(n=>!state.unknown.has(n)&&!state.touched.has(n)).length;
  state.touchedNotes=state.touched.size;
  return state;
}
function rewriteGroup({owners,edits}) {
  const selected=edits.filter(e=>e.selected);
  if(!selected.length) return;
  const chunks=new Map();
  function emit(c) {
    if(!chunks.has(c.run)) chunks.set(c.run,[]);
    const list=chunks.get(c.run);
    if(list.length && list.at(-1).style===(c.style||null)) list.at(-1).text+=c.text;
    else list.push({style:c.style||null,text:c.text});
  }
  let pos=0;
  for(const edit of selected) {
    while(pos<edit.start) emit(owners[pos++]);
    edit.replacement.forEach(emit);pos=edit.end;
  }
  while(pos<owners.length) emit(owners[pos++]);
  const ordered=new Set(owners.map(c=>c.run));
  const actual=Array.from(ordered,r=>(chunks.get(r)||[]).map(c=>c.text).join('')).join('');
  let expected=owners.map(c=>c.text).join('');
  for(const e of selected.slice().reverse()) expected=expected.slice(0,e.start)+e.after+expected.slice(e.end);
  check(actual===expected,'Citation boundaries failed verification. No file created.');
  for(const run of ordered) {
    const pieces=chunks.get(run)||[{text:''}];
    if(pieces.length===1&&!pieces[0].style&&child(run,'t').textContent===pieces[0].text) continue;
    for(const [k,piece] of pieces.entries()) {
      const copy=run.cloneNode(true), t=child(copy,'t');
      if(k) children(copy,'lastRenderedPageBreak').forEach(n=>n.remove());
      t.textContent=piece.text;
      if(/^\s|\s$/u.test(piece.text)) t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
      if(piece.style==='-i'){val(prop(copy,'rPr'),'i',0);child(child(copy,'rPr'),'iCs')?.remove();}
      else if(piece.style==='smallCaps!'){val(prop(copy,'rPr'),'smallCaps',1);val(prop(copy,'rPr'),'i',0);child(child(copy,'rPr'),'iCs')?.remove();}
      else if(piece.style) val(prop(copy,'rPr'),piece.style,1);
      run.parentNode.insertBefore(copy,run);
    }
    run.remove();
  }
}
async function exportCitations(state,step) {
  check(!state.used,'Scan again before exporting.');
  const paths=new Set(state.changes.filter(c=>c.selected).map(c=>c.path));
  check(paths.size,'Select a correction first.');
  state.used=true;
  await step?.(1,'Checking selected corrections…');
  const groups=state.groups.filter(g=>g.edits.some(e=>e.selected));
  await step?.(2,'Applying corrections…');
  for(const [i,group] of groups.entries()) {
    if(step && i && i%16===0) await step(2,'Applying corrections…',i,groups.length);
    rewriteGroup(group);
  }
  await step?.(3,'Verifying corrected text…');
  for(const path of paths) {
    const tree=state.trees.get(path);
    const data=encoder.encode(new XMLSerializer().serializeToString(tree));
    check(tree.isEqualNode(parseXml(data)),'XML round trip failed. No file created.');
    await replacePart(state.parts,path,data);
  }
  await step?.(4,'Packaging Word copy…');
  return pack(state.parts);
}

const typefaceName=s=>({i:'italics','-i':'roman (not italic)',smallCaps:'small caps','smallCaps!':'small caps'})[s]||s;
function scanCounts(state) {
  const plural=(n,word)=>n+' '+word+(n===1?'':'s');
  return state.changes.length+' suggested '+(state.changes.length===1?'fix':'fixes')+' and '+plural(state.flags.length,'item')+' to review. Footnotes: '+
    state.touchedNotes+' with suggestions or items to review, '+state.cleanNotes+' with citations that look right, '+state.unrecognized+' with no citation the tool recognizes.';
}
function citationLog(state) {
  const lines=['Law Scholar’s Desk 5.10 (beta) | Citation correction log',
    'Private draft excerpts. Keep this file with the corrected copy.',
    'Footnote numbers match the numbers in your draft.',
    'This is a partial mechanical check. Verify citations against the sources.', '',
    state.paragraphs+' paragraphs scanned, '+state.changes.filter(c=>c.selected).length+' of '+state.changes.length+' proposals selected.',scanCounts(state),'The tool checks form only. Footnotes it doesn\'t recognize are not verified.',''];
  for(const c of state.changes) {
    lines.push((c.selected?'Selected':'Skipped')+' | '+c.where+' | '+c.type,
      'Before   '+c.before,'After    '+c.after+(c.styleChange?' ['+c.styles.map(typefaceName).join(', ')+']':''),'');
  }
  lines.push('Separate review');
  for(const f of state.flags) lines.push(f.where+' | '+f.reason, f.excerpt,'');
  return lines.join('\r\n');
}
