/*
 * src/levels.js - Niveles y escalada de memoria
 * Define grids progresivas desde pequeño hasta grande
*/

/**
 * Estructura de nivel:
 * - rows: número de filas de cartas
 * - cols: número de columnas de cartas
 * - total: cartas totales (rows * cols)
 * - pairs: número de parejas (total / 2)
 * - previewMs: tiempo en ms para vista previa al iniciar nivel
 * - maxHandDamage: fase de mano máxima antes de game over en este nivel
*/
export const LEVELS = [
  {
    rows: 2,
    cols: 3,
    total: 6,
    pairs: 3,
    previewMs: 1200,
    maxHandDamage: 3, // Niveles bajos: 3 fallos antes de fase crítica
  },
  {
    rows: 3,
    cols: 4,
    total: 12,
    pairs: 6,
    previewMs: 1500,
    maxHandDamage: 4,
  },
  {
    rows: 4,
    cols: 4,
    total: 16,
    pairs: 8,
    previewMs: 1800,
    maxHandDamage: 4,
  },
  {
    rows: 4,
    cols: 5,
    total: 20,
    pairs: 10,
    previewMs: 2000,
    maxHandDamage: 5,
  },
  {
    rows: 5,
    cols: 5,
    total: 25,
    pairs: 12,
    previewMs: 2200,
    maxHandDamage: 5,
  },
  {
    rows: 6,
    cols: 4,
    total: 24,
    pairs: 12,
    previewMs: 2500,
    maxHandDamage: 5,
  },
  {
    rows: 6,
    cols: 6,
    total: 36,
    pairs: 18,
    previewMs: 2800,
    maxHandDamage: 6,
  },
  {
    rows: 7,
    cols: 6,
    total: 42,
    pairs: 21,
    previewMs: 3000,
    maxHandDamage: 6,
  },
  {
    rows: 8,
    cols: 6,
    total: 48,
    pairs: 24,
    previewMs: 3500,
    maxHandDamage: 6,
  },
  {
    rows: 8,
    cols: 8,
    total: 64,
    pairs: 32,
    previewMs: 4000,
    maxHandDamage: 7,
  },
];