// PerkWatch — free-perk expiry tracker.
// Data lives in localStorage under the key below; nothing leaves the browser.

var STORAGE_KEY = "perkWatch.perks.v1";
var SORT_STORAGE_KEY = "perkWatch.sort.v1";
var SORT_OPTIONS = ["expiry-asc", "expiry-desc", "name-asc", "recently-added"];
var CURRENCIES = ["USD", "CNY", "EUR", "GBP", "JPY", "HKD"];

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
  var perks = [
    {
      name: "AI Pro free trial",
      provider: "Example AI",
      expiry: toISODate(addDays(today, 5)),
      notes: "Trial ends soon — decide whether to keep it."
    },
    {
      name: "Cloud starter credits",
      provider: "Example Cloud",
      expiry: toISODate(addDays(today, 40)),
      notes: "$100 in credits, use before they expire.",
      amount: 100,
      currency: "USD"
    },
    {
      name: "Music streaming trial",
      provider: "Example Music",
      expiry: toISODate(addDays(today, -3)),
      notes: "Already expired — check if it auto-renewed.",
      amount: 300,
      currency: "CNY"
    }
  ];
  perks.forEach(function (perk) {
    perk.id = createPerkId(perks);
  });
  return perks;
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
  if (perk.amount !== undefined && (typeof perk.amount !== "number" || !isFinite(perk.amount) || perk.amount < 0)) return false;
  if (perk.currency !== undefined && !normalizeCurrency(perk.currency)) return false;
  if (perk.addedAt !== undefined && (typeof perk.addedAt !== "number" || !isFinite(perk.addedAt))) return false;
  return perk.createdAt === undefined || (typeof perk.createdAt === "number" && isFinite(perk.createdAt));
}

function normalizeCurrency(value) {
  if (typeof value !== "string") return null;
  var currency = value.trim().toUpperCase();
  return CURRENCIES.indexOf(currency) !== -1 || /^[A-Z]{3}$/.test(currency) ? currency : null;
}

function amountInfo(perk) {
  if (!perk || typeof perk.amount !== "number" || !isFinite(perk.amount) || perk.amount < 0) return null;
  return { amount: perk.amount, currency: normalizeCurrency(perk.currency) || "USD" };
}

function formatAmount(amount, currency) {
  var formatted;
  try {
    formatted = new Intl.NumberFormat(undefined, { style: "currency", currency: currency }).format(amount);
  } catch (e) {
    formatted = amount.toFixed(2);
  }
  return formatted + " " + currency;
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

function escapeICSText(value) {
  return String(value)
    .replace(/\r\n|\r|\n/g, "\n")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function encodePerkId(id) {
  var encoded = "";
  for (var i = 0; i < id.length; i += 1) {
    encoded += ("0000" + id.charCodeAt(i).toString(16)).slice(-4);
  }
  return encoded;
}

function foldICSLine(line) {
  var folded = [];
  var current = "";
  var byteLength = 0;
  for (var i = 0; i < line.length;) {
    var codePoint = line.codePointAt(i);
    var character = String.fromCodePoint(codePoint);
    var characterBytes = codePoint <= 0x7f ? 1 : codePoint <= 0x7ff ? 2 : codePoint <= 0xffff ? 3 : 4;
    if (byteLength + characterBytes > 75) {
      folded.push(current);
      current = " " + character;
      byteLength = 1 + characterBytes;
    } else {
      current += character;
      byteLength += characterBytes;
    }
    i += character.length;
  }
  folded.push(current);
  return folded.join("\r\n");
}

function addDaysToISODate(value, days) {
  var parts = value.split("-");
  var date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]) + days));
  return date.toISOString().slice(0, 10);
}

function buildCalendar(perks) {
  var lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PerkWatch//Calendar Export//EN",
    "CALSCALE:GREGORIAN"
  ];
  var stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  perks.forEach(function (perk) {
    var amount = amountInfo(perk);
    var description = ["Provider: " + perk.provider];
    if (amount) description.push("Amount: " + formatAmount(amount.amount, amount.currency));
    if (perk.notes) description.push("Notes: " + perk.notes);

    lines.push(
      "BEGIN:VEVENT",
      "UID:" + encodePerkId(perk.id) + "@perkwatch",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + perk.expiry.replace(/-/g, ""),
      "DTEND;VALUE=DATE:" + addDaysToISODate(perk.expiry, 1).replace(/-/g, ""),
      "SUMMARY:" + escapeICSText("Perk expires: " + perk.name),
      "DESCRIPTION:" + escapeICSText(description.join("\n")),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:" + escapeICSText("Perk expires in 7 days: " + perk.name),
      "TRIGGER:-P6DT15H",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:" + escapeICSText("Perk expires in 1 day: " + perk.name),
      "TRIGGER:-PT15H",
      "END:VALARM",
      "END:VEVENT"
    );
  });

  lines.push("END:VCALENDAR");
  return lines.map(foldICSLine).join("\r\n") + "\r\n";
}

function getUpcomingPerks(perks) {
  return perks.filter(function (perk) {
    return isValidPerk(perk) && daysLeft(perk.expiry) >= 0;
  });
}

function exportCalendar() {
  var upcoming = getUpcomingPerks(loadPerks());
  var status = document.getElementById("calendar-status");
  if (!upcoming.length) {
    document.getElementById("export-calendar").disabled = true;
    status.textContent = "No upcoming perks to export.";
    status.hidden = false;
    return;
  }

  var blob = new Blob([buildCalendar(upcoming)], { type: "text/calendar;charset=utf-8" });
  var url = URL.createObjectURL(blob);
  var link = document.createElement("a");
  link.href = url;
  link.download = "perk-watch-calendar.ics";
  link.click();
  setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  status.textContent = "Calendar exported as perk-watch-calendar.ics.";
  status.hidden = false;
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
        addedAt: perk.addedAt,
        createdAt: perk.createdAt
      });
      if (perk.amount !== undefined) {
        imported[imported.length - 1].amount = perk.amount;
        imported[imported.length - 1].currency = normalizeCurrency(perk.currency) || "USD";
      }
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
    resetPerkForm();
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

function normalizeSearchText(value) {
  return String(value).toLocaleLowerCase().replace(/\u03c2/g, "\u03c3").replace(/\s+/g, " ");
}

var currentFilter = "all";
var currentSearch = "";
var currentSort = "expiry-asc";
var editingPerkId = null;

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
      return b.index - a.index;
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
  var calendarButton = document.getElementById("export-calendar");
  var calendarStatus = document.getElementById("calendar-status");
  var soonCount = 0;
  var expiredCount = 0;
  var valuesByCurrency = Object.create(null);
  var valueCurrencies = [];

  perks.forEach(function (perk) {
    var status = statusOf(perk);
    if (status === "soon") soonCount += 1;
    if (status === "expired") expiredCount += 1;
    var value = status === "expired" ? null : amountInfo(perk);
    if (value) {
      if (!Object.prototype.hasOwnProperty.call(valuesByCurrency, value.currency)) {
        valuesByCurrency[value.currency] = 0;
        valueCurrencies.push(value.currency);
      }
      valuesByCurrency[value.currency] += value.amount;
    }
  });
  var valueSummary = valueCurrencies.map(function (currency) {
    return formatAmount(valuesByCurrency[currency], currency);
  }).join(" · ");
  summary.textContent = "Total perks: " + perks.length + " · Expiring within 7 days: " + soonCount + " · Expired: " + expiredCount +
    (valueSummary ? " · Value: " + valueSummary : "");

  var upcomingPerks = getUpcomingPerks(perks);
  calendarButton.disabled = upcomingPerks.length === 0;
  calendarStatus.textContent = upcomingPerks.length ? "" : "No upcoming perks to export.";
  calendarStatus.hidden = upcomingPerks.length > 0;

  var query = normalizeSearchText(currentSearch.trim());
  var visible = sortPerks(perks).filter(function (perk) {
    if (currentFilter === "soon" && statusOf(perk) !== "soon") return false;
    if (currentFilter === "expired" && statusOf(perk) !== "expired") return false;
    if (query) {
      var searchable = normalizeSearchText([perk.name, perk.provider, perk.notes || ""].join(" "));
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
    var value = amountInfo(perk);
    var li = document.createElement("li");
    li.className = "perk-card" + (status === "soon" ? " soon" : status === "expired" ? " expired" : "");
    li.innerHTML =
      '<div class="perk-top"><h3>' + escapeHtml(perk.name) + '</h3>' +
      '<span class="provider">' + escapeHtml(perk.provider) + '</span></div>' +
      '<span class="badge' + (status === "soon" ? " soon" : status === "expired" ? " expired" : "") + '">' +
      escapeHtml(badgeText(perk)) + '</span>' +
      '<p class="expiry-date">Expires: ' + escapeHtml(perk.expiry) + '</p>' +
      (value ? '<p class="perk-amount">Amount: ' + escapeHtml(formatAmount(value.amount, value.currency)) + '</p>' : "") +
      (perk.notes ? '<p class="perk-notes">' + escapeHtml(perk.notes) + '</p>' : "") +
      '<div class="perk-actions">' +
      '<button type="button" class="edit-btn" data-id="' + escapeHtml(perk.id) + '">Edit</button>' +
      '<button type="button" class="duplicate-btn" data-id="' + escapeHtml(perk.id) + '">Duplicate</button>' +
      '<button type="button" class="delete-btn" data-id="' + escapeHtml(perk.id) + '">Delete</button>' +
      '</div>';
    list.appendChild(li);
  });
}

function readPerkFormValues() {
  var name = document.getElementById("perk-name").value.trim();
  var provider = document.getElementById("perk-provider").value.trim();
  var expiry = document.getElementById("perk-expiry").value;
  var notes = document.getElementById("perk-notes").value.trim();
  var amountText = document.getElementById("perk-amount").value.trim();
  var amount = amountText ? Number(amountText) : null;
  var currencyChoice = document.getElementById("perk-currency").value;
  var otherCurrency = document.getElementById("perk-other-currency");
  var currency = currencyChoice === "Other" ? normalizeCurrency(otherCurrency.value) : currencyChoice;
  if (!name || !provider || !expiry) return null;
  if (amount !== null && (!isFinite(amount) || amount < 0)) return null;
  otherCurrency.setCustomValidity(amount !== null && currencyChoice === "Other" && !currency ? "Enter a three-letter currency code." : "");
  if (amount !== null && !currency) {
    otherCurrency.reportValidity();
    return null;
  }

  var values = {
    name: name,
    provider: provider,
    expiry: expiry,
    notes: notes
  };
  if (amount !== null) {
    values.amount = amount;
    values.currency = currency || "USD";
  }
  return values;
}

function createPerkId(perks) {
  var id;
  do {
    id = "perk-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  } while (perks.some(function (perk) { return perk.id === id; }));
  return id;
}

function addPerk(event) {
  event.preventDefault();
  var values = readPerkFormValues();
  if (!values) return;

  var perks = loadPerks();
  if (editingPerkId) {
    var editIndex = perks.findIndex(function (perk) { return perk.id === editingPerkId; });
    if (editIndex === -1) {
      resetPerkForm();
      return;
    }
    var updatedPerk = Object.assign({}, perks[editIndex], values);
    if (values.amount === undefined) {
      delete updatedPerk.amount;
      delete updatedPerk.currency;
    }
    perks[editIndex] = updatedPerk;
  } else {
    perks.push(Object.assign({
      id: createPerkId(perks),
      createdAt: Date.now()
    }, values));
  }
  savePerks(perks);
  resetPerkForm();
  render();
}

function syncCurrencyInput() {
  var currency = document.getElementById("perk-currency").value;
  var amount = document.getElementById("perk-amount").value.trim();
  var otherCurrency = document.getElementById("perk-other-currency");
  var isOther = currency === "Other";
  otherCurrency.parentNode.hidden = !isOther;
  otherCurrency.disabled = !isOther;
  otherCurrency.required = isOther && amount !== "";
  if (!isOther || amount === "") otherCurrency.setCustomValidity("");
}

function setFormMode(isEditing) {
  document.querySelector(".add-form h2").textContent = isEditing ? "Edit perk" : "Add a perk";
  document.getElementById("perk-submit").textContent = isEditing ? "Save changes" : "Add perk";
  document.getElementById("cancel-edit").hidden = !isEditing;
}

function resetPerkForm() {
  editingPerkId = null;
  document.getElementById("perk-form").reset();
  var otherCurrency = document.getElementById("perk-other-currency");
  otherCurrency.setCustomValidity("");
  setFormMode(false);
  syncCurrencyInput();
}

function startEditing(id) {
  var perk = loadPerks().find(function (item) { return item.id === id; });
  if (!perk) return;
  editingPerkId = perk.id;
  document.getElementById("perk-name").value = perk.name;
  document.getElementById("perk-provider").value = perk.provider;
  document.getElementById("perk-expiry").value = perk.expiry;
  document.getElementById("perk-notes").value = perk.notes || "";
  document.getElementById("perk-amount").value = perk.amount === undefined ? "" : String(perk.amount);
  var savedCurrency = normalizeCurrency(perk.currency);
  var currencyInput = document.getElementById("perk-currency");
  var otherCurrency = document.getElementById("perk-other-currency");
  if (savedCurrency && CURRENCIES.indexOf(savedCurrency) !== -1) {
    currencyInput.value = savedCurrency;
    otherCurrency.value = "";
  } else if (savedCurrency) {
    currencyInput.value = "Other";
    otherCurrency.value = savedCurrency;
  } else {
    currencyInput.value = "USD";
    otherCurrency.value = "";
  }
  otherCurrency.setCustomValidity("");
  setFormMode(true);
  syncCurrencyInput();
}

function duplicatePerk(id) {
  var perks = loadPerks();
  var perk = perks.find(function (item) { return item.id === id; });
  if (!perk) return;
  var now = Date.now();
  var duplicate = Object.assign({}, perk, {
    id: createPerkId(perks),
    name: perk.name + " (copy)",
    createdAt: now
  });
  if (perk.addedAt !== undefined) duplicate.addedAt = now;
  perks.push(duplicate);
  savePerks(perks);
  render();
}

function onListClick(event) {
  var btn = event.target.closest(".edit-btn, .duplicate-btn, .delete-btn");
  if (!btn) return;
  var id = btn.getAttribute("data-id");
  if (btn.classList.contains("edit-btn")) {
    startEditing(id);
    return;
  }
  if (btn.classList.contains("duplicate-btn")) {
    duplicatePerk(id);
    return;
  }
  if (editingPerkId === id) resetPerkForm();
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
document.getElementById("perk-currency").addEventListener("change", syncCurrencyInput);
document.getElementById("perk-amount").addEventListener("input", syncCurrencyInput);
document.getElementById("perk-other-currency").addEventListener("input", function (event) {
  event.target.setCustomValidity("");
});
document.getElementById("perk-list").addEventListener("click", onListClick);
document.getElementById("cancel-edit").addEventListener("click", resetPerkForm);
document.querySelector(".filters").addEventListener("click", onFilterClick);
document.getElementById("perk-search").addEventListener("input", onSearchInput);
document.getElementById("perk-sort").addEventListener("change", onSortChange);
document.getElementById("export-perks").addEventListener("click", exportPerks);
document.getElementById("export-calendar").addEventListener("click", exportCalendar);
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
resetPerkForm();
render();
