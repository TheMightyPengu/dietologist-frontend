import type {
  WebsiteThemeGetDto,
  WebsitePalette,
} from "@/api/WebsiteThemeController";

export type MainThemeColors = {
  primary: string;
  accent: string;
  background: string;
  text: string;
};

export const DEFAULT_MAIN_THEME: MainThemeColors = {
  primary: "#698556",
  accent: "#c68b5c",
  background: "#fbf7ef",
  text: "#233123",
};

type RgbColor = {
  red: number;
  green: number;
  blue: number;
};

function clamp(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function isValidHexColor(value: string): boolean {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function normalizeHex(value: string): string {
  const trimmed = value.trim();

  return trimmed.startsWith("#")
    ? trimmed.toUpperCase()
    : `#${trimmed.toUpperCase()}`;
}

function safeHex(value: string, fallback: string): string {
  return isValidHexColor(value)
    ? normalizeHex(value)
    : normalizeHex(fallback);
}

function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex).replace("#", "");

  return {
    red: parseInt(normalized.substring(0, 2), 16),
    green: parseInt(normalized.substring(2, 4), 16),
    blue: parseInt(normalized.substring(4, 6), 16),
  };
}

function rgbToHex(
  red: number,
  green: number,
  blue: number
): string {
  return `#${[red, green, blue]
    .map((value) =>
      clamp(value).toString(16).padStart(2, "0")
    )
    .join("")
    .toUpperCase()}`;
}

/**
 * amount = 0 returns colorA.
 * amount = 1 returns colorB.
 */
function mixColors(
  colorA: string,
  colorB: string,
  amount: number
): string {
  const first = hexToRgb(colorA);
  const second = hexToRgb(colorB);

  const safeAmount = Math.max(0, Math.min(1, amount));

  return rgbToHex(
    first.red + (second.red - first.red) * safeAmount,
    first.green + (second.green - first.green) * safeAmount,
    first.blue + (second.blue - first.blue) * safeAmount
  );
}

function channelToLinear(channel: number): number {
  const value = channel / 255;

  return value <= 0.03928
    ? value / 12.92
    : Math.pow((value + 0.055) / 1.055, 2.4);
}

function getRelativeLuminance(hex: string): number {
  const color = hexToRgb(hex);

  return (
    0.2126 * channelToLinear(color.red) +
    0.7152 * channelToLinear(color.green) +
    0.0722 * channelToLinear(color.blue)
  );
}

function getContrastRatio(
  firstColor: string,
  secondColor: string
): number {
  const firstLuminance = getRelativeLuminance(firstColor);
  const secondLuminance = getRelativeLuminance(secondColor);

  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);

  return (lighter + 0.05) / (darker + 0.05);
}

function getReadableTextColor(background: string): string {
  const white = "#FFFFFF";
  const dark = "#182018";

  const whiteContrast = getContrastRatio(background, white);
  const darkContrast = getContrastRatio(background, dark);

  return whiteContrast >= darkContrast ? white : dark;
}

export function generateWebsiteTheme(
  mainColors: MainThemeColors
): WebsitePalette {
  const primary = safeHex(
    mainColors.primary,
    DEFAULT_MAIN_THEME.primary
  );

  const accent = safeHex(
    mainColors.accent,
    DEFAULT_MAIN_THEME.accent
  );

  const background = safeHex(
    mainColors.background,
    DEFAULT_MAIN_THEME.background
  );

  const text = safeHex(
    mainColors.text,
    DEFAULT_MAIN_THEME.text
  );

  return {
    primary,

    // Darker version used for hover states.
    primaryDark: mixColors(primary, "#000000", 0.25),

    accent,

    // Soft callouts derived from the accent and background.
    accentSoft: mixColors(accent, background, 0.78),
    warm: mixColors(accent, background, 0.58),

    background,

    // Cards and menus become lighter variations of the background.
    surface: mixColors(background, "#FFFFFF", 0.82),
    surfaceSoft: mixColors(background, "#FFFFFF", 0.48),

    ink: text,

    // Secondary text is a softer mixture of text and background.
    muted: mixColors(text, background, 0.4),

    // Borders remain visible without becoming too strong.
    border: mixColors(background, text, 0.14),

    // Automatically picks light or dark text.
    buttonText: getReadableTextColor(primary),

    // Subtle body background decorations.
    backgroundGradientOne: mixColors(
      background,
      primary,
      0.12
    ),

    backgroundGradientTwo: mixColors(
      background,
      primary,
      0.2
    ),

    backgroundGradientThree: mixColors(
      background,
      accent,
      0.16
    ),
  };
}

export function getMainThemeColors(
  theme: WebsiteThemeGetDto | WebsitePalette
): MainThemeColors {
  return {
    primary: safeHex(
      theme.primary,
      DEFAULT_MAIN_THEME.primary
    ),

    accent: safeHex(
      theme.accent,
      DEFAULT_MAIN_THEME.accent
    ),

    background: safeHex(
      theme.background,
      DEFAULT_MAIN_THEME.background
    ),

    text: safeHex(
      theme.ink,
      DEFAULT_MAIN_THEME.text
    ),
  };
}

export const DEFAULT_THEME: WebsitePalette =
  generateWebsiteTheme(DEFAULT_MAIN_THEME);

const variables: Record<keyof WebsitePalette, string> = {
  primary: "--primary",
  primaryDark: "--primary-dark",
  accent: "--accent",
  accentSoft: "--accent-soft",
  warm: "--warm",
  background: "--bg",
  surface: "--surface",
  surfaceSoft: "--surface-soft",
  ink: "--ink",
  muted: "--muted",
  border: "--border",
  buttonText: "--button-text",
  backgroundGradientOne: "--background-gradient-one",
  backgroundGradientTwo: "--background-gradient-two",
  backgroundGradientThree: "--background-gradient-three",
};
const keys = Object.keys(variables) as (keyof WebsitePalette)[];
const cacheKey = "website-theme-v1";

export function normalizeTheme(data: WebsiteThemeGetDto): WebsiteThemeGetDto {
  if (data?.id !== 1 || !Number.isSafeInteger(data.revision) || data.revision < 1) {
    throw new Error("Invalid website theme response");
  }
  const palette = generateWebsiteTheme(getMainThemeColors(data));
  // Preserve saved shades, including those from an earlier palette generator.
  for (const key of keys) {
    if (isValidHexColor(data[key])) palette[key] = normalizeHex(data[key]);
  }
  return { ...palette, id: data.id, revision: data.revision };
}

export function applyTheme(theme: WebsiteThemeGetDto) {
  for (const key of keys) {
    const { red, green, blue } = hexToRgb(theme[key]);
    document.documentElement.style.setProperty(variables[key], `${red} ${green} ${blue}`);
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.primary);
  try {
    // A suspended tab may finish its older GET before processing a broadcast.
    const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (!Number.isSafeInteger(cached?.revision) || cached.revision <= theme.revision) {
      localStorage.setItem(cacheKey, JSON.stringify(theme));
    }
  } catch {
    // Private browsing or a full storage quota must not prevent a save.
  }
}

// Paint the last confirmed colours before hydration. This never skips the API read.
// Only known property names and six-digit hex values can enter the stylesheet.
export const themeBootstrap = `(function () {
  try {
    var theme = JSON.parse(localStorage.getItem("${cacheKey}"));
    if (!theme) return;
    var vars = ${JSON.stringify(variables)};
    Object.keys(vars).forEach(function (key) {
      var hex = theme[key];
      if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return;
      var n = parseInt(hex.slice(1), 16);
      document.documentElement.style.setProperty(vars[key], [n >> 16, n >> 8 & 255, n & 255].join(' '));
      if (key === 'primary') document.querySelector('meta[name="theme-color"]').content = hex;
    });
  } catch (_) {}
})();`;
