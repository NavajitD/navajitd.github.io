/* Na Sakhi: what he really is, thirty times over, in thread.
 *
 * Every picture is drawn on a cloth from -60 to 60. A class is a colour of
 * thread: r red, p pink, y marigold, g green, b blue, c sky, n brown, s skin,
 * a grey, w white, k black. x is a line with nothing sewn inside it. Whatever
 * he turns out to be, he keeps his moustache: the numbers say where it goes
 * (across, down, size), and `eyes` is false for those who have their own.
 */

const PICTURES = {
  thorn: { at: [3, 14, 0.74], art: `
    <path class="g" d="M-62 38Q0 24 62 42V56Q0 40-62 54Z"/>
    <path class="n" d="M-32 36Q-14-4 14-58 16-4 36 38 2 28-32 36Z"/>
    <path class="n" d="M44 38 58 10 60 42Z"/>
    <path class="g" d="M-56 38Q-64 10-36 6-30 30-56 38Z"/><path class="x" d="M-54 34-42 14"/>
    <path class="p" d="M13-54Q32-64 50-52 42-44 54-32 38-36 32-22 26-38 14-34Z"/>` },
  otp: { at: [0, 12, 0.9], art: `
    <path class="w" d="M-60-44Q-60-52-52-52H52Q60-52 60-44V24Q60 32 52 32H-16L-38 56-36 32H-52Q-60 32-60 24Z"/>
    <text class="t" x="0" y="-24" text-anchor="middle" font-size="25">481052</text>` },
  train: { at: [-20, 9, 0.84], art: `
    <path class="a" d="M-34-40Q-50-40-46-52-36-62-26-54-14-64-4-54 6-58 8-46 4-38-8-40Z"/>
    <path class="k" d="M-40-14V-30H-46V-36H-20V-30H-26V-14Z"/>
    <path class="g" d="M-52-14H14V28H-52Q-60 8-52-14Z"/>
    <path class="r" d="M14-34H56V28H14Z"/><path class="k" d="M8-43H62V-34H8Z"/>
    <path class="y" d="M24-25H46V-5H24Z"/><path class="k" d="M-54 28-64 48H-46Z"/>
    <circle class="y" cx="-32" cy="40" r="13"/><circle class="y" cx="0" cy="40" r="13"/><circle class="y" cx="36" cy="36" r="18"/>
    <path class="x" d="M-32 40H36"/>` },
  alarm: { at: [0, 17, 0.84], art: `
    <path class="x fat" d="M-28 44-40 58M28 44 40 58M0-46V-56M-9-58H9"/>
    <path class="y" d="M-54-24Q-58-50-34-54-20-50-16-42Z"/><path class="y" d="M54-24Q58-50 34-54 20-50 16-42Z"/>
    <circle class="r" cy="6" r="47"/><circle class="w" cy="6" r="36"/>
    <path class="x" d="M0-24V-19M30 6H25M-30 6H-25M0 36V31"/>` },
  emi: { at: [0, 34, 0.84], art: `
    <path class="w" d="M-46-42H46V54H-46Z"/><path class="r" d="M-46-42H46V-20H-46Z"/>
    <path class="x fat" d="M-25-52V-32M25-52V-32"/>
    <text class="t" x="0" y="12" text-anchor="middle" font-size="35">5</text>
    <circle class="y" cx="46" cy="44" r="17"/><path class="x" d="M39 35H54M39 41H54M40 35Q50 35 50 41 50 47 40 47L50 55"/>` },
  drum: { at: [0, 8, 0.96], art: `
    <path class="x fat" d="M-42-30Q0-82 42-30"/>
    <path class="r" d="M-42-31Q0-48 42-31V31Q0 48-42 31Z"/>
    <path class="x lit" d="M-32-32-26-18-20-36-13-22-6-39 0-24 6-39 13-22 20-36 26-18 32-32M-32 32-26 24-20 37-13 28-6 40 0 30 6 40 13 28 20 37 26 24 32 32"/>
    <ellipse class="y" cx="-44" rx="13" ry="32"/><ellipse class="y" cx="44" rx="13" ry="32"/>
    <ellipse class="k" cx="-46" rx="5" ry="12"/><ellipse class="k" cx="46" rx="5" ry="12"/>` },
  cat: { eyes: false, at: [0, -3, 0.86], art: `
    <path class="y" d="M26 50Q64 52 58 12 54-4 44 6 50 28 24 32Z"/>
    <path class="y" d="M-30 57Q-38 16-16 4H16Q38 16 30 57Z"/><path class="w" d="M-12 57Q-16 28 0 20 16 28 12 57Z"/>
    <path class="y" d="M-35-14-34-58-15-42H15L34-58 35-14Q30 14 0 14-30 14-35-14Z"/>
    <path class="p" d="M-28-46-27-32-20-38ZM28-46 27-32 20-38Z"/>
    <path class="w" d="M-24-20Q-15-31-5-20-15-11-24-20ZM24-20Q15-31 5-20 15-11 24-20Z"/>
    <path class="k" d="M-16-26V-14M14-26V-14" stroke-width="4"/><path class="p" d="M-5-12H5L0-6Z"/>
    <path class="x" d="M-40-4-58-8M-40 2-58 4M40-4 58-8M40 2 58 4"/>` },
  mirror: { at: [0, -4, 0.96], art: `
    <path class="n" d="M-8 34H8L11 60H-11Z"/><ellipse class="y" cy="-12" rx="44" ry="47"/><ellipse class="c" cy="-12" rx="33" ry="36"/>
    <path class="r" d="M0-61 7-54 0-48-7-54ZM-46-12-39-19-34-12-39-5ZM46-12 39-19 34-12 39-5Z"/>
    <path class="x lit" d="M-20-28-8-40M-20-18-14-24"/>` },
  graduate: { eyes: false, at: [0, 23, 0.74], art: `
    <path class="w" d="M-12 32-42 60H42L12 32Z"/><path class="r" d="M-6 42H6L9 60H-9Z"/>
    <path class="s" d="M-27-22H27V8Q25 36 0 38-25 36-27 8Z"/>
    <path class="k" d="M-28-26V-12Q0-2 28-12V-26L0-14Z"/><path class="k" d="M0-59 60-37 0-15-60-37Z"/>
    <path class="x lit" d="M0-37 46-32V-6"/><path class="y" d="M41-6H51L54 12H38Z"/>
    <circle class="w" cx="-12" cy="4" r="10"/><circle class="w" cx="12" cy="4" r="10"/><path class="x" d="M-2 3H2"/>
    <circle class="dot" cx="-12" cy="5" r="3"/><circle class="dot" cx="12" cy="5" r="3"/>
    <path class="b" d="M-20 16Q-27 27-20 30-13 27-20 16Z"/>` },
  mosquito: { eyes: false, at: [0, 5, 0.8], art: `
    <path class="c" d="M-10-8Q-52-52-62-26-60-2-12 0Z"/><path class="c" d="M10-8Q52-52 62-26 60-2 12 0Z"/>
    <path class="x" d="M-9 10-34 8-48 38M-8 18-28 26-32 58M9 10 34 8 48 38M8 18 28 26 32 58"/>
    <path class="r" d="M-10 8Q-16 40 0 60 16 40 10 8Z"/><path class="x" d="M-12 24H12M-12 36H12M-8 48H8"/>
    <path class="x" d="M-7-26Q-14-44-28-50M7-26Q14-44 28-50"/>
    <circle class="a" cy="-10" r="20"/>
    <circle class="w" cx="-10" cy="-16" r="8"/><circle class="w" cx="10" cy="-16" r="8"/>
    <circle class="dot" cx="-8" cy="-15" r="3.200"/><circle class="dot" cx="8" cy="-15" r="3.200"/>` },
  cooker: { at: [-6, 22, 0.96], art: `
    <path class="x sky" d="M-6-46Q-16-54-6-62M10-44Q22-50 16-62M-22-44Q-34-50-28-62"/>
    <path class="k" d="M-13-32V-44H1V-32Z"/>
    <path class="a" d="M-50-12Q-46-32-6-34 34-32 38-12Z"/><path class="a" d="M-46-12H34V38Q34 52 20 52H-32Q-46 52-46 38Z"/>
    <path class="k" d="M34-8H64V6H34Z"/><path class="k" d="M-46 2H-60V16H-46Z"/><path class="r" d="M14-26a5 5 0 1 0 .1 0Z"/>` },
  wind: { at: [-22, 1, 0.92], art: `
    <path class="p" d="M-62 40Q-42 28-24 42-6 56 14 44L20 58Q-4 70-28 57-44 46-58 56Z"/>
    <path class="x sky fat" d="M4-20H34Q56-22 52-42 40-56 30-44M8-2H46Q64 0 60 18 48 30 40 18M2 16H22Q38 18 34 34 26 42 20 34"/>
    <path class="c" d="M-52-22Q-46-46-22-44 4-44 6-14 14-6 8 6 4 30-22 30-48 28-52 4-58-8-52-22Z"/>` },
  chai: { at: [0, 15, 0.9], art: `
    <path class="x sky fat" d="M-14-42Q-24-52-14-62M2-42Q-8-52 2-62M18-42Q8-52 18-62"/>
    <path class="w" d="M-33-34H33L23 56H-23Z"/><path class="n" d="M-30-20H30L22 51H-22Z"/>
    <path class="x lit" d="M-20-14-15 46M20-14 15 46"/>` },
  kite: { at: [0, -1, 0.94], art: `
    <path class="x" d="M2-6Q34 30 60 34"/>
    <path class="p" d="M0-60 48-10 0 40-48-10Z"/><path class="y" d="M0-60 48-10Q0-34-48-10Z"/>
    <path class="g" d="M0 38 18 60H-18Z"/><path class="x lit" d="M0 38V60"/>` },
  shoe: { at: [-16, 18, 0.88], art: `
    <path class="n" d="M-58 38H40Q50 38 52 48H-54Q-60 46-58 38Z"/>
    <path class="r" d="M-58 38Q-64 4-52-18-36-24-24-8 4 14 32 8 52 2 44-20 40-32 28-26 34-48 52-38 68-22 58 14 54 38 40 38Z"/>
    <path class="k" d="M-52-18Q-36-24-24-8-40 0-54-6Z"/>
    <path class="y" d="M30 22a7 7 0 1 0 .1 0Z"/><path class="x lit" d="M-22-2Q6 20 36 14"/>` },
  newspaper: { at: [-22, 14, 0.62], art: `
    <path class="w" d="M-52-50H40V54H-52Z"/><path class="w" d="M40-36H56V46Q56 54 48 54H40Z"/>
    <path class="k" d="M-44-42H32V-28H-44Z"/><path class="y" d="M-46-20H2V28H-46Z"/>
    <path class="x" d="M10-16H32M10-6H32M10 4H32M10 14H32M10 24H32M-44 36H32M-44 45H20"/>` },
  autocorrect: { at: [0, 14, 0.9], art: `
    <path class="w" d="M-60-44Q-60-52-52-52H52Q60-52 60-44V24Q60 32 52 32H36L38 56 16 32H-52Q-60 32-60 24Z"/>
    <text class="t" x="0" y="-25" text-anchor="middle" font-size="20">I love yoga</text>
    <path class="x red" d="M13-17q4-4 8 0t8 0 8 0 8 0 8 0"/>` },
  lamp: { at: [0, 28, 0.94], art: `
    <path class="x lit" d="M-26-30-40-38M26-30 40-38M-22-48-32-60M22-48 32-60"/>
    <path class="y" d="M0-60Q24-32 15-14 9-2 0-2-9-2-15-14-24-32 0-60Z"/><path class="r" d="M0-36Q10-22 6-13 0-6-6-13-10-22 0-36Z"/>
    <path class="n" d="M-56-6Q0 12 56-6 54 50 0 52-54 50-56-6Z"/><path class="x lit" d="M-48 4Q0 18 48 4"/>` },
  auto: { eyes: false, at: [0, 27, 0.84], art: `
    <path class="k" d="M-48 38H-34V56H-48ZM34 38H48V56H34ZM-8 40H8V60H-8Z"/>
    <path class="k" d="M-42-56H42L50-6H-50Z"/><path class="c" d="M-34-46H34L40-10H-40Z"/>
    <path class="w" d="M-26-26Q-15-38-4-26-15-16-26-26ZM26-26Q15-38 4-26 15-16 26-26Z"/>
    <circle class="dot" cx="-14" cy="-26" r="4"/><circle class="dot" cx="14" cy="-26" r="4"/>
    <path class="y" d="M-54-6H54L46 42H-46Z"/><circle class="w" cy="8" r="9"/>
    <path class="g" d="M-54-6H54V-14H-54Z"/><path class="x fat" d="M-52-10-62-24M52-10 62-24"/>` },
  dog: { eyes: false, at: [-8, 4, 0.84], art: `
    <path class="a" d="M34 34Q32 20 44 16 60 18 62 36 60 54 46 56 34 52 34 34Z"/><path class="k" d="M40 12 58 16 54 22 38 18Z"/>
    <path class="n" d="M-38 58Q-46 20-24 10H8Q30 20 24 58Z"/><path class="x" d="M-14 58V40M0 58V40"/>
    <path class="n" d="M-34-40Q-8-60 18-40 28-14 14 14-8 28-30 14-44-14-34-40Z"/>
    <path class="k" d="M-34-40Q-56-46-58-14-50 4-40-6ZM18-40Q40-46 42-14 34 4 24-6Z"/>
    <circle class="w" cx="-19" cy="-22" r="8"/><circle class="w" cx="3" cy="-22" r="8"/>
    <circle class="dot" cx="-17" cy="-21" r="3.500"/><circle class="dot" cx="5" cy="-21" r="3.500"/>
    <path class="k" d="M-15-10H-1L-8-2Z"/><path class="p" d="M-13 14H-3Q-2 30-8 30-14 30-13 14Z"/>` },
  umbrella: { at: [0, -17, 0.92], art: `
    <path class="x fat" d="M0-62V40Q0 58 15 58 28 58 28 44"/>
    <path class="b" d="M-60 6Q-58-50 0-54 58-50 60 6 50-6 40 6 30-6 20 6 10-6 0 6-10-6-20 6-30-6-40 6-50-6-60 6Z"/>
    <path class="x lit" d="M-20 4Q-26-30-3-52M20 4Q26-30 3-52M-42 2Q-46-30-14-52M42 2Q46-30 14-52"/>` },
  fan: { at: [0, -8, 0.96], art: `
    <path class="n" d="M-6 24H6L9 62H-9Z"/>
    <path class="r" d="M0-62Q10-70 17-59 30-62 32-49 45-48 43-35 55-30 48-18 57-8 46-1 49 12 36 14 34 27 21 23 13 34 0 25-13 34-21 23-34 27-36 14-49 12-46-1-57-8-48-18-55-30-43-35-45-48-32-49-30-62-17-59-10-70 0-62Z"/>
    <circle class="y" cy="-14" r="35"/>` },
  wine: { at: [-19, 21, 0.62], art: `
    <path class="g" d="M-44-14Q-44-28-29-36V-60H-9V-36Q6-28 6-14V58H-44Z"/><path class="r" d="M-31-62H-7V-50H-31Z"/>
    <path class="w" d="M-44-2H6V42H-44Z"/>
    <path class="c" d="M18-16H54Q58 18 36 20 14 18 18-16Z"/><path class="r" d="M18-2H54Q52 18 36 20 20 18 18-2Z"/>
    <path class="x fat" d="M36 20V54M22 56H50"/>` },
  light: { at: [0, -13, 0.98], art: `
    <path class="x lit" d="M-46-46-58-56M46-46 58-56M-52-14H-64M52-14H64M-44 14-54 22M44 14 54 22"/>
    <path class="y" d="M-15 32Q-16 18-28 6-44-12-36-34-24-58 0-58 24-58 36-34 44-12 28 6 16 18 15 32Z"/>
    <path class="a" d="M-15 32H15V52H-15Z"/><path class="x" d="M-15 38 15 42M-15 46 15 50"/><path class="k" d="M-7 52H7V60H-7Z"/>` },
  elephant: { eyes: false, at: [0, 6, 0.92], art: `
    <path class="a" d="M-24-34Q-58-56-62-14-62 24-38 28-26 20-24 4Z"/><path class="a" d="M24-34Q58-56 62-14 62 24 38 28 26 20 24 4Z"/>
    <path class="p" d="M-32-26Q-52-36-54-10-52 12-38 16-30 4-32-26ZM32-26Q52-36 54-10 52 12 38 16 30 4 32-26Z"/>
    <path class="a" d="M-28-36Q0-62 28-36 34-8 20 8 14 18 14 32 14 46 24 44 32 40 28 32 42 30 40 48 34 62 16 60-8 56-10 28-12 14-20 8-34-8-28-36Z"/>
    <path class="w" d="M-17 10Q-24 30-34 34-36 20-24 4ZM17 10Q24 26 34 28 36 16 24 4Z"/>
    <path class="r" d="M0-58 20-40Q10-26 0-18-10-26-20-40Z"/><path class="y" d="M0-46 8-38 0-29-8-38Z"/>
    <circle class="w" cx="-16" cy="-14" r="6"/><circle class="w" cx="16" cy="-14" r="6"/>
    <circle class="dot" cx="-15" cy="-13" r="2.800"/><circle class="dot" cx="15" cy="-13" r="2.800"/>` },
  law: { at: [0, 11, 0.76], art: `
    <path class="x" d="M-46-32-62 12M-46-32-30 12M46-32 30 0M46-32 62 0"/>
    <path class="r" d="M-64 12H-28Q-32 30-46 30-60 30-64 12Z"/><path class="r" d="M28 0H64Q60 18 46 18 32 18 28 0Z"/>
    <path class="y" d="M-5-52H5V46H-5Z"/><path class="y" d="M-52-32Q0-54 52-38V-30Q0-44-52-24Z"/><circle class="r" cy="-54" r="6"/>
    <path class="n" d="M-30 46H30V58H-30Z"/><circle class="w" cy="6" r="25"/>` },
  dream: { eyes: 'shut', at: [0, -4, 0.98], art: `
    <circle class="c" cx="-34" cy="42" r="8"/><circle class="c" cx="-50" cy="56" r="4.500"/>
    <path class="c" d="M-44 18Q-64 10-56-10-52-26-36-24-28-50-4-44 16-58 30-36 54-38 54-14 64 8 44 18 30 32 10 22-6 34-20 22-34 30-44 18Z"/>
    <path class="y" d="M44-60Q32-50 40-38 50-32 60-40 48-40 44-60Z"/>
    <path class="y" d="M-46-58-43-50-35-49-41-44-39-36-46-41-53-36-51-44-57-49-49-50Z"/><path class="y" d="M44 34 47 41 54 42 49 47 50 54 44 50 38 54 39 47 34 42 41 41Z"/>` },
  phone: { at: [0, 2, 0.84], art: `
    <rect class="k" x="-34" y="-61" width="68" height="122" rx="11"/><rect class="c" x="-27" y="-48" width="54" height="92" rx="2"/>
    <path class="x lit" d="M-8-55H8"/><circle class="w" cy="52" r="4"/>
    <circle class="r" cx="32" cy="-54" r="13"/><text class="t white" x="32" y="-48" text-anchor="middle" font-size="17">9</text>` },
  ship: { at: [0, 26, 0.92], art: `
    <path class="x fat" d="M-20 6V-56M22 6V-46"/>
    <path class="w" d="M-52-6Q-34-24-38-50H-4Q4-26-2-6Z"/><path class="w" d="M6-6Q16-22 12-40H42Q52-22 48-6Z"/>
    <path class="x red" d="M-46-20H0M10-18H46"/><path class="p" d="M-20-62 2-57-20-50Z"/>
    <path class="n" d="M-60 6H62Q54 46 38 46H-38Q-56 40-60 6Z"/><path class="x lit" d="M-56 13H58"/>
    <path class="x sky fat" d="M-62 54q8-8 16 0t16 0 16 0 16 0 16 0 16 0 16 0 12-2"/>` },
  mango: { at: [2, 14, 0.98], art: `
    <path class="y" d="M-8-36Q36-46 50-8 56 36 18 52-22 62-44 28-56-2-36-20-24-32-8-36Z"/>
    <path class="r" d="M20-36Q42-28 50-8 53 10 46 26 42-10 20-36Z"/>
    <path class="x fat" d="M-8-36Q-10-48-4-56"/><path class="g" d="M-6-48Q10-68 38-56 22-38-6-48Z"/><path class="x lit" d="M0-49Q16-56 28-55"/>` },
};

const EYES = {
  true: '<path class="w" d="M-23-19Q-13-29-3-18-13-12-23-19ZM23-19Q13-29 3-18 13-12 23-19Z"/><circle class="dot" cx="-12" cy="-19" r="3.300"/><circle class="dot" cx="12" cy="-19" r="3.300"/>',
  false: '',
  shut: '<path class="x" d="M-23-20Q-13-12-4-20M23-20Q13-12 4-20"/>',
};

/** The picture as SVG, moustache and all. */
export function picture(name) {
  const { art, eyes = true, at: [x, y, size] } = PICTURES[name];
  return `${art}<g transform="translate(${x} ${y}) scale(${size})">${EYES[eyes]}<use href="#moustache"/></g>`;
}

export const names = Object.keys(PICTURES);
