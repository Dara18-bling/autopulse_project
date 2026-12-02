type DecimalInput = number | string;

function toScaledInteger(value: DecimalInput, decimalPlaces: number): bigint {
  const text = String(value).trim();
  const match = /^([+-]?)(\d+)(?:\.(\d*))?$/.exec(text);
  if (!match) {
    throw new TypeError(`Invalid decimal value: ${text}`);
  }

  const [, sign, whole, fraction = ''] = match;
  const factor = 10n ** BigInt(decimalPlaces);
  const retainedFraction = fraction.padEnd(decimalPlaces, '0').slice(0, decimalPlaces);
  let scaled = BigInt(whole) * factor + BigInt(retainedFraction || '0');
  const discardedFraction = fraction.slice(decimalPlaces);
  if (discardedFraction[0] && discardedFraction[0] >= '5') {
    scaled += 1n;
  }

  return sign === '-' ? -scaled : scaled;
}

export function toCents(value: DecimalInput): bigint {
  return toScaledInteger(value, 2);
}

export function toHundredths(value: DecimalInput): bigint {
  return toScaledInteger(value, 2);
}

export function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new RangeError('Rounding denominator must be positive.');
  }

  const sign = numerator < 0n ? -1n : 1n;
  const absolute = numerator < 0n ? -numerator : numerator;
  const rounded = absolute / denominator +
    (absolute % denominator * 2n >= denominator ? 1n : 0n);
  return sign * rounded;
}

export function centsToAmount(cents: bigint): number {
  return Number(cents) / 100;
}

export function sumLineItemsInCents(
  items: ReadonlyArray<{ quantityUsed: DecimalInput; unitCostAtUse: DecimalInput }>,
): bigint {
  const subCentTotal = items.reduce(
    (sum, item) =>
      sum + toHundredths(item.quantityUsed) * toCents(item.unitCostAtUse),
    0n,
  );
  return roundHalfUp(subCentTotal, 100n);
}
