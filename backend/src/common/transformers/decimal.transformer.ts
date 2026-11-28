import { ValueTransformer } from 'typeorm';

export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null): number | null =>
    value === null || value === undefined ? null : Number(value),
  from: (value?: string | number | null): number | null =>
    value === null || value === undefined ? null : Number(value),
};
