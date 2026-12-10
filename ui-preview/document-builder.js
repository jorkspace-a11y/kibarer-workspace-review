const reviewChoices = {
  tier: ["Standard", "Pro"],
  billing: ["Monthly", "Annual"],
  foreign: ["USD", "EUR"],
};

const bookingCurrencies = ["USD", "EUR"];
const foreignNumber = new Intl.NumberFormat("en", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function priceDetails(code) {
  if (code === "002A")
    return {
      label: "Total sale and purchase price",
      primary: "foreignAmount",
      secondary: "amount",
      currency: "EUR",
      required: true,
    };
  if (code === "003")
    return {
      label: "Total lease price",
      primary: "foreignAmount",
      secondary: "amount",
      currency: "USD",
      required: false,
    };
  if (code === "001A" || code === "001B")
    return {
      label: "Total price",
      primary: "amount",
      secondary: "foreignAmount",
      currency: "",
      required: false,
    };
  return null;
}

function priceInputs(price, values) {
  const selected = bookingCurrencies.includes(values.equivalentCurrency)
    ? values.equivalentCurrency
    : "";
  const currency = price.currency || selected;
  const primaryCurrency = price.primary === "amount" ? "IDR" : currency;
  const secondaryLabel = `Equivalent amount (${price.secondary === "amount" ? "IDR" : currency})`;
  return `<div class="builder-price">
    <label class="field"><span>Amount (${primaryCurrency})</span>
      <input type="number" name="${price.primary}" value="${esc(values[price.primary])}" min="0" step="${primaryCurrency === "IDR" ? "1" : "0.01"}" inputmode="${primaryCurrency === "IDR" ? "numeric" : "decimal"}" aria-describedby="guide-${price.primary}" data-builder-field required>
    </label>
    ${
      price.currency
        ? ""
        : `<label class="field"><span>Equivalent currency <small>Optional</small></span>
      <select name="equivalentCurrency" data-builder-currency>
        ${options([["", "None"], ...bookingCurrencies.map((code) => [code, code])], currency)}
      </select>
    </label>`
    }
    <label class="field" data-price-equivalent ${currency ? "" : "hidden"}>
      <span><span data-currency-label>${secondaryLabel}</span>${price.currency && !price.required ? " <small>Optional</small>" : ""}</span>
      <input type="number" name="${price.secondary}" value="${esc(values[price.secondary])}" min="0" step="${price.secondary === "amount" ? "1" : "0.01"}" inputmode="${price.secondary === "amount" ? "numeric" : "decimal"}" aria-describedby="guide-${price.primary}" data-builder-currency ${currency ? "" : "disabled"} ${price.required || (!price.currency && currency) ? "required" : ""}>
    </label>
    ${referenceRateControls(currency, values)}
  </div>`;
}

function documentFieldValue(code, key, type, values) {
  const price = priceDetails(code);
  if (price?.primary !== key)
    return type === "idr" && values[key]
      ? money(Number(values[key]))
      : values[key];

  const currency = price.currency || values.equivalentCurrency;
  const idr = values.amount ? money(Number(values.amount)) : "";
  const foreign =
    bookingCurrencies.includes(currency) && values.foreignAmount
      ? `${currency} ${foreignNumber.format(Number(values.foreignAmount))}`
      : "";
  const amounts = price.currency ? [foreign, idr] : [idr, foreign];
  return amounts.filter(Boolean).join(" equivalent to ");
}

function documentRowsFor(code, values) {
  const rows = fieldsFor(code).map(([key, label, type]) => [
    label,
    documentFieldValue(code, key, type, values),
  ]).filter(([, value]) => value);
  const price = priceDetails(code);
  const quote = readReferenceQuote(values.referenceQuote);
  const currency = price?.currency || values.equivalentCurrency;
  if (
    price &&
    quote &&
    quote.currency === currency &&
    values.amount &&
    values.foreignAmount
  )
    rows.push(["Reference exchange rate", referenceRateText(quote)]);
  return rows;
}

function openSavedDocument(id) {
  const saved = state.documents.find((doc) => doc.id === id);
  if (saved) return documentBuilder(saved.code, saved);
  return heading(
    "Document List",
    "This document is unavailable in this browser.",
    button("Back to documents", "navigate", "documents"),
  );
}

function reviewField([key, label, type, required], price, values) {
  if (key === price?.primary) {
    const hint = price.currency === "USD"
      ? "Use the payment-date bank selling rate for the payable IDR amount."
      : price.currency === "EUR"
        ? "Enter the agreed amounts. The ECB rate is a reference."
        : "Choose an equivalent currency if needed.";
    return `<div class="review-input">
      <h3 class="review-input-title">${esc(label)}</h3>
      ${priceInputs(price, values)}
      <small id="guide-${price.primary}">${hint}</small>
    </div>`;
  }
  const choices = reviewChoices[type];
  const numeric = type === "number" || type === "idr";
  const control = choices
    ? `<select name="${key}" data-builder-field ${required ? "required" : ""}>${options([["", "Select"], ...choices.map((option) => [option, option])], values[key])}</select>`
    : `<input type="${numeric ? "number" : type}" name="${key}" value="${esc(values[key])}" data-builder-field
        ${type === "idr" ? 'min="0" step="1" inputmode="numeric"' : numeric ? 'min="0" step="any" inputmode="decimal"' : ""}
        ${required ? "required" : ""}>`;
  return `<label class="field review-input"><span>${esc(label)} ${required ? '<span class="field-required" aria-hidden="true">*</span>' : ""}</span>${control}</label>`;
}

function templatePicker(code = "") {
  return `<div class="field builder-template">
    <label for="builder-template">Template</label>
    <select id="builder-template">${options(
      [["", "Choose a template"], ...catalog.map(([id, , title]) => [id, `${id} · ${title}`])],
      code,
    )}</select>
  </div>`;
}

function documentBuilder(code, saved) {
  const template = catalog.find((item) => item[0] === code);
  if (!template) {
    return `${heading("Document Builder", "")}<section class="panel preferences">${templatePicker()}</section>`;
  }
  const values = saved?.values ?? {};
  const sections = sectionsFor(code);
  const price = priceDetails(code);
  const attachments = imageSlotsFor(code);
  const requiredFields = fieldsFor(code).filter(([, , , required]) => required);
  const required = requiredFields.length + attachments.filter((slot) => slot.required).length;
  const completeField = ([key]) =>
    Boolean(values[key]?.trim()) &&
    (price?.primary !== key ||
      !(
        price.required || bookingCurrencies.includes(values.equivalentCurrency)
      ) ||
      Boolean(values[price.secondary]?.trim()));
  const complete = requiredFields.filter(completeField).length;
  const firstIncomplete = sections.findIndex(([, fields]) =>
    fields.some((field) => field[3] && !completeField(field))
  );
  const openSection = firstIncomplete < 0 && attachments.some((slot) => slot.required)
    ? sections.length : Math.max(firstIncomplete, 0);

  return `${heading("Document Builder", "")}
    <div class="builder-layout">
      <form id="guided-builder" data-code="${template[0]}" data-doc="${esc(saved?.id)}">
        ${
          saved
            ? `<h2 class="builder-template-title">${esc(template[2])}</h2>`
            : templatePicker(code)
        }
        <div class="builder-progress">
          <div class="row-between"><label for="required-progress">Required details</label><output id="builder-count" aria-live="polite">${complete} of ${required} complete</output></div>
          <progress id="required-progress" value="${complete}" max="${required}"></progress>
        </div>
        <div class="builder-fields">
          ${sections
            .map(([section, fields], index) => {
              const ready = fields.every((field) => !field[3] || completeField(field));
              return `<details class="builder-field" data-review-section name="guided-fields" ${index === openSection ? "open" : ""}>
              <summary>
                <span class="field-title">${esc(section)}</span>
              </summary>
              <div class="builder-field-body">
                ${fields.map((field) => reviewField(field, price, values)).join("")}
                ${index < sections.length + attachments.length - 1 ? `<button type="button" class="btn review-next" data-builder-next ${ready ? "" : "disabled"}>Next</button>` : ""}
              </div>
            </details>`;
            })
            .join("")}
          ${attachments.map((slot, index) => imageField(slot, openSection === sections.length + index)).join("")}
        </div>
        <div class="builder-actions">
          <div class="builder-download-row">
            <button type="button" class="btn builder-preview-jump" data-builder-preview>Preview</button>
            <button id="builder-download" class="btn primary" type="submit" ${complete !== required ? "disabled" : ""}>Download review PDF</button>
            <small id="download-requirements">${requirementsMessage(complete, required)}</small>
          </div>
          ${code === "001A" ? '<a class="inline-link" href="https://github.com/jorkspace-a11y/kibarer-workspace-mockup/releases/tag/review-001a-20261210">001A Drive-master test PDF</a>' : ""}
          <p id="builder-message" role="status" aria-live="polite"></p>
          <a id="builder-file" class="inline-link" hidden>Save generated PDF</a>
        </div>
      </form>
      <aside class="builder-preview" aria-label="Document preview" tabindex="-1">
        <h2>Preview</h2>
        <div id="paper-preview">${paper(template, values)}</div>
      </aside>
    </div>`;
}

function builderFields(form) {
  return [...form.querySelectorAll("[data-builder-field]")];
}

function fieldIsComplete(input) {
  const equivalent = input.closest(".builder-price")?.querySelector("[data-price-equivalent] input");
  return (
    (!input.required || input.value.trim().length > 0) &&
    input.validity.valid &&
    (!equivalent || equivalent.validity.valid)
  );
}

function builderValues(form) {
  return Object.fromEntries(
    Array.from(
      form.querySelectorAll(
        "[data-builder-field], [data-builder-currency]:enabled",
      ),
      (input) => [input.name, input.value.trim()],
    ),
  );
}

function requirementsMessage(complete, required) {
  const remaining = required - complete;
  return remaining === 0
    ? "Sample PDF for review."
    : `${remaining} required ${remaining === 1 ? "item" : "items"} left`;
}

function refreshBuilder(form) {
  const inputs = builderFields(form);
  const requiredInputs = inputs.filter((input) => input.required);
  const images = builderImages(form);
  const slots = imageSlotsFor(form.dataset.code);
  const requiredSlots = slots.filter((slot) => slot.required);
  const complete =
    requiredInputs.filter(fieldIsComplete).length +
    requiredSlots.filter((slot) => images[slot.key]).length;
  const required = requiredInputs.length + requiredSlots.length;
  const processing = Boolean(form.querySelector('[data-processing="true"]'));
  form.querySelector("progress").value = complete;
  form.querySelector("output").textContent =
    `${complete} of ${required} complete`;
  form.querySelector("#download-requirements").textContent = processing
    ? "Preparing image…"
    : requirementsMessage(complete, required);
  form.querySelector("#builder-download").disabled =
    complete !== required || !inputs.every(fieldIsComplete) || processing || form.dataset.generating === "true";
  const sections = form.querySelectorAll("[data-review-section]");
  for (const section of sections) {
    const valid = [...section.querySelectorAll("[data-builder-field]")].every(fieldIsComplete);
    const next = section.querySelector("[data-builder-next]");
    if (next) next.disabled = !valid;
  }
  for (const slot of slots) {
    const section = form.querySelector(`[data-image-slot="${slot.key}"]`);
    const asset = images[slot.key];
    section.querySelector(".field-mark").hidden = !asset;
    section.classList.toggle("is-complete", Boolean(asset));
    const filename = section.querySelector(".image-filename");
    const pickedFile = section.querySelector("[data-builder-image]").files[0];
    filename.hidden = !asset || pickedFile?.name === asset.name;
    filename.textContent = asset?.name ?? "";
    section.querySelector("[data-remove-image]").hidden = !asset;
  }
  const template = catalog.find(([code]) => code === form.dataset.code);
  document.getElementById("paper-preview").innerHTML = paper(
    template,
    builderValues(form),
    images,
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

function samplePdf(template, values, images) {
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
          body: documentRowsFor(template[0], values).map(([label, value]) => [
            { text: label, bold: true, margin: [0, 7, 6, 7] },
            {
              text: value,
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
      ...imageSlotsFor(template[0])
        .filter((slot) => images[slot.key])
        .flatMap((slot) => [
          {
            text: slot.label,
            pageBreak: "before",
            bold: true,
            fontSize: 17,
            margin: [0, 0, 0, 15],
          },
          { image: images[slot.key].url, fit: [499, 680], alignment: "center" },
        ]),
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
      status: "PDF ready",
      history: [],
    };
    state.documents.unshift(doc);
    form.dataset.doc = doc.id;
  }
  doc.status = "PDF ready";
  doc.values = values;
  doc.history.push("Sample PDF generated");
  save();
  return doc.id;
}

let pdfToolsPromise;

function loadPdfTools() {
  if (pdfToolsPromise) return pdfToolsPromise;
  const scripts = ["../vendor/pdfmake.min.js", "../vendor/vfs_fonts.js"].map(
    (src) => {
      const script = document.createElement("script");
      script.src = src;
      // Fetch together and execute the font registration after the engine.
      script.async = false;
      return script;
    },
  );
  const loads = scripts.map(
    (script) =>
      new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = reject;
      }),
  );
  document.head.append(...scripts);
  pdfToolsPromise = Promise.allSettled(loads).then((results) => {
    if (
      results.some((result) => result.status === "rejected") ||
      typeof window.pdfMake?.createPdf !== "function"
    ) {
      scripts.forEach((script) => script.remove());
      pdfToolsPromise = null;
      throw new Error("PDF tools unavailable");
    }
    return window.pdfMake;
  });
  return pdfToolsPromise;
}

async function generateBuilderDownload(form) {
  if (
    form.dataset.generating === "true" ||
    form.querySelector('[data-processing="true"]') ||
    !builderFields(form).every(fieldIsComplete) ||
    imageSlotsFor(form.dataset.code).some(
      (slot) => slot.required && !builderImages(form)[slot.key],
    )
  )
    return;
  const button = form.querySelector("#builder-download");
  const status = form.querySelector("#builder-message");
  const link = form.querySelector("#builder-file");
  const template = catalog.find(([code]) => code === form.dataset.code);
  const values = builderValues(form);
  const images = { ...builderImages(form) };
  form.dataset.generating = "true";
  button.disabled = true;
  status.textContent = "Loading PDF tools…";
  try {
    const pdfMake = await loadPdfTools();
    if (!form.isConnected) return;
    status.textContent = "Preparing your PDF…";
    pdfMake
      .createPdf(samplePdf(template, values, images))
      .getBlob(async (blob) => {
        if (!form.isConnected) return;
        if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
        link.href = URL.createObjectURL(blob);
        link.download = `Kibarer-${template[0]}-Sample.pdf`;
        link.hidden = false;
        link.click();
        const id = recordDocumentDownload(form, template, values);
        status.textContent = "Your PDF is ready.";
        delete form.dataset.generating;
        if (form.isConnected) refreshBuilder(form);
        if (imageSlotsFor(template[0]).length) {
          try {
            await useImageStore("readwrite", (store) => store.put(images, id));
          } catch {
            status.textContent =
              "Your PDF is ready. Add the images again if you reopen this document.";
          }
        }
      });
  } catch {
    status.textContent =
      "The review PDF could not be prepared. Try again.";
    delete form.dataset.generating;
    if (form.isConnected) refreshBuilder(form);
  }
}

document.addEventListener("input", (event) => {
  const input = event.target;
  if (!input.matches("[data-builder-field], input[data-builder-currency]"))
    return;
  updateQuotedPrice(input);
  refreshBuilder(input.form);
});
document.addEventListener("change", (event) => {
  if (event.target.matches("select[data-builder-currency]")) {
    const { value, form } = event.target;
    const section = form.querySelector("[data-price-equivalent]");
    const amount = section.querySelector("input");
    section.hidden = !value;
    section.querySelector("[data-currency-label]").textContent =
      `Equivalent amount (${value})`;
    amount.value = "";
    amount.disabled = !value;
    amount.required = Boolean(value);
    delete form.dataset.rateInput;
    form.querySelector("[data-builder-rate]").hidden = !value;
    setReferenceQuote(form, null);
    refreshBuilder(form);
    return;
  }
  if (event.target.id !== "builder-template") return;
  go(event.target.value ? `builder/${event.target.value}` : "builder");
});
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-builder-preview]")) {
    const preview = main.querySelector(".builder-preview");
    preview.scrollIntoView({ block: "start" });
    preview.focus({ preventScroll: true });
    return;
  }
  const next = event.target.closest("[data-builder-next]");
  if (!next) return;
  const section = next.closest("details").nextElementSibling;
  section.open = true;
  section.querySelector("input, select").focus();
});
document.addEventListener("submit", (event) => {
  if (event.target.id !== "guided-builder") return;
  event.preventDefault();
  generateBuilderDownload(event.target);
});
