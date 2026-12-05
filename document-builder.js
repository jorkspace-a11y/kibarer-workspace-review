const builderHelp = {
  party: "Enter the person or company named in the document.",
  property: "Enter the property or project name as it should appear.",
  date: "Choose the date to display on the document.",
  amount: "Enter the amount in Indonesian rupiah.",
};

function openSavedDocument(id) {
  const saved = state.documents.find((doc) => doc.id === id);
  if (saved) return documentBuilder(saved.code, saved.deal, saved);
  return heading(
    "Documents",
    "This document is unavailable in this browser.",
    button("Back to documents", "navigate", "documents"),
  );
}

function documentBuilder(code, dealId, saved) {
  const template = catalog.find((item) => item[0] === code) ?? catalog[0];
  const deal = findDeal(dealId);
  const values = saved?.values ?? {
    party: findPerson(deal?.contact)?.[1] ?? "",
    property: deal?.name ?? "",
    date: "",
    amount: deal ? String(deal.amount) : "",
  };
  const fields = fieldsFor(template[0]);
  const complete = fields.filter(([key]) => values[key]?.trim()).length;
  const firstIncomplete = fields.findIndex(([key]) => !values[key]?.trim());

  return `${heading("Build a document", "Choose a template, fill in the details, and download a PDF.")}
    <div class="builder-layout">
      <form id="guided-builder" data-code="${template[0]}" data-deal="${esc(deal?.id)}" data-doc="${esc(saved?.id)}">
        ${
          saved
            ? `<h2 class="builder-template-title">${esc(template[2])}</h2>`
            : `<div class="field builder-template"><label for="builder-template">Template</label>
          <select id="builder-template">${options(
            catalog.map(([id, , title]) => [id, title]),
            template[0],
          )}</select>
        </div>`
        }
        ${deal ? `<p class="muted builder-context">Prefilled from ${esc(deal.name)}. You can edit any field.</p>` : ""}
        <div class="builder-progress">
          <div class="row-between"><label for="required-progress">Required fields</label><output id="builder-count" aria-live="polite">${complete} of ${fields.length} complete</output></div>
          <progress id="required-progress" value="${complete}" max="${fields.length}"></progress>
        </div>
        <div class="builder-fields">
          ${fields
            .map(([key, label], index) => {
              const filled = Boolean(values[key]?.trim());
              const type =
                key === "date" ? "date" : key === "amount" ? "number" : "text";
              return `<details class="builder-field" name="guided-fields" ${index === Math.max(firstIncomplete, 0) ? "open" : ""}>
              <summary>
                <span class="field-mark" aria-hidden="true">${filled ? "✓" : index + 1}</span>
                <span class="field-title">${label} <span class="field-required" aria-hidden="true">*</span></span>
              </summary>
              <div class="builder-field-body">
                <label class="builder-input">
                  <span class="sr-only">${label}</span>
                  <input type="${type}" name="${key}" value="${esc(values[key])}" aria-describedby="guide-${key}" data-builder-field
                    ${type === "number" ? 'min="0" step="1"' : ""} ${type === "text" ? 'maxlength="180"' : ""} required>
                </label>
                <div class="row-between">
                  <small id="guide-${key}">${builderHelp[key]}</small>
                  ${index < fields.length - 1 ? `<button type="button" class="btn" data-builder-next ${filled ? "" : "disabled"}>Next</button>` : ""}
                </div>
              </div>
            </details>`;
            })
            .join("")}
        </div>
        <button id="builder-download" class="btn primary" type="submit" ${complete !== fields.length ? "disabled" : ""}>Download PDF</button>
        <small class="builder-disclosure">Sample PDF for review.</small>
        <p id="builder-message" role="status" aria-live="polite"></p>
        <a id="builder-file" class="inline-link" hidden>Save generated PDF</a>
      </form>
      <aside class="builder-preview" aria-label="Document preview">
        <h2>Preview</h2>
        <div id="paper-preview">${paper(template, values)}</div>
      </aside>
    </div>`;
}

function builderFields(form) {
  return [...form.querySelectorAll("[data-builder-field]")];
}

function fieldIsComplete(input) {
  return input.value.trim().length > 0 && input.validity.valid;
}

function builderValues(form) {
  return Object.fromEntries(
    builderFields(form).map((input) => [input.name, input.value.trim()]),
  );
}

function refreshBuilder(form) {
  const inputs = builderFields(form);
  const complete = inputs.filter(fieldIsComplete).length;
  form.querySelector("progress").value = complete;
  form.querySelector("output").textContent =
    `${complete} of ${inputs.length} complete`;
  form.querySelector("#builder-download").disabled =
    complete !== inputs.length || form.dataset.generating === "true";
  for (const [index, input] of inputs.entries()) {
    const section = input.closest("details");
    const valid = fieldIsComplete(input);
    section.querySelector(".field-mark").textContent = valid ? "✓" : index + 1;
    section.classList.toggle("is-complete", valid);
    const next = section.querySelector("[data-builder-next]");
    if (next) next.disabled = !valid;
  }
  const template = catalog.find(([code]) => code === form.dataset.code);
  document.getElementById("paper-preview").innerHTML = paper(
    template,
    builderValues(form),
  );
}

function guideLogo() {
  const image = document.querySelector(".brand img");
  if (!image.naturalWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = Math.round(
    (image.naturalHeight / image.naturalWidth) * canvas.width,
  );
  const context = canvas.getContext("2d");
  if (!context) return null;
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

function samplePdf(template, values) {
  const logo = guideLogo();
  return {
    pageSize: "A4",
    pageMargins: [48, 42, 48, 55],
    info: { title: template[2], subject: "Kibarer sample document for review" },
    defaultStyle: { fontSize: 11, color: "#152934" },
    content: [
      logo
        ? { image: logo, width: 114, margin: [-9, 0, 0, 12] }
        : { text: "Kibarer Property", bold: true, margin: [0, 0, 0, 14] },
      { text: template[2], bold: true, fontSize: 20, margin: [0, 0, 0, 21] },
      {
        layout: "lightHorizontalLines",
        table: {
          widths: [150, "*"],
          body: fieldsFor(template[0]).map(([key, label]) => [
            { text: label, bold: true, margin: [0, 7, 6, 7] },
            {
              text: key === "amount" ? money(Number(values[key])) : values[key],
              margin: [0, 7, 0, 7],
            },
          ]),
        },
      },
      {
        text: "Sample document for review.",
        color: "#52636c",
        fontSize: 9,
        margin: [0, 16, 0, 0],
      },
    ],
    footer: {
      margin: [48, 5, 48, 0],
      canvas: [
        {
          type: "line",
          x1: 0,
          y1: 0,
          x2: 499,
          y2: 0,
          lineWidth: 1.2,
          lineColor: "#dc5927",
        },
      ],
    },
  };
}

function recordDocumentDownload(form, template, values) {
  let doc = state.documents.find((item) => item.id === form.dataset.doc);
  if (!doc) {
    doc = {
      id: crypto.randomUUID(),
      code: template[0],
      deal: form.dataset.deal,
      status: "PDF ready",
      history: [],
    };
    state.documents.unshift(doc);
    form.dataset.doc = doc.id;
  }
  if (doc.status !== "Approved") doc.status = "PDF ready";
  doc.values = values;
  doc.history.push("Sample PDF generated");
  save();
}

function generateBuilderDownload(form) {
  if (
    form.dataset.generating === "true" ||
    !builderFields(form).every(fieldIsComplete)
  )
    return;
  const button = form.querySelector("#builder-download");
  const status = form.querySelector("#builder-message");
  const link = form.querySelector("#builder-file");
  const template = catalog.find(([code]) => code === form.dataset.code);
  const values = builderValues(form);
  form.dataset.generating = "true";
  button.disabled = true;
  status.textContent = "Preparing your PDF…";
  try {
    window.pdfMake.createPdf(samplePdf(template, values)).getBlob((blob) => {
      if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
      link.href = URL.createObjectURL(blob);
      link.download = `Kibarer-${template[0]}-Sample.pdf`;
      link.hidden = false;
      link.click();
      recordDocumentDownload(form, template, values);
      status.textContent = "Your PDF is ready.";
      delete form.dataset.generating;
      button.disabled = !builderFields(form).every(fieldIsComplete);
    });
  } catch {
    status.textContent =
      "The PDF could not be prepared. Reload this page and try again.";
    delete form.dataset.generating;
    button.disabled = false;
  }
}

document.addEventListener("input", (event) => {
  if (event.target.matches("[data-builder-field]"))
    refreshBuilder(event.target.form);
});
document.addEventListener("change", (event) => {
  if (event.target.id !== "builder-template") return;
  const { deal } = event.target.form.dataset;
  go(`builder/${event.target.value}${deal ? `/${deal}` : ""}`);
});
document.addEventListener("click", (event) => {
  const next = event.target.closest("[data-builder-next]");
  if (!next) return;
  const section = next.closest("details").nextElementSibling;
  section.open = true;
  section.querySelector("input").focus();
});
document.addEventListener("submit", (event) => {
  if (event.target.id !== "guided-builder") return;
  event.preventDefault();
  generateBuilderDownload(event.target);
});
