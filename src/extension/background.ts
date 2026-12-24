/** Opens the game in a tab when the toolbar button is pressed, or returns to it if it is already open. */
interface Tab { id?: number; windowId: number }
declare const chrome: {
  action: { onClicked: { addListener(f: () => void): void } };
  runtime: { getURL(p: string): string; getContexts?(q: object): Promise<{ tabId: number; windowId: number }[]> };
  tabs: { create(o: { url: string }): Promise<Tab>; update(id: number, o: { active: boolean }): Promise<Tab> };
  windows: { update(id: number, o: { focused: boolean }): Promise<unknown> };
};
chrome.action.onClicked.addListener(async () => {
  const open = await chrome.runtime.getContexts?.({ contextTypes: ['TAB'] }).catch(() => []);
  if (open?.length) { await chrome.tabs.update(open[0].tabId, { active: true }); await chrome.windows.update(open[0].windowId, { focused: true }); } else await chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
});
