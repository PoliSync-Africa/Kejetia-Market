import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.polisync.kejetiamarket",
  appName: "Kejetia Market",
  webDir: "out",
  bundledWebRuntime: false,
  server: {
    androidScheme: "https"
  }
};

export default config;
