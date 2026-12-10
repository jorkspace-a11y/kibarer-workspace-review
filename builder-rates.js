const ecbRatesEndpoint =
  "https://data-api.ecb.europa.eu/service/data/EXR/D.USD+IDR.EUR.SP00.A?lastNObservations=1&format=csvdata&detail=dataonly";
const ecbFallbackEndpoint =
  "https://api.frankfurter.dev/v2/providers/ecb/rates?base=EUR&quotes=IDR,USD";
const referenceRateHint = "Enter either amount to calculate the other.";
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
    <button type="button" class="btn" data-unlink-reference-rate ${hasQuote ? "" : "hidden"}>Enter manually</button>
    <small data-reference-status role="status">${hasQuote ? esc(referenceRateText(quote)) : referenceRateHint}</small>
    <input type="hidden" name="referenceQuote" value="${hasQuote ? esc(values.referenceQuote) : ""}" data-builder-currency>
  </div>`;
}

async function fetchEcbObservations() {
  const response = await fetch(ecbRatesEndpoint, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("ECB rates unavailable");
  const [header, ...rows] = (await response.text()).trim().split(/\r?\n/);
  const columns = header.split(",");
  const currencyIndex = columns.indexOf("CURRENCY");
  const dateIndex = columns.indexOf("TIME_PERIOD");
  const valueIndex = columns.indexOf("OBS_VALUE");
  return new Map(
    rows.map((row) => {
      const cells = row.split(",");
      return [
        cells[currencyIndex],
        { date: cells[dateIndex], rate: cells[valueIndex] },
      ];
    }),
  );
}

function quoteFromEcbObservations(currency, observations) {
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
  if (!quote || idr?.date !== foreign?.date)
    throw new Error("ECB rates unavailable");
  return quote;
}

async function fetchReferenceQuote(currency) {
  try {
    return quoteFromEcbObservations(currency, await fetchEcbObservations());
  } catch {
    const response = await fetch(ecbFallbackEndpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("ECB rates unavailable");
    const rows = await response.json();
    const observations = new Map(rows
      .filter((row) => row.base === "EUR")
      .map((row) => [row.quote, { date: row.date, rate: String(row.rate) }]));
    return quoteFromEcbObservations(currency, observations);
  }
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

function setReferenceQuote(form, quote) {
  form.elements.referenceQuote.value = quote ? JSON.stringify(quote) : "";
  form.querySelector("[data-unlink-reference-rate]").hidden = !quote;
  form.querySelector("[data-reference-status]").textContent = quote
    ? referenceRateText(quote)
    : referenceRateHint;
}

function otherPriceInput(input) {
  return input.form.elements[
    input.name === "amount" ? "foreignAmount" : "amount"
  ];
}

function referenceRateInput(form, price) {
  const primary = form.elements[price.primary];
  const secondary = form.elements[price.secondary];
  const previous = readReferenceQuote(form.elements.referenceQuote.value);
  const lastEdited = form.dataset.rateInput || previous?.input;
  const hasEntry = (input) => input.value || input.validity.badInput;
  return (
    [primary, secondary].find(
      (input) => input.name === lastEdited && hasEntry(input),
    ) ?? (hasEntry(primary) || !hasEntry(secondary) ? primary : secondary)
  );
}

function updateQuotedPrice(input) {
  if (!input.matches('.builder-price input[type="number"]')) return;
  const { form } = input;
  form.dataset.rateInput = input.name;
  const quote = readReferenceQuote(form.elements.referenceQuote.value);
  if (!quote) return;
  otherPriceInput(input).value = convertReferenceAmount(input, quote);
  setReferenceQuote(form, { ...quote, input: input.name });
}

document.addEventListener("click", async (event) => {
  const unlink = event.target.closest("[data-unlink-reference-rate]");
  if (unlink) {
    setReferenceQuote(unlink.form, null);
    unlink.form.querySelector("[data-use-reference-rate]").focus();
    refreshBuilder(unlink.form);
    return;
  }
  const button = event.target.closest("[data-use-reference-rate]");
  if (!button) return;
  const { form } = button;
  const price = priceDetails(form.dataset.source);
  const input = referenceRateInput(form, price);
  const equivalent = otherPriceInput(input);
  const currency = () =>
    price.currency || form.elements.equivalentCurrency.value;
  const requestedCurrency = currency();
  const originalInput = input.value;
  const originalEquivalent = equivalent.value;
  const originalQuote = form.elements.referenceQuote.value;
  const sameEntry = () =>
    form.isConnected &&
    currency() === requestedCurrency &&
    input.value === originalInput &&
    equivalent.value === originalEquivalent &&
    form.elements.referenceQuote.value === originalQuote;
  const status = form.querySelector("[data-reference-status]");
  if (!input.value || !input.validity.valid) {
    status.textContent = "Enter a valid amount first.";
    input.focus();
    return;
  }
  button.disabled = true;
  status.textContent = "Checking the latest ECB rate…";
  try {
    const quote = await fetchReferenceQuote(requestedCurrency);
    if (!sameEntry()) return;
    const converted = convertReferenceAmount(input, quote);
    if (!converted) {
      status.textContent = "Enter an amount within the calculation range.";
      return;
    }
    equivalent.value = converted;
    form.dataset.rateInput = input.name;
    setReferenceQuote(form, { ...quote, input: input.name });
    refreshBuilder(form);
  } catch {
    if (sameEntry()) {
      status.textContent =
        "Latest rate unavailable. Try again or enter the amount manually.";
    }
  } finally {
    if (form.isConnected) {
      button.disabled = false;
      if (status.textContent === "Checking the latest ECB rate…") {
        const previous = readReferenceQuote(form.elements.referenceQuote.value);
        status.textContent = previous
          ? referenceRateText(previous)
          : referenceRateHint;
      }
    }
  }
});
