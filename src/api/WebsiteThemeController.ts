import { api } from "./_axios-client";

export type WebsiteThemeGetDto = {
  id: number;
  revision: number;
  primary: string;
  primaryDark: string;
  accent: string;
  accentSoft: string;
  warm: string;
  background: string;
  surface: string;
  surfaceSoft: string;
  ink: string;
  muted: string;
  border: string;
  buttonText: string;
  backgroundGradientOne: string;
  backgroundGradientTwo: string;
  backgroundGradientThree: string;
};

export type WebsitePalette = Omit<WebsiteThemeGetDto, "id" | "revision">;
export type WebsiteThemeUpdateDto = WebsitePalette & { revision: number };

export const WebsiteThemeApi = {
  async get(signal?: AbortSignal): Promise<WebsiteThemeGetDto> {
    const response = await api.get<WebsiteThemeGetDto>("/WebsiteTheme", { signal, timeout: 10000 });
    return response.data;
  },

  async update(data: WebsiteThemeUpdateDto): Promise<WebsiteThemeGetDto> {
    const response = await api.put<WebsiteThemeGetDto>("/WebsiteTheme", data, { timeout: 15000 });
    return response.data;
  },
};
