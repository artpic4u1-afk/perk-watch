// PerkWatch — free-perk expiry tracker.
// Data lives in localStorage under the key below; nothing leaves the browser.

var STORAGE_KEY = "perkWatch.perks.v1";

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

function render() {
  var perks = loadPerks();
  var list = document.getElementById("perk-list");
  var empty = document.getElementById("empty-state");

  var sorted = perks.slice().sort(function (a, b) {
    return daysLeft(a.expiry) - daysLeft(b.expiry);
  });

  var visible = sorted.filter(function (perk) {
    if (currentFilter === "soon") return statusOf(perk) === "soon";
    if (currentFilter === "expired") return statusOf(perk) === "expired";
    return true;
  });

  list.innerHTML = "";
  empty.hidden = visible.length > 0;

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
    notes: notes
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

document.getElementById("perk-form").addEventListener("submit", addPerk);
document.getElementById("perk-list").addEventListener("click", onListClick);
document.querySelector(".filters").addEventListener("click", onFilterClick);

render();
