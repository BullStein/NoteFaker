// content.js - Aplica substituições automaticamente ao carregar a página
console.log('🔧 Content Script Carregado');

let regrasAtivas = [];
let observer = null;

// ========== INICIALIZAÇÃO AUTOMÁTICA ==========
inicializar();

function inicializar() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', aplicarSubstituicoesSalvas);
    } else {
        aplicarSubstituicoesSalvas();
    }
}

// ========== CARREGAR E APLICAR SUBSTITUIÇÕES SALVAS ==========
async function aplicarSubstituicoesSalvas() {
    console.log('🔄 Verificando substituições salvas...');
    
    try {
        // Aguardar um pouco para a página estabilizar
        setTimeout(async () => {
            const tabId = await obterTabId();
            const resultado = await chrome.storage.local.get(['activeSubstitutions']);
            const activeSubstitutions = resultado.activeSubstitutions || {};
            
            if (activeSubstitutions[tabId]) {
                const estado = activeSubstitutions[tabId];
                regrasAtivas = estado.regras || [];
                
                console.log('📂 Regras carregadas:', regrasAtivas);
                
                if (regrasAtivas.length > 0) {
                    console.log('🎯 Aplicando substituições salvas...');
                    aplicarSubstituicoes();
                    observarMudancas();
                }
            }
        }, 300);
    } catch (error) {
        console.log('❌ Erro ao carregar substituições:', error);
    }
}

function obterTabId() {
    return new Promise((resolve) => {
        chrome.runtime.sendMessage({ action: 'getTabId' }, (response) => {
            resolve(response?.tabId || -1);
        });
        setTimeout(() => resolve(-1), 100);
    });
}

// ========== APLICAR SUBSTITUIÇÕES ==========
function aplicarSubstituicoes() {
    if (regrasAtivas.length === 0) return;
    
    console.log('🔄 Aplicando', regrasAtivas.length, 'regras...');
    
    // Aplicar múltiplas vezes para garantir
    executarSubstituicoes();
    setTimeout(executarSubstituicoes, 500);
    setTimeout(executarSubstituicoes, 1000);
}

function executarSubstituicoes() {
    substituirTextos();
    substituirInputs();
    substituirPlaceholders();
    substituirAtributos();
}

function substituirTextos() {
    const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        null,
        false
    );

    let node;
    while (node = walker.nextNode()) {
        if (node.textContent && node.textContent.trim()) {
            const novoTexto = substituirTexto(node.textContent);
            if (novoTexto !== node.textContent) {
                node.textContent = novoTexto;
            }
        }
    }
}

function substituirInputs() {
    const inputs = document.querySelectorAll('input, textarea');
    inputs.forEach(input => {
        if (input.value) {
            const novoValor = substituirTexto(input.value);
            if (novoValor !== input.value) {
                input.value = novoValor;
            }
        }
    });
}

function substituirPlaceholders() {
    const elements = document.querySelectorAll('[placeholder]');
    elements.forEach(el => {
        const placeholderAtual = el.getAttribute('placeholder');
        if (placeholderAtual) {
            const novoPlaceholder = substituirTexto(placeholderAtual);
            if (novoPlaceholder !== placeholderAtual) {
                el.setAttribute('placeholder', novoPlaceholder);
            }
        }
    });
}

function substituirAtributos() {
    const atributos = ['title', 'alt', 'aria-label'];
    atributos.forEach(attr => {
        const elements = document.querySelectorAll(`[${attr}]`);
        elements.forEach(el => {
            const valorAtual = el.getAttribute(attr);
            if (valorAtual) {
                const novoValor = substituirTexto(valorAtual);
                if (novoValor !== valorAtual) {
                    el.setAttribute(attr, novoValor);
                }
            }
        });
    });
}

function substituirTexto(texto) {
    if (!texto) return texto;
    
    let novoTexto = texto;
    regrasAtivas.forEach(regra => {
        if (regra.origem && regra.destino) {
            try {
                const origemEscapada = regra.origem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const regex = new RegExp(origemEscapada, 'gi');
                novoTexto = novoTexto.replace(regex, regra.destino);
            } catch (error) {
                console.error('Erro na substituição:', error);
            }
        }
    });
    return novoTexto;
}

// ========== OBSERVADOR PARA CONTEÚDO DINÂMICO ==========
function observarMudancas() {
    if (observer) {
        observer.disconnect();
    }

    observer = new MutationObserver((mutations) => {
        let precisaReaplicar = false;

        mutations.forEach((mutation) => {
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                precisaReaplicar = true;
            }
        });

        if (precisaReaplicar) {
            console.log('🔄 Conteúdo novo detectado, reaplicando...');
            setTimeout(executarSubstituicoes, 100);
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: false
    });
}

// ========== COMUNICAÇÃO COM POPUP ==========
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log('📨 Mensagem recebida:', message.action);
    
    if (message.action === 'aplicarSubstituicoes') {
        regrasAtivas = message.regras || [];
        
        // Salvar no storage para persistência
        salvarSubstituicoes();
        
        aplicarSubstituicoes();
        observarMudancas();
        
        sendResponse({ success: true });
    }
    
    if (message.action === 'limparSubstituicoes') {
        regrasAtivas = [];
        if (observer) {
            observer.disconnect();
            observer = null;
        }
        sendResponse({ success: true });
    }
    
    return true;
});

// ========== SALVAR SUBSTITUIÇÕES PARA PERSISTÊNCIA ==========
async function salvarSubstituicoes() {
    const tabId = await obterTabId();
    if (tabId === -1) return;
    
    const configuracoes = {
        substituirInputs: true,
        substituirPlaceholders: true,
        substituirAtributos: true
    };
    
    const estado = {
        regras: regrasAtivas,
        configuracoes: configuracoes,
        timestamp: Date.now()
    };
    
    chrome.storage.local.get(['activeSubstitutions'], (result) => {
        const activeSubstitutions = result.activeSubstitutions || {};
        activeSubstitutions[tabId] = estado;
        chrome.storage.local.set({ activeSubstitutions });
        console.log('💾 Substituições salvas para persistência');
    });
}