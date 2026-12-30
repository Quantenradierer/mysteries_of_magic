// The wizard screen's palette (T-879, T-945): slate ground and light ink.
// Every text colour is checked against its background for WCAG AA (>= 4.5:1) by `wizard-screen.test.tsx`.
export const WIZARD_THEME = {
  /** The slate ground matching the wizard ledger. */
  bg: "#211c27",
  /** Light ink on slate: ~13:1 on the ground. */
  text: "#f2e6cf",
  /** Muted ink for greyed-out wizardTrait prerequisites: ~7:1 on the ground, well above AA. */
  muted: "#b8a98d",
} as const;
