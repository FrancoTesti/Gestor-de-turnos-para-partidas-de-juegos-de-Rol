import { describe, expect, it } from 'vitest';
import {
  canUseDonationTitle,
  highestDonationTitle,
  unlockedDonationTitles,
} from '../services/donation.rules';

describe('donation.rules — títulos progresivos por monto donado', () => {
  it('exige precondición de haber donado (> 0) para tener títulos', () => {
    expect(highestDonationTitle(0)).toBeNull();
    expect(highestDonationTitle(-100)).toBeNull();
    expect(highestDonationTitle(Number.NaN)).toBeNull();
    expect(unlockedDonationTitles(0)).toEqual([]);
    expect(canUseDonationTitle(0, 'Plebeyo')).toBe(false);
  });

  it('asigna Plebeyo para montos menores a $1000', () => {
    expect(highestDonationTitle(1)).toBe('Plebeyo');
    expect(highestDonationTitle(999.99)).toBe('Plebeyo');
    expect(unlockedDonationTitles(500)).toEqual(['Plebeyo']);
    expect(canUseDonationTitle(500, 'Plebeyo')).toBe(true);
    expect(canUseDonationTitle(500, 'Mecenas')).toBe(false);
  });

  it('asigna Mecenas para montos desde $1000 hasta menos de $3000', () => {
    expect(highestDonationTitle(1000)).toBe('Mecenas');
    expect(highestDonationTitle(2999)).toBe('Mecenas');
    expect(unlockedDonationTitles(1500)).toEqual(['Plebeyo', 'Mecenas']);
    expect(canUseDonationTitle(1500, 'Mecenas')).toBe(true);
    expect(canUseDonationTitle(1500, 'Artesano')).toBe(false);
  });

  it('asigna Artesano para montos desde $3000 hasta menos de $5000', () => {
    expect(highestDonationTitle(3000)).toBe('Artesano');
    expect(highestDonationTitle(4999)).toBe('Artesano');
    expect(unlockedDonationTitles(4000)).toEqual(['Plebeyo', 'Mecenas', 'Artesano']);
    expect(canUseDonationTitle(4000, 'Artesano')).toBe(true);
    expect(canUseDonationTitle(4000, 'Pícaro')).toBe(false);
  });

  it('asigna Pícaro para montos desde $5000 hasta menos de $10000', () => {
    expect(highestDonationTitle(5000)).toBe('Pícaro');
    expect(highestDonationTitle(9999)).toBe('Pícaro');
    expect(unlockedDonationTitles(7500)).toEqual(['Plebeyo', 'Mecenas', 'Artesano', 'Pícaro']);
    expect(canUseDonationTitle(7500, 'Pícaro')).toBe(true);
    expect(canUseDonationTitle(7500, 'Magnate')).toBe(false);
  });

  it('asigna Magnate para montos mayores o iguales a $10000 y desbloquea todos', () => {
    expect(highestDonationTitle(10000)).toBe('Magnate');
    expect(highestDonationTitle(25000)).toBe('Magnate');
    expect(unlockedDonationTitles(10000)).toEqual([
      'Plebeyo',
      'Mecenas',
      'Artesano',
      'Pícaro',
      'Magnate',
    ]);
    expect(canUseDonationTitle(10000, 'Magnate')).toBe(true);
  });
});
