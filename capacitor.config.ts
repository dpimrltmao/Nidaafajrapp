import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nidaa.fajr',
  appName: 'Nidaa',
  webDir: 'dist',
  // Native location diagnostics report outcomes only. Bridge payloads can contain coordinates.
  loggingBehavior: 'none',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SystemBars: { style: 'DARK', initialViewportFitValueHint: 'cover' },
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
