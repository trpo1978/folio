// Stage units represent completed phases, never an estimate of elapsed time.
// Yield through browser tasks, not animation frames (suspended in hidden tabs).
function progressPanel(id) {
  const panel=document.getElementById(id), bar=panel.querySelector('progress');
  const caption=panel.querySelector('strong'), detail=panel.querySelector('small');
  let last=0;
  async function step(value,label,done=0,total=0) {
    if(total && performance.now()-last<65) return;
    panel.hidden=false;
    if(caption.textContent!==label) caption.textContent=label;
    detail.textContent=total?done+' of '+total:'';
    bar.value=value+(total?done/total:0);
    bar.setAttribute('aria-valuetext',label+' '+detail.textContent);
    if(value===0) panel.scrollIntoView({block:'nearest'});
    if(value<5) {
      if(globalThis.scheduler?.yield) await globalThis.scheduler.yield();
      else await new Promise(resolve=>setTimeout(resolve,0));
    }
    last=performance.now();
  }
  return {step,reset(){panel.hidden=true;bar.value=0;caption.textContent=detail.textContent='';}};
}
