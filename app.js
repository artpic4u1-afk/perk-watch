// PerkWatch — free-perk expiry tracker.
// Data lives in localStorage under the key below; nothing leaves the browser.

var STORAGE_KEY = "perkWatch.perks.v1";
var SORT_STORAGE_KEY = "perkWatch.sort.v1";
var SORT_OPTIONS = ["expiry-asc", "expiry-desc", "name-asc", "recently-added"];

function toISODate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  var d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function seedPerks() {
  var today = new Date();
  return [
    {
      id: "seed-1",
      name: "AI Pro free trial",
      provider: "Example AI",
      expiry: toISODate(addDays(today, 5)),
      notes: "Trial ends soon — decide whether to keep it."
    },
    {
      id: "seed-2",
      name: "Cloud starter credits",
      provider: "Example Cloud",
      expiry: toISODate(addDays(today, 40)),
      notes: "$100 in credits, use before they expire."
    },
    {
      id: "seed-3",
      name: "Music streaming trial",
      provider: "Example Music",
      expiry: toISODate(addDays(today, -3)),
      notes: "Already expired — check if it auto-renewed."
    }
  ];
}

function loadPerks() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      var seeded = seedPerks();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function savePerks(perks) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(perks));
}

function isValidPerk(perk) {
  if (!perk || typeof perk !== "object" || Array.isArray(perk)) return false;
  if (typeof perk.id !== "string" || !perk.id.trim()) return false;
  if (/[\u0000-\u001f\u007f]/.test(perk.id)) return false;
  if (typeof perk.name !== "string" || !perk.name.trim()) return false;
  if (typeof perk.provider !== "string" || !perk.provider.trim()) return false;
  if (typeof perk.expiry !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(perk.expiry)) return false;
  var expiry = new Date(perk.expiry + "T00:00:00.000Z");
  if (isNaN(expiry.getTime()) || toISODate(expiry) !== perk.expiry) return false;
  if (perk.notes !== undefined && typeof perk.notes !== "string") return false;
  return perk.addedAt === undefined || (typeof perk.addedAt === "number" && isFinite(perk.addedAt));
}

function setTransferStatus(message, isError) {
  var status = document.getElementById("transfer-status");
  status.textContent = message;
  status.classList.toggle("error", isError);
  status.hidden = !message;
}

function exportPerks() {
  var blob = new Blob([JSON.stringify(loadPerks(), null, 2)], { type: "application/json" });
  var url = URL.createObjectURL(blob);
  var link = document.createElement("a");
  link.href = url;
  link.download = "perk-watch-perks.json";
  link.click();
  setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  setTransferStatus("Perks exported as perk-watch-perks.json.", false);
}

function importPerks(file) {
  file.text().then(function (text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      setTransferStatus("This file is not valid JSON. Choose a valid PerkWatch JSON file.", true);
      return;
    }
    if (!Array.isArray(parsed)) {
      setTransferStatus("This file must contain a JSON array of perks.", true);
      return;
    }

    var imported = [];
    var seenIds = Object.create(null);
    var skipped = 0;
    var importedAt = Date.now();
    parsed.forEach(function (perk) {
      if (!isValidPerk(perk) || seenIds[perk.id]) {
        skipped += 1;
        return;
      }
      seenIds[perk.id] = true;
      imported.push({
        id: perk.id,
        name: perk.name,
        provider: perk.provider,
        expiry: perk.expiry,
        notes: perk.notes || "",
        addedAt: perk.addedAt === undefined ? importedAt - parsed.length + imported.length : perk.addedAt
      });
    });

    if (parsed.length && !imported.length) {
      setTransferStatus("No valid perks were found; existing perks were not changed.", true);
      return;
    }

    var current = loadPerks();
    if (current.length && !window.confirm("Replace your " + current.length + " existing perks with " + imported.length + " imported perks?")) {
      setTransferStatus("Import canceled. Existing perks were not changed.", false);
      return;
    }

    try {
      savePerks(imported);
    } catch (e) {
      setTransferStatus("Could not save imported perks.", true);
      return;
    }
    render();
    var message = imported.length
      ? "Imported " + imported.length + " perk" + (imported.length === 1 ? "" : "s") + "."
      : "Restored an empty perks list.";
    if (skipped) message += " Skipped " + skipped + " invalid entr" + (skipped === 1 ? "y" : "ies") + ".";
    setTransferStatus(message, false);
  }).catch(function () {
    setTransferStatus("Could not read this file. Choose a valid PerkWatch JSON file.", true);
  });
}

// Days left, counting from the start of today. Negative = expired.
function daysLeft(expiry) {
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var end = new Date(expiry + "T00:00:00");
  return Math.round((end - today) / 86400000);
}

function statusOf(perk) {
  var days = daysLeft(perk.expiry);
  if (days < 0) return "expired";
  if (days <= 7) return "soon";
  return "ok";
}

function badgeText(perk) {
  var days = daysLeft(perk.expiry);
  if (days < 0) return "Expired " + Math.abs(days) + "d ago";
  if (days === 0) return "Expires today";
  if (days === 1) return "1 day left";
  return days + " days left";
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, function (ch) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
  });
}

var currentFilter = "all";
var currentSearch = "";
var currentSort = "expiry-asc";

function loadSort() {
  try {
    var saved = localStorage.getItem(SORT_STORAGE_KEY);
    return SORT_OPTIONS.indexOf(saved) !== -1 ? saved : "expiry-asc";
  } catch (e) {
    return "expiry-asc";
  }
}

function compareNames(a, b) {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

function sortPerks(perks) {
  return perks.map(function (perk, index) {
    return { perk: perk, index: index };
  }).sort(function (a, b) {
    if (currentSort === "expiry-desc") {
      return b.perk.expiry.localeCompare(a.perk.expiry) || compareNames(a.perk, b.perk);
    }
    if (currentSort === "name-asc") {
      return compareNames(a.perk, b.perk) || a.perk.expiry.localeCompare(b.perk.expiry);
    }
    if (currentSort === "recently-added") {
      var aAdded = typeof a.perk.addedAt === "number" ? a.perk.addedAt : a.index;
      var bAdded = typeof b.perk.addedAt === "number" ? b.perk.addedAt : b.index;
      return bAdded - aAdded || b.index - a.index;
    }
    return a.perk.expiry.localeCompare(b.perk.expiry) || compareNames(a.perk, b.perk);
  }).map(function (item) {
    return item.perk;
  });
}

function render() {
  var perks = loadPerks();
  var list = document.getElementById("perk-list");
  var empty = document.getElementById("empty-state");
  var summary = document.getElementById("perk-summary");
  var soonCount = 0;
  var expiredCount = 0;

  perks.forEach(function (perk) {
    var status = statusOf(perk);
    if (status === "soon") soonCount += 1;
    if (status === "expired") expiredCount += 1;
  });
  summary.textContent = "Total perks: " + perks.length + " · Expiring within 7 days: " + soonCount + " · Expired: " + expiredCount;

  var query = currentSearch.trim().toLocaleLowerCase();
  var visible = sortPerks(perks).filter(function (perk) {
    if (currentFilter === "soon" && statusOf(perk) !== "soon") return false;
    if (currentFilter === "expired" && statusOf(perk) !== "expired") return false;
    if (query) {
      var searchable = [perk.name, perk.provider, perk.notes || ""].join(" ").toLocaleLowerCase();
      if (searchable.indexOf(query) === -1) return false;
    }
    return true;
  });

  list.innerHTML = "";
  empty.hidden = visible.length > 0;
  if (!visible.length) {
    empty.textContent = perks.length
      ? "No perks match your current search and filter. Try a different term or choose All."
      : "No perks yet. Add one above to start tracking.";
  }

  visible.forEach(function (perk) {
    var status = statusOf(perk);
    var li = document.createElement("li");
    li.className = "perk-card" + (status === "soon" ? " soon" : status === "expired" ? " expired" : "");
    li.innerHTML =
      '<div class="perk-top"><h3>' + escapeHtml(perk.name) + '</h3>' +
      '<span class="provider">' + escapeHtml(perk.provider) + '</span></div>' +
      '<span class="badge' + (status === "soon" ? " soon" : status === "expired" ? " expired" : "") + '">' +
      escapeHtml(badgeText(perk)) + '</span>' +
      '<p class="expiry-date">Expires: ' + escapeHtml(perk.expiry) + '</p>' +
      (perk.notes ? '<p class="perk-notes">' + escapeHtml(perk.notes) + '</p>' : "") +
      '<button type="button" class="delete-btn" data-id="' + escapeHtml(perk.id) + '">Delete</button>';
    list.appendChild(li);
  });
}

function addPerk(event) {
  event.preventDefault();
  var name = document.getElementById("perk-name").value.trim();
  var provider = document.getElementById("perk-provider").value.trim();
  var expiry = document.getElementById("perk-expiry").value;
  var notes = document.getElementById("perk-notes").value.trim();
  if (!name || !provider || !expiry) return;

  var perks = loadPerks();
  perks.push({
    id: "perk-" + Date.now().toString(36),
    name: name,
    provider: provider,
    expiry: expiry,
    notes: notes,
    addedAt: Date.now()
  });
  savePerks(perks);
  event.target.reset();
  render();
}

function onListClick(event) {
  var btn = event.target.closest(".delete-btn");
  if (!btn) return;
  var id = btn.getAttribute("data-id");
  savePerks(loadPerks().filter(function (p) { return p.id !== id; }));
  render();
}

function onFilterClick(event) {
  var btn = event.target.closest(".filter-btn");
  if (!btn) return;
  currentFilter = btn.getAttribute("data-filter");
  document.querySelectorAll(".filter-btn").forEach(function (b) {
    b.classList.toggle("active", b === btn);
  });
  render();
}

function onSearchInput(event) {
  currentSearch = event.target.value;
  render();
}

function onSortChange(event) {
  currentSort = SORT_OPTIONS.indexOf(event.target.value) !== -1 ? event.target.value : "expiry-asc";
  try {
    localStorage.setItem(SORT_STORAGE_KEY, currentSort);
  } catch (e) {}
  render();
}

document.getElementById("perk-form").addEventListener("submit", addPerk);
document.getElementById("perk-list").addEventListener("click", onListClick);
document.querySelector(".filters").addEventListener("click", onFilterClick);
document.getElementById("perk-search").addEventListener("input", onSearchInput);
document.getElementById("perk-sort").addEventListener("change", onSortChange);
document.getElementById("export-perks").addEventListener("click", exportPerks);
document.getElementById("import-perks").addEventListener("click", function () {
  document.getElementById("import-file").click();
});
document.getElementById("import-file").addEventListener("change", function (event) {
  var file = event.target.files[0];
  if (file) importPerks(file);
  event.target.value = "";
});

currentSort = loadSort();
document.getElementById("perk-sort").value = currentSort;
render();
