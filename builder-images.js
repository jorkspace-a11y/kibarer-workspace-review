const bookingImageSlots = {
  "001A": [
    { key: "map", label: "Property map", required: true },
    { key: "design", label: "3D design", required: false },
  ],
  "001B": [{ key: "map", label: "Property map", required: true }],
};
const imageAssets = new WeakMap();
const maxImageBytes = 10 * 1024 * 1024;

function imageSlotsFor(code) {
  return bookingImageSlots[code] ?? [];
}

function builderImages(form) {
  if (!imageAssets.has(form)) imageAssets.set(form, {});
  return imageAssets.get(form);
}

function imageField(slot, index, open) {
  return `<details class="builder-field builder-image" name="guided-fields" data-image-slot="${slot.key}" ${open ? "open" : ""}>
    <summary>
      <span class="field-mark" aria-hidden="true">${index + 1}</span>
      <span class="field-title">${slot.label} ${slot.required ? '<span class="field-required" aria-hidden="true">*</span>' : "<small>Optional</small>"}</span>
    </summary>
    <div class="builder-field-body">
      <label class="builder-input">
        <span class="sr-only">${slot.label} image upload${slot.required ? " (required)" : ""}</span>
        <input type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="guide-${slot.key}" data-builder-image="${slot.key}">
      </label>
      <div class="row-between">
        <small id="guide-${slot.key}">PNG, JPG, or WebP. Up to 10 MB.</small>
        <button type="button" class="btn" data-remove-image="${slot.key}" aria-label="Remove ${slot.label}" hidden>Remove</button>
      </div>
      <p class="image-filename" aria-live="polite" hidden></p>
      <p class="image-error" role="alert" hidden></p>
    </div>
  </details>`;
}

function imagePreview(code, images) {
  return imageSlotsFor(code)
    .filter((slot) => images[slot.key])
    .map(
      (slot) => `<figure class="preview-attachment">
      <figcaption>${slot.label}</figcaption>
      <img src="${esc(images[slot.key].url)}" alt="Uploaded ${slot.label.toLowerCase()}">
    </figure>`,
    )
    .join("");
}

async function prepareBuilderImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error("Choose a PNG, JPG, or WebP image.");
  }
  if (file.size > maxImageBytes)
    throw new Error("Choose an image under 10 MB.");
  const source = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = source;
    await image.decode();
    const scale = Math.min(
      1,
      2200 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error();
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const url =
      file.type === "image/png"
        ? canvas.toDataURL("image/png")
        : canvas.toDataURL("image/jpeg", 0.9);
    return { name: file.name, url };
  } catch {
    throw new Error("This image could not be read. Try another file.");
  } finally {
    URL.revokeObjectURL(source);
  }
}

function useImageStore(mode, action) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("kibarer-document-images", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("attachments");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("attachments", mode);
      const result = action(tx.objectStore("attachments"));
      tx.oncomplete = () => {
        db.close();
        resolve(result.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

async function restoreBuilderImages(form) {
  if (!form?.dataset.doc || !imageSlotsFor(form.dataset.code).length) return;
  try {
    const saved = await useImageStore("readonly", (store) =>
      store.get(form.dataset.doc),
    );
    if (!saved || !form.isConnected) return;
    const images = builderImages(form);
    for (const { key } of imageSlotsFor(form.dataset.code)) {
      const input = form.querySelector(`[data-builder-image="${key}"]`);
      if (saved[key] && !input.dataset.touched) images[key] = saved[key];
    }
    refreshBuilder(form);
  } catch {
    if (form.isConnected)
      form.querySelector("#builder-message").textContent =
        "Saved images could not be loaded. Choose the files again to include them.";
  }
}

document.addEventListener("change", async (event) => {
  const input = event.target;
  const slot = input.dataset.builderImage;
  const file = input.files?.[0];
  if (!slot || !file) return;
  const { form } = input;
  const message = input.closest("details").querySelector(".image-error");
  input.dataset.touched = "true";
  input.dataset.processing = "true";
  message.hidden = true;
  refreshBuilder(form);
  try {
    const asset = await prepareBuilderImage(file);
    if (input.files[0] === file) builderImages(form)[slot] = asset;
  } catch (error) {
    if (input.files[0] !== file) return;
    input.value = "";
    message.textContent = error.message;
    message.hidden = false;
  } finally {
    if (input.files[0] === file || !input.files.length)
      delete input.dataset.processing;
    if (form.isConnected) refreshBuilder(form);
  }
});

document.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove-image]");
  if (!remove) return;
  const slot = remove.dataset.removeImage;
  const input = remove.form.querySelector(`[data-builder-image="${slot}"]`);
  input.value = "";
  input.dataset.touched = "true";
  delete input.dataset.processing;
  delete builderImages(remove.form)[slot];
  input.closest("details").querySelector(".image-error").hidden = true;
  input.focus();
  refreshBuilder(remove.form);
});
