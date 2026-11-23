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
    // eslint-config-next v16 brings in react-hooks v7, which promotes the
    // React Compiler diagnostics below to errors across existing components.
    // Keep them visible during migration without blocking the entire lint job.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn"
    }
  }
];

export default eslintConfig;
