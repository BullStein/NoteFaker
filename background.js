// background.js - Service Worker para gerenciar estado global

// Mapeamento de URLs para IDs de aba
const tabState = new Map();

// Quando uma aba é atualizada
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.url) {
        console.log('🔄 Aba atualizada:', tabId, tab.url);
        
        // Aguardar um pouco e então notificar o content script para verificar substituições
        setTimeout(() => {
            chrome.tabs.sendMessage(tabId, { 
                action: 'checkSubstitutions' 
            }).catch(error => {
                // Ignora erros se o content script não estiver carregado ainda
            });
        }, 1000);
    }
});

// Quando uma aba é criada
chrome.tabs.onCreated.addListener((tab) => {
    console.log('➕ Nova aba criada:', tab.id);
});

// Quando uma aba é removida
chrome.tabs.onRemoved.addListener((tabId) => {
    console.log('🗑️ Aba removida:', tabId);
    
    // Limpar estado da aba removida
    chrome.storage.local.get(['activeSubstitutions'], (result) => {
        const activeSubstitutions = result.activeSubstitutions || {};
        delete activeSubstitutions[tabId];
        chrome.storage.local.set({ activeSubstitutions });
    });
});

// Mensagens do content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'getTabId' && sender.tab) {
        sendResponse({ tabId: sender.tab.id });
        return true;
    }
    
    if (message.action === 'updateTabState' && sender.tab) {
        const tabId = sender.tab.id;
        chrome.storage.local.get(['activeSubstitutions'], (result) => {
            const activeSubstitutions = result.activeSubstitutions || {};
            activeSubstitutions[tabId] = {
                regras: message.regras,
                configuracoes: message.configuracoes,
                url: sender.tab.url,
                timestamp: Date.now()
            };
            chrome.storage.local.set({ activeSubstitutions });
            console.log('💾 Estado salvo para aba:', tabId);
        });
        sendResponse({ success: true });
        return true;
    }
    
    return true;
});

console.log('✅ Service Worker iniciado!');