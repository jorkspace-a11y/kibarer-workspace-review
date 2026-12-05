const main = document.getElementById("main");
const modal = document.getElementById("detail");
const nav = document.getElementById("nav");
const navigation = [
  [
    "CRM",
    [
      ["overview", "Overview"],
      ["pipeline", "Pipeline"],
      ["contacts", "Contacts"],
      ["activities", "Activities"],
    ],
  ],
  [
    "Document Builder",
    [
      ["documents", "Documents"],
      ["templates", "Templates"],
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
  ["Dalam review", "In review"],
  ["Disetujui", "Approved"],
  ["Draf v1 dibuat", "Draft v1 created"],
  ["Draf v1 diajukan untuk review", "Draft v1 submitted for review"],
  ["Versi 1 disetujui", "Version 1 approved"],
  ["Versi 1 dikembalikan untuk revisi", "Version 1 returned for edits"],
  ["Konfirmasi jadwal viewing", "Confirm viewing schedule"],
  ["Follow-up dokumen properti", "Follow up on property documents"],
  ["Review syarat booking", "Review booking terms"],
]);
const state = readState();
const filters = { q: "", owner: "", stage: "", view: "board", type: "" };
let toastTimer;

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem("kibarer-mockup-v1"));
    if (!saved) return structuredClone(seed);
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
    return saved;
  } catch {
    return structuredClone(seed);
  }
}

function save() {
  try {
    localStorage.setItem("kibarer-mockup-v1", JSON.stringify(state));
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
  const [page, id] = location.hash.slice(1).split("/");
  return [legacyRoutes.get(page) ?? page, id];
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
function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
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
  const open = state.deals.filter((deal) => deal.stage < 4);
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
  return `${heading("Pipeline", "", button("+ New deal", "newDeal", "", "primary"))}${stats()}
    <div class="toolbar controls"><input type="search" aria-label="Search deals" placeholder="Search deals or locations" data-filter="q" value="${esc(filters.q)}">
      ${controls(
        [
          ["", "All owners"],
          ["Ayu", "Ayu"],
          ["Bima", "Bima"],
        ],
        "owner",
        "Filter by owner",
      )}
      ${controls([["", "All stages"], ...stages.map((s, i) => [i, s])], "stage", "Filter by stage")}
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
  const deals = state.deals.filter(
    (deal) =>
      `${deal.name} ${deal.area}`
        .toLowerCase()
        .includes(filters.q.toLowerCase()) &&
      (!filters.owner || deal.owner === filters.owner) &&
      (!filters.stage || String(deal.stage) === filters.stage),
  );
  if (!deals.length) return empty("No deals match these filters.");
  if (filters.view === "table")
    return table(
      ["Deal", "Owner", "Stage", "Value", "Actions"],
      deals.map(
        (deal) =>
          `<tr><td>${esc(deal.name)}<small>${esc(deal.area)}</small></td><td>${esc(deal.owner)}</td><td>${stages[deal.stage]}</td><td class="amount">${money(deal.amount)}</td><td>${button("Open", "deal", deal.id)}</td></tr>`,
      ),
    );
  return `<div class="board" aria-label="Pipeline stages" aria-describedby="board-help" tabindex="0">${stages
    .map((stage, index) => {
      const lane = deals.filter((deal) => deal.stage === index);
      return `<section class="lane" data-stage="${index}" aria-label="${stage}"><div class="lane-head"><h2>${stage}</h2><span class="count">${lane.length}</span></div>
      ${
        lane
          .map((deal) => {
            const next = state.activities.find(
              (item) => item.deal === deal.id && !item.done,
            );
            return `<button type="button" class="deal" data-action="deal" data-key="${deal.id}"><span class="drag-handle" aria-hidden="true">⠿</span><strong>${esc(deal.name)}</strong><small>${esc(deal.area)} · ${esc(deal.owner)}</small>
          <span class="deal-meta amount">${money(deal.amount, true)}</span>
          <small class="note">${next ? esc(next.label) : deal.stage === 4 ? "Deal closed" : "No follow-up scheduled"}</small></button>`;
          })
          .join("") || "<small>No deals</small>"
      }</section>`;
    })
    .join(
      "",
    )}</div><p id="board-help" class="board-help">Drag a deal to another stage, or open it and use the Deal stage selector.</p>`;
}

function activities(list = state.activities) {
  return list.length
    ? `<ul class="activity-list">${[...list]
        .sort((a, b) => a.done - b.done || a.date.localeCompare(b.date))
        .map(
          (item) =>
            `<li class="row-between"><div><strong>${esc(item.label)}</strong><small>${esc(findDeal(item.deal)?.name || "")} · ${esc(item.date)}</small></div>${item.done ? '<span class="badge">Complete</span>' : button("Mark complete", "complete", item.id)}</li>`,
        )
        .join("")}</ul>`
    : empty("No activities yet.");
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

function templates(dealId = "") {
  const deal = findDeal(dealId);
  const types = [...new Set(catalog.map(([, type]) => type))];
  return `${heading("Document templates", deal ? `For deal ${deal.name}` : "Browse 10 templates across 7 document types.")}
    <div class="toolbar controls">${controls([["", "All types"], ...types.map((type) => [type, type])], "type", "Filter by document type")}</div>
    <div class="catalog">${catalog
      .filter(([, type]) => !filters.type || filters.type === type)
      .map(
        ([code, type, title]) =>
          `<section class="panel template"><span class="code">${code}</span><h2>${esc(title)}</h2><small>${esc(type)}</small>${button("Preview template", "template", `${code}|${deal?.id || ""}`)}</section>`,
      )
      .join("")}</div>`;
}

function documentList() {
  const add = button("+ New document", "navigate", "templates", "primary");
  if (!state.documents.length)
    return (
      heading(
        "Documents",
        "View drafts, documents in review, and approved versions.",
        add,
      ) +
      `<section class="panel"><h2>No documents yet</h2><p class="muted">Start a draft from a template or a deal.</p></section>`
    );
  return (
    heading("Documents", "View drafts and document history.", add) +
    table(
      ["Documents", "Deal", "Status", "Version", "Actions"],
      state.documents.map((doc) => {
        const template = catalog.find((t) => t[0] === doc.code);
        return `<tr><td><strong>${esc(template[2])}</strong><small>${doc.code}</small></td><td>${esc(findDeal(doc.deal)?.name || "No linked deal")}</td><td><span class="badge">${doc.status}</span></td><td>v1</td><td><a class="btn" href="#documents/${doc.id}">Open</a></td></tr>`;
      }),
    )
  );
}

const formFields = [
  ["party", "Party name"],
  ["property", "Property or project"],
  ["date", "Document date"],
];
function fieldsFor(code) {
  if (
    ["001A", "001B", "002A", "002B", "002C", "003", "005", "006"].includes(code)
  )
    return [...formFields, ["amount", "Value (IDR)"]];
  return formFields;
}

function paper(template, values) {
  return `<article class="paper" aria-label="Sample document preview">
    <div class="paper-head"><img src="assets/kibarer-property.png" alt="Kibarer Property"><h2>${esc(template[2])}</h2></div>
    <dl>${fieldsFor(template[0])
      .map(
        ([key, label]) =>
          `<dt>${label}</dt><dd>${esc(key === "amount" && values[key] ? money(Number(values[key])) : values[key] || "Not filled in")}</dd>`,
      )
      .join("")}</dl>
    <small class="muted">Sample layout. Legal text will come from the approved master template.</small></article>`;
}

function docEditor(doc) {
  if (!doc)
    return heading(
      "Documents",
      "This document is unavailable in this browser.",
      button("Back to documents", "navigate", "documents"),
    );
  const template = catalog.find((item) => item[0] === doc.code);
  const fields = fieldsFor(doc.code);
  const done = fields.filter(([key]) => doc.values[key]?.trim()).length;
  const draft = doc.status === "Draft";
  const dealName = findDeal(doc.deal)?.name || "No linked deal";
  return `${heading(template[2], `${doc.code} · ${dealName} · ${doc.status}`, button("Document history", "navigate", "documents"))}
    <div class="steps" aria-label="Document workflow"><span>Choose template</span><span class="${draft ? "active" : ""}">Fill and preview</span><span class="${doc.status === "In review" ? "active" : ""}">Review</span><span class="${doc.status === "Approved" ? "active" : ""}">Approved</span></div>
    <div class="split"><div class="stack">
      ${
        draft
          ? `<form class="panel" id="draft-form" data-id="${doc.id}" novalidate><h2>Document details</h2>
        <p class="muted">Check the deal details before submitting for review.</p>
        <div class="fields">${fields.map(([key, label]) => `<label class="field">${label} <input name="${key}" value="${esc(doc.values[key])}" type="${key === "date" ? "date" : key === "amount" ? "number" : "text"}" ${key === "amount" ? 'min="0"' : ""} required><small>${doc.prefilled.includes(key) ? "From CRM" : "Manual entry"}</small></label>`).join("")}</div>
        <div class="actions"><button class="btn primary" type="submit">Submit for review</button>${button("Save draft", "saveDraft", doc.id)}</div>
        <p id="form-error" class="error" role="alert"></p><p id="progress" class="progress">${done} of ${fields.length} required fields filled</p></form>`
          : `<section class="panel"><h2>${doc.status === "In review" ? "Demo review" : "Document approved"}</h2><p class="muted">Version 1 · ${esc(dealName)}</p>
        ${doc.status === "In review" ? `<div class="actions section">${button("Approve this version", "approve", doc.id, "primary")}${button("Return to draft", "return", doc.id)}</div>` : ""}</section>`
      }
      <section class="panel"><h2>Version history</h2><ul class="activity-list">${doc.history.map((line) => `<li>${esc(line)}</li>`).join("")}</ul></section>
    </div><div id="paper-preview">${paper(template, doc.values)}</div></div>`;
}

function openModal(title, content) {
  modal.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2><button type="button" class="icon-btn" aria-label="Close dialog" data-action="close">×</button></div><div class="dialog-body">${content}</div>`;
  if (!modal.open) modal.showModal();
}

function showDeal(id) {
  const deal = findDeal(id);
  const person = findPerson(deal.contact);
  const docs = state.documents.filter((doc) => doc.deal === id);
  openModal(
    deal.name,
    `<div class="row-between"><p>${esc(deal.area)} · ${esc(deal.owner)}</p><strong>${money(deal.amount)}</strong></div>
    <section><label class="field">Deal stage<select data-change="stage" data-id="${id}">${options(
      stages.map((s, i) => [i, s]),
      deal.stage,
    )}</select></label></section>
    <section><h3>Related contact</h3><p>${esc(person?.[1] || "No contact linked")} <small>${esc(person?.[2] || "")}</small></p>${person ? button("Open contact", "contact", person[0]) : ""}</section>
    <section><h3>Follow-ups</h3>${activities(state.activities.filter((a) => a.deal === id))}
    <form id="activity-form" data-id="${id}" class="controls"><input name="label" aria-label="Follow-up title" placeholder="Follow-up title" required><input name="date" aria-label="Follow-up due date" type="date" required><button class="btn" type="submit">Add</button></form></section>
    <section><div class="row-between"><h3>Related documents</h3>${button("+ Create document", "navigate", `templates/${id}`, "primary")}</div>
    ${docs.length ? `<ul class="activity-list">${docs.map((d) => `<li><button class="btn" data-action="navigate" data-key="documents/${d.id}">${d.code} · ${d.status}</button></li>`).join("")}</ul>` : empty("No documents for this deal yet.")}</section>
    ${
      state.events.some((event) => event.deal === id)
        ? `<section><h3>Deal history</h3><ul class="activity-list">${state.events
            .filter((e) => e.deal === id)
            .map((e) => `<li>${esc(e.label)}</li>`)
            .join("")}</ul></section>`
        : ""
    }`,
  );
  modal.dataset.deal = id;
}

function showContact(id) {
  const [, name, company, email] = findPerson(id);
  const deals = state.deals.filter((deal) => deal.contact === id);
  modal.dataset.deal = "";
  openModal(
    name,
    `<p>${esc(company)} · ${esc(email)}</p><section><h3>Related deals</h3>${deals.length ? `<ul class="activity-list">${deals.map((d) => `<li>${button(d.name, "deal", d.id)}</li>`).join("")}</ul>` : empty("No related deals yet.")}</section>`,
  );
}

function selectTemplate(key) {
  const [code, dealId] = key.split("|");
  const template = catalog.find((item) => item[0] === code);
  modal.dataset.deal = "";
  const association = `<label class="field section">Link to a deal<select id="template-deal">${options([["", "No linked deal"], ...state.deals.map((deal) => [deal.id, deal.name])], dealId)}</select></label>`;
  openModal(
    "Preview template",
    `${paper(template, {})}${association}<div class="actions section">${button("Start draft", "start", code, "primary")}${button("Close", "close")}</div>`,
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

function createDraft(code) {
  const dealId = document.getElementById("template-deal").value;
  const deal = findDeal(dealId);
  const contact = findPerson(deal?.contact);
  const values = {
    party: contact?.[1] || "",
    property: deal?.name || "",
    date: "",
    amount: deal ? String(deal.amount) : "",
  };
  const doc = {
    id: crypto.randomUUID(),
    code,
    deal: deal?.id || "",
    status: "Draft",
    values,
    prefilled: Object.keys(values).filter((k) => values[k]),
    history: ["Draft v1 created"],
  };
  state.documents.unshift(doc);
  save();
  modal.close();
  go(`documents/${doc.id}`);
}

function render() {
  const [requested, id] = route();
  const page = navigation.some(([, links]) =>
    links.some(([key]) => key === requested),
  )
    ? requested
    : "pipeline";
  const group = navigation.find(([, links]) =>
    links.some(([key]) => key === page),
  );
  const pageName = group[1].find(([key]) => key === page).at(-1);
  document.getElementById("crumb").textContent = `${group[0]} / ${pageName}`;
  const currentLink = nav.querySelector('[aria-current="page"]');
  const pageLink = nav.querySelector(`a[href="#${page}"]`);
  if (currentLink !== pageLink) {
    currentLink?.removeAttribute("aria-current");
    pageLink.setAttribute("aria-current", "page");
    pageLink.closest("details").open = true;
  }
  const pages = {
    pipeline,
    contacts: contactList,
    templates: () => templates(id),
    documents: () =>
      id
        ? docEditor(state.documents.find((doc) => doc.id === id))
        : documentList(),
    overview: () =>
      `${heading("Overview", "View team activity and pipeline totals.")}${stats()}<section class="panel"><h2>Follow-ups</h2>${activities()}</section>`,
    activities: () =>
      `${heading("Activities", "Manage follow-ups across deals.")}<section class="panel"><h2>Follow-up list</h2>${activities()}</section>`,
  };
  main.innerHTML = pages[page]();
}

function statusDocument(id, status, message) {
  const doc = state.documents.find((item) => item.id === id);
  doc.status = status;
  doc.history.push(message);
  save();
  render();
  main.focus();
  announce(message);
}

function editDraft(form, submit) {
  const doc = state.documents.find((item) => item.id === form.dataset.id);
  const values = Object.fromEntries(new FormData(form));
  doc.values = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, value.trim()]),
  );
  if (!submit) {
    save();
    announce("Draft saved in this browser.");
    return;
  }
  const invalid = [...form.querySelectorAll("input")].find(
    (input) => !input.value.trim() || !input.validity.valid,
  );
  if (invalid) {
    form.querySelector("#form-error").textContent =
      `Check this field: ${fieldsFor(doc.code).find(([key]) => key === invalid.name)[1]}.`;
    invalid.setAttribute("aria-invalid", "true");
    invalid.focus();
    return;
  }
  statusDocument(doc.id, "In review", "Draft v1 submitted for review");
}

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
      render();
      main.querySelector(`[data-action="view"][data-key="${key}"]`).focus();
    },
    deal: () => showDeal(key),
    contact: () => showContact(key),
    newDeal,
    close: () => modal.close(),
    template: () => selectTemplate(key),
    start: () => createDraft(key),
    saveDraft: () => editDraft(document.getElementById("draft-form"), false),
    approve: () => statusDocument(key, "Approved", "Version 1 approved"),
    return: () => statusDocument(key, "Draft", "Version 1 returned for edits"),
    complete: () => {
      const activity = state.activities.find((item) => item.id === key);
      if (!activity || activity.done) return;
      activity.done = true;
      state.events.push({
        deal: activity.deal,
        label: `Follow-up complete · ${activity.label}`,
      });
      save();
      render();
      if (modal.open) showDeal(activity.deal);
      announce("Follow-up complete.");
    },
  };
  actions[action]?.();
});

document.addEventListener("input", (event) => {
  const field = event.target;
  if (field.dataset.filter === "q") {
    filters.q = field.value;
    document.getElementById("deal-results").innerHTML = dealResults();
  }
  if (field.form?.id !== "draft-form") return;
  const values = Object.fromEntries(new FormData(field.form));
  const doc = state.documents.find((item) => item.id === field.form.dataset.id);
  field.removeAttribute("aria-invalid");
  field.form.querySelector("#form-error").textContent = "";
  document.getElementById("progress").textContent =
    `${Object.values(values).filter((value) => value.trim()).length} of ${Object.keys(values).length} required fields filled`;
  document.getElementById("paper-preview").innerHTML = paper(
    catalog.find((item) => item[0] === doc.code),
    values,
  );
});

document.addEventListener("change", (event) => {
  const field = event.target;
  if (field.dataset.filter && field.dataset.filter !== "q") {
    filters[field.dataset.filter] = field.value;
    render();
    main.querySelector(`[data-filter="${field.dataset.filter}"]`)?.focus();
  }
  if (field.dataset.change !== "stage") return;
  if (!moveDeal(field.dataset.id, Number(field.value))) return;
  showDeal(field.dataset.id);
  modal.querySelector("select").focus();
});

function moveDeal(id, next) {
  const deal = findDeal(id);
  if (!deal || !stages[next] || next === deal.stage) return false;
  state.events.push({
    deal: deal.id,
    label: `${stages[deal.stage]} → ${stages[next]}`,
  });
  deal.stage = next;
  save();
  render();
  announce(`${deal.name} moved to ${stages[next]}.`);
  return true;
}

document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.id === "draft-form") {
    editDraft(form, true);
    return;
  }
  const data = Object.fromEntries(new FormData(form));
  if (form.id === "deal-form") {
    state.deals.push({
      ...data,
      name: data.name.trim(),
      area: data.area.trim(),
      id: crypto.randomUUID(),
      amount: Number(data.amount),
      stage: Number(data.stage),
    });
    save();
    modal.close();
    render();
    announce("Deal created.");
  }
  if (form.id === "activity-form" && data.label.trim()) {
    state.activities.push({
      ...data,
      label: data.label.trim(),
      id: crypto.randomUUID(),
      deal: form.dataset.id,
      done: false,
    });
    save();
    render();
    showDeal(form.dataset.id);
    announce("Follow-up added.");
  }
});

const menu = document.getElementById("menu");
const sidebar = document.querySelector(".side");
menu.addEventListener("click", () => {
  const expanded = sidebar.classList.toggle("open");
  menu.setAttribute("aria-expanded", String(expanded));
  menu.setAttribute(
    "aria-label",
    expanded ? "Close navigation" : "Open navigation",
  );
});
window.addEventListener("hashchange", () => {
  sidebar.classList.remove("open");
  menu.setAttribute("aria-expanded", "false");
  menu.setAttribute("aria-label", "Open navigation");
  if (modal.open) modal.close();
  render();
  window.scrollTo(0, 0);
  main.focus();
});
nav.innerHTML = navigation
  .map(
    ([label, items]) =>
      `<details class="nav-group" open>
        <summary>${label}</summary>
        ${items.map(([key, name]) => `<a href="#${key}">${name}</a>`).join("")}
      </details>`,
  )
  .join("");
render();
