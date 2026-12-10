const templateCodePattern = /^[A-Z0-9][A-Z0-9-]{1,15}$/;

function originalReviewTemplate(code) {
  const template = catalog.find(([id]) => id === code);
  return template ? [...template, code, 1] : undefined;
}

function reviewTemplate(code) {
  return state.reviewTemplates?.[code]?.published ?? originalReviewTemplate(code);
}

function reviewCatalog() {
  const codes = new Set([...catalog.map(([code]) => code), ...Object.keys(state.reviewTemplates ?? {})]);
  return [...codes].map(reviewTemplate).filter(Boolean);
}

function manageTemplates(code) {
  if (!code) {
    const codes = new Set([...catalog.map(([id]) => id), ...Object.keys(state.reviewTemplates ?? {})]);
    return `${heading("Manage templates", "Changes are saved in this browser.", '<a class="btn primary" href="#templates/new">Add template</a>')}
      <ul class="panel template-review-list">
        ${[...codes].map((id) => {
          const draft = state.reviewTemplates?.[id]?.draft;
          const data = draft ?? reviewTemplate(id);
          return `<li><div><strong>${esc(data[2])}</strong><small>${esc(id)} · ${draft ? "Draft" : `Version ${data[4]}`}</small></div>
            <a class="btn" href="#templates/${esc(id)}" aria-label="Edit ${esc(id)}">Edit</a></li>`;
        }).join("")}
      </ul>`;
  }
  const isNew = code === "new";
  const current = state.reviewTemplates?.[code];
  const template = current?.draft ?? reviewTemplate(code);
  if (!isNew && !template) return heading("Template unavailable", "", '<a class="btn" href="#templates">Manage templates</a>');
  const [id, type, title, source] = template ?? ["", "", "", "001A"];
  return `${heading(isNew ? "Add template" : "Edit template", "", '<a class="btn" href="#templates">Manage templates</a>')}
    <form class="panel template-review-form" id="review-template-form" data-code="${esc(isNew ? "" : id)}">
      <label class="field"><span>Template code</span><input name="code" value="${esc(id)}" maxlength="16" ${isNew ? "required" : "readonly"}></label>
      <label class="field"><span>Template name</span><input name="title" value="${esc(title)}" maxlength="90" required></label>
      <label class="field"><span>Document type</span><input name="type" value="${esc(type)}" maxlength="60" required></label>
      <label class="field"><span>Use fields from</span><select name="source">${options(catalog.map(([base, , name]) => [base, name]), source)}</select></label>
      <div class="actions"><button class="btn ${current?.draft ? "" : "primary"}" type="submit" value="save">Save draft</button>
        ${current?.draft ? '<button class="btn primary" type="submit" value="publish">Publish template</button>' : ""}
      </div>
      <p class="muted" role="status"></p>
    </form>`;
}

document.addEventListener("submit", (event) => {
  const form = event.target;
  if (form.id !== "review-template-form") return;
  event.preventDefault();
  const data = new FormData(form);
  const id = form.dataset.code || String(data.get("code")).trim().toUpperCase();
  const title = String(data.get("title")).trim();
  const type = String(data.get("type")).trim();
  const source = String(data.get("source"));
  const records = state.reviewTemplates ??= {};
  const record = records[id];
  const status = form.querySelector("[role=status]");
  if (!templateCodePattern.test(id) || !title || !type || !originalReviewTemplate(source)) {
    status.textContent = "Enter a code, name and document type.";
    return;
  }
  if (!form.dataset.code && (record || originalReviewTemplate(id))) {
    status.textContent = "That code already exists.";
    return;
  }
  const requested = [id, type, title, source];
  if (event.submitter?.value === "publish") {
    if (!record?.draft || requested.some((value, index) => value !== record.draft[index])) {
      status.textContent = "Save your changes before publishing.";
      return;
    }
    const version = (reviewTemplate(id)?.[4] ?? 0) + 1;
    records[id] = { published: [...requested, version] };
    save();
    go("templates");
    announce("Template published in this browser.");
    return;
  }
  records[id] = { ...record, draft: requested };
  save();
  if (form.dataset.code) {
    render();
    main.querySelector("#review-template-form [role=status]").textContent = "Template draft saved.";
    main.querySelector("#review-template-form [value=publish]").focus();
  } else {
    go(`templates/${id}`);
    announce("Template draft saved.");
  }
});
