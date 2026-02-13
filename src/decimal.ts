import DecimalJS from "decimal.js";

// Configure Decimal.js to match Python's decimal behavior
DecimalJS.set({
  precision: 128,
  rounding: DecimalJS.ROUND_DOWN,
});

export { DecimalJS as Decimal };
