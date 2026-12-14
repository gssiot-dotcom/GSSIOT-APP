// Extends app.json. The Firebase config for Android push (FCM) is injected at build time instead
// of being committed: EAS provides it through the GOOGLE_SERVICES_JSON file environment variable,
// and a local ./google-services.json (git-ignored) is used for local builds.
const fs = require("fs");

module.exports = ({ config }) => {
  const googleServicesFile =
    process.env.GOOGLE_SERVICES_JSON ??
    (fs.existsSync("./google-services.json") ? "./google-services.json" : undefined);
  return {
    ...config,
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
  };
};
