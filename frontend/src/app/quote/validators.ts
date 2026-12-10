import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

// Quick feedback only. The API is still the one that decides what is valid.

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

export function positive(): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null =>
    !isEmpty(c.value) && Number(c.value) <= 0 ? { positive: true } : null;
}

export function wholeNumber(): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null =>
    !isEmpty(c.value) && !Number.isInteger(Number(c.value)) ? { whole: true } : null;
}

export function maxTwoDecimals(): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null => {
    if (isEmpty(c.value)) return null;
    const cents = Number(c.value) * 100;
    return Math.abs(cents - Math.round(cents)) > 1e-6 ? { decimals: true } : null;
  };
}

// the limit is read when the control validates, because it comes from the catalogue
export function atMost(getLimit: () => number | null): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null => {
    const limit = getLimit();
    if (limit === null || isEmpty(c.value)) return null;
    return Number(c.value) > limit ? { max: { limit } } : null;
  };
}
