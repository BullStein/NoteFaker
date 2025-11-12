// Variáveis globais para persistência
let regrasAtivas = [];
let configuracoesAtivas = {};
let observer = null;

// Inicializar quando a página carrega
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarSubstituicoesPersistentes);
} else {
    inicializarSubstituicoesPersistentes();
}

// Ouvir mensagens do popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'startPersistentObservation') {
        regrasAtivas = message.regras || [];
        configuracoesAtivas = message.configuracoes || {};
        aplicarSubstituicoesEPersistir();
    }
});

async function inicializarSubstituicoesPersistentes() {
    // Aguardar um pouco para a página estabilizar
    setTimeout(async () => {
        try {
            // Verificar se há substituições ativas para esta aba
            const result = await chrome.storage.local.get(['activeSubstitutions']);
            const activeSubstitutions = result.activeSubstitutions || {};
            
            const tabId = await getCurrentTabId();
            const estadoAba = activeSubstitutions[tabId];
            
            if (estadoAba && estadoAba.regras && estadoAba.regras.length > 0) {
                console.log('🔁 Aplicando substituições persistentes salvas:', estadoAba);
                regrasAtivas = estadoAba.regras;
                configuracoesAtivas = estadoAba.configuracoes || {};
                aplicarSubstituicoesEPersistir();
            }
        } catch (error) {
            console.log('Nenhuma substituição persistente encontrada para esta página');
        }
    }, 500);
}

function aplicarSubstituicoesEPersistir() {
    if (regrasAtivas.length === 0) return;
    
    console.log('🔄 Aplicando substituições persistentes...');
    
    // Aplicar substituições
    substituirUniversal(regrasAtivas, configuracoesAtivas);
    
    // Configurar observer para conteúdo dinâmico
    configurarObserver();
    
    // Reaplicar periodicamente para conteúdo muito dinâmico
    setInterval(() => {
        substituirUniversal(regrasAtivas, configuracoesAtivas);
    }, 2000);
}

function configurarObserver() {
    if (observer) {
        observer.disconnect();
    }
    
    observer = new MutationObserver((mutations) => {
        let shouldReapply = false;
        
        mutations.forEach((mutation) => {
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                shouldReapply = true;
            }
            
            if (mutation.type === 'characterData') {
                // Se texto foi modificado, reaplicar substituições
                const novoTexto = substituirTexto(mutation.target.textContent);
                if (novoTexto !== mutation.target.textContent) {
                    mutation.target.textContent = novoTexto;
                }
            }
        });
        
        if (shouldReapply) {
            setTimeout(() => {
                substituirUniversal(regrasAtivas, configuracoesAtivas);
            }, 100);
        }
    });
    
    observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
    });
}

function substituirTexto(texto) {
    if (!texto || regrasAtivas.length === 0) return texto;
    
    let novoTexto = texto;
    regrasAtivas.forEach(regra => {
        if (regra.origem) {
            const regex = new RegExp(escapeRegex(regra.origem), 'gi');
            novoTexto = novoTexto.replace(regex, regra.destino);
        }
    });
    return novoTexto;
}

function escapeRegex(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Função universal de substituição (igual à do popup)
function substituirUniversal(regras, configuracoes) {
    // ... (implementação igual à do popup.js)
    // Substituir text nodes, inputs, placeholders, atributos, etc.
}

async function getCurrentTabId() {
    return new Promise((resolve) => {
        chrome.runtime.sendMessage({ action: 'getTabId' }, (response) => {
            resolve(response?.tabId || -1);
        });
    });
}