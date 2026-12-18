// Shared SMART settings for launch.html and health.html.
// Keeping them in one place means the Health check tests exactly the
// server and scopes that the sign-in page asks for.
(function (root) {
  // Patient standalone launch against the SMART Health IT R4 sandbox.
  // The sandbox reads the "/sim/..." segment and shows a patient login
  // because the launch type is patient-standalone (the 3 below).
  var launchOptions = [
    3, "", "", "AUTO",
    0, 0, 0,
    "", "", "", "", "", "", "",
    0, 1, ""
  ];

  var encoded = btoa(JSON.stringify(launchOptions))
    .replace(/=+$/g, "").replace(/\+/g, "-").replace(/\//g, "_");

  root.APP_CONFIG = {
    sandboxIss: "https://launch.smarthealthit.org/v/r4/sim/" + encoded + "/fhir",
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
    // The resource types the app reads, used by the Health check.
    resources: [
      "Patient", "Observation", "AllergyIntolerance",
      "Condition", "MedicationRequest", "Medication", "Immunization"
    ]
  };
})(typeof window !== "undefined" ? window : globalThis);
