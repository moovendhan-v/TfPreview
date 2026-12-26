import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [...nextVitals, ...nextTs, { ignores: ["node_modules/**", ".next/**", "out/**", "packages/cli/dist/**", "packages/vscode/dist/**", "packages/vscode/.vscode-test/**", "packages/vscode/test/suite.cjs", "next-env.d.ts"] }];

export default eslintConfig;
