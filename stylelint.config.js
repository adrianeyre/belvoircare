// stylelint-config-standard checks for mistakes and for one formatting style.
// The rules turned off here are formatting and naming choices this
// stylesheet makes differently (compact one-line rules, legacy colour
// notation, camelCase keyframes, BEM modifiers, Safari's -webkit- prefixes),
// not mistakes.
export default {
  extends: ['stylelint-config-standard'],
  rules: {
    'alpha-value-notation': null,
    'at-rule-empty-line-before': null,
    'color-function-alias-notation': null,
    'color-function-notation': null,
    'comment-empty-line-before': null,
    'custom-property-empty-line-before': null,
    'declaration-empty-line-before': null,
    'keyframes-name-pattern': null,
    'media-feature-range-notation': null,
    // Base rules are often followed by more specific overrides further down.
    'no-descending-specificity': null,
    'property-no-vendor-prefix': null,
    'rule-empty-line-before': null,
    'selector-class-pattern': null,
  },
};
