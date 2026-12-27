const intro = document.getElementById("intro");
const dismiss = () => {
  intro.remove();
  document.body.classList.remove("introducing");
};
document.body.classList.add("introducing");
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") dismiss();
});
document.getElementById("skip").onclick = dismiss;
if (
  location.hash.startsWith("#watch=") ||
  location.hash.startsWith("#plan=") ||
  location.hash.startsWith("#regulars=") ||
  new URLSearchParams(location.search).has("panel") ||
  matchMedia("(prefers-reduced-motion: reduce)").matches
)
  dismiss();
else setTimeout(dismiss, 5000);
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
  const scoresButton = document.createElement("button");
  scoresButton.dataset.scores = "";
  scoresButton.textContent = "Live cricket scores";
  scoresButton.onclick = () => menuOpen(false);
  drawer.append(scoresButton);
  drawer.showModal();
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
setTimeout(offerInstall, 5600);
installer.addEventListener("close", () => {
  sessionStorage.installOffered = "yes";
});
