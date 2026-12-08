import { defineConfig } from "oxlint";
import larvit from "@larvit/oxlint-config-typescript-esm";

// An import sorts on its first binding, never its path, so moving a module doesn't reorder anything.
const sortImports = {
	ignoreCase: false,
	order: "asc",
	sortBy: "specifier",
	type: "natural",
} as const;

export default defineConfig({
	env: { node: true },
	extends: [larvit],
	overrides: [
		{
			files: ["**/*.ts"],
			rules: {
				"perfectionist/sort-imports": ["error", { ...sortImports, groups: [["value-import", "type-import"]], newlinesBetween: 0 }],
			},
		},
		{
			// The e2e scripts group host modules, packages and our own code by kind, as the principle allows.
			files: ["**/*.js", "**/*.mjs"],
			rules: {
				"perfectionist/sort-imports": ["error", { ...sortImports, groups: ["builtin", "external", ["internal", "parent", "sibling", "index"]], newlinesBetween: 1 }],
			},
		},
	],
	rules: {
		"simple-import-sort/imports": "off",
	},
});
