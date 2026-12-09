
const outcomes = [
  ["open", "Open"],
  ["won", "Won"],
  ["lost", "Lost"],
];
const activityKinds = ["Call", "Meeting", "Task", "Email", "Note"];
const queues = [
  ["open", "Open"],
  ["today", "Due today"],
  ["overdue", "Overdue"],
  ["completed", "Completed"],
  ["all", "All activities"],
];
const crmFilterKeys = {
  pipeline: ["q", "owner", "stage", "outcome", "closed", "sort", "view"],
  activities: ["queue", "assignee"],
};
const dayMs = 86_400_000;
const baliOffset = 28_800_000;
const crmDateTime = new Intl.DateTimeFormat("en", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Makassar",
});
const crmDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium", timeZone: "Asia/Makassar",
});

function baliDayStart(time) {
  return Math.floor((time + baliOffset) / dayMs) * dayMs - baliOffset;
}

function baliDateKey(time = Date.now()) {
  return new Date(time + baliOffset).toISOString().slice(0, 10);
}

function normalizeCrm(workspace, fresh) {
  const now = Date.now();
  for (const deal of workspace.deals) {
    if (deal.stage === 4) {
      deal.stage = null;
      deal.outcome ??= "won";
    }
    deal.outcome ??= "open";
  }
  for (const [index, activity] of workspace.activities.entries()) {
    const deal = workspace.deals.find((item) => item.id === activity.deal);
    activity.contact ??= deal?.contact ?? "";
    activity.kind ??= "Task";
    activity.assignee ??= deal?.owner ?? "";
    if (fresh) {
      activity.date = baliDateKey(now + (index - 1) * dayMs);
      activity.time = ["10:00", "16:00", "11:30"][index] ?? "10:00";
    }
  }
  return workspace;
}

function stageKey(deal) {
  return deal.stage === null ? "unrecorded" : String(deal.stage);
}

function stageLabel(deal) {
  return stages[deal.stage] ?? "Stage unrecorded";
}

function outcomeLabel(outcome) {
  return outcomes.find(([value]) => value === outcome)?.[1] ?? "Open";
}

function outcomeBadge(outcome) {
  return '<span class="badge deal-outcome outcome-' + esc(outcome) + '">' + outcomeLabel(outcome) + '</span>';
}

function activityDue(activity) {
  const time = activity.time || "23:59";
  return Date.parse(activity.date + "T" + time + ":00+08:00");
}

function activityDateLabel(activity) {
  const value = activityDue(activity);
  if (!Number.isFinite(value)) return "Date unavailable";
  return (activity.time ? crmDateTime : crmDate).format(value);
}

function nextFollowup(deal) {
  return state.activities
    .filter((item) => item.deal === deal.id && !item.done)
    .sort((a, b) => activityDue(a) - activityDue(b))[0];
}

function queueMatches(item, queue, now = Date.now()) {
  if (queue === "all") return true;
  if (queue === "completed") return item.done;
  if (item.done) return false;
  if (queue === "overdue") return activityDue(item) < now;
  if (queue === "today") return item.date === baliDateKey(now);
  return true;
}

function closedInLast30Days(deal, now) {
  return Number.isFinite(deal.closedAt)
    && deal.closedAt >= baliDayStart(now) - 29 * dayMs
    && deal.closedAt <= now;
}

function crmHref(page, params) {
  const search = new URLSearchParams(params).toString();
  return "#" + page + (search ? "?" + search : "");
}

function readCrmFilters() {
  const [page] = route();
  const keys = crmFilterKeys[page];
  if (!keys) return;
  const query = new URLSearchParams(location.hash.split("?")[1]);
  for (const key of keys) {
    filters[key] = query.get(key) ?? (key === "view" ? "board" : key === "queue" ? "open" : "");
  }
}

function saveCrmFilters() {
  const [page] = route();
  const keys = crmFilterKeys[page];
  if (!keys) return;
  const values = keys.filter((key) => filters[key]).map((key) => [key, filters[key]]);
  history.replaceState(null, "", crmHref(page, values));
}

function recordCrmEvent(deal, label) {
  state.events.push({ deal, label, at: Date.now() });
}

function overviewPage() {
  const now = Date.now();
  const openDeals = state.deals.filter((deal) => deal.outcome === "open");
  const openByStage = stages.map((name, index) => ({
    name, count: openDeals.filter((deal) => deal.stage === index).length,
    url: crmHref("pipeline", { outcome: "open", stage: index }),
  }));
  if (openDeals.some((deal) => deal.stage === null)) {
    openByStage.push({
      name: "Stage unrecorded", count: openDeals.filter((deal) => deal.stage === null).length,
      url: crmHref("pipeline", { outcome: "open", stage: "unrecorded" }),
    });
  }
  const recentOutcomes = outcomes.slice(1).map(([outcome, name]) => ({
    name, url: crmHref("pipeline", { outcome, closed: "30" }),
    count: state.deals.filter((deal) => deal.outcome === outcome && closedInLast30Days(deal, now)).length,
  }));
  const followups = queues.filter(([id]) => id === "today" || id === "overdue").map(([id, name]) => ({
    name, url: crmHref("activities", { queue: id }),
    count: state.activities.filter((item) => queueMatches(item, id, now)).length,
  }));
  const metrics = (title, rows) => '<section class="panel"><h2>' + title + '</h2><ul class="crm-metrics">' +
    rows.map(({name, url, count}) => '<li><a class="inline-link" href="' + esc(url) + '">' + esc(name) + '</a><strong>' + count + '</strong></li>').join("") +
    '</ul></section>';
  return heading("Overview", "Sample workspace · Bali time") + stats() +
    '<div class="crm-overview">' + metrics("Open deals by stage", openByStage) +
    metrics("Outcomes · Last 30 days", recentOutcomes) +
    metrics("Follow-ups", followups) + '</div>';
}

function activityPage() {
  const owners = [...new Set(state.deals.map((deal) => deal.owner))].sort();
  const list = state.activities.filter((item) =>
    queueMatches(item, filters.queue) && (!filters.assignee || item.assignee === filters.assignee));
  return heading("Activities", "Follow-ups across deals and contacts · Bali time",
    button("+ Schedule follow-up", "newActivity", "", "primary")) +
    '<div class="toolbar controls">' + controls(queues, "queue", "Activity queue") +
    controls([["", "All assignees"], ...owners.map((owner) => [owner, owner])], "assignee", "Filter by assignee") +
    '</div><section class="panel"><h2>Follow-up list</h2>' +
    activities(list, { showDealLink: true, emptyMessage: "No activities in this queue." }) + '</section>';
}
