function cupView(room=false){
  return (room?'<button data-cup="close">Back to draft</button>':'')+
    '<iframe title="Gully Rush" src="runner.html" style="display:block;width:100%;height:clamp(310px,calc(100dvh - 175px),780px);border:0;border-radius:18px;margin:6px auto"></iframe>';
}
function exitRunner(){
  modal.close();
  modal.replaceChildren();
}
window.cupUpdate=r=>{
  if(!modal.open||!modal.querySelector('[data-cup=close]'))return;
  if(r.result||(r.role===r.turn&&r.role>=0&&!r.waiting)){
    exitRunner();
    if(!r.result)notice("Your pick!");
  }
};
document.addEventListener("click",e=>{
  if(e.target.dataset.cup==="close")return exitRunner();
  if(e.target.dataset.cup!=="open")return;
  if(match.role===match.turn&&match.role>=0&&!match.waiting)return notice("Make your pick first.");
  modal.innerHTML=cupView(true);
  modal.setAttribute("aria-label","Gully Rush");
  modal.showModal();
});
