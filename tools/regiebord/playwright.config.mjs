import { defineConfig } from "@playwright/test";

/* Lokale tests van het regiebord: desktop en iPhone-breedte (iPhone 16 Pro: 402×874, aanraakscherm). */
export default defineConfig({
  testDir: "test",
  testMatch: /\.spec\.mjs$/,
  timeout: 30000,
  reporter: process.env.CI ? "github" : "list",
  use: { locale: "nl-NL", timezoneId: "Europe/Amsterdam" },
  projects: [
    { name: "desktop", use: { browserName: "chromium", viewport: { width: 1440, height: 900 } } },
    {
      name: "iphone",
      use: {
        browserName: "chromium", viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
        userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      },
    },
  ],
});
