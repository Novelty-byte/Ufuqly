import type { Fingers, V } from "./rig";

/**
 * How his fingers lie on each thing, solved on his real skin: every joint bends until it touches, and not further. Fingers as in rig.ts.
 * Written by shapes.py, next to the models' sources. Points and directions are those of the resting pose; the left hand's `x` is above 0.
 */
/** Round the suitcase's pull bar (13 mm thick from its middle) and round its top grip (12 mm). `at`: the bar's middle, in his right hand. */
export const PULL = { at: [-0.3828, 0, 0.812] as V, hand: [0.2223, 0.2295, -0.9476] as V, palm: [0.0238, 0.9703, 0.2406] as V, fingers: [0, 41.6, 80.7, 0, 20.8, 41.2, 80.8, 0, 26.1, 59.3, 62.1, 0, 30.5, 39, 92, 0, -1.6, -14.4, -12.1, 33.1] as Fingers };
export const LIFT = { at: [-0.3838, 0, 0.812] as V, hand: [-0.0871, -0.2223, -0.9711] as V, palm: [0.9962, -0.0238, -0.0839] as V, fingers: [0, 44.1, 81.7, 0, 20.9, 44.6, 81.5, 0, 26.3, 63.5, 61, 0, 31.2, 42.9, 92, 0, 1.4, -11.6, -16.9, 15] as Fingers };
/** Passport and pass between his left thumb and fingertips: their middle, and their three directions in his hand. */
export const PAPERS = { at: [0.3602, -0.012, 0.8248] as V, turn: [-0, -1, 0, -0.829, 0, 0.5592, -0.5592, 0, -0.829], fingers: [21.6, 16.1, 8.5, 0, 28.1, 15.2, 8.1, 0, 33.3, 16, 9.6, 0, 42.5, 15, 8.1, 0, 24.3, -0.6, -5.8, 18] as Fingers };
/** In his hair, and scratching his head: from the resting head, and with it. */
export const HAIR = { wrist: [0.2122, -0.0897, 1.7017] as V, hand: [-0.2239, 0.5706, 0.7901] as V, palm: [-0.9486, 0.1078, -0.2975] as V, fingers: [-1.4, 13, 10.2, 0, -0.6, 10.4, 6.7, 0, -5.6, 11.9, 7.5, 0, -1.5, 11.4, 6.4, 0, -10.7, -0.9, 2.6, -10.1] as Fingers };
/** His right hand there, mirrored: his hair isn't the same on both sides. */
export const HAIR_R = { wrist: [0.2125, -0.0897, 1.7018] as V, hand: [-0.2239, 0.5706, 0.7901] as V, palm: [-0.9486, 0.1078, -0.2975] as V, fingers: [-4.7, 11.4, 8.2, 0, -1.3, 13, 8.3, 0, 0.6, 14, 9.3, 0, -3.2, 14.3, 9.1, 0, -7.4, -3.5, -1.6, -10.1] as Fingers };
export const SCRATCH = { wrist: [0.2092, -0.0538, 1.7428] as V, hand: [-0.3086, 0.2805, 0.9089] as V, palm: [-0.9189, 0.1313, -0.3719] as V, fingers: [5.5, 28.1, 16.7, 0, 5.2, 29.2, 16.5, 0, 8.5, 30.6, 21, 0, 10.6, 41.8, 21, 0, -27.6, 22.9, 0.3, 29.9] as Fingers };
/** Flat on a table: the wrist is `high` above it. */
export const FLAT = { high: 0.053, hand: [-0.0852, -0.9957, 0.0372] as V, palm: [-0.0091, -0.0365, -0.9993] as V, fingers: [-10.6, 21.7, 13.5, 6, -5.6, 22.1, 13.4, 2, 0.2, 22.8, 13.6, -2, 8.8, 23.7, 13.9, -7, -17.5, -23.2, 6.9, 12] as Fingers };
export const FIST: Fingers = [83.5, 106.7, 67.3, 0, 59.8, 76.4, 48.1, 0, 67.7, 86.5, 54.5, 0, 72.7, 92.9, 58.6, 0, 13.5, 18.4, 0, 32.9];
export const POINT: Fingers = [-4, 6, 4, 4, 59.8, 76.4, 48.1, 0, 67.7, 86.5, 54.5, 0, 72.7, 92.9, 58.6, 0, 24.7, -12, -45.8, 14.6];
/** At the keyboard. For each finger, then the thumb: at rest on its key, 9 mm over it (the thumb 7), and pressing it 2 mm down; the first two fingers have a second key. */
export const KEYS = { wrist: [0.098, -0.463, 0.8173] as V, hand: [-0.0852, -0.9808, 0.1754] as V, palm: [-0.0091, -0.1752, -0.9845] as V };
export const STROKES: readonly (readonly (readonly number[])[])[] = [
  [[-6.09, 44.75, 35.8, -6.06], [-15.33, 51.88, 40.11, -5.93], [-4.43, 44.67, 33.03, -5.99], [-4.07, 38.83, 30.27, 13.54], [-13.46, 46.31, 37.05, 14.79], [-2.03, 37.4, 28.71, 13.45]],
  [[-3.76, 50.42, 40.34, -4.98], [-12.22, 55.59, 44.48, -4.87], [-1.85, 49.05, 39.24, -5.48], [-1.74, 68.85, 51.53, -6], [-10.15, 73.8, 57.32, -5.78], [-0.22, 68.36, 48.89, -5.7]],
  [[3.89, 49.94, 32.88, -1.4], [-4.88, 56.02, 39.43, -1.38], [6.02, 47.82, 31.96, -0.94]],
  [[23.07, 49.54, 29.3, -4.73], [10.66, 65.11, 39.22, -5.19], [26.17, 45.26, 26.96, -5.31]],
  [[-4.32, -15.34, 3.57, 15.85], [-8.53, -19.37, 3.59, 16.56], [-4.58, -13.54, 3.41, 17.75]],
];
