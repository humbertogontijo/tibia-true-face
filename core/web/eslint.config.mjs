import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";
import { reactRefresh } from "eslint-plugin-react-refresh";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const nextReactRefresh = reactRefresh.configs.next();
const reactRefreshRule =
  nextReactRefresh.rules["react-refresh/only-export-components"];
const nextRefreshOptions = Array.isArray(reactRefreshRule)
  ? reactRefreshRule[1]
  : {};

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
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
