const main = document.getElementById("main");
const modal = document.getElementById("detail");
const nav = document.getElementById("nav");
const navigation = [
  [
    "Workspace",
    [
      ["dashboard", "Dashboard"],
      ["builder", "Document Builder"],
      ["templates", "Template Library"],
      ["documents", "Documents List"],
      ["settings", "Settings"],
    ],
  ],
];
const legacyRoutes = new Map([
  ["ringkasan", "overview"],
  ["kontak", "contacts"],
  ["aktivitas", "activities"],
  ["dokumen", "documents"],
  ["template", "templates"],
]);
const legacyLabels = new Map([
  ["Draf", "Draft"],
  ["Dalam review", "Draft"],
  ["Disetujui", "Saved"],
  ["In review", "Draft"],
  ["Approved", "Saved"],
  ["Draf v1 dibuat", "Draft v1 created"],
  ["Draf v1 diajukan untuk review", "Draft v1 submitted for review"],
  ["Versi 1 disetujui", "Version 1 approved"],
  ["Versi 1 dikembalikan untuk revisi", "Version 1 returned for edits"],
  ["Konfirmasi jadwal viewing", "Confirm viewing schedule"],
  ["Follow-up dokumen properti", "Follow up on property documents"],
  ["Review syarat booking", "Review booking terms"],
]);
const state = readState();
const filters = { q: "", owner: "", stage: "", outcome: "", closed: "", sort: "", view: "board", type: "", queue: "open", assignee: "" };
let toastTimer;

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem("kibarer-ui-preview-v1"));
    if (!saved) return normalizeCrm(structuredClone(seed), true);
    for (const doc of saved.documents) {
      doc.status = legacyLabels.get(doc.status) ?? doc.status;
      doc.history = doc.history.map(
        (entry) => legacyLabels.get(entry) ?? entry,
      );
    }
    for (const activity of saved.activities) {
      if (seed.activities.some(({ id }) => id === activity.id)) {
        activity.label = legacyLabels.get(activity.label) ?? activity.label;
      }
    }
    const oldCompletion = "Tindak lanjut selesai · ";
    for (const event of saved.events) {
      if (event.label.startsWith(oldCompletion)) {
        const title = event.label.slice(oldCompletion.length);
        event.label = `Follow-up complete · ${legacyLabels.get(title) ?? title}`;
      }
    }
    return normalizeCrm(saved, false);
  } catch {
    return normalizeCrm(structuredClone(seed), true);
  }
}

function save() {
  try {
    localStorage.setItem("kibarer-ui-preview-v1", JSON.stringify(state));
  } catch {
    announce("Changes will be available until you close this tab.");
  }
}

function esc(value = "") {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (symbol) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        symbol
      ],
  );
}

function money(value, compact = false) {
  const format = new Intl.NumberFormat("en", {
    maximumFractionDigits: compact ? 2 : 0,
  });
  return compact && value >= 1e9
    ? `IDR ${format.format(value / 1e9)}B`
    : `IDR ${format.format(value)}`;
}

function findDeal(id) {
  return state.deals.find((deal) => deal.id === id);
}
function findPerson(id) {
  return people.find((person) => person[0] === id);
}
function go(path) {
  location.hash = path;
}
function route() {
  const [page, ...segments] = location.hash.slice(1).split("?")[0].split("/");
  return [legacyRoutes.get(page) ?? page, ...segments];
}
function button(label, action, key = "", classes = "") {
  return `<button type="button" class="btn ${classes}" data-action="${action}" data-key="${esc(key)}">${esc(label)}</button>`;
}

function announce(text) {
  const toast = document.getElementById("toast");
  clearTimeout(toastTimer);
  toast.textContent = text;
  toast.classList.add("show");
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3000);
}

function heading(title, subtitle, action = "") {
  return `<div class="heading"><div><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div>${action}</div>`;
}

function empty(message) {
  return `<p class="empty" role="status">${esc(message)}</p>`;
}
function table(headers, rows, className = "") {
  return `<div class="table-wrap ${className}"><table role="table"><thead role="rowgroup"><tr role="row">${headers.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody role="rowgroup">${rows.join("")}</tbody></table></div>`;
}

function options(items, selected) {
  return items
    .map(
      ([key, label]) =>
        `<option value="${esc(key)}" ${String(key) === String(selected) ? "selected" : ""}>${esc(label)}</option>`,
    )
    .join("");
}

function controls(items, name, label) {
  return `<select aria-label="${label}" data-filter="${name}">${options(items, filters[name])}</select>`;
}

function stats() {
  const open = state.deals.filter((deal) => deal.outcome === "open");
  const active = open.reduce((sum, deal) => sum + deal.amount, 0);
  const followups = state.activities.filter(
    (activity) => !activity.done,
  ).length;
  return `<div class="stat-grid">
    <span class="stat"><strong>${open.length}</strong> active ${open.length === 1 ? "deal" : "deals"}</span>
    <span class="stat"><strong>${money(active, true)}</strong> active pipeline value</span>
    <a class="stat inline-link" href="#activities"><strong>${followups}</strong> open ${followups === 1 ? "follow-up" : "follow-ups"}</a>
  </div>`;
}

function pipeline() {
  const queue = state.activities.filter((activity) => !activity.done);
  const stageOptions = stages.map((name, index) => [index, name]);
  if (state.deals.some((deal) => deal.stage === null)) stageOptions.push(["unrecorded", "Stage unrecorded"]);
  const actions = `<div class="actions">${button("Build document", "navigate", "builder")}${button("+ New deal", "newDeal", "", "primary")}</div>`;
  return `${heading("Pipeline", "", actions)}${stats()}
    <div class="toolbar controls"><input type="search" aria-label="Search deals" placeholder="Search deals, locations or contacts" data-filter="q" value="${esc(filters.q)}">
      ${controls(
        [
          ["", "All owners"],
          ["Ayu", "Ayu"],
          ["Bima", "Bima"],
        ],
        "owner",
        "Filter by owner",
      )}
      ${controls([["", "All stages"], ...stageOptions], "stage", "Filter by stage")}
      ${controls([["", "All outcomes"], ...outcomes], "outcome", "Filter by outcome")}
      ${controls([["", "Any close date"], ["30", "Last 30 days"]], "closed", "Filter by close date")}
      ${controls([["", "Stage order"], ["due", "Next follow-up"]], "sort", "Sort deals")}
      <div class="seg" aria-label="Pipeline view">${[
        ["board", "Board"],
        ["table", "Table"],
      ]
        .map(
          ([value, label]) =>
            `<button type="button" aria-pressed="${filters.view === value}" data-action="view" data-key="${value}">${label}</button>`,
        )
        .join("")}</div>
    </div><div id="deal-results">${dealResults()}</div>
    <section class="pipeline-queue">
      <div class="row-between"><h2>Open follow-ups</h2><a class="inline-link" href="#activities">All activities</a></div>
      ${activities(queue)}
    </section>`;
}


function dealResults() {
  const now = Date.now();
  const deals = state.deals.filter(
    (deal) =>
      [deal.name, deal.area, findPerson(deal.contact)?.[1]].join(" ").toLowerCase().includes(filters.q.trim().toLowerCase()) &&
      (!filters.owner || deal.owner === filters.owner) &&
      (!filters.stage || stageKey(deal) === filters.stage) &&
      (!filters.outcome || deal.outcome === filters.outcome) &&
      (filters.closed !== "30" || closedInLast30Days(deal, now)),
  );
  if (!deals.length) return empty("No deals match these filters.");
  const nextByDeal = new Map(deals.map((deal) => [deal.id, nextFollowup(deal)]));
  if (filters.sort === "due") {
    const due = (deal) => {
      const item = nextByDeal.get(deal.id);
      return item ? activityDue(item) : Infinity;
    };
    deals.sort((a, b) => due(a) - due(b));
  }
  const nextLabel = (deal) => {
    const next = nextByDeal.get(deal.id);
    if (next) return (activityDue(next) < now ? "Overdue · " : "") + activityDateLabel(next);
    return deal.outcome === "open" ? "Unscheduled" : "—";
  };
  if (filters.view === "table") {
    return table(
      ["Deal", "Owner", "Stage", "Outcome", "Value", "Next follow-up", "Actions"],
      deals.map((deal) =>
        `<tr><td><strong>${esc(deal.name)}</strong><small>${esc(deal.area)}</small></td><td>${esc(deal.owner)}</td>
        <td>${esc(stageLabel(deal))}</td><td>${outcomeBadge(deal.outcome)}</td><td class="amount">${money(deal.amount)}</td>
        <td>${esc(nextLabel(deal))}</td><td>${button("Open", "deal", deal.id)}</td></tr>`),
    );
  }
  const lanes = stages.map((name, index) => [String(index), name]);
  if (deals.some((deal) => deal.stage === null)) lanes.push(["unrecorded", "Stage unrecorded"]);
  return `<div class="board" aria-label="Pipeline stages" aria-describedby="board-help" tabindex="0">${lanes
    .filter(([key]) => !filters.stage || key === filters.stage)
    .map(([key, stage]) => {
      const lane = deals.filter((deal) => stageKey(deal) === key);
      return `<section class="lane" ${key === "unrecorded" ? "" : 'data-stage="' + key + '"'} aria-label="${esc(stage)}">
        <div class="lane-head"><h2>${esc(stage)}</h2><span class="count">${lane.length}</span></div>
        ${lane.map((deal) => `<button type="button" class="deal" data-action="deal" data-key="${esc(deal.id)}">
          <span class="drag-handle" aria-hidden="true">⠿</span><strong>${esc(deal.name)}</strong><small>${esc(deal.area)} · ${esc(deal.owner)}</small>
          <span class="deal-meta amount">${money(deal.amount, true)}</span>${outcomeBadge(deal.outcome)}
          <small class="note">${esc(nextLabel(deal))}</small></button>`).join("") || "<small>No deals</small>"}</section>`;
    }).join("")}</div><p id="board-help" class="board-help">Drag to change stage, or use the stage selector inside a deal.</p>`;
}

function activities(list = state.activities, { showDealLink = false, emptyMessage = "No activities yet." } = {}) {
  if (!list.length) return empty(emptyMessage);
  const now = Date.now();
  return `<ul class="activity-list">${[...list]
    .sort((a, b) => a.done - b.done || activityDue(a) - activityDue(b))
    .map((item) => {
      const deal = findDeal(item.deal);
      const detail = [item.kind, item.assignee, activityDateLabel(item)].filter(Boolean).join(" · ");
      const status = item.done ? "Complete" : activityDue(item) < now ? "Overdue" : "Open";
      return `<li class="row-between crm-activity">
        <div><strong>${esc(item.label)}</strong><small>${esc(detail)}</small>
        ${showDealLink && deal ? button(deal.name, "deal", deal.id, "crm-deal-link") : ""}</div>
        <div class="actions"><span class="badge deal-outcome ${status === "Overdue" ? "outcome-lost" : ""}">${status}</span>
        ${item.done ? "" : button("Mark complete", "complete", item.id)}</div></li>`;
    }).join("")}</ul>`;
}

function contactList() {
  return (
    heading("Contacts", "View contacts and their deals.") +
    table(
      ["Name", "Company", "Demo email", "Deal", "Actions"],
      people.map(
        ([id, name, company, email]) =>
          `<tr><td><strong>${esc(name)}</strong></td><td>${esc(company)}</td><td>${esc(email)}</td><td>${state.deals.filter((d) => d.contact === id).length}</td><td>${button("Open", "contact", id)}</td></tr>`,
      ),
    )
  );
}

function templates() {
  const types = [...new Set(catalog.map(([, type]) => type))];
  return `${heading("Template Library", "")}
    <div class="toolbar controls">${controls([["", "All types"], ...types.map((type) => [type, type])], "type", "Filter by document type")}</div>
    <div class="catalog">${catalog
      .filter(([, type]) => !filters.type || filters.type === type)
      .map(
        ([code, type, title]) =>
          `<section class="panel template"><span class="code">${code}</span><h2>${esc(title)}</h2><small>${esc(type)}</small>${button("Preview template", "template", code)}</section>`,
      )
      .join("")}</div>`;
}

function documentList() {
  const add = button("+ New document", "navigate", "builder", "primary");
  if (!state.documents.length)
    return (
      heading("Documents List", "", add) +
      `<section class="panel"><h2>No documents yet</h2></section>`
    );
  return (
    heading("Documents List", "", add) +
    table(
      ["Document", "Status", "Date", "Actions"],
      state.documents.map((doc) => {
        const template = catalog.find((t) => t[0] === doc.code);
        return `<tr role="row"><td role="cell" class="document-title"><strong>${esc(doc.values?.property || template[2])}</strong><small>${esc(template[2])}</small></td><td role="cell" class="document-status"><span class="badge">${esc(doc.status)}</span></td><td role="cell" class="document-date">${esc(documentDate(doc))}</td><td role="cell" class="document-action"><a class="btn" href="#documents/${esc(doc.id)}">Open</a></td></tr>`;
      }),
      "documents-list",
    )
  );
}

function documentDate(doc) {
  const iso = doc.values?.date;
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const date = new Date(iso + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(date);
}

function dashboard() {
  const recent = state.documents.slice(0, 4);
  const favorites = ["001A", "002B", "004"].map((code) => catalog.find(([id]) => id === code));
  return `<div class="dashboard-page">
    ${heading("Dashboard", "", '<a class="btn primary" href="#builder"><span aria-hidden="true">+</span> New document</a>')}
    <div class="dashboard-layout">
      <section class="dashboard-panel" aria-labelledby="recent-title">
        <div class="dashboard-panel-header">
          <h2 id="recent-title">Recent documents</h2>
          <a class="workspace-text-link" href="#documents">View all <span aria-hidden="true">›</span></a>
        </div>
        ${recent.length ? `<ul class="dashboard-list">${recent.map((doc) => {
          const template = catalog.find(([code]) => code === doc.code);
          return `<li><a class="dashboard-row recent-row" href="#documents/${esc(doc.id)}">
            <span class="dashboard-document"><strong>${esc(doc.values?.property || template[2])}</strong><small>${esc(template[2])}</small></span>
            <span class="dashboard-date">${esc(documentDate(doc))}</span><span class="dashboard-arrow" aria-hidden="true">›</span>
          </a></li>`;
        }).join("")}</ul>` : '<p class="dashboard-empty">No documents yet.</p>'}
      </section>
      <section class="dashboard-panel" aria-labelledby="library-title">
        <div class="dashboard-panel-header">
          <h2 id="library-title">Templates</h2>
          <a class="workspace-text-link" href="#templates">View library <span aria-hidden="true">›</span></a>
        </div>
        <ul class="dashboard-list">${favorites.map(([code, , title]) => `<li>
          <a class="dashboard-row library-row" href="#builder/${esc(code)}">
            <span class="dashboard-document"><strong>${esc(title)}</strong><small>${esc(code)}</small></span>
            <span class="dashboard-arrow" aria-hidden="true">›</span>
          </a>
        </li>`).join("")}</ul>
      </section>
    </div>
  </div>`;
}

function settings() {
  return `${heading("Settings", "")}
    <form id="workspace-preferences" class="panel preferences">
      <label class="field"><span>Default template</span>
        <select name="defaultTemplate">${options(catalog.map(([code, , title]) => [code, title]), state.defaultTemplate ?? catalog[0][0])}</select>
      </label>
      <button type="submit" class="btn primary">Save settings</button>
    </form>
    <section class="panel preferences account-settings" aria-labelledby="account-settings-title">
      <h2 id="account-settings-title">Account</h2>
      <button type="button" class="btn" data-change-password>Change password</button>
    </section>`;
}

const otherReviewSections = {
  "002C": [
    ["Parties", [["party", "Buyer", "text", true], ["seller", "Seller", "text", false]]],
    ["Property and signing", [["property", "Property", "text", true], ["date", "Document date", "date", true]]],
    ["Sale price and payments", [
      ["amount", "Sale price (IDR)", "idr", true],
      ["land_building_price", "Land and building price (IDR)", "idr", false],
      ["contents_price", "FF&E price (IDR)", "idr", false],
      ["escrow", "Booking and deposit escrow", "text", false],
      ["balance_payee", "Balance payment recipient", "text", false],
    ]],
  ],
  "003": [
    ["Parties", [["party", "Lessor", "text", true], ["lessee", "Lessee", "text", false]]],
    ["Lease object", [["property", "Lease object", "text", true], ["date", "Document date", "date", true]]],
    ["Lease price", [
      ["foreignAmount", "Lease price (USD)", "number", true],
      ["bank_selling_rate", "Bank selling rate (IDR per USD)", "number", false],
      ["payment_date", "Payment date", "date", false],
      ["inventory_reference", "Inventory list reference", "text", false],
    ]],
  ],
  "004": [
    ["Parties", [["party", "Disclosing party", "text", true], ["receiving_party", "Receiving party", "text", false]]],
    ["Agreement details", [["property", "Project or transaction", "text", true], ["date", "Document date", "date", true]]],
  ],
  "005": [
    ["Parties", [["party", "First party", "text", true], ["contractor", "Contractor", "text", false]]],
    ["Project and signing", [
      ["property", "Project", "text", true], ["date", "Document date", "date", true],
      ["plans_reference", "Plans and specifications reference", "text", false],
    ]],
    ["Price and installments", [
      ["amount", "Construction price (IDR)", "idr", true],
      ["first_payment", "First payment (IDR)", "idr", false],
      ["second_payment", "Second payment (IDR)", "idr", false],
      ["balance", "Balance (IDR)", "idr", false],
    ]],
  ],
  "006": [
    ["Parties", [["party", "Project Manager", "text", true], ["landowner", "Landowner", "text", false]]],
    ["Project and signing", [
      ["property", "Project or lease object", "text", true], ["date", "Document date", "date", true],
      ["underlying_agreement", "Underlying agreement reference", "text", false],
    ]],
  ],
  "007": [
    ["Partner details", [["party", "Partner", "text", true], ["date", "Document date", "date", true]]],
    ["Membership", [
      ["membership_tier", "Tier", "tier", false],
      ["billing_cadence", "Billing cadence", "billing", false],
      ["amount", "Membership fee (IDR)", "idr", false],
    ]],
    ["Developer commission", [
      ["commission_currency", "Developer payment currency", "foreign", false],
      ["developer_payment", "Developer payment amount", "number", false],
      ["developer_payment_date", "Developer payment date", "date", false],
      ["commission_rate", "Bank Indonesia middle rate", "number", false],
    ]],
  ],
};

function sectionsFor(code) {
  return mappedReviewSections[code] ?? otherReviewSections[code] ?? [];
}

function fieldsFor(code) {
  return sectionsFor(code).flatMap(([, fields]) => fields);
}

function paper(template, values, images = {}) {
  return `<article class="paper" aria-label="Sample document preview">
    <div class="paper-head"><img src="../assets/kibarer-property.png" alt="Kibarer Property"><h2>${esc(template[2])}</h2></div>
    <dl>${documentRowsFor(template[0], values)
      .map(
        ([label, value]) =>
          `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`,
      )
      .join("")}</dl>
    ${imagePreview(template[0], images)}</article>`;
}

function openModal(title, content) {
  delete modal.dataset.record;
  delete modal.dataset.recordId;
  modal.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2><button type="button" class="icon-btn" aria-label="Close dialog" data-action="close">×</button></div><div class="dialog-body">${content}</div>`;
  if (!modal.open) modal.showModal();
}


function stageInputOptions(deal) {
  const recorded = options(stages.map((name, index) => [index, name]), deal.stage);
  return deal.stage === null ? '<option value="" disabled selected>Stage unrecorded</option>' + recorded : recorded;
}

function activityForm(deal) {
  const owners = [...new Set(state.deals.map((item) => item.owner))].sort();
  return `<form id="activity-form" data-id="${esc(deal?.id)}" class="crm-followup-form">
    <div class="fields">
      ${deal ? "" : `<label class="field">Deal<select name="deal" required>
        <option value="">Choose a deal</option>${options(state.deals.map((item) => [item.id, item.name]), "")}
      </select></label>`}
      <label class="field">Follow-up title<input name="label" required maxlength="120"></label>
      <label class="field">Type<select name="kind">${options(activityKinds.map((kind) => [kind, kind]), "Call")}</select></label>
      <label class="field">Assignee<select name="assignee" required>${options([["", "Choose an assignee"], ...owners.map((owner) => [owner, owner])], deal?.owner ?? "")}</select></label>
      <label class="field">Due date · Bali<input name="date" type="date" value="${baliDateKey()}" required></label>
      <label class="field">Due time (optional)<input name="time" type="time"></label>
    </div>
    <button class="btn primary" type="submit">Schedule follow-up</button>
  </form>`;
}

function showDeal(id) {
  const deal = findDeal(id);
  if (!deal) return;
  const person = findPerson(deal.contact);
  const docs = state.documents.filter((doc) => doc.deal === id);
  const history = state.events.filter((event) => event.deal === id).slice().reverse();
  const due = nextFollowup(deal);
  const linkedDocs = docs.length ? `<ul class="activity-list">${docs.map((doc) => {
    const template = catalog.find(([code]) => code === doc.code);
    return `<li class="row-between"><div><strong>${esc(template?.[2] ?? doc.code)}</strong><small>${esc(doc.code)} · ${esc(doc.status)}</small></div>
      ${button("Open document", "navigate", "documents/" + doc.id)}</li>`;
  }).join("")}</ul>` : empty("No documents for this deal yet.");
  openModal(
    deal.name,
    `<div class="row-between"><p>${esc(deal.area)} · ${esc(deal.owner)}</p><strong>${money(deal.amount)}</strong></div>
    <section class="crm-deal-facts">
      <label class="field">Deal stage<select data-change="stage" data-id="${esc(id)}">${stageInputOptions(deal)}</select></label>
      <label class="field">Deal outcome<select data-change="outcome" data-id="${esc(id)}">${options(outcomes, deal.outcome)}</select></label>
      <div><small>Next follow-up · Bali</small><p>${due ? esc(activityDateLabel(due)) : "Unscheduled"}</p></div>
      ${deal.closedAt ? `<div><small>Closed · Bali</small><p>${crmDateTime.format(deal.closedAt)}</p></div>` : ""}
    </section>
    <section><h3>Primary contact</h3><p>${esc(person?.[1] || "No contact linked")} <small>${esc(person?.[2] || "")}</small></p>${person ? button("Open contact", "contact", person[0]) : ""}</section>
    <section><div class="row-between"><h3>Follow-ups</h3>${button("+ Schedule follow-up", "newActivity", id)}</div>
      ${activities(state.activities.filter((item) => item.deal === id))}</section>
    <section><div class="row-between"><h3>Linked documents</h3>${button("Choose template", "navigate", "templates/" + id, "primary")}</div>${linkedDocs}</section>
    <section><h3>Deal history</h3>${history.length
      ? `<ul class="activity-list">${history.map((entry) => `<li>${esc(entry.label)}${entry.at ? `<small>${crmDateTime.format(entry.at)}</small>` : ""}</li>`).join("")}</ul>`
      : empty("No changes recorded.")}</section>`,
  );
  modal.dataset.record = "deal";
  modal.dataset.recordId = id;
}

function showContact(id) {
  const person = findPerson(id);
  if (!person) return;
  const [, name, company, email] = person;
  const deals = state.deals.filter((deal) => deal.contact === id);
  const followups = state.activities.filter((item) => item.contact === id);
  openModal(
    name,
    `<p>${esc(company)} · ${esc(email)}</p>
    <section><h3>Related deals</h3>${deals.length
      ? `<ul class="activity-list">${deals.map((deal) => `<li class="row-between">${button(deal.name, "deal", deal.id)}${outcomeBadge(deal.outcome)}</li>`).join("")}</ul>`
      : empty("No related deals yet.")}</section>
    <section><h3>Follow-ups</h3>${activities(followups, { showDealLink: true })}</section>`,
  );
  modal.dataset.record = "contact";
  modal.dataset.recordId = id;
}

function newActivity(id) {
  const deal = findDeal(id);
  openModal("Schedule follow-up", activityForm(deal));
  modal.querySelector('input[name="label"]').focus();
}

function refreshRecord() {
  const { record, recordId } = modal.dataset;
  render();
  if (!modal.open) return;
  if (record === "deal") showDeal(recordId);
  if (record === "contact") showContact(recordId);
}

function selectTemplate(code) {
  const template = catalog.find((item) => item[0] === code);
  modal.dataset.deal = "";
  openModal(
    "Preview template",
    `${paper(template, {})}<div class="actions section">${button("Use template", "start", code, "primary")}${button("Close", "close")}</div>`,
  );
}

function newDeal() {
  modal.dataset.deal = "";
  openModal(
    "New deal",
    `<form id="deal-form"><div class="fields">
    <label class="field">Deal name<input name="name" required></label><label class="field">Location<input name="area" required></label>
    <label class="field">Value (IDR)<input name="amount" type="number" min="0" required></label>
    <label class="field">Owner<select name="owner">${options(
      [
        ["Ayu", "Ayu"],
        ["Bima", "Bima"],
      ],
      "Ayu",
    )}</select></label>
    <label class="field">Contacts<select name="contact">${options([["", "No contact linked"], ...people.map(([id, name]) => [id, name])], "")}</select></label>
    <label class="field">Stage<select name="stage">${options(
      stages.map((s, i) => [i, s]),
      0,
    )}</select></label>
    </div><button type="submit" class="btn primary">Save deal</button></form>`,
  );
}

function openBuilder(code) {
  modal.close();
  go(`builder/${code}`);
}

function render() {
  const [requested, id] = route();
  const page = navigation.some(([, links]) =>
    links.some(([key]) => key === requested),
  )
    ? requested
    : "dashboard";
  if (requested && requested !== page && requested !== "main") {
    history.replaceState(null, "", "#dashboard");
  }
  const currentLink = nav.querySelector('[aria-current="page"]');
  const pageLink = nav.querySelector(`a[href="#${page}"]`);
  if (currentLink !== pageLink) {
    currentLink?.removeAttribute("aria-current");
    pageLink.setAttribute("aria-current", "page");
    pageLink.closest("details").open = true;
  }
  const pages = {
    dashboard,
    builder: () => documentBuilder(id || state.defaultTemplate),
    templates,
    documents: () => (id ? openSavedDocument(id) : documentList()),
    settings,
  };
  main.dataset.page = page;
  main.innerHTML = pages[page]();
  restoreBuilderImages(main.querySelector("#guided-builder"));
}

document.addEventListener("submit", (event) => {
  if (event.target.id !== "workspace-preferences") return;
  event.preventDefault();
  state.defaultTemplate = new FormData(event.target).get("defaultTemplate");
  save();
  announce("Settings saved.");
});

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const { action, key } = target.dataset;
  const actions = {
    navigate: () => {
      if (modal.open) modal.close();
      go(key);
    },
    view: () => {
      filters.view = key;
      saveCrmFilters();
      render();
      main.querySelector(`[data-action="view"][data-key="${key}"]`).focus();
    },
    deal: () => showDeal(key),
    contact: () => showContact(key),
    newDeal,
    newActivity: () => newActivity(key),
    close: () => modal.close(),
    template: () => selectTemplate(key),
    start: () => openBuilder(key),
    complete: () => {
      const activity = state.activities.find((item) => item.id === key);
      if (!activity || activity.done) return;
      activity.done = true;
      activity.completedAt = Date.now();
      recordCrmEvent(activity.deal, `Follow-up complete · ${activity.label}`);
      save();
      refreshRecord();
      announce("Follow-up complete.");
    },
  };
  actions[action]?.();
});

document.addEventListener("input", (event) => {
  const field = event.target;
  if (field.dataset.filter === "q") {
    filters.q = field.value;
    saveCrmFilters();
    document.getElementById("deal-results").innerHTML = dealResults();
  }
});


document.addEventListener("change", (event) => {
  const field = event.target;
  if (field.dataset.filter && field.dataset.filter !== "q") {
    filters[field.dataset.filter] = field.value;
    saveCrmFilters();
    render();
    main.querySelector(`[data-filter="${field.dataset.filter}"]`)?.focus();
  }
  const { change, id } = field.dataset;
  if (change === "stage" && moveDeal(id, Number(field.value))) {
    showDeal(id);
    modal.querySelector('[data-change="stage"]').focus();
  }
  if (change === "outcome" && changeOutcome(id, field.value)) {
    showDeal(id);
    modal.querySelector('[data-change="outcome"]').focus();
  }
});

function moveDeal(id, next) {
  const deal = findDeal(id);
  if (!deal || !stages[next] || next === deal.stage) return false;
  recordCrmEvent(id, `Stage · ${stageLabel(deal)} → ${stages[next]}`);
  deal.stage = next;
  save();
  render();
  announce(`${deal.name} moved to ${stages[next]}.`);
  return true;
}

function changeOutcome(id, outcome) {
  const deal = findDeal(id);
  if (!deal || deal.outcome === outcome || !outcomes.some(([key]) => key === outcome)) return false;
  recordCrmEvent(id, `Outcome · ${outcomeLabel(deal.outcome)} → ${outcomeLabel(outcome)}`);
  deal.outcome = outcome;
  deal.closedAt = outcome === "open" ? null : Date.now();
  save();
  render();
  announce(`Deal outcome set to ${outcomeLabel(outcome)}.`);
  return true;
}

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (!["deal-form", "activity-form"].includes(form.id)) return;
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (form.id === "deal-form") {
    const name = data.name.trim();
    const area = data.area.trim();
    if (!name || !area) {
      announce("Enter a deal name and location.");
      return;
    }
    const deal = {
      ...data, name, area, id: crypto.randomUUID(), amount: Number(data.amount),
      stage: Number(data.stage), outcome: "open", closedAt: null,
    };
    state.deals.push(deal);
    recordCrmEvent(deal.id, "Deal created");
    save();
    modal.close();
    render();
    announce("Deal created.");
    return;
  }
  const label = data.label.trim();
  const deal = findDeal(form.dataset.id || data.deal);
  if (!label || !deal || !data.date || !data.assignee || !activityKinds.includes(data.kind)) {
    announce("Choose a deal and complete the follow-up details.");
    return;
  }
  state.activities.push({
    id: crypto.randomUUID(), label, deal: deal.id, contact: deal.contact,
    kind: data.kind, assignee: data.assignee, date: data.date, time: data.time, done: false,
  });
  recordCrmEvent(deal.id, `Follow-up scheduled · ${label}`);
  save();
  render();
  if (form.dataset.id) showDeal(deal.id);
  else modal.close();
  announce("Follow-up scheduled.");
});

const menu = document.getElementById("menu");
const sidebar = document.getElementById("sidebar");
const shell = document.querySelector(".shell");
const skipLink = document.querySelector(".skip");
const mobileNavigation = window.matchMedia("(max-width: 730px)");

function setNavigationOpen(open) {
  document.body.classList.toggle("navigation-open", open);
  menu.setAttribute("aria-expanded", String(open));
  if (open) {
    sidebar.setAttribute("role", "dialog");
    sidebar.setAttribute("aria-modal", "true");
    (
      nav.querySelector("details[open] summary") ?? nav.querySelector("summary")
    ).focus();
  } else {
    sidebar.removeAttribute("role");
    sidebar.removeAttribute("aria-modal");
  }
  shell.inert = open;
  skipLink.inert = open;
}

function dismissNavigation() {
  setNavigationOpen(false);
  menu.focus();
}

menu.addEventListener("click", () => setNavigationOpen(true));
skipLink.addEventListener("click", (event) => {
  event.preventDefault();
  main.scrollIntoView({ block: "start" });
  main.focus({ preventScroll: true });
});
document
  .getElementById("menu-close")
  .addEventListener("click", dismissNavigation);
document
  .querySelector(".navigation-backdrop")
  .addEventListener("click", dismissNavigation);
sidebar.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || menu.getAttribute("aria-expanded") !== "true")
    return;
  event.preventDefault();
  dismissNavigation();
});
sidebar.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (
    link?.hash !== location.hash ||
    menu.getAttribute("aria-expanded") !== "true"
  )
    return;
  setNavigationOpen(false);
  main.focus({ preventScroll: true });
});
mobileNavigation.addEventListener("change", ({ matches }) => {
  if (matches || menu.getAttribute("aria-expanded") !== "true") return;
  setNavigationOpen(false);
  if (document.activeElement === document.body)
    nav.querySelector("summary").focus();
});
window.addEventListener("hashchange", () => {
  setNavigationOpen(false);
  if (modal.open) modal.close();
  readCrmFilters();
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
});
nav.innerHTML = navigation
  .map(
    ([label, items]) =>
      `<details class="nav-group" name="workspace-navigation">
        <summary>
          <span class="nav-symbol nav-symbol-builder" aria-hidden="true"></span>
          <span>${label}</span>
          <span class="nav-chevron" aria-hidden="true"></span>
        </summary>
        <div class="nav-links">
          ${items.map(([key, name]) => `<a href="#${key}">${name}</a>`).join("")}
        </div>
      </details>`,
  )
  .join("");
readCrmFilters();
render();
