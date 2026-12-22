# SMART Patient App

A patient-facing SMART on FHIR app, hosted on GitHub Pages and built during the HL7 Break the Code 2026/27 cohort (FHIR Application Builder track).

The patient signs in to the [SMART Health IT R4 sandbox](https://launch.smarthealthit.org/) with a standalone launch. The app then reads that patient's record with FHIR REST requests and shows:

- **Patient identity**: name, gender, birth date and age
- **Recent results**: latest height, blood pressure, HDL and LDL
- **Trends**: line charts of every blood pressure reading (systolic and diastolic) and every LDL and HDL result, with hover or tap details and a table view
- **Allergies and intolerances**: with status, criticality and reactions
- **Health problems**: current conditions, with past ones in a collapsible list
- **Medications**: current prescriptions, with past ones in a collapsible list
- **Immunizations**: completed doses grouped by vaccine, with the latest date

Every section has a **View FHIR request and JSON** panel that shows the exact request URL and the JSON the server returned, page by page.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | App home and OAuth redirect target. Loads and displays the patient record. |
| `launch.html` | Patient standalone launch. Calls `FHIR.oauth2.authorize()`. |
| `health.html` | Health check: hosting, SMART configuration, CapabilityStatement and the current session. |
| `config.js` | Shared settings: sandbox server URL, client ID and requested scopes. |
| `fhir-utils.js` | Pure functions that turn FHIR JSON into display values (no DOM access). |
| `.nojekyll` | Serves the files as-is on GitHub Pages. |
| `README.md` | This file. |

The app uses [fhirclient.js 3.0.1](https://github.com/smart-on-fhir/client-js) from jsDelivr. There is no build step.

## FHIR requests

| Section | Request | Resources and elements used |
| --- | --- | --- |
| Patient identity | `GET Patient/{id}` | `name`, `gender`, `birthDate` |
| Recent results | `GET Observation?patient={id}&code=<LOINC codes below>&_count=100` | `code`, `status`, `valueQuantity`, `component`, `effectiveDateTime` |
| Allergies | `GET AllergyIntolerance?patient={id}` | `code`, `clinicalStatus`, `verificationStatus`, `criticality`, `reaction.manifestation` |
| Health problems | `GET Condition?patient={id}` | `code`, `clinicalStatus`, `verificationStatus`, `onset[x]`, `abatement[x]` |
| Medications | `GET MedicationRequest?patient={id}&_include=MedicationRequest:medication` | `status`, `medication[x]`, `authoredOn`, `dosageInstruction.text`, included `Medication.code` |
| Immunizations | `GET Immunization?patient={id}` | `status`, `vaccineCode`, `occurrence[x]` |

Every search follows `Bundle.link[relation=next]` until the last page.

LOINC codes: 8302-2 body height; blood pressure panel 85354-9 (current) or 55284-4 (older, used by some Synthea data), with components 8480-6 systolic and 8462-4 diastolic; 2085-9 HDL cholesterol; LDL cholesterol 13457-7 (calculated) or 18262-6 (direct, used by the SMART Health IT sandbox).

## SMART authorization

`launch.html` requests these scopes (defined in `config.js`):

```
launch/patient openid fhirUser
patient/Patient.read patient/Observation.read patient/AllergyIntolerance.read
patient/Condition.read patient/MedicationRequest.read patient/Medication.read
patient/Immunization.read
```

The app requests only the resource types it displays. `patient/Medication.read` is needed for the `_include` of Medication resources.

Before each section is requested, the app compares the resource type with the scopes the server actually granted (`tokenResponse.scope`). If a scope was not granted, the section says so and no request is sent.

The shared sandbox patient list changes often and includes other developers' test patients. The Welcome page therefore offers two sign-in links:

- **Sign in with a sample patient** opens `launch.html?patient=sample`, which limits the login to seven sandbox patients (listed in `config.js`) who have height, blood pressure, HDL and LDL results.
- **Sign in with any sandbox patient** opens `launch.html` with the full list.

To sign in as other specific patients, open `launch.html?patient=<id>` (or several IDs separated by commas).

If `launch.html` is opened with an `iss` parameter (for example from the [SMART App Launcher](https://launch.smarthealthit.org/)), that server is used instead of the default sandbox.

## Responsible data handling

- **Least privilege**: only the scopes for the displayed sections are requested.
- **Erroneous records are hidden**: Observations with status `entered-in-error` or `cancelled`, allergies and conditions marked `refuted` or `entered-in-error`, MedicationRequests marked `entered-in-error`, and immunizations that were not `completed` are not shown.
- **Codes, not free text**: results are matched on the LOINC `system` and `code`, never on `code.text`.
- **Value and date from the same reading**: a blood pressure value and its date always come from the same Observation.
- **Readable precision**: values are rounded for display only (height 1 decimal in cm; HDL, LDL and blood pressure as whole numbers in mg/dL and mmHg; 2 decimals in mmol/L). The full value from the server stays unchanged in the JSON view. Units written as UCUM codes are shown in everyday form on screen (for example `mm[Hg]` as mmHg).
- **Data provenance**: the page footer shows which server the data came from and when it was loaded.
- **Dates shown as recorded**: date-only values such as `2021-03-03` are shown as written, so the time zone cannot move them to the previous day.
- **Clear states**: each section separately reports "not permitted", "nothing recorded" and "request failed", and one failed section does not hide the others.
- **Charts never rely on color alone**: each line is named at its end and in a legend, and every chart has a table view with the same readings. Two measures never share a chart with two y-axes.
- **No unsafe HTML**: all FHIR text is inserted with `textContent`.
- **No data leaves the browser**: the app only talks to the FHIR server. The session lives in this tab's `sessionStorage`; **Sign out** clears it. The Health check never displays the access token.
- The data shown is sandbox test data for learning, not medical advice.

## Health check

`health.html` reports Pass, Warning, Fail or Info for:

1. **App and hosting**: the page, fhirclient, `config.js` and `fhir-utils.js` loaded.
2. **SMART configuration**: reads `/.well-known/smart-configuration` and checks the authorization and token endpoints, PKCE (S256), `launch-standalone`, `context-standalone-patient`, `client-public` and `permission-patient`.
3. **FHIR server capability**: reads `/metadata` and checks the FHIR version (R4), that every resource type the app uses is supported, and `_include=MedicationRequest:medication`.
4. **Your session** (after sign-in): patient ID, granted scopes, any missing read access, and how long the access token remains valid.

Without a session it checks the default sandbox server. Add `?iss=<FHIR base URL>` to check another server.

## Publish and verify

GitHub Pages lets browsers keep a copy of each file for about 10 minutes. The HTML pages load `config.js` and `fhir-utils.js` with a version tag (`?v=2026-12-21`). **When you change either script, change that tag in `index.html`, `launch.html` and `health.html`**, so browsers fetch the new script at once.

1. Put these files at the root of a GitHub repository and push them to `main`.
2. In **Settings → Pages → Build and deployment**, select **Deploy from a branch**, then **main** and **/(root)**. Save.
3. Open `health.html` and confirm that the checks pass.
4. On the app page, choose **Sign in with a sample patient**, pick a patient, and sign in. The app returns to `index.html` and shows the record.

| Page | URL |
| --- | --- |
| App | https://onewater95.github.io/Smart-App/ |
| Patient sign-in | https://onewater95.github.io/Smart-App/launch.html |
| Health check | https://onewater95.github.io/Smart-App/health.html |

## References

- [HL7 SMART App Launch](https://hl7.org/fhir/smart-app-launch/app-launch.html)
- [FHIR R4 search](https://hl7.org/fhir/R4/search.html)
- [SMART Health IT sandbox](https://launch.smarthealthit.org/)
