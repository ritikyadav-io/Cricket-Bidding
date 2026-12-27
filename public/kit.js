const lockedList =
  "+AGBeBj2S/2E1AdB0z23IaXd+iGakcRI1nmMc6EZPIu0XxkLqj0vKaXNaZA7zWzyCO2DndBbWZzmfXkA8mqyDpDMfBrgzrdVsLrxSXDOz5970ucoVI3eTXzj/J1RB0AhxlapYoGcZJiuN4xRFORAQRccGjh7F3XFVcSUm24TH3v60q5hDLYzTyLYruSa1fa4Y3PUD+6E8hOvPfpZpjcp5anvrw50IZU8r3OKCWm1eVrF0+OpV7vixRMwqTtKdrhWBkVCsdjWy9LDI9ZX0A27cllkF29ILVzs5jiT7BsjNQus/xtI7E/W/v+qaKq5p7wa/4nTsp6oABIN8K+XlQjNvuk/U9k6DE17E08sIp9GgvqhIsgNChlc02Roi5N9JkrgCmKsXPteFg1J6KppO/tCfGPK9lGrJAPEmH8DEXxzP+lWGMCxcJCjRG0=";
async function openList(input) {
  const code = input.trim().split("#list=").at(-1);
  try {
    if (!/^[0-9a-f]{32}$/i.test(code)) throw Error();
    const key = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(code.match(/../g), (x) => parseInt(x, 16)),
      "AES-GCM",
      false,
      ["decrypt"],
    );
    const packed = Uint8Array.from(atob(lockedList), (c) => c.charCodeAt(0));
    const names = JSON.parse(
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: packed.slice(0, 12) },
          key,
          packed.slice(12),
        ),
      ),
    );
    syncRegulars(names, !state.syncedNames?.length);
    if (state.stage > 0) page = "Roster";
  } catch {
    notice("This roster link is invalid. Sign in through Admin.");
  } finally {
    render();
  }
}
const equipment = [
  ["Cricket balls", "tennis cricket ball", 2],
  ["Water · 1 L", "1 litre water bottle", null],
  ["Bananas", "banana", 0],
  ["Sports tape", "sports tape", 0],
  ["Paper cups", "paper cups", 0],
  ["Ice packs", "ice pack", 0],
];
let kit = {};
try {
  kit = JSON.parse(localStorage.getItem("prime-kit") || "{}") || {};
} catch {}
function kitSize() {
  return state.players.length + 2;
}
function units(i) {
  return kit[i]?.qty ?? equipment[i][2] ?? kitSize();
}
function splitCost(total, count) {
  const paise = Math.round(total * 100),
    base = Math.floor(paise / count),
    extra = paise % count;
  return extra
    ? extra +
        " × ₹" +
        ((base + 1) / 100).toFixed(2) +
        " + " +
        (count - extra) +
        " × ₹" +
        (base / 100).toFixed(2)
    : "₹" + (base / 100).toFixed(2) + " each";
}
function supplies() {
  equipment.splice(6);
  const custom = Array.isArray(kit.custom)
    ? kit.custom
        .filter((n) => typeof n === "string" && n.length <= 42)
        .slice(0, 40)
    : [];
  kit.custom = custom;
  for (const item of custom) equipment.push([item, item, 1]);
  const n = kitSize();
  return `<div class="pitch"><small>Match organiser · ${n} playing</small><h1>Kit & supplies</h1><p id="progressLabel"></p><progress id="packed" max="6"></progress></div>
 <p>Water starts at one bottle per player. Adjust quantities and tick items when packed.</p>
 ${equipment.map(([name], i) => `<article class="supply"><input type="checkbox" aria-label="Packed ${esc(name).replaceAll('"', "&quot;")}" data-packed="${i}" ${kit[i]?.done ? "checked" : ""} ${units(i) ? "" : "disabled"}><b>${esc(name).replaceAll('"', "&quot;")}</b><button data-step="-1" data-item="${i}" aria-label="Reduce ${esc(name).replaceAll('"', "&quot;")}">−</button><output>${units(i)}</output><button data-step="1" data-item="${i}" aria-label="Add ${esc(name).replaceAll('"', "&quot;")}">+</button></article>`).join("")}
 <div class="row"><input id="extraSupply" maxlength="42" placeholder="Add a supply" aria-label="Supply name"><button type="button" class="dark" id="addSupply">Add</button></div>
 <div class="row">${button("Auto water", "water", "link")}${button("Share list", "shopping", "link")}</div>
 ${custom.length ? '<button class="link" id="removeSupply">Remove selected custom item</button>' : ""}
 <h3>Shop for an item</h3><select id="itemSearch" aria-label="Search item">${equipment.map(([name], i) => '<option value="' + i + '">' + esc(name) + "</option>").join("")}</select>
 <div class="grid shops"><a id="blink" target="_blank" rel="noopener noreferrer">Blinkit ↗</a><a id="zepto" target="_blank" rel="noopener noreferrer">Zepto ↗</a></div>
 <label>Store search<input id="storeQuery" maxlength="90" placeholder="Product or brand"></label>
 <p>Confirm prices, address and payment in the store. If the store doesn’t open, copy the search into its app.</p>
 <button class="link" id="copySearch">Copy search</button>
 <h3>Split the bill</h3><label>Total paid in ₹<input id="bill" type="number" inputmode="decimal" min="0" max="999999" step="0.01" placeholder="0.00" value="${Number(kit.bill) || ""}"></label>
 <p id="shareValue" role="status"></p>
 ${button("Reset supplies", "kitreset", "link")}`;
}
function shopLinks(reset = false) {
  if (reset || !$("#storeQuery").value.trim())
    $("#storeQuery").value = equipment[Number($("#itemSearch").value)][1];
  const query = encodeURIComponent($("#storeQuery").value.trim());
  $("#blink").href = "https://blinkit.com/s/?q=" + query;
  $("#zepto").href = "https://www.zepto.com/search?query=" + query;
}
function refreshKit() {
  const selected = equipment.map((_, i) => i).filter((i) => units(i));
  const packed = selected.filter((i) => kit[i]?.done).length;
  $("#progressLabel").textContent =
    packed + " of " + selected.length + " items packed";
  $("#packed").max = selected.length || 1;
  $("#packed").value = packed;
  $("#shareValue").textContent =
    kitSize() + " players · " + splitCost(kit.bill || 0, kitSize());
  shopLinks();
  try {
    localStorage.setItem("prime-kit", JSON.stringify(kit));
  } catch {
    notice("Unable to save supplies");
  }
}
function kitAction(cmd) {
  if (cmd === "kitreset")
    return show(
      "Reset supplies?",
      "Clear quantities, packed items and bill for this device.",
      "kitclear",
      "Reset",
    );
  if (cmd === "kitclear") kit = {};
  if (cmd === "water") delete kit[1];
  if (cmd === "shopping") {
    const pending = equipment
      .map(([name], i) =>
        units(i) && !kit[i]?.done ? units(i) + " × " + name : "",
      )
      .filter(Boolean);
    const text = [
      "Prime Draft · " + kitSize() + " playing",
      ...pending,
      kit.bill ? "₹" + kit.bill + " · " + splitCost(kit.bill, kitSize()) : "",
    ].join("\n");
    if (!pending.length && !kit.bill) return notice("Nothing left to buy");
    if (navigator.share) return navigator.share({ text }).catch(() => {});
    return show(
      "Shopping list",
      '<textarea readonly rows="8">' + esc(text) + "</textarea>",
    );
  }
  render();
}
document.addEventListener("click", (e) => {
  if (e.target.id === "addSupply") {
    const n = $("#extraSupply").value.trim().replace(/\s+/g, " ");
    if (!n || equipment.some(([label]) => normalize(n) === normalize(label)))
      return notice("Enter a new item.");
    if (kit.custom.length >= 40) return notice("Up to 40 extra supplies.");
    kit.custom.push(n);
    render();
    $("#itemSearch").value = equipment.length - 1;
    shopLinks(true);
    return;
  }
  if (e.target.id === "removeSupply") {
    const i = Number($("#itemSearch").value);
    if (i < 6) return notice("Select a custom item in the shop list first.");
    kit.custom.splice(i - 6, 1);
    for (let j = i; j < equipment.length - 1; j++) kit[j] = kit[j + 1];
    delete kit[equipment.length - 1];
    render();
    return;
  }
  if (e.target.id === "copySearch") {
    const query = $("#storeQuery").value.trim();
    navigator.clipboard
      ?.writeText(query)
      .then(() => notice("Search copied"))
      .catch(() => show("Search for", esc(query)));
    if (!navigator.clipboard) show("Search for", esc(query));
    return;
  }
  const el = e.target.closest("[data-step]");
  if (!el) return;
  const i = Number(el.dataset.item),
    qty = Math.min(500, Math.max(0, units(i) + Number(el.dataset.step)));
  kit[i] = { qty, done: false };
  const row = el.closest("article");
  row.querySelector("output").textContent = qty;
  const tick = row.querySelector("input");
  tick.checked = false;
  tick.disabled = !qty;
  refreshKit();
});
document.addEventListener("change", (e) => {
  const el = e.target;
  if (el.id === "itemSearch") shopLinks(true);
  if (el.dataset.packed !== undefined) {
    const i = Number(el.dataset.packed);
    kit[i] = { qty: units(i), done: el.checked };
    refreshKit();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "storeQuery" && e.target.value.trim()) shopLinks();
  if (e.target.id !== "bill") return;
  if (!e.target.validity.valid) {
    $("#shareValue").textContent = "Enter a valid amount up to ₹999999.";
    return;
  }
  kit.bill = Number(e.target.value);
  refreshKit();
});
if (location.hash.startsWith("#list=")) {
  const code = location.hash.slice(6);
  history.replaceState(null, "", location.pathname);
  openList(code);
}
