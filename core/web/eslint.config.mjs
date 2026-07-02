import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
import { reactRefresh } from "eslint-plugin-react-refresh";

const nextReactRefresh = reactRefresh.configs.next();
const reactRefreshRule =
  nextReactRefresh.rules["react-refresh/only-export-components"];
const nextRefreshOptions = Array.isArray(reactRefreshRule)
  ? reactRefreshRule[1]
  : {};

const eslintConfig = [
  ...coreWebVitals,
  ...typescript,
  {
    // eslint-plugin-react's auto-detection uses context.getFilename, removed in ESLint 10.
    settings: { react: { version: "19.2" } },
  },
  {
    // New React Compiler-powered rules (react-hooks v7) flag many established
    // patterns in this codebase; keep them visible as warnings until refactored.
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
  {
    ...nextReactRefresh,
    rules: {
      "react-refresh/only-export-components": [
        "warn",
        nextRefreshOptions,
      ],
    },
  },
];

export default eslintConfig;
