export const APP_TABS = ['schedule', 'call', 'muezzin', 'streak'] as const;
export type AppTab = (typeof APP_TABS)[number];

export function readAppTab(hash: string): AppTab {
  const route = hash.replace(/^#(?:tab\/)?/, '');
  if (route === 'call-setup') return 'call';
  return APP_TABS.find((tab) => tab === route) ?? 'schedule';
}
