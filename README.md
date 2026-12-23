# SMART Patient App

A patient-facing SMART on FHIR app that lets a patient sign in and read their own health record in plain language: identity, recent results with trend charts, allergies, health problems, medications and immunizations. It runs as static files on GitHub Pages and connects to the SMART Health IT R4 sandbox, which holds synthetic patients only.

Built during the HL7 Break the Code 2026/27 cohort (FHIR Application Builder track).

| | Link |
| --- | --- |
| App (first URL to open) | https://onewater95.github.io/Smart-App/ |
| Health check | https://onewater95.github.io/Smart-App/health.html |
| Repository | https://github.com/onewater95/Smart-App |

## Launch instructions

No account, configuration value or secret needs to be entered. The app uses the public SMART Health IT sandbox with a **standalone patient launch**, and the client ID, server URL and scopes are already set in `config.js`.

| Setting | Value |
| --- | --- |
| Sandbox | SMART Health IT R4 sandbox, https://launch.smarthealthit.org/ |
| Launch mode | Standalone launch, patient (the app starts the launch itself; no EHR or launcher needed) |
| FHIR server (iss) | `https://launch.smarthealthit.org/v/r4/sim/<launch options>/fhir` (built in `config.js`) |
| Client ID | `my_web_app` (public client, no secret) |
| Redirect URI | `https://onewater95.github.io/Smart-App/index.html` |

Steps:

1. Open https://onewater95.github.io/Smart-App/. The **Welcome** box shows two sign-in links and a Health check link.
2. Optional: open **Health check**. Every row under *App and hosting*, *SMART configuration* and *FHIR server capability* should say **Pass** (*Server software* says Info).
3. Back on the Welcome page, choose **Sign in with a sample patient**. The browser goes to the sandbox **Patient Login** page.
4. In the **Patient** dropdown, choose a patient, for example **Mr. Renato Dare**, and continue. The dropdown lists seven synthetic patients who have every result the app shows.
5. On **Authorize App Launch**, review the requested permissions and choose **Approve**.
6. The browser returns to the app. A successful launch shows **Patient identity** (Renato Dare, male, 1976-06-14), **Recent results** with height, blood pressure, HDL and LDL, **Trends** with two charts, and the sections **Allergies and intolerances**, **Health problems**, **Medications** and **Immunizations**.
7. Optional: open **Health check** again. *Your session* now shows the patient ID, the granted scopes and how long the access token remains valid.
8. Choose **Sign out** to clear the session.

Notes:

- **Sign in with any sandbox patient** shows the sandbox's full shared list, which changes often and includes other developers' test patients. Some of them have few or no results.
- If a page looks out of date right after a deployment, press **Ctrl + Shift + R** (Cmd + Shift + R on a Mac).
- The app also works from the [SMART App Launcher](https://launch.smarthealthit.org/) in patient standalone mode: an `iss` parameter on `launch.html` replaces the default server.

## Requirement 1: Working app and clear purpose

**Intended user:** a patient who wants to see their own health record.

**Problem:** health data comes back from a FHIR server as JSON with codes, nested resources and many pages. A patient needs it as readable sections, with dates, units and plain labels, and needs to know what is missing.

**What the user can do:**

- See their identity and the latest height, blood pressure, HDL and LDL, each with its date
- Follow blood pressure and cholesterol over time in **Trends** (hover or tap for each reading, or open the table view)
- See current and past health problems and medications, allergies, and immunizations grouped by vaccine
- Open **View FHIR request and JSON** under any section to see the exact request and the server's response
- Check the app's setup and their current session on the **Health check** page

**Changes from the starter app.** The starter app signed in with `FHIR.oauth2.authorize()` and `FHIR.oauth2.ready()`, showed the Patient's identity, and (after the course prompt in `prompts/`) the latest height, blood pressure, HDL and LDL. Added or improved:

| Change | Where |
| --- | --- |
| Allergies, Health problems, Medications and Immunizations sections, using scopes the starter app requested but never used | `index.html`, `fhir-utils.js` |
| Trend charts for blood pressure and cholesterol, with a table view of every reading | `index.html` |
| View FHIR request and JSON panel for every section | `index.html` |
| Health check that reads the SMART configuration, the CapabilityStatement and the current session (replacing a static "OK" page) | `health.html` |
| Support for the older LOINC codes the sandbox uses (LDL 18262-6, blood pressure panel 55284-4); before this, LDL and blood pressure showed "Not recorded" for every patient | `fhir-utils.js` |
| Accuracy fixes: hide erroneous records, match codes not free text, keep value and date from one reading, show date-only values without time-zone shifts, round for display only | `fhir-utils.js` |
| Per-section scope check and separate "not permitted", "nothing recorded" and "failed" states | `index.html` |
| Sign in with a sample patient | `launch.html`, `config.js` |

## Requirement 2: FHIR data retrieval and use

**Sandbox:** SMART Health IT R4 sandbox (`launch.smarthealthit.org`, FHIR R4 4.0.1), synthetic Synthea data.

**Requests.** Every request uses the patient ID from the SMART launch context (`client.patient.id`), so the app reads only the signed-in patient. `index.html` sends them through `client.request()` (fhirclient adds the access token) in `openRecord()` and `loadSection()`.

| Section | Request | Elements the app reads |
| --- | --- | --- |
| Patient identity | `GET Patient/{id}` | `name` (official first), `gender`, `birthDate` |
| Recent results, Trends | `GET Observation?patient={id}&code=<LOINC codes>&_count=100` | `code`, `status`, `valueQuantity`, `component`, `effectiveDateTime` |
| Allergies | `GET AllergyIntolerance?patient={id}&_count=100` | `code`, `clinicalStatus`, `verificationStatus`, `criticality`, `reaction.manifestation` |
| Health problems | `GET Condition?patient={id}&_count=100` | `code`, `clinicalStatus`, `verificationStatus`, `onset[x]`, `abatement[x]` |
| Medications | `GET MedicationRequest?patient={id}&_include=MedicationRequest:medication&_count=100` | `status`, `medication[x]`, `authoredOn`, `dosageInstruction.text`, included `Medication.code` |
| Immunizations | `GET Immunization?patient={id}&_count=100` | `status`, `vaccineCode`, `occurrence[x]` |

LOINC codes: 8302-2 body height; blood pressure panel 85354-9 or 55284-4, with components 8480-6 (systolic) and 8462-4 (diastolic); 2085-9 HDL; LDL 13457-7 (calculated) or 18262-6 (direct).

**How the resources relate.** Every resource points to the patient through `subject` or `patient`. A blood pressure Observation holds systolic and diastolic as two `component` entries. A MedicationRequest may name its drug through `medicationReference`, which points to a Medication resource; `_include` returns that Medication in the same Bundle, and `medicationName()` resolves the reference.

**How the app uses the responses.** Each search returns a `searchset` Bundle. `collectBundles()` in `fhir-utils.js` reads every `entry.resource`, separates search matches from `_include`d resources, and follows `link[relation=next]` until the last page (up to 20 pages). The `summarize…()` functions in `fhir-utils.js` then filter, sort and group the resources: the newest reading per result, readings oldest-first for the charts, current versus past problems and medications, and doses grouped by vaccine.

## Requirement 3: SMART workflow and settings

**Library:** [fhirclient.js 3.0.1](https://github.com/smart-on-fhir/client-js), loaded from jsDelivr. No build step.

| Component | In this app |
| --- | --- |
| Launch type | Standalone patient launch. The patient opens the app and `launch.html` starts the launch; no EHR is involved. The server comes from `config.js` (or from an `iss` parameter if a launcher opens `launch.html`), and the patient context comes from the `launch/patient` scope: the patient picks a record at the sandbox login and the token response returns its ID. |
| FHIR server base URL (iss) | `config.js` builds `sandboxIss`: `https://launch.smarthealthit.org/v/r4/sim/<encoded launch options>/fhir`. The encoded options tell the sandbox to run a patient-standalone launch (the `3`) and, for the sample link, which patients to offer. fhirclient discovers the authorization and token endpoints by reading `<iss>/.well-known/smart-configuration`; `health.html` shows the same document. |
| Client ID | `my_web_app` (`config.js`). It names the app to the authorization server and is public. It is not a client secret (a browser app cannot keep one, so this is a public client protected by PKCE), and it is not an access token (the token is issued only after the patient approves, and it is what proves permission on each FHIR request). |
| Scopes | `launch/patient` asks for a patient context. `openid` and `fhirUser` identify the signed-in user. `patient/Patient.read`, `patient/Observation.read`, `patient/AllergyIntolerance.read`, `patient/Condition.read`, `patient/MedicationRequest.read`, `patient/Medication.read` and `patient/Immunization.read` each allow reading one resource type for this patient only; `Medication.read` is needed for the `_include`. The server or the patient may grant fewer scopes than requested, so `loadSection()` checks `tokenResponse.scope` with `hasScope()` before each section and shows "not given permission" instead of sending the request. |
| Redirect URI | `index.html` (`redirectUri` in `launch.html`), which resolves to `https://onewater95.github.io/Smart-App/index.html`. After approval the authorization server sends the browser there with `code` and `state`. In a production server the redirect URI must match the one registered for the client ID, so an authorization code can only be delivered to the real app. The SMART Health IT sandbox does not require registration. |
| Starting authorization | `launch.html` calls `FHIR.oauth2.authorize({ clientId, scope, redirectUri, iss })`. fhirclient reads the SMART configuration, creates a random `state` and a PKCE code verifier and challenge, stores them in `sessionStorage`, and redirects the browser to the authorization endpoint. |
| Completing authorization | `index.html` calls `FHIR.oauth2.ready()` when the URL has `code` and `state`. fhirclient checks that `state` matches, posts the authorization code and the PKCE verifier to the token endpoint, and receives the access token, the granted scopes and the patient ID. `ready()` returns a client; `client.patient.id` gives the patient context and `client.request()` sends each FHIR request with `Authorization: Bearer <access token>`. |

**End to end:** Welcome page → `launch.html` → `authorize()` → sandbox login and approval → redirect to `index.html?code=…&state=…` → `ready()` exchanges the code for an access token → `client.request()` reads `Patient/{id}` and the patient-filtered searches → the page renders the record.

## Requirement 4: Accurate and understandable information

**Presentation.** Patient-facing labels (Height, Blood pressure, HDL, LDL), the value and unit together, and the date of each result. Values are rounded for display only (height 1 decimal in cm; HDL, LDL and blood pressure whole numbers in mg/dL and mmHg; 2 decimals in mmol/L), and UCUM unit codes are shown in everyday form (`mm[Hg]` as mmHg). The JSON view keeps the server's exact values. Charts name each line at its end and in a legend, and each chart has a table view, so nothing depends on color or hover alone.

**Accuracy.**

- Records marked `entered-in-error`, `cancelled` or `refuted` are not shown, and immunizations are shown only when `completed`.
- Results are matched on LOINC system and code, never on free text.
- A blood pressure value and its date always come from the same reading.
- Date-only values (for example `2021-03-03`) are shown as written, so the time zone cannot move them to the previous day.

**Missing or unavailable information.**

- A result with no matching Observation shows **Not recorded**.
- An empty section says that nothing is recorded, for example "No allergies or intolerances are recorded." This means the sandbox returned no AllergyIntolerance resources for this patient. **It does not mean the patient has no known allergies**, and the app never shows "no known allergies".
- A section whose scope was not granted says so, and a failed request shows an error for that section only. The other sections still load.
- A single reading shows "no trend to show yet" instead of a chart.

**Limitations communicated in the app.** The footer states that this is sandbox test data for learning and not medical advice, and shows which server the data came from and when it was loaded.

## Requirement 5: Responsible development

**Synthetic data.** The app connects only to the SMART Health IT sandbox, whose patients are synthetic (generated by Synthea; the sample patients' resources carry the `synthea-5-2019` tag). All screenshots and the demonstration recording use these synthetic patients.

**Secret protection.**

- The app is a public client: there is no client secret, password or API key in the repository or in the app.
- The client ID `my_web_app` is a public identifier, not a secret.
- The access token is kept by fhirclient in the browser tab's `sessionStorage` only. It is never written to the page, the console, the repository or the JSON views, and the Health check reports only how long it remains valid. **Sign out** clears `sessionStorage`.
- The authorization code is single-use and short-lived, and fhirclient removes it from the address bar after sign-in.
- FHIR text is inserted with `textContent`, not as HTML.

**Limitations.**

- Read-only: the app does not create or change any FHIR data.
- Recent results and Trends cover height, blood pressure, HDL and LDL only.
- Tested only on the SMART Health IT R4 sandbox. Other servers may use other codes, profiles or search support.
- "Nothing recorded" reflects what the server returned, not the patient's full history.
- The app does not interpret results (no reference ranges or alerts) and is not medical advice.
- A search reads at most 20 pages; the section says so if results were cut.
- The session ends when the access token expires or the tab is closed; the patient then signs in again.
- The seven sample patients are fixed in `config.js`; if the shared sandbox data changes, that list may need updating.

## Requirement 6: Kill the Clipboard

Requirement 6: Not applicable. The app does not include an IPS summary, SMART Health Link or QR-code sharing feature.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | App home and OAuth redirect target. Calls `FHIR.oauth2.ready()`, loads and displays the record. |
| `launch.html` | Standalone patient launch. Calls `FHIR.oauth2.authorize()`. |
| `health.html` | Health check: hosting, SMART configuration, CapabilityStatement and the current session. |
| `config.js` | Shared settings: sandbox server URL, client ID, scopes and the sample patient list. |
| `fhir-utils.js` | Pure functions that turn FHIR JSON into display values (no DOM access). |
| `launch/launch.html` | From the starter: an alternative patient picker using the SMART patient browser. Not linked from the app. |
| `prompts/` | From the starter: the course prompt for the observations step. |
| `.nojekyll` | Serves the files as-is on GitHub Pages. |

## Deploying your own copy

1. Put these files at the root of a GitHub repository and push them to `main`.
2. In **Settings → Pages → Build and deployment**, select **Deploy from a branch**, then **main** and **/(root)**. Save.
3. Follow the launch instructions above with your own GitHub Pages URL.

GitHub Pages lets browsers keep a copy of each file for about 10 minutes. The HTML pages load `config.js` and `fhir-utils.js` with a version tag (`?v=2026-12-21`). When you change either script, change that tag in `index.html`, `launch.html` and `health.html`.

## References

- [HL7 SMART App Launch](https://hl7.org/fhir/smart-app-launch/app-launch.html)
- [FHIR R4 search](https://hl7.org/fhir/R4/search.html)
- [SMART Health IT sandbox](https://launch.smarthealthit.org/)
- [fhirclient.js](https://github.com/smart-on-fhir/client-js)
