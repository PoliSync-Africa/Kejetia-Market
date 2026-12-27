import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "out/**",
      "build/**",
      "next-env.d.ts"
    ]
  },
  {
    // React Compiler diagnostics introduced by eslint-config-next v16 are
    // migration guidance rather than actionable lint failures for this
    // legacy storefront. Keep the baseline quiet until each component can
    // be migrated and verified independently.
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/immutability": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off"
    }
  }
];

export default eslintConfig;
