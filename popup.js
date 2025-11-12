let regras = [];
let proximoId = 1;
let currentTabId = null;

// Inicializar
document.addEventListener('DOMContentLoaded', async function() {
    await obterAbaAtual();
    carregarEstadoAba();
    carregarRegrasSalvas();
    
    document.getElementById('adicionarRegra').addEventListener('click', adicionarNovaRegra);
    document.getElementById('substituir').addEventListener('click', aplicarSubstituicoes);
    document.getElementById('resetar').addEventListener('click', resetarSubstituicoes);
    document.getElementById('salvarRegras').addEventListener('click', salvarRegras);
    document.getElementById('carregarRegras').addEventListener('click', carregarRegras);
});

async function obterAbaAtual() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTabId = tab.id;
}

function adicionarNovaRegra(origem = '', destino = '') {
    const id = proximoId++;
    const regra = { id, origem, destino };
    regras.push(regra);
    renderizarRegra(regra);
}

function renderizarRegra(regra) {
    const container = document.getElementById('regrasContainer');
    const div = document.createElement('div');
    div.className = 'regra';
    div.innerHTML = `
        <div class="regra-inputs">
            <input type="text" class="origem" placeholder="Texto original" value="${regra.origem}">
            <span>→</span>
            <input type="text" class="destino" placeholder="Texto substituto" value="${regra.destino}">
        </div>
        <button class="btn-remover" data-id="${regra.id}">🗑️</button>
    `;
    
    container.appendChild(div);
    
    const inputOrigem = div.querySelector('.origem');
    const inputDestino = div.querySelector('.destino');
    const btnRemover = div.querySelector('.btn-remover');
    
    inputOrigem.addEventListener('input', (e) => {
        regra.origem = e.target.value;
        salvarEstadoAba();
    });
    
    inputDestino.addEventListener('input', (e) => {
        regra.destino = e.target.value;
        salvarEstadoAba();
    });
    
    btnRemover.addEventListener('click', () => {
        removerRegra(regra.id);
    });
}

function removerRegra(id) {
    regras = regras.filter(r => r.id !== id);
    renderizarTodasRegras();
    salvarEstadoAba();
}

function renderizarTodasRegras() {
    const container = document.getElementById('regrasContainer');
    container.innerHTML = '';
    regras.forEach(regra => renderizarRegra(regra));
}

async function aplicarSubstituicoes() {
    const regrasAtivas = regras.filter(r => r.origem && r.destino);
    
    if (regrasAtivas.length === 0) {
        alert('⚠️ Adicione pelo menos uma regra com texto original e substituto!');
        return;
    }
    
    const configuracoes = {
        substituirInputs: document.getElementById('substituirInputs').checked,
        substituirPlaceholders: document.getElementById('substituirPlaceholders').checked,
        substituirAtributos: document.getElementById('substituirAtributos').checked
    };
    
    try {
        // Salvar estado antes de aplicar
        await salvarEstadoAba();
        
        await chrome.scripting.executeScript({
            target: { tabId: currentTabId },
            function: substituirUniversal,
            args: [regrasAtivas, configuracoes]
        });
        
        // Notificar o content script para observar a página
        await chrome.tabs.sendMessage(currentTabId, {
            action: 'startPersistentObservation',
            regras: regrasAtivas,
            configuracoes: configuracoes
        });
        
        alert(`✅ ${regrasAtivas.length} regra(s) aplicada(s) persistentemente!`);
    } catch (error) {
        console.error('Erro:', error);
        alert('❌ Erro ao aplicar substituições');
    }
}

async function resetarSubstituicoes() {
    try {
        // Limpar estado da aba
        await chrome.storage.local.get(['activeSubstitutions'], (result) => {
            const activeSubstitutions = result.activeSubstitutions || {};
            delete activeSubstitutions[currentTabId];
            chrome.storage.local.set({ activeSubstitutions });
        });
        
        // Recarregar a página para remover todas as substituições
        await chrome.tabs.reload(currentTabId);
        
        // Limpar regras locais
        regras = [];
        renderizarTodasRegras();
        
        alert('🔄 Página resetada com sucesso!');
    } catch (error) {
        console.error('Erro ao resetar:', error);
    }
}

async function salvarEstadoAba() {
    const configuracoes = {
        substituirInputs: document.getElementById('substituirInputs').checked,
        substituirPlaceholders: document.getElementById('substituirPlaceholders').checked,
        substituirAtributos: document.getElementById('substituirAtributos').checked
    };
    
    const estado = {
        regras: regras,
        configuracoes: configuracoes,
        timestamp: Date.now()
    };
    
    // Salvar no storage
    chrome.storage.local.get(['activeSubstitutions'], (result) => {
        const activeSubstitutions = result.activeSubstitutions || {};
        activeSubstitutions[currentTabId] = estado;
        chrome.storage.local.set({ activeSubstitutions });
    });
    
    // Salvar configurações globais
    chrome.storage.local.set({ 'configuracoes': configuracoes });
}

async function carregarEstadoAba() {
    return new Promise((resolve) => {
        chrome.storage.local.get(['activeSubstitutions', 'configuracoes'], (result) => {
            const activeSubstitutions = result.activeSubstitutions || {};
            const estadoAba = activeSubstitutions[currentTabId];
            
            if (estadoAba && estadoAba.regras) {
                // Carregar regras da aba
                regras = estadoAba.regras.map(r => ({ ...r, id: proximoId++ }));
                renderizarTodasRegras();
                
                // Carregar configurações
                if (estadoAba.configuracoes) {
                    document.getElementById('substituirInputs').checked = estadoAba.configuracoes.substituirInputs;
                    document.getElementById('substituirPlaceholders').checked = estadoAba.configuracoes.substituirPlaceholders;
                    document.getElementById('substituirAtributos').checked = estadoAba.configuracoes.substituirAtributos;
                }
                
                console.log('Estado da aba carregado:', estadoAba);
            } else if (result.configuracoes) {
                // Carregar configurações globais
                document.getElementById('substituirInputs').checked = result.configuracoes.substituirInputs;
                document.getElementById('substituirPlaceholders').checked = result.configuracoes.substituirPlaceholders;
                document.getElementById('substituirAtributos').checked = result.configuracoes.substituirAtributos;
            }
            
            resolve();
        });
    });
}

function salvarRegras() {
    const regrasParaSalvar = regras.filter(r => r.origem || r.destino);
    chrome.storage.local.set({ 'regrasSalvas': regrasParaSalvar }, function() {
        alert('💾 Regras salvas com sucesso!');
    });
}

function carregarRegras() {
    chrome.storage.local.get(['regrasSalvas'], function(result) {
        if (result.regrasSalvas && result.regrasSalvas.length > 0) {
            regras = result.regrasSalvas.map(r => ({ ...r, id: proximoId++ }));
            renderizarTodasRegras();
            salvarEstadoAba();
            alert(`📂 ${regras.length} regra(s) carregada(s)!`);
        } else {
            alert('📂 Nenhuma regra salva encontrada.');
        }
    });
}

// Função de substituição universal (a mesma de antes)
function substituirUniversal(regras, configuracoes) {
    // ... (mantenha a mesma função de substituição do código anterior)
    console.log('🎯 Aplicando substituições persistentes:', regras, configuracoes);
    
    function substituirTexto(texto) {
        if (!texto) return texto;
        
        let novoTexto = texto;
        regras.forEach(regra => {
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
    
    function substituirTextNodes(node) {
        if (node.nodeType === Node.TEXT_NODE) {
            const novoTexto = substituirTexto(node.textContent);
            if (novoTexto !== node.textContent) {
                node.textContent = novoTexto;
            }
        } else {
            for (let child of node.childNodes) {
                substituirTextNodes(child);
            }
        }
    }
    
    function substituirInputs() {
        if (!configuracoes.substituirInputs) return;
        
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
        if (!configuracoes.substituirPlaceholders) return;
        
        const elements = document.querySelectorAll('[placeholder]');
        elements.forEach(el => {
            const novoPlaceholder = substituirTexto(el.getAttribute('placeholder'));
            if (novoPlaceholder !== el.getAttribute('placeholder')) {
                el.setAttribute('placeholder', novoPlaceholder);
            }
        });
    }
    
    function substituirAtributos() {
        if (!configuracoes.substituirAtributos) return;
        
        const atributos = ['title', 'alt', 'aria-label', 'value'];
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
    
    // Executar todas as substituições
    substituirTextNodes(document.body);
    substituirInputs();
    substituirPlaceholders();
    substituirAtributos();
    
    console.log('✅ Substituições persistentes aplicadas!');
}