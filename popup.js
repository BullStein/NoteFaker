// ========== VARIÁVEIS GLOBAIS ==========
let regras = [];
let proximoId = 1;

// ========== INICIALIZAÇÃO ==========
document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Popup inicializando...');
    inicializarPopup();
});

async function inicializarPopup() {
    // Configurar event listeners
    document.getElementById('adicionarRegra').addEventListener('click', adicionarNovaRegra);
    document.getElementById('substituir').addEventListener('click', aplicarSubstituicoes);
    document.getElementById('resetar').addEventListener('click', resetarSubstituicoes);
    document.getElementById('salvarRegras').addEventListener('click', salvarRegras);
    document.getElementById('carregarRegras').addEventListener('click', carregarRegras);

    // Carregar estado salvo
    await carregarEstadoAba();
    
    // Se não houver regras, adicionar uma padrão
    if (regras.length === 0) {
        adicionarNovaRegra('5', '10');
    }
    
    atualizarContador();
}

// ========== GERENCIAMENTO DE REGRAS ==========
function adicionarNovaRegra(origem = '', destino = '') {
    const id = proximoId++;
    const regra = { id, origem, destino };
    regras.push(regra);
    
    renderizarRegra(regra);
    atualizarContador();
    
    console.log('➕ Nova regra adicionada. Total:', regras.length);
}

function renderizarRegra(regra) {
    const container = document.getElementById('regrasContainer');
    const div = document.createElement('div');
    div.className = 'regra';
    div.innerHTML = `
        <div class="regra-inputs">
            <input type="text" class="origem" placeholder="Texto original" value="${regra.origem}">
            <span class="seta">→</span>
            <input type="text" class="destino" placeholder="Texto substituto" value="${regra.destino}">
        </div>
        <button class="btn-remover" onclick="removerRegra(${regra.id})" title="Remover regra">🗑️</button>
    `;
    
    container.appendChild(div);
    
    // Configurar eventos dos inputs
    const inputOrigem = div.querySelector('.origem');
    const inputDestino = div.querySelector('.destino');
    
    inputOrigem.addEventListener('input', (e) => {
        regra.origem = e.target.value;
        atualizarContador();
    });
    
    inputDestino.addEventListener('input', (e) => {
        regra.destino = e.target.value;
        atualizarContador();
    });
    
    // Focar no primeiro input se estiver vazio
    if (!regra.origem) {
        setTimeout(() => inputOrigem.focus(), 50);
    }
}

// FUNÇÃO GLOBAL para remover regras
window.removerRegra = function(id) {
    console.log('🗑️ Removendo regra ID:', id);
    
    // Remover do array
    regras = regras.filter(r => r.id !== id);
    
    // Remover visualmente
    const elementos = document.querySelectorAll('.regra');
    elementos.forEach(elemento => {
        const btn = elemento.querySelector('.btn-remover');
        if (btn && btn.getAttribute('onclick')?.includes(`removerRegra(${id})`)) {
            elemento.remove();
        }
    });
    
    atualizarContador();
    salvarEstadoAba(); // Salvar estado após remover
    console.log('✅ Regra removida. Restantes:', regras.length);
}

function atualizarContador() {
    const contador = document.getElementById('contadorRegras');
    const regrasAtivas = regras.filter(r => r.origem && r.destino).length;
    contador.textContent = regrasAtivas;
    
    const status = document.getElementById('status');
    if (regrasAtivas === 0) {
        status.textContent = '⚠️ Adicione texto em ambas as colunas';
        status.style.color = '#e74c3c';
    } else {
        status.textContent = `✅ ${regrasAtivas} regra(s) ativa(s)`;
        status.style.color = '#27ae60';
    }
}

// ========== SUBSTITUIÇÕES PERSISTENTES ==========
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
        document.getElementById('status').textContent = '🔄 Aplicando...';
        
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        // SALVAR ESTADO PRIMEIRO (importante para persistência)
        await salvarEstadoAba();
        
        // Aplicar na página atual
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            function: (regras, config) => {
                // Função para aplicar substituições
                function aplicarSubstituicoes(regras, config) {
                    // Substituir textos
                    const walker = document.createTreeWalker(
                        document.body,
                        NodeFilter.SHOW_TEXT,
                        null,
                        false
                    );

                    let node;
                    while (node = walker.nextNode()) {
                        if (node.textContent && node.textContent.trim()) {
                            let novoTexto = node.textContent;
                            regras.forEach(regra => {
                                if (regra.origem && regra.destino) {
                                    const regex = new RegExp(regra.origem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                                    novoTexto = novoTexto.replace(regex, regra.destino);
                                }
                            });
                            if (novoTexto !== node.textContent) {
                                node.textContent = novoTexto;
                            }
                        }
                    }

                    // Substituir inputs
                    if (config.substituirInputs) {
                        const inputs = document.querySelectorAll('input, textarea');
                        inputs.forEach(input => {
                            if (input.value) {
                                let novoValor = input.value;
                                regras.forEach(regra => {
                                    if (regra.origem && regra.destino) {
                                        const regex = new RegExp(regra.origem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
                                        novoValor = novoValor.replace(regex, regra.destino);
                                    }
                                });
                                if (novoValor !== input.value) {
                                    input.value = novoValor;
                                }
                            }
                        });
                    }
                    
                    return { success: true, regrasAplicadas: regras.length };
                }
                
                return aplicarSubstituicoes(regras, config);
            },
            args: [regrasAtivas, configuracoes]
        });
        
        // Notificar o content script para salvar e observar
        try {
            await chrome.tabs.sendMessage(tab.id, {
                action: 'aplicarSubstituicoes',
                regras: regrasAtivas
            });
        } catch (error) {
            console.log('Content script não respondeu, mas as substituições foram aplicadas');
        }
        
        document.getElementById('status').textContent = `✅ ${regrasAtivas.length} regra(s) aplicada(s)!`;
        
    } catch (error) {
        console.error('Erro:', error);
        document.getElementById('status').textContent = '❌ Erro ao aplicar';
    }
}

async function resetarSubstituicoes() {
    try {
        document.getElementById('status').textContent = '🔄 Resetando...';
        
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        // LIMPAR ESTADO SALVO
        await chrome.storage.local.get(['activeSubstitutions'], (result) => {
            const activeSubstitutions = result.activeSubstitutions || {};
            delete activeSubstitutions[tab.id];
            chrome.storage.local.set({ activeSubstitutions });
        });
        
        // Recarregar página (isso vai carregar o conteúdo original)
        await chrome.tabs.reload(tab.id);
        
        document.getElementById('status').textContent = '✅ Página resetada!';
        
    } catch (error) {
        console.error('Erro:', error);
        document.getElementById('status').textContent = '❌ Erro ao resetar';
    }
}

// ========== PERSISTÊNCIA ==========
async function salvarEstadoAba() {
    return new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                const tabId = tabs[0].id;
                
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
                
                chrome.storage.local.get(['activeSubstitutions'], (result) => {
                    const activeSubstitutions = result.activeSubstitutions || {};
                    activeSubstitutions[tabId] = estado;
                    chrome.storage.local.set({ activeSubstitutions }, () => {
                        console.log('💾 Estado salvo para persistência');
                        resolve();
                    });
                });
            } else {
                resolve();
            }
        });
    });
}

async function carregarEstadoAba() {
    return new Promise((resolve) => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                const tabId = tabs[0].id;
                
                chrome.storage.local.get(['activeSubstitutions'], (result) => {
                    const activeSubstitutions = result.activeSubstitutions || {};
                    const estadoAba = activeSubstitutions[tabId];
                    
                    if (estadoAba && estadoAba.regras) {
                        regras = estadoAba.regras.map(r => ({ ...r, id: proximoId++ }));
                        renderizarTodasRegras();
                        
                        if (estadoAba.configuracoes) {
                            document.getElementById('substituirInputs').checked = estadoAba.configuracoes.substituirInputs;
                            document.getElementById('substituirPlaceholders').checked = estadoAba.configuracoes.substituirPlaceholders;
                            document.getElementById('substituirAtributos').checked = estadoAba.configuracoes.substituirAtributos;
                        }
                    }
                    resolve();
                });
            } else {
                resolve();
            }
        });
    });
}

function renderizarTodasRegras() {
    const container = document.getElementById('regrasContainer');
    container.innerHTML = '';
    regras.forEach(regra => renderizarRegra(regra));
}

function salvarRegras() {
    const regrasParaSalvar = regras.filter(r => r.origem || r.destino);
    chrome.storage.local.set({ 'regrasSalvas': regrasParaSalvar }, function() {
        document.getElementById('status').textContent = '💾 Regras salvas!';
    });
}

function carregarRegras() {
    chrome.storage.local.get(['regrasSalvas'], function(result) {
        if (result.regrasSalvas && result.regrasSalvas.length > 0) {
            // Limpar regras atuais
            regras = [];
            document.getElementById('regrasContainer').innerHTML = '';
            
            // Adicionar regras carregadas
            result.regrasSalvas.forEach(regra => {
                adicionarNovaRegra(regra.origem, regra.destino);
            });
            
            document.getElementById('status').textContent = `📂 ${regras.length} regra(s) carregada(s)!`;
        } else {
            document.getElementById('status').textContent = '📂 Nenhuma regra salva';
        }
    });
}