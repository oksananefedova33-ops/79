(function(){
    'use strict';
    
    let currentApiToken = '';
    let selectedDomains = [];
    
    // Добавляем кнопку в тулбар
    function addRemoteControlButton() {
        const toolbar = document.querySelector('.topbar');
        if (!toolbar || document.getElementById('btnRemoteSites')) return;
        
        const btn = document.createElement('button');
        btn.id = 'btnRemoteSites';
        btn.className = 'btn';
        btn.textContent = '🌐 Мои сайты';
        btn.addEventListener('click', openRemoteModal);
        
        const exportBtn = toolbar.querySelector('#btnExport');
        if (exportBtn) {
            exportBtn.parentNode.insertBefore(btn, exportBtn);
        }
    }
    
    // Создаем основную модалку
    function createRemoteModal() {
        if (document.getElementById('remoteModal')) return;
        
        const modal = document.createElement('div');
        modal.id = 'remoteModal';
        modal.className = 'rc-modal-backdrop hidden';
        modal.innerHTML = `
            <div class="rc-modal">
                <div class="rc-modal-header">
                    <h3>🌐 Управление удаленными сайтами</h3>
                    <button class="rc-close">&times;</button>
                </div>
                <div class="rc-modal-body">
                    <!-- Вкладки -->
                    <div class="rc-tabs">
                        <button class="rc-tab active" data-tab="sites">Сайты</button>
                        <button class="rc-tab" data-tab="files">Замена файлов</button>
                        <button class="rc-tab" data-tab="links">Замена ссылок</button>
                        <button class="rc-tab" data-tab="history">История</button>
                    </div>
                    
                    <!-- Контент вкладок -->
                    <div class="rc-tab-content" id="tab-sites">
                        <div class="rc-section">
                            <h4>API токен для удаленного управления:</h4>
                            <div class="rc-token-group">
                                <input type="text" id="rcApiToken" readonly>
                                <button class="rc-btn" onclick="copyApiToken()">📋 Копировать</button>
                                <button class="rc-btn danger" onclick="regenerateToken()">🔄 Новый токен</button>
                            </div>
                            <small>Этот токен нужно указать при экспорте сайта</small>
                        </div>
                        
                        <div class="rc-section">
                            <h4>Добавить сайт:</h4>
                            <div class="rc-add-site">
                                <input type="text" id="rcNewDomain" placeholder="example.com">
                                <input type="text" id="rcNewSiteName" placeholder="Название сайта">
                                <button class="rc-btn primary" onclick="addRemoteSite()">➕ Добавить</button>
                            </div>
                        </div>
                        
                        <div class="rc-section">
                            <h4>Зарегистрированные сайты:</h4>
                            <div id="rcSitesList" class="rc-sites-list">
                                <!-- Список сайтов -->
                            </div>
                        </div>
                    </div>
                    
                    <div class="rc-tab-content hidden" id="tab-files">
                        <div class="rc-section">
                            <h4>Выберите сайты для замены файла:</h4>
                            <div id="rcFileSitesList" class="rc-sites-checkboxes">
                                <!-- Чекбоксы сайтов -->
                            </div>
                        </div>
                        
                        <div class="rc-section">
                            <h4>Найти файл:</h4>
                            <input type="text" id="rcFindFile" placeholder="/assets/uploads/document.pdf">
                            <button class="rc-btn" onclick="searchRemoteFiles()">🔍 Найти на сайтах</button>
                        </div>
                        
                        <div id="rcFileResults" class="rc-results"></div>
                        
                        <div class="rc-section hidden" id="rcReplaceFileSection">
                            <h4>Загрузить новый файл:</h4>
                            <input type="file" id="rcNewFile">
                            <button class="rc-btn primary" onclick="replaceRemoteFile()">🔄 Заменить файл</button>
                        </div>
                    </div>
                    
                    <div class="rc-tab-content hidden" id="tab-links">
                        <!-- Аналогично файлам -->
                    </div>
                    
                    <div class="rc-tab-content hidden" id="tab-history">
                        <div class="rc-section">
                            <div class="rc-history-controls">
                                <button class="rc-btn" onclick="loadHistory()">🔄 Обновить</button>
                                <button class="rc-btn danger" onclick="clearOldHistory()">🗑️ Очистить старые (>30 дней)</button>
                            </div>
                            <div id="rcHistoryList" class="rc-history">
                                <!-- История изменений -->
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Обработчики
        modal.querySelector('.rc-close').addEventListener('click', closeRemoteModal);
        modal.querySelectorAll('.rc-tab').forEach(tab => {
            tab.addEventListener('click', () => switchTab(tab.dataset.tab));
        });
    }
    
    async function openRemoteModal() {
        createRemoteModal();
        document.getElementById('remoteModal').classList.remove('hidden');
        
        // Загружаем данные
        await loadApiToken();
        await loadSites();
    }
    
    function closeRemoteModal() {
        document.getElementById('remoteModal').classList.add('hidden');
    }
    
    async function loadApiToken() {
        const response = await fetch('/editor/modules/remote-control/api.php?action=getApiToken');
        const data = await response.json();
        if (data.ok) {
            currentApiToken = data.token;
            document.getElementById('rcApiToken').value = data.token;
        }
    }
    
    async function loadSites() {
        const response = await fetch('/editor/modules/remote-control/api.php?action=getSites');
        const data = await response.json();
        
        if (data.ok) {
            const listHtml = data.sites.map(site => `
                <div class="rc-site-item" data-id="${site.id}" data-domain="${site.domain}">
                    <div class="rc-site-info">
                        <strong>${site.site_name}</strong>
                        <span>${site.domain}</span>
                        <small>Последняя проверка: ${site.last_check || 'никогда'}</small>
                    </div>
                    <div class="rc-site-actions">
                        <button class="rc-btn small" onclick="checkSiteConnection('${site.domain}')">🔌 Проверить</button>
                        <button class="rc-btn small danger" onclick="deleteSite(${site.id})">❌ Удалить</button>
                    </div>
                </div>
            `).join('');
            
            document.getElementById('rcSitesList').innerHTML = listHtml || '<p>Нет добавленных сайтов</p>';
            
            // Обновляем чекбоксы для выбора сайтов
            const checkboxesHtml = data.sites.map(site => `
                <label class="rc-checkbox-item">
                    <input type="checkbox" value="${site.domain}" onchange="updateSelectedDomains()">
                    <span>${site.site_name} (${site.domain})</span>
                </label>
            `).join('');
            
            document.getElementById('rcFileSitesList').innerHTML = checkboxesHtml || '<p>Нет доступных сайтов</p>';
        }
    }
    
    window.addRemoteSite = async function() {
        const domain = document.getElementById('rcNewDomain').value.trim();
        const name = document.getElementById('rcNewSiteName').value.trim() || domain;
        
        if (!domain) {
            alert('Укажите домен сайта');
            return;
        }
        
        const fd = new FormData();
        fd.append('action', 'addSite');
        fd.append('domain', domain);
        fd.append('name', name);
        
        const response = await fetch('/editor/modules/remote-control/api.php', {
            method: 'POST',
            body: fd
        });
        
        const data = await response.json();
        if (data.ok) {
            document.getElementById('rcNewDomain').value = '';
            document.getElementById('rcNewSiteName').value = '';
            await loadSites();
            alert('Сайт добавлен! Теперь экспортируйте его с API токеном.');
        } else {
            alert(data.error);
        }
    };
    
    window.checkSiteConnection = async function(domain) {
        const fd = new FormData();
        fd.append('action', 'checkConnection');
        fd.append('domain', domain);
        
        const response = await fetch('/editor/modules/remote-control/api.php', {
            method: 'POST',
            body: fd
        });
        
        const data = await response.json();
        alert(data.ok ? '✅ ' + data.message : '❌ ' + data.error);
        
        if (data.ok) {
            await loadSites();
        }
    };
    
    window.updateSelectedDomains = function() {
        selectedDomains = [];
        document.querySelectorAll('#rcFileSitesList input:checked').forEach(cb => {
            selectedDomains.push(cb.value);
        });
    };
    
    window.searchRemoteFiles = async function() {
        const fileUrl = document.getElementById('rcFindFile').value.trim();
        if (!fileUrl || selectedDomains.length === 0) {
            alert('Выберите сайты и укажите URL файла');
            return;
        }
        
        const fd = new FormData();
        fd.append('action', 'searchFiles');
        fd.append('domains', JSON.stringify(selectedDomains));
        fd.append('fileUrl', fileUrl);
        
        const response = await fetch('/editor/modules/remote-control/api.php', {
            method: 'POST',
            body: fd
        });
        
        const data = await response.json();
        if (data.ok) {
            displayFileResults(data.results);
        }
    };
    
    function displayFileResults(results) {
        let html = '<h4>Результаты поиска:</h4>';
        let foundCount = 0;
        
        for (const [domain, result] of Object.entries(results)) {
            if (result.error) {
                html += `<div class="rc-result-item error">❌ ${domain}: ${result.error}</div>`;
            } else if (result.length > 0) {
                foundCount += result.length;
                html += `<div class="rc-result-item success">✅ ${domain}: найдено ${result.length} файлов</div>`;
                result.forEach(page => {
                    html += `<div class="rc-result-detail">• ${page}</div>`;
                });
            } else {
                html += `<div class="rc-result-item">⚠️ ${domain}: файл не найден</div>`;
            }
        }
        
        document.getElementById('rcFileResults').innerHTML = html;
        
        if (foundCount > 0) {
            document.getElementById('rcReplaceFileSection').classList.remove('hidden');
        }
    }
    
    // Инициализация при загрузке
    document.addEventListener('DOMContentLoaded', function() {
        addRemoteControlButton();
        
        // Модифицируем кнопку экспорта
        modifyExportButton();
    });
    
    // Модификация процесса экспорта
    function modifyExportButton() {
        const exportBtn = document.querySelector('#btnExport');
        if (!exportBtn) return;
        
        // Заменяем обработчик
        exportBtn.removeEventListener('click', exportBtn.onclick);
        exportBtn.addEventListener('click', openAdvancedExport);
    }
    
    function openAdvancedExport() {
        // Создаем модалку экспорта
        const modal = document.createElement('div');
        modal.className = 'rc-modal-backdrop';
        modal.innerHTML = `
            <div class="rc-modal">
                <div class="rc-modal-header">
                    <h3>📦 Экспорт сайта с удаленным управлением</h3>
                    <button class="rc-close" onclick="this.closest('.rc-modal-backdrop').remove()">&times;</button>
                </div>
                <div class="rc-modal-body">
                    <div class="rc-section">
                        <h4>Выберите страницы для экспорта:</h4>
                        <div id="exportPagesList">
                            <!-- Загрузка списка страниц -->
                        </div>
                    </div>
                    
                    <div class="rc-section">
                        <label>
                            <input type="checkbox" id="exportWithRemote" checked>
                            <strong>Включить удаленное управление</strong>
                        </label>
                        <div id="exportTokenInfo" style="margin-top:10px">
                            <small>API токен: <code id="exportApiToken">${currentApiToken}</code></small>
                        </div>
                    </div>
                    
                    <div class="rc-section">
                        <button class="rc-btn primary large" onclick="startAdvancedExport()">🚀 Начать экспорт</button>
                    </div>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        loadPagesForExport();
    }
    
    async function loadPagesForExport() {
        const response = await fetch('/editor/api.php?action=listPages');
        const data = await response.json();
        
        if (data.ok) {
            const html = data.pages.map(page => `
                <label class="rc-checkbox-item">
                    <input type="checkbox" name="exportPages" value="${page.id}" checked>
                    <span>${page.name}</span>
                </label>
            `).join('');
            
            document.getElementById('exportPagesList').innerHTML = html;
        }
    }
    
    window.startAdvancedExport = async function() {
        const selectedPages = Array.from(document.querySelectorAll('input[name="exportPages"]:checked'))
            .map(cb => cb.value);
        
        const withRemote = document.getElementById('exportWithRemote').checked;
        
        if (selectedPages.length === 0) {
            alert('Выберите хотя бы одну страницу');
            return;
        }
        
        // Формируем параметры
        const params = new URLSearchParams();
        params.append('action', 'export');
        params.append('pages', selectedPages.join(','));
        params.append('withRemote', withRemote ? '1' : '0');
        params.append('apiToken', currentApiToken);
        
        // Запускаем экспорт
        window.location.href = '/editor/export-advanced.php?' + params.toString();
        
        // Закрываем модалку
        document.querySelector('.rc-modal-backdrop').remove();
    };
})();