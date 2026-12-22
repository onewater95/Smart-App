// Pure helpers that turn FHIR JSON into display-ready values.
// No DOM access here, so the same logic can be tested outside the browser.
(function (root) {
  "use strict";

  var LOINC = "http://loinc.org";

  // LOINC codes the app accepts for each result row.
  var RESULT_CODES = {
    height: ["8302-2"],
    hdl: ["2085-9"],
    // 13457-7 = LDL calculated, 18262-6 = LDL measured directly.
    ldl: ["13457-7", "18262-6"]
  };
  var BP_PANEL_CODES = ["85354-9", "55284-4"];
  var BP_COMPONENT_CODES = ["8480-6", "8462-4"];

  // ---------- Generic FHIR helpers ----------

  // Reads CodeableConcept.text, then the first coding display, then the code.
  function codeableText(concept) {
    if (!concept) return "Not recorded";
    if (concept.text) return concept.text;
    var coding = (concept.coding || []).filter(function (c) { return c && (c.display || c.code); })[0];
    return coding ? (coding.display || coding.code) : "Not recorded";
  }

  // Reads the first coded value (e.g. clinicalStatus "active"), lower-cased.
  function conceptCode(concept) {
    var coding = concept && (concept.coding || []).filter(function (c) { return c && c.code; })[0];
    return coding ? String(coding.code).toLowerCase() : "";
  }

  // FHIR dates may be "2020", "2020-05" or "2020-05-01" with no time and no
  // timezone. new Date("2020-05-01") treats that as UTC midnight, which shows
  // the previous day in the Americas, so date-only values are shown as written.
  function formatFhirDate(value) {
    if (!value) return "";
    if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(value)) return value;
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    var y = date.getFullYear();
    var m = String(date.getMonth() + 1).padStart(2, "0");
    var d = String(date.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function timestamp(value) {
    var t = value ? Date.parse(value) : NaN;
    return isNaN(t) ? 0 : t;
  }

  // True when the granted scope string lets the app read this resource type.
  // Accepts SMART v1 (patient/X.read, patient/*.read) and v2 (patient/X.rs).
  // If the server did not report scopes, assume the request may proceed and
  // let the server answer.
  function hasScope(grantedScope, resourceType) {
    if (!grantedScope) return true;
    return grantedScope.split(/\s+/).some(function (scope) {
      var match = /^(patient|user|system)\/([A-Za-z]+|\*)\.([a-z*]+)(\?.*)?$/.exec(scope);
      if (!match) return false;
      if (match[2] !== resourceType && match[2] !== "*") return false;
      var access = match[3];
      return access === "read" || access === "*" || /^c?r/.test(access);
    });
  }

  // Follows Bundle.link[relation=next] until the last page.
  // requestFn(url) must return a Promise for a Bundle.
  // Returns every page (for the "view JSON" panel) and every entry.resource,
  // split into search matches and _include'd resources.
  function collectBundles(requestFn, firstUrl, maxPages) {
    var limit = maxPages || 20;
    var result = { pages: [], matches: [], included: [], truncated: false };
    function step(url) {
      return requestFn(url).then(function (bundle) {
        result.pages.push({ url: url, bundle: bundle });
        ((bundle && bundle.entry) || []).forEach(function (entry) {
          if (!entry || !entry.resource) return;
          var mode = entry.search && entry.search.mode;
          if (entry.resource.resourceType === "OperationOutcome" || mode === "outcome") return;
          if (mode === "include") result.included.push(entry.resource);
          else result.matches.push(entry.resource);
        });
        var next = ((bundle && bundle.link) || []).filter(function (link) {
          return link && link.relation === "next" && link.url;
        })[0];
        if (!next) return result;
        if (result.pages.length >= limit) { result.truncated = true; return result; }
        return step(next.url);
      });
    }
    return step(firstUrl);
  }

  // ---------- Patient ----------

  function formatPatientName(patient) {
    var names = patient && Array.isArray(patient.name) ? patient.name : [];
    var selected = names.filter(function (name) { return name && name.use === "official"; })[0]
      || names.filter(Boolean)[0];
    if (!selected) return "Not recorded";
    if (selected.text) return selected.text;
    var given = Array.isArray(selected.given) ? selected.given.filter(Boolean).join(" ") : "";
    return (given + " " + (selected.family || "")).trim() || "Not recorded";
  }

  function formatPatientAge(birthDate, today) {
    if (!birthDate) return "Not recorded";
    var parts = birthDate.split("-").map(Number);
    if (!parts[0] || parts[0] < 1) return "Not recorded";
    // A year-only or year-month birthDate cannot give an exact age.
    if (parts.length < 3) return "Not recorded";
    var month = parts[1], day = parts[2];
    var check = new Date(parts[0], month - 1, day);
    if (check.getFullYear() !== parts[0] || check.getMonth() !== month - 1 || check.getDate() !== day) {
      return "Not recorded";
    }
    var now = today || new Date();
    var age = now.getFullYear() - parts[0];
    if (now.getMonth() < month - 1 || (now.getMonth() === month - 1 && now.getDate() < day)) age--;
    return age < 0 ? "Not recorded" : age + " years";
  }

  // ---------- Observations ----------

  // Results marked entered-in-error or cancelled must not be shown as the
  // patient's latest value.
  function isUsableObservation(observation) {
    var status = observation && observation.status;
    return !!observation && status !== "entered-in-error" && status !== "cancelled";
  }

  // Matches only on a coded LOINC value. Observation.code.text is free text
  // for people, so it is never used to match a code.
  function hasLoincCode(observation, code) {
    var concept = observation && observation.code;
    return !!concept && (concept.coding || []).some(function (coding) {
      return coding && coding.code === code && (!coding.system || coding.system === LOINC);
    });
  }

  function observationTimestamp(observation) {
    return timestamp(observation && (observation.effectiveDateTime
      || (observation.effectivePeriod && observation.effectivePeriod.start)
      || observation.issued));
  }

  function observationDate(observation) {
    if (!observation) return "";
    return formatFhirDate(observation.effectiveDateTime
      || (observation.effectivePeriod && observation.effectivePeriod.start)
      || observation.issued);
  }

  // code may be one LOINC code or a list of codes that mean the same result
  // (for example LDL measured directly, 18262-6, or calculated, 13457-7).
  function observationsFor(observations, code) {
    var codes = Array.isArray(code) ? code : [code];
    return observations.filter(function (item) {
      return isUsableObservation(item) && codes.some(function (c) { return hasLoincCode(item, c); });
    }).sort(function (a, b) { return observationTimestamp(b) - observationTimestamp(a); });
  }

  function latestObservation(observations, code) {
    return observationsFor(observations, code)[0] || null;
  }

  // How many decimals people expect to see for a unit. The server's full
  // value is kept unchanged in the JSON view; only the display is rounded.
  // Heights in cm/in: 1 decimal. Cholesterol in mg/dL and blood pressure in
  // mmHg: whole numbers, as US lab reports show them. mmol/L: 2 decimals.
  var DISPLAY_DECIMALS = {
    "cm": 1, "[in_i]": 1, "in": 1, "m": 2,
    "mg/dl": 0, "mmol/l": 2,
    "mm[hg]": 0, "mmhg": 0
  };

  function roundForDisplay(value, unitKey) {
    var number = Number(value);
    if (!isFinite(number)) return String(value);
    var decimals = DISPLAY_DECIMALS.hasOwnProperty(unitKey) ? DISPLAY_DECIMALS[unitKey] : 2;
    // Number(...) drops trailing zeros, so 180.0 shows as 180.
    return String(Number(number.toFixed(decimals)));
  }

  function unitKey(quantity) {
    return String((quantity && (quantity.code || quantity.unit)) || "").toLowerCase();
  }

  // UCUM unit codes such as "mm[Hg]" are precise but awkward to read.
  // Show the everyday form on screen; the JSON view keeps the original.
  var DISPLAY_UNITS = { "mm[hg]": "mmHg", "[in_i]": "in", "[lb_av]": "lb", "kg/m2": "kg/m²" };

  function displayUnit(unit) {
    if (!unit) return "";
    return DISPLAY_UNITS[String(unit).toLowerCase()] || unit;
  }

  function quantityText(quantity) {
    if (!quantity || quantity.value == null) return "Not recorded";
    var unit = displayUnit(quantity.unit || quantity.code || "");
    return roundForDisplay(quantity.value, unitKey(quantity)) + (unit ? " " + unit : "");
  }

  function componentQuantity(observation, code) {
    var component = ((observation && observation.component) || []).filter(function (item) {
      return item && item.code && (item.code.coding || []).some(function (c) { return c && c.code === code; });
    })[0];
    return component && component.valueQuantity && component.valueQuantity.value != null
      ? component.valueQuantity : null;
  }

  // Builds every blood pressure reading, newest first. A reading comes from a
  // BP panel (85354-9) with both components, or from separate systolic and
  // diastolic Observations taken at the same time. Value and date always come
  // from the same reading.
  function bloodPressureReadings(observations) {
    // 85354-9 is the current BP panel code; 55284-4 is the older one that some
    // Synthea data sets use. Both carry systolic and diastolic components.
    var readings = observationsFor(observations, BP_PANEL_CODES).map(function (panel) {
      var sys = componentQuantity(panel, "8480-6");
      var dia = componentQuantity(panel, "8462-4");
      return sys && dia ? { systolic: sys, diastolic: dia, observation: panel } : null;
    }).filter(Boolean);

    var diastolics = observationsFor(observations, "8462-4");
    observationsFor(observations, "8480-6").forEach(function (sysObs) {
      var t = observationTimestamp(sysObs);
      var diaObs = diastolics.filter(function (d) { return observationTimestamp(d) === t; })[0];
      if (diaObs && sysObs.valueQuantity && diaObs.valueQuantity &&
          sysObs.valueQuantity.value != null && diaObs.valueQuantity.value != null) {
        readings.push({ systolic: sysObs.valueQuantity, diastolic: diaObs.valueQuantity, observation: sysObs });
      }
    });

    return readings.sort(function (a, b) {
      return observationTimestamp(b.observation) - observationTimestamp(a.observation);
    });
  }

  function bloodPressureText(reading) {
    if (!reading) return "Not recorded";
    var unit = displayUnit(reading.systolic.unit || reading.systolic.code || "mmHg");
    return roundForDisplay(reading.systolic.value, unitKey(reading.systolic)) + "/"
      + roundForDisplay(reading.diastolic.value, unitKey(reading.diastolic)) + " " + unit;
  }

  // ---------- Trends ----------

  // Every usable reading of one result, oldest first, as plain points for a
  // chart: { time, date, value, display, unit }. Readings without a date or a
  // numeric value cannot be placed on a time axis, so they are left out.
  function quantityPoints(observations, codes) {
    return observationsFor(observations, codes).map(function (o) {
      var q = o.valueQuantity;
      var time = observationTimestamp(o);
      if (!q || typeof q.value !== "number" || !time) return null;
      return {
        time: time, date: observationDate(o), value: q.value,
        display: quantityText(q), unit: displayUnit(q.unit || q.code || ""), unitKey: unitKey(q)
      };
    }).filter(Boolean).reverse();
  }

  // Blood pressure readings, oldest first, split into systolic and diastolic.
  function bloodPressurePoints(observations) {
    var systolic = [], diastolic = [];
    bloodPressureReadings(observations).slice().reverse().forEach(function (r) {
      var time = observationTimestamp(r.observation);
      if (!time) return;
      var date = observationDate(r.observation);
      [[systolic, r.systolic], [diastolic, r.diastolic]].forEach(function (pair) {
        pair[0].push({
          time: time, date: date, value: pair[1].value,
          display: quantityText(pair[1]), unit: displayUnit(pair[1].unit || pair[1].code || "mmHg"),
          unitKey: unitKey(pair[1])
        });
      });
    });
    return { systolic: systolic, diastolic: diastolic };
  }

  // ---------- Allergies ----------

  // Hides allergies that were refuted or entered in error. Shows active first.
  function summarizeAllergies(allergies) {
    return allergies.filter(function (a) {
      var v = conceptCode(a.verificationStatus);
      return v !== "refuted" && v !== "entered-in-error";
    }).map(function (a) {
      var reactions = [];
      (a.reaction || []).forEach(function (r) {
        (r.manifestation || []).forEach(function (m) { reactions.push(codeableText(m)); });
      });
      return {
        name: codeableText(a.code),
        clinicalStatus: conceptCode(a.clinicalStatus) || "unknown",
        verificationStatus: conceptCode(a.verificationStatus),
        criticality: a.criticality || "",
        category: (a.category || []).join(", "),
        reactions: reactions.filter(function (x, i, all) { return all.indexOf(x) === i; }),
        recorded: formatFhirDate(a.recordedDate || a.onsetDateTime)
      };
    }).sort(function (x, y) {
      return (x.clinicalStatus === "active" ? 0 : 1) - (y.clinicalStatus === "active" ? 0 : 1)
        || x.name.localeCompare(y.name);
    });
  }

  // ---------- Conditions ----------

  var CURRENT_CONDITION = ["active", "recurrence", "relapse"];

  function conditionOnset(c) {
    return c.onsetDateTime || (c.onsetPeriod && c.onsetPeriod.start) || c.recordedDate || "";
  }

  // Splits conditions into current and past, hiding refuted or erroneous ones.
  function summarizeConditions(conditions) {
    var items = conditions.filter(function (c) {
      var v = conceptCode(c.verificationStatus);
      return v !== "refuted" && v !== "entered-in-error";
    }).map(function (c) {
      return {
        name: codeableText(c.code),
        clinicalStatus: conceptCode(c.clinicalStatus) || "unknown",
        onset: formatFhirDate(conditionOnset(c)) || c.onsetString || "",
        abated: formatFhirDate(c.abatementDateTime || (c.abatementPeriod && c.abatementPeriod.start)),
        sortKey: timestamp(conditionOnset(c))
      };
    }).sort(function (a, b) { return b.sortKey - a.sortKey; });
    return {
      current: items.filter(function (c) { return CURRENT_CONDITION.indexOf(c.clinicalStatus) !== -1; }),
      past: items.filter(function (c) { return CURRENT_CONDITION.indexOf(c.clinicalStatus) === -1; })
    };
  }

  // ---------- Medications ----------

  // Finds the drug name from medicationCodeableConcept, a contained Medication
  // ("#id"), or a Medication brought in by _include ("Medication/id").
  function medicationName(request, includedMedications) {
    if (request.medicationCodeableConcept) return codeableText(request.medicationCodeableConcept);
    var ref = request.medicationReference && request.medicationReference.reference;
    if (ref) {
      var med = null;
      if (ref.charAt(0) === "#") {
        med = (request.contained || []).filter(function (r) { return "#" + r.id === ref; })[0];
      } else {
        var id = ref.split("/").pop();
        med = (includedMedications || []).filter(function (m) {
          return m.resourceType === "Medication" && m.id === id;
        })[0];
      }
      if (med && med.code) return codeableText(med.code);
    }
    if (request.medicationReference && request.medicationReference.display) {
      return request.medicationReference.display;
    }
    return "Medication name not available";
  }

  function summarizeMedications(requests, includedMedications) {
    var items = requests.filter(function (r) {
      return r.resourceType === "MedicationRequest" && r.status !== "entered-in-error";
    }).map(function (r) {
      var dosage = (r.dosageInstruction || [])[0];
      return {
        name: medicationName(r, includedMedications),
        status: r.status || "unknown",
        intent: r.intent || "",
        authored: formatFhirDate(r.authoredOn),
        dosage: (dosage && dosage.text) || "",
        sortKey: timestamp(r.authoredOn)
      };
    }).sort(function (a, b) { return b.sortKey - a.sortKey; });
    return {
      current: items.filter(function (m) { return m.status === "active" || m.status === "on-hold"; }),
      past: items.filter(function (m) { return m.status !== "active" && m.status !== "on-hold"; })
    };
  }

  // ---------- Immunizations ----------

  // Groups completed doses by vaccine and shows the latest dose date.
  function summarizeImmunizations(immunizations) {
    var groups = {};
    immunizations.filter(function (i) { return i.status === "completed"; }).forEach(function (i) {
      var name = codeableText(i.vaccineCode);
      var when = i.occurrenceDateTime || i.occurrenceString || "";
      var group = groups[name] || (groups[name] = { name: name, doses: 0, lastRaw: "", last: "" });
      group.doses++;
      if (timestamp(when) >= timestamp(group.lastRaw)) {
        group.lastRaw = when;
        group.last = formatFhirDate(i.occurrenceDateTime) || i.occurrenceString || "";
      }
    });
    return Object.keys(groups).map(function (k) { return groups[k]; })
      .sort(function (a, b) { return timestamp(b.lastRaw) - timestamp(a.lastRaw); });
  }

  var api = {
    RESULT_CODES: RESULT_CODES,
    BP_PANEL_CODES: BP_PANEL_CODES,
    BP_COMPONENT_CODES: BP_COMPONENT_CODES,
    codeableText: codeableText,
    conceptCode: conceptCode,
    formatFhirDate: formatFhirDate,
    hasScope: hasScope,
    collectBundles: collectBundles,
    formatPatientName: formatPatientName,
    formatPatientAge: formatPatientAge,
    isUsableObservation: isUsableObservation,
    hasLoincCode: hasLoincCode,
    observationDate: observationDate,
    observationsFor: observationsFor,
    latestObservation: latestObservation,
    quantityText: quantityText,
    displayUnit: displayUnit,
    quantityPoints: quantityPoints,
    bloodPressurePoints: bloodPressurePoints,
    roundForDisplay: roundForDisplay,
    bloodPressureReadings: bloodPressureReadings,
    bloodPressureText: bloodPressureText,
    summarizeAllergies: summarizeAllergies,
    summarizeConditions: summarizeConditions,
    medicationName: medicationName,
    summarizeMedications: summarizeMedications,
    summarizeImmunizations: summarizeImmunizations
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.FhirUtils = api;
})(typeof window !== "undefined" ? window : globalThis);
