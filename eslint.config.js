// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

// The `import` plugin's TypeScript resolver depends on a native binding
// (unrs-resolver) that fails to load in some Windows environments without the
// VC++ runtime. Its rules are non-essential here (tsc is authoritative for
// module resolution), so they are disabled to keep `expo lint` usable.
const importRulesOff = {};
for (const rule of [
  "no-unresolved", "namespace", "named", "default", "no-duplicates",
  "export", "imports-first", "order", "no-extraneous-dependencies",
  "no-named-as-default", "no-named-as-default-member", "no-absolute-path",
  "no-relative-packages", "no-relative-parent-imports", "no-import-module-exports",
]) {
  importRulesOff[`import/${rule}`] = "off";
}

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
    rules: importRulesOff,
  }
]);
