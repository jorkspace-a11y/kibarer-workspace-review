const ecbRatesEndpoint =
  "https://data-api.ecb.europa.eu/service/data/EXR/D.USD+IDR.EUR.SP00.A?lastNObservations=1&format=csvdata&detail=dataonly";
const rateNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 8 });
const rateDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function readReferenceQuote(raw) {
  if (!raw) return null;
  try {
    const quote = JSON.parse(raw);
    return bookingCurrencies.includes(quote.currency) &&
      /^\d{4}-\d{2}-\d{2}$/.test(quote.date) &&
      Number.isFinite(Date.parse(quote.date)) &&
      [quote.idrPerEuro, quote.foreignPerEuro].every(
        (value) =>
          typeof value === "string" &&
          /^\d{1,12}(\.\d{1,12})?$/.test(value) &&
          Number(value) > 0,
      )
      ? quote
      : null;
  } catch {
    return null;
  }
}

function referenceRateText(quote) {
  const rate = Number(quote.idrPerEuro) / Number(quote.foreignPerEuro);
  return `1 ${quote.currency} = IDR ${rateNumber.format(rate)} (ECB, ${rateDate.format(new Date(quote.date))})`;
}

function referenceRateControls(currency, values) {
  const quote = readReferenceQuote(values.referenceQuote);
  const hasQuote = quote?.currency === currency;
  return `<div class="builder-rate" data-builder-rate ${currency ? "" : "hidden"}>
    <button type="button" class="btn" data-use-reference-rate>Use latest ECB rate</button>
    <small data-reference-status role="status">${hasQuote ? esc(referenceRateText(quote)) : ""}</small>
    <input type="hidden" name="referenceQuote" value="${hasQuote ? esc(values.referenceQuote) : ""}" data-builder-currency>
  </div>`;
}

async function fetchReferenceQuote(currency) {
  const response = await fetch(ecbRatesEndpoint, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("ECB rates unavailable");
  const [header, ...rows] = (await response.text()).trim().split(/\r?\n/);
  const columns = header.split(",");
  const currencyIndex = columns.indexOf("CURRENCY");
  const dateIndex = columns.indexOf("TIME_PERIOD");
  const valueIndex = columns.indexOf("OBS_VALUE");
  const observations = new Map(
    rows.map((row) => {
      const cells = row.split(",");
      return [
        cells[currencyIndex],
        { date: cells[dateIndex], rate: cells[valueIndex] },
      ];
    }),
  );
  const idr = observations.get("IDR");
  const foreign =
    currency === "EUR"
      ? { date: idr?.date, rate: "1" }
      : observations.get(currency);
  const quote = readReferenceQuote(
    JSON.stringify({
      currency,
      date: idr?.date,
      idrPerEuro: idr?.rate,
      foreignPerEuro: foreign?.rate,
    }),
  );
  if (!quote || idr.date !== foreign.date)
    throw new Error("ECB rates unavailable");
  return quote;
}

function rateFraction(rate) {
  const [whole, fraction = ""] = rate.split(".");
  return [BigInt(whole + fraction), 10n ** BigInt(fraction.length)];
}

function convertReferenceAmount(input, quote) {
  if (!input.value || !input.validity.valid) return "";
  const fromIdr = input.name === "amount";
  const amount = input.valueAsNumber;
  if (!Number.isSafeInteger(Math.round(amount * (fromIdr ? 1 : 100))))
    return "";
  const minorUnits = BigInt(amount.toFixed(fromIdr ? 0 : 2).replace(".", ""));
  const [idr, idrScale] = rateFraction(quote.idrPerEuro);
  const [foreign, foreignScale] = rateFraction(quote.foreignPerEuro);
  const rateNumerator = idr * foreignScale;
  const rateDenominator = foreign * idrScale;
  const [numerator, denominator] = fromIdr
    ? [minorUnits * rateDenominator * 100n, rateNumerator]
    : [minorUnits * rateNumerator, rateDenominator * 100n];
  // Round the positive rational result to the nearest minor unit.
  const rounded = (2n * numerator + denominator) / (2n * denominator);
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) return "";
  return fromIdr
    ? `${rounded / 100n}.${String(rounded % 100n).padStart(2, "0")}`
    : String(rounded);
}

function setReferenceQuote(form, quote, message = "") {
  form.elements.referenceQuote.value = quote ? JSON.stringify(quote) : "";
  form.querySelector("[data-reference-status]").textContent = quote
    ? referenceRateText(quote)
    : message;
}

function updateQuotedPrice(input) {
  if (!input.closest(".builder-price")) return;
  const { form } = input;
  const quote = readReferenceQuote(form.elements.referenceQuote.value);
  if (!quote) return;
  if (input.matches("[data-builder-field]")) {
    const equivalent = form.elements[priceDetails(form.dataset.code).secondary];
    equivalent.value = convertReferenceAmount(input, quote);
  } else {
    setReferenceQuote(form, null);
  }
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-use-reference-rate]");
  if (!button) return;
  const { form } = button;
  const price = priceDetails(form.dataset.code);
  const primary = form.elements[price.primary];
  const equivalent = form.elements[price.secondary];
  const currency = () =>
    price.currency || form.elements.equivalentCurrency.value;
  const requestedCurrency = currency();
  const originalEquivalent = equivalent.value;
  const status = form.querySelector("[data-reference-status]");
  if (!primary.value || !primary.validity.valid) {
    status.textContent = "Enter a valid amount first.";
    primary.focus();
    return;
  }
  button.disabled = true;
  status.textContent = "Checking the latest ECB rate…";
  try {
    const quote = await fetchReferenceQuote(requestedCurrency);
    if (
      !form.isConnected ||
      currency() !== requestedCurrency ||
      equivalent.value !== originalEquivalent
    )
      return;
    const converted = convertReferenceAmount(primary, quote);
    if (!converted) {
      status.textContent = "Enter an amount within the calculation range.";
      return;
    }
    equivalent.value = converted;
    setReferenceQuote(form, quote);
    refreshBuilder(form);
  } catch {
    if (
      form.isConnected &&
      currency() === requestedCurrency &&
      equivalent.value === originalEquivalent
    ) {
      status.textContent =
        "Latest rate unavailable. Try again or enter the amount manually.";
    }
  } finally {
    if (form.isConnected) {
      button.disabled = false;
      if (status.textContent === "Checking the latest ECB rate…") {
        const previous = readReferenceQuote(form.elements.referenceQuote.value);
        status.textContent = previous ? referenceRateText(previous) : "";
      }
    }
  }
});
