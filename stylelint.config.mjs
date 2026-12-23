const config = {
  extends: ["stylelint-config-recommended"],
  ignoreFiles: [".next/**", "node_modules/**"],
  rules: {
    "declaration-block-no-duplicate-properties": true,
    "no-duplicate-selectors": true,
    "color-no-invalid-hex": true,
  },
};

export default config;
