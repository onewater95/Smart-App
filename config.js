// Shared SMART settings for launch.html and health.html.
// Keeping them in one place means the Health check tests exactly the
// server and scopes that the sign-in page asks for.
(function (root) {
  // Patient standalone launch against the SMART Health IT R4 sandbox.
  // The sandbox reads the "/sim/..." segment and shows a patient login
  // because the launch type is patient-standalone (the 3 below).
  // The second value is the patient list: empty means "show every patient";
  // one or more comma-separated patient IDs limit the login to those.
  function sandboxIssFor(patientIds) {
    var launchOptions = [
      3, patientIds || "", "", "AUTO",
      0, 0, 0,
      "", "", "", "", "", "", "",
      0, 1, ""
    ];
    var encoded = btoa(JSON.stringify(launchOptions))
      .replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_");
    return "https://launch.smarthealthit.org/v/r4/sim/" + encoded + "/fhir";
  }

  root.APP_CONFIG = {
    sandboxIss: sandboxIssFor(""),
    sandboxIssFor: sandboxIssFor,
    // Public client. The sandbox does not require a registered secret.
    clientId: "my_web_app",
    // Least privilege: every resource scope below is read by index.html.
    scope: [
      "launch/patient", "openid", "fhirUser",
      "patient/Patient.read",
      "patient/Observation.read",
      "patient/AllergyIntolerance.read",
      "patient/Condition.read",
      "patient/MedicationRequest.read",
      "patient/Medication.read",
      "patient/Immunization.read"
    ].join(" "),
    // Sandbox test patients (Synthea 2019 data) that have height, blood
    // pressure, HDL and LDL, so every section of the app has data to show.
    // launch.html?patient=sample limits the sandbox login to these.
    samplePatients: [
      "ffd502c9-23e1-4f8f-bc8a-87373acad280", // Renato Dare
      "1ac8947d-038f-4cc7-81fa-a32e694187e8", // Vanda Franecki
      "7099b4c5-6f47-4293-9690-f2afb23b9dd6", // Willis Crona
      "ab049f15-0df7-4702-b768-dcc3d6b3c536", // Robby Jacobi
      "15661112-796c-460c-bf7a-6b297e33f113", // Owen Howe
      "bb9a9324-aefe-4ff7-9535-ec6795de8aaa", // Tiera Boyle
      "77155e2b-5d21-4b47-86f0-4004183d68b2"  // Gayla Ferry
    ],
    // The resource types the app reads, used by the Health check.
    resources: [
      "Patient", "Observation", "AllergyIntolerance",
      "Condition", "MedicationRequest", "Medication", "Immunization"
    ]
  };
})(typeof window !== "undefined" ? window : globalThis);
