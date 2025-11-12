// Gerenciar estado das substituições por aba
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'updateTabState') {
    chrome.storage.local.get(['activeSubstitutions'], (result) => {
      const activeSubstitutions = result.activeSubstitutions || {};
      activeSubstitutions[sender.tab.id] = {
        regras: message.regras,
        configuracoes: message.configuracoes,
        url: sender.tab.url
      };
      chrome.storage.local.set({ activeSubstitutions });
    });
  }
  
  if (message.action === 'clearTabState') {
    chrome.storage.local.get(['activeSubstitutions'], (result) => {
      const activeSubstitutions = result.activeSubstitutions || {};
      delete activeSubstitutions[message.tabId];
      chrome.storage.local.set({ activeSubstitutions });
    });
  }
});

// Limpar estado quando aba é fechada
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.get(['activeSubstitutions'], (result) => {
    const activeSubstitutions = result.activeSubstitutions || {};
    delete activeSubstitutions[tabId];
    chrome.storage.local.set({ activeSubstitutions });
  });
});