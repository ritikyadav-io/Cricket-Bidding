const intro = document.getElementById("intro");
const dismiss = () => intro.remove();
document.getElementById("skip").onclick = dismiss;
if (
  location.hash.startsWith("#watch=") ||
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
  drawer.hidden = !open;
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute(
    "aria-label",
    open ? "Close navigation" : "Open navigation",
  );
  if (!open) return;
  drawer.replaceChildren();
  for (const item of document.querySelectorAll("aside button")) {
    const link = item.cloneNode(true);
    link.onclick = () => menuOpen(false);
    drawer.append(link);
  }
  const download = document.createElement("a");
  download.href = "Players.xlsx";
  download.download = "Players.xlsx";
  download.textContent = "Download Excel template ↓";
  drawer.append(download);
}
menuButton.onclick = () => menuOpen(drawer.hidden);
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
  } finally {
    installEvent = null;
    installer.close();
  }
};
window.addEventListener("appinstalled", () => {
  installButton.hidden = true;
  installer.close();
});
