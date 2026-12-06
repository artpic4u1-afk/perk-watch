// PerkWatch weekly digest — dependency-free Node script.
// Reads perks.json, computes days left for each perk, and writes digest.md
// listing what expires in the next 7 days and what already expired.
// Run: node scripts/weekly-digest.js

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const perksPath = path.join(root, "perks.json");
const digestPath = path.join(root, "digest.md");

function daysLeft(expiry) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(expiry + "T00:00:00");
  return Math.round((end - today) / 86400000);
}

function formatDays(days) {
  if (days < 0) return "expired " + Math.abs(days) + " day" + (Math.abs(days) === 1 ? "" : "s") + " ago";
  if (days === 0) return "expires today";
  if (days === 1) return "1 day left";
  return days + " days left";
}

function main() {
  const perks = JSON.parse(fs.readFileSync(perksPath, "utf8"));
  const today = new Date().toISOString().slice(0, 10);

  const sorted = perks.slice().sort((a, b) => daysLeft(a.expiry) - daysLeft(b.expiry));
  const expiringSoon = sorted.filter((p) => {
    const d = daysLeft(p.expiry);
    return d >= 0 && d <= 7;
  });
  const expired = sorted.filter((p) => daysLeft(p.expiry) < 0);
  const later = sorted.filter((p) => daysLeft(p.expiry) > 7);

  const lines = [];
  lines.push("# PerkWatch Weekly Digest");
  lines.push("");
  lines.push("Generated on " + today + ".");
  lines.push("");

  lines.push("## Expiring in the next 7 days");
  lines.push("");
  if (expiringSoon.length === 0) {
    lines.push("Nothing expires in the next 7 days.");
  } else {
    expiringSoon.forEach((p) => {
      lines.push(`- **${p.name}** (${p.provider}) — expires ${p.expiry} (${formatDays(daysLeft(p.expiry))})${p.notes ? " — " + p.notes : ""}`);
    });
  }
  lines.push("");

  lines.push("## Already expired");
  lines.push("");
  if (expired.length === 0) {
    lines.push("Nothing has expired.");
  } else {
    expired.forEach((p) => {
      lines.push(`- **${p.name}** (${p.provider}) — expired ${p.expiry} (${formatDays(daysLeft(p.expiry))})${p.notes ? " — " + p.notes : ""}`);
    });
  }
  lines.push("");

  lines.push("## Still active (more than 7 days left)");
  lines.push("");
  if (later.length === 0) {
    lines.push("No perks with more than 7 days left.");
  } else {
    later.forEach((p) => {
      lines.push(`- **${p.name}** (${p.provider}) — expires ${p.expiry} (${formatDays(daysLeft(p.expiry))})${p.notes ? " — " + p.notes : ""}`);
    });
  }
  lines.push("");

  fs.writeFileSync(digestPath, lines.join("\n"));
  console.log(`Wrote ${digestPath}: ${expiringSoon.length} expiring soon, ${expired.length} expired, ${later.length} later.`);
}

main();
