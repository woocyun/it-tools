/**
 * Conversions between sRGB and Oklab.
 *
 * The transfer functions and matrices are those of the sample code in CSS Color Module Level 4, section "Sample code
 * for Color Conversions" (https://www.w3.org/TR/css-color-4/#color-conversion-code): `lin_sRGB`, `gam_sRGB`,
 * `lin_sRGB_to_XYZ`, `XYZ_to_lin_sRGB`, `XYZ_to_OKLab` and `OKLab_to_XYZ`. The matrices are copied digit for digit,
 * except that the spec writes 1 as 1.0000000000000000.
 */

type Vector = readonly [number, number, number];
type Matrix = readonly [Vector, Vector, Vector];

const LIN_SRGB_TO_XYZ: Matrix = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];

const XYZ_TO_LIN_SRGB: Matrix = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];

const XYZ_TO_LMS: Matrix = [
  [0.8190224379967030, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
];

const LMS_TO_OKLAB: Matrix = [
  [0.2104542683093140, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.4285922420485799, 0.4505937096174110],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
];

const LMS_TO_XYZ: Matrix = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.1122868032803170, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];

const OKLAB_TO_LMS: Matrix = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];

function multiply(m: Matrix, v: Vector): Vector {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

/** An sRGB component from 0 to 1, gamma-encoded, to linear light. Extended to values outside 0 to 1 by symmetry. */
export function toLinear(value: number): number {
  const abs = Math.abs(value);
  if (abs <= 0.04045) return value / 12.92;
  return Math.sign(value) * ((abs + 0.055) / 1.055) ** 2.4;
}

/** The inverse of `toLinear`. */
export function fromLinear(value: number): number {
  const abs = Math.abs(value);
  if (abs <= 0.0031308) return value * 12.92;
  return Math.sign(value) * (1.055 * abs ** (1 / 2.4) - 0.055);
}

/** Gamma-encoded sRGB components from 0 to 1 to Oklab [L, a, b], with L from 0 to 1. */
export function srgbToOklab(rgb: Vector): Vector {
  const xyz = multiply(LIN_SRGB_TO_XYZ, [toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])]);
  const lms = multiply(XYZ_TO_LMS, xyz);
  // Math.cbrt keeps the sign, which a fractional power would not.
  return multiply(LMS_TO_OKLAB, [Math.cbrt(lms[0]), Math.cbrt(lms[1]), Math.cbrt(lms[2])]);
}

/** Oklab [L, a, b] to gamma-encoded sRGB components, which fall outside 0 to 1 for colors outside sRGB. */
export function oklabToSrgb(lab: Vector): Vector {
  const lms = multiply(OKLAB_TO_LMS, lab);
  const xyz = multiply(LMS_TO_XYZ, [lms[0] ** 3, lms[1] ** 3, lms[2] ** 3]);
  const linear = multiply(XYZ_TO_LIN_SRGB, xyz);
  return [fromLinear(linear[0]), fromLinear(linear[1]), fromLinear(linear[2])];
}
