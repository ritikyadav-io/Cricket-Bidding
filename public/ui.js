if("scrollRestoration" in history)history.scrollRestoration="manual";
const intro=document.getElementById("intro");
const splashSound=new Audio("intro.mp3");
const soundToggle=document.createElement("button");
soundToggle.textContent="Play sound";
soundToggle.style.cssText="position:absolute;bottom:4%;left:50%;transform:translateX(-50%);z-index:5;background:#061525cc;color:white;border:1px solid #ffffff66;border-radius:22px;padding:10px 18px;pointer-events:auto";
intro.append(soundToggle);
soundToggle.onclick=()=>{
  if(splashSound.paused)splashSound.play().catch(()=>soundToggle.hidden=true);
  else splashSound.pause();
};
splashSound.onplaying=()=>soundToggle.textContent="Mute";
splashSound.onpause=()=>soundToggle.textContent="Play sound";
document.body.classList.add("introducing");
const launchElements=[...document.querySelectorAll("header,main,aside,footer,#live")];
launchElements.forEach(el=>el.inert=true);
const portrait=intro.querySelector("img");
function retryPortrait(){
  portrait.onerror=null;
  portrait.src=new URL("rivals.webp",document.baseURI).href;
}
if(!portrait.naturalWidth){
  if(portrait.complete)retryPortrait();
  else portrait.onerror=retryPortrait;
}
const directRoom=/^#[dmwo][A-Za-z0-9_-]{22}/.test(location.hash);
const stylesReady=Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].map(link=>
  link.media==='all'?null:new Promise(resolve=>{
    link.addEventListener('load',resolve,{once:true});
    link.addEventListener('error',resolve,{once:true});
    setTimeout(resolve,7000);
  })
));
setTimeout(async()=>{
  await stylesReady;
  splashSound.pause();
  intro.remove();
  scrollTo(0,0);
  launchElements.forEach(el=>el.inert=false);
  document.body.classList.remove("introducing");
},directRoom?0:Math.max(0,7000-performance.now()+(performance.getEntriesByType("navigation")[0]?.responseStart||0)));
const menuButton = document.getElementById("menu");
const drawer = document.getElementById("drawer");
const installer = document.getElementById("installer");
const installButton = document.getElementById("install");
const nativeButton = document.getElementById("native");
let installEvent;
function menuOpen(open) {
  if (!open && drawer.open) drawer.close();
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute(
    "aria-label",
    open ? "Close navigation" : "Open navigation",
  );
  if (!open) return;
  drawer.innerHTML =
    '<div class="row"><strong>PRIME DRAFT</strong><button id="closeMenu" aria-label="Close navigation">×</button></div>';
  drawer.querySelector("button").onclick = () => menuOpen(false);
  for (const item of document.querySelectorAll("aside button")) {
    const link = item.cloneNode(true);
    link.onclick = () => menuOpen(false);
    drawer.append(link);
  }
  const backupButton = document.createElement("button");
  backupButton.dataset.action = "tab-Data";
  backupButton.textContent = "Backup & restore";
  backupButton.onclick = () => menuOpen(false);
  drawer.append(backupButton);
  const scoresButton = document.createElement("button");
  scoresButton.dataset.scores = "";
  scoresButton.textContent = "Live cricket scores";
  scoresButton.onclick = () => menuOpen(false);
  drawer.append(scoresButton);
  const box=menuButton.getBoundingClientRect();
  drawer.showModal();
  const origin=drawer.getBoundingClientRect();
  drawer.style.transformOrigin=(box.left+box.width/2-origin.left)+"px "+(box.top+box.height/2-origin.top)+"px";
}
menuButton.onclick = () => menuOpen(!drawer.open);
drawer.oncancel = () => menuOpen(false);
drawer.onclick = (e) => {
  if (e.target === drawer && e.clientX > drawer.getBoundingClientRect().right)
    menuOpen(false);
};
const network = document.getElementById("network");
function updateNetwork() {
  network.hidden = navigator.onLine !== false;
}
addEventListener("online", updateNetwork);
addEventListener("offline", updateNetwork);
updateNetwork();
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") menuOpen(false);
});
document.addEventListener("click", (e) => {
  if (!drawer.contains(e.target) && e.target !== menuButton) menuOpen(false);
});
function updateInstall() {
  nativeButton.hidden = !installEvent;
  document.getElementById("installHelp").textContent = installEvent
    ? "Ready to install on this device."
    : /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
      ? "Open in Safari, tap Share, then Add to Home Screen and Add."
      : "Open the site in a separate browser tab over HTTPS. In the browser menu choose Install app or Add to Home screen if available.";
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installEvent = event;
  updateInstall();
});
installButton.hidden =
  matchMedia("(display-mode: standalone)").matches ||
  navigator.standalone === true;
installButton.onclick = () => {
  updateInstall();
  installer.showModal();
};
document.getElementById("later").onclick = () => installer.close();
nativeButton.onclick = async () => {
  if (!installEvent) return;
  try {
    await installEvent.prompt();
    await installEvent.userChoice;
  } catch {
    installEvent = null;
    updateInstall();
    return;
  } finally {
    if (installEvent) installer.close();
    installEvent = null;
  }
};
window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  installer.close();
});
function offerInstall() {
  if (
    installButton.hidden ||
    scrollY>0 ||
    document.body.classList.contains("onScores") ||
    document.hidden ||
    location.hash ||
    location.search ||
    document.querySelector("dialog[open]") ||
    document.activeElement?.matches("input,textarea,select") ||
    sessionStorage.installOffered ||
    !document.querySelector(".attendance")
  )
    return;
  sessionStorage.installOffered = "yes";
  installButton.click();
}
// Never interrupt someone who has started selecting players.
let interacted=false;
for(const event of ["pointerdown","keydown","scroll"])window.addEventListener(event,()=>{interacted=true},{once:true,passive:true});
setTimeout(()=>{if(!interacted&&!intro.isConnected)offerInstall()},12000);
installer.addEventListener("close", () => {
  sessionStorage.installOffered = "yes";
});

// Tab navigation never rewinds a shared match or discards a saved pick.
document.addEventListener("click", e=>{
  if(watching||location.hash)return;
  const action=e.target.closest("[data-action]")?.dataset.action;
  const dest=e.target.closest("#panelLink")?"Admin":action?.startsWith("tab-")?action.slice(4):null;
  if(!dest||dest===page)return;
  history.replaceState({...history.state,tab:page},"");
  history.pushState({tab:dest},"");
},true);
window.addEventListener("popstate",e=>{
  if(document.body.classList.contains("onScores")||watching||location.hash||!e.state?.tab)return;
  document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  menuOpen(false);
  scrollTo(0,0);
  if(e.state.attendance && state.stage>0) pauseGame();
  if(e.state.tab==="Admin")return loadPanel();
  if(e.state.tab==="Plan")return showSchedule();
  page=e.state.tab;
  render();
});
