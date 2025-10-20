// 초기 데이터: 모든 디폴트 계좌와 종목을 제거하고 빈 배열로 시작합니다.
let accounts = []; 

// 글로벌 환율 변수 (디폴트 값 1400원)
let EXCHANGE_RATE = 1400;

// 차트 인스턴스를 저장할 객체
const charts = {};

// Local Storage 키
const STORAGE_KEY_ACCOUNTS = 'stockfolio_accounts';
const STORAGE_KEY_EXCHANGE_RATE = 'stockfolio_exchange_rate';

// ----------------------------------------------------
// 유틸리티 함수
// ----------------------------------------------------

const formatCurrency = (num) => {
    return `₩${Math.round(num).toLocaleString('ko-KR')}`;
};

const getKrwValue = (item) => {
    if (item.currency_unit === 'USD') {
        return item.input_value * EXCHANGE_RATE;
    }
    return item.input_value;
};

const calculateAccountTotal = (account) => {
    return account.items.reduce((sum, item) => sum + getKrwValue(item), 0);
};

const calculateTotalPortfolioValue = () => {
    return accounts.reduce((sum, account) => sum + calculateAccountTotal(account), 0);
};

/**
 * 헬퍼 함수: 라벨과 데이터를 받아 비중이 큰 순서대로 정렬합니다.
 * @param {string[]} labels 
 * @param {number[]} data 
 * @returns {{labels: string[], data: number[]}}
 */
const sortChartData = (labels, data) => {
    const combined = labels.map((label, index) => ({
        label,
        value: data[index]
    }));

    // value (가치)를 기준으로 내림차순 정렬
    combined.sort((a, b) => b.value - a.value);

    return {
        labels: combined.map(item => item.label),
        data: combined.map(item => item.value)
    };
};

// ----------------------------------------------------
// 데이터 관리 기능 (Local Storage & Export/Import) (변경 없음)
// ----------------------------------------------------
// ... (saveDataToLocalStorage, loadDataFromLocalStorage, exportData, importData 함수는 이전과 동일)
const saveDataToLocalStorage = () => {
    try {
        localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
        localStorage.setItem(STORAGE_KEY_EXCHANGE_RATE, EXCHANGE_RATE);
        // console.log('데이터가 자동으로 저장되었습니다.');
    } catch (e) {
        console.error('Local Storage Save Error: 데이터를 저장하지 못했습니다.', e);
    }
};

const loadDataFromLocalStorage = () => {
    try {
        const storedAccounts = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
        const storedRate = localStorage.getItem(STORAGE_KEY_EXCHANGE_RATE);

        if (storedAccounts) {
            accounts = JSON.parse(storedAccounts);
        } else {
            accounts = [];
        }

        if (storedRate) {
            EXCHANGE_RATE = parseFloat(storedRate);
            document.getElementById('exchange-rate-input').value = EXCHANGE_RATE;
        }

        updateUI();

    } catch (e) {
        console.error('Local Storage Load Error: 데이터를 불러오는 중 오류가 발생했습니다.', e);
        accounts = [];
        EXCHANGE_RATE = 1400; // 오류 시 기본값으로 복구
        document.getElementById('exchange-rate-input').value = EXCHANGE_RATE;
        updateUI();
    }
};

const exportData = () => {
    const data = {
        exchangeRate: EXCHANGE_RATE,
        accounts: accounts
    };
    const jsonString = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stockfolio_export_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert('✅ 데이터가 JSON 파일로 내보내졌습니다.');
};

const importData = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const importedData = JSON.parse(e.target.result);
            
            if (importedData.accounts && Array.isArray(importedData.accounts)) {
                
                if (accounts.length > 0 && !confirm('현재 브라우저에 있는 데이터는 사라집니다. 파일을 가져와 덮어쓰시겠습니까?')) {
                    document.getElementById('import-file-input').value = '';
                    return; 
                }
                
                accounts = importedData.accounts;

                if (importedData.exchangeRate) {
                    EXCHANGE_RATE = parseFloat(importedData.exchangeRate);
                    document.getElementById('exchange-rate-input').value = EXCHANGE_RATE;
                }
                
                updateUI();
                saveDataToLocalStorage(); 
                alert('✅ 데이터 가져오기가 완료되었습니다. 브라우저에 자동으로 저장됩니다.');
            } else {
                alert('❌ 가져온 파일 형식이 올바르지 않습니다. "accounts" 배열이 필요합니다.');
            }
        } catch (error) {
            alert('❌ JSON 파일 파싱 중 오류가 발생했습니다. 파일 내용을 확인해주세요.');
            console.error('Import Error:', error);
        }
        document.getElementById('import-file-input').value = '';
    };
    reader.readAsText(file);
};
// ----------------------------------------------------
// 파이 차트 데이터 준비 로직 (정렬 로직 추가)
// ----------------------------------------------------

/**
 * 데이터 로직: 통합 종목별 파이 차트 데이터 준비
 */
const prepareTotalItemChartData = () => {
    const itemMap = {};
    
    accounts.forEach(account => {
        account.items.forEach(item => {
            const itemName = item.name || 'Unknown Item'; 
            const krwValue = getKrwValue(item);
            
            if (!itemMap[itemName]) {
                itemMap[itemName] = 0;
            }
            itemMap[itemName] += krwValue;
        });
    });

    const unsortedLabels = Object.keys(itemMap);
    const unsortedData = Object.values(itemMap);
    
    // ★ 정렬 로직 적용
    const sortedData = sortChartData(unsortedLabels, unsortedData);

    return {
        labels: sortedData.labels,
        data: sortedData.data,
        canvasId: 'total-portfolio-chart'
    };
};

/**
 * 데이터 로직: 통합 자산군별 파이 차트 데이터 준비
 */
const prepareTotalAssetChartData = () => {
    const assetMap = {};
    
    accounts.forEach(account => {
        account.items.forEach(item => {
            const assetClass = item.asset_class || '기타'; 
            const krwValue = getKrwValue(item);
            
            if (!assetMap[assetClass]) {
                assetMap[assetClass] = 0;
            }
            assetMap[assetClass] += krwValue;
        });
    });

    const unsortedLabels = Object.keys(assetMap);
    const unsortedData = Object.values(assetMap);
    
    // ★ 정렬 로직 적용
    const sortedData = sortChartData(unsortedLabels, unsortedData);

    return {
        labels: sortedData.labels,
        data: sortedData.data,
        canvasId: 'total-asset-chart'
    };
};

/**
 * 데이터 로직: 개별 계좌의 자산군별 파이 차트 데이터 준비
 */
const prepareAccountAssetChartData = (account) => {
    const assetMap = {};
    
    account.items.forEach(item => {
        const assetClass = item.asset_class || '기타';
        const krwValue = getKrwValue(item);
        
        if (!assetMap[assetClass]) {
            assetMap[assetClass] = 0;
        }
        assetMap[assetClass] += krwValue;
    });

    const unsortedLabels = Object.keys(assetMap);
    const unsortedData = Object.values(assetMap);
    
    // ★ 정렬 로직 적용
    const sortedData = sortChartData(unsortedLabels, unsortedData);

    return {
        labels: sortedData.labels,
        data: sortedData.data,
        canvasId: `chart-asset-acc-${account.id}`
    };
};

/**
 * 데이터 로직: 통합 또는 개별 계좌의 원화/달러 비중 파이 차트 데이터 준비
 */
const prepareCurrencyChartData = (account = null) => {
    let targetItems = [];
    if (account) {
        targetItems = account.items;
    } else {
        accounts.forEach(acc => {
            targetItems = targetItems.concat(acc.items);
        });
    }

    const totalKrwValueFromKrw = targetItems
        .filter(item => item.currency_unit === 'KRW')
        .reduce((sum, item) => sum + item.input_value, 0);

    const totalKrwValueFromUsd = targetItems
        .filter(item => item.currency_unit === 'USD')
        .reduce((sum, item) => sum + (item.input_value * EXCHANGE_RATE), 0);

    if (totalKrwValueFromKrw === 0 && totalKrwValueFromUsd === 0) {
        return {
            labels: [],
            data: [],
            canvasId: account ? `chart-currency-acc-${account.id}` : 'total-currency-chart'
        };
    }

    const unsortedLabels = ['원화 기준 자산 (KRW)', '달러 기준 자산 (USD)'];
    const unsortedData = [totalKrwValueFromKrw, totalKrwValueFromUsd];
    
    // ★ 정렬 로직 적용
    const sortedData = sortChartData(unsortedLabels, unsortedData);

    return {
        labels: sortedData.labels,
        data: sortedData.data,
        canvasId: account ? `chart-currency-acc-${account.id}` : 'total-currency-chart'
    };
};

// ----------------------------------------------------
// UI 로직: 파이 차트 생성/업데이트 (툴팁 콜백 수정)
// ----------------------------------------------------
const renderPieChart = (canvasId, labels, data) => {
    const ctx = document.getElementById(canvasId)?.getContext('2d');
    if (!ctx) return; 
    
    const backgroundColors = [
        '#4CAF50', '#FFC107', '#2196F3', '#FF5722', '#9C27B0', '#00BCD4', '#8BC34A', '#FF9800'
    ];

    if (charts[canvasId]) {
        charts[canvasId].destroy();
    }
    
    const chartData = data.every(v => v === 0) || data.length === 0 ? 
        { labels: ['자산 없음'], data: [1], colors: ['#e0e0e0'], legend: false, tooltip: false } :
        { labels: labels, data: data, colors: backgroundColors.slice(0, data.length), legend: true, tooltip: true };
    
    // 전체 합계를 계산 (툴팁에서 비중 계산용)
    const totalValue = data.reduce((sum, val) => sum + val, 0);

    charts[canvasId] = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: chartData.labels,
            datasets: [{
                data: chartData.data,
                backgroundColor: chartData.colors,
                borderColor: '#ffffff',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: chartData.legend, position: 'bottom', labels: { font: { family: 'Noto Sans KR' } } },
                tooltip: {
                    enabled: chartData.tooltip,
                    callbacks: {
                        label: function(context) {
                            let label = context.label || '';
                            const value = context.parsed;
                            
                            if (label) { label += ': '; }
                            
                            if (value !== null) { 
                                // 가치 추가
                                label += formatCurrency(value);
                                
                                // ★ 비중(%) 추가
                                if (totalValue > 0) {
                                    const percentage = ((value / totalValue) * 100).toFixed(2);
                                    label += ` (${percentage}%)`;
                                }
                            }
                            return label;
                        }
                    }
                }
            }
        }
    });
};

/**
 * UI 로직: 개별 계좌 카드 HTML 생성 (이전과 동일)
 */
const createAccountCard = (account) => {
    const total = calculateAccountTotal(account);
    const itemChartId = `chart-item-acc-${account.id}`;
    const assetChartId = `chart-asset-acc-${account.id}`;
    const currencyChartId = `chart-currency-acc-${account.id}`;

    // 종목 목록 테이블 HTML 생성 (종목별 차트 데이터는 개별 항목이므로 정렬 로직을 테이블 생성 전에 적용할 필요 없음)
    const itemsHtml = account.items.length > 0 ? account.items.map(item => {
        const krwValue = getKrwValue(item);
        const ratio = ((krwValue / total) * 100).toFixed(1);
        
        let valueDisplay = item.currency_unit === 'USD' ? 
            `${item.input_value.toLocaleString('en-US')} USD (${formatCurrency(krwValue)})` : 
            `${item.input_value.toLocaleString('ko-KR')} KRW`;
        
        const assetClassDisplay = item.asset_class || '기타'; 
        
        const editParams = `${account.id}, '${account.name.replace(/'/g, "\\'")}', '${item.name.replace(/'/g, "\\'")}', ${item.input_value}, '${item.currency_unit}', '${assetClassDisplay}'`;

        return `
            <tr>
                <td>${item.name} <br><span style="font-size: 0.8em; color: #777;">(${assetClassDisplay})</span></td>
                <td>${valueDisplay}</td>
                <td>${ratio}%</td>
                <td>
                    <button class="action-btn" onclick="openItemModal(${editParams})">수정</button>
                    <button class="action-btn" onclick="removeItem(${account.id}, '${item.name.replace(/'/g, "\\'")}')">삭제</button>
                </td>
            </tr>
        `;
    }).join('') : `<tr><td colspan="4" style="text-align: center; color: #999;">등록된 종목이 없습니다.</td></tr>`;

    // 계좌 카드 전체 HTML (차트 탭 영역 추가)
    const cardHtml = `
        <div class="card account-card" id="account-${account.id}">
            <div class="account-header">
                <h3>${account.name}</h3>
                <div>
                    <span class="account-value">${formatCurrency(total)}</span>
                    <button class="action-btn" onclick="openItemModal(${account.id}, '${account.name.replace(/'/g, "\\'")}')">종목 추가</button>
                    <button class="action-btn" onclick="openAccountModal(${account.id}, '${account.name.replace(/'/g, "\\'")}')">이름 수정</button>
                    <button class="action-btn" onclick="removeAccount(${account.id})">계좌 삭제</button>
                </div>
            </div>
            
            <div class="chart-tabs" id="acc-tabs-${account.id}">
                <button class="tab-btn active" data-chart-type="item" data-account-id="${account.id}">종목별 비중</button>
                <button class="tab-btn" data-chart-type="asset" data-account-id="${account.id}">자산군별 비중</button>
                <button class="tab-btn" data-chart-type="currency" data-account-id="${account.id}">원화/달러 비중</button>
            </div>

            <div class="chart-wrapper active" id="acc-item-chart-wrapper-${account.id}">
                <div class="chart-container">
                    <canvas id="${itemChartId}"></canvas>
                </div>
            </div>

            <div class="chart-wrapper" id="acc-asset-chart-wrapper-${account.id}">
                <div class="chart-container">
                    <canvas id="${assetChartId}"></canvas>
                </div>
            </div>
            
            <div class="chart-wrapper" id="acc-currency-chart-wrapper-${account.id}">
                <div class="chart-container">
                    <canvas id="${currencyChartId}"></canvas>
                </div>
            </div>
            
            <div class="account-details item-list">
                <table>
                    <thead>
                        <tr>
                            <th>종목</th>
                            <th>가치 (원화 기준)</th>
                            <th>비중</th>
                            <th>관리</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsHtml}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    
    return { html: cardHtml, itemChartId, assetChartId, currencyChartId, account };
};

/**
 * UI 로직: 전체 UI 업데이트
 */
const updateUI = () => {
    const accountsContainer = document.getElementById('accounts-container');
    
    // 1. 환율 정보 업데이트
    document.getElementById('exchange-rate-display').textContent = `1 USD = ${formatCurrency(EXCHANGE_RATE)}`;

    // 2. 계좌 목록 업데이트 및 개별 차트 렌더링
    accountsContainer.innerHTML = '';
    if (accounts.length === 0) {
         accountsContainer.innerHTML = `
            <div class="card" style="grid-column: 1 / -1; text-align: center; padding: 50px;">
                <h2>👋 프로젝트 Stockfolio에 오신 것을 환영합니다!</h2>
                <p style="margin-top: 15px; color: #666;">
                    데이터는 브라우저에 **자동으로 저장**되고 불러와집니다. 우측 상단의 
                    **'+ 새 계좌 추가'** 버튼을 눌러 첫 번째 투자 계좌를 등록해보세요.
                </p>
            </div>
         `;
    } else {
        accounts.forEach(account => {
            const { html, itemChartId, assetChartId, currencyChartId, account: acc } = createAccountCard(account); 
            accountsContainer.insertAdjacentHTML('beforeend', html);
    
            // 개별 계좌 - 종목별 차트 렌더링
            const unsortedItemLabels = acc.items.map(item => item.name);
            const unsortedItemData = acc.items.map(item => getKrwValue(item));
            // ★ 종목별 차트 정렬
            const sortedItemData = sortChartData(unsortedItemLabels, unsortedItemData);
            renderPieChart(itemChartId, sortedItemData.labels, sortedItemData.data);

            // 개별 계좌 - 자산군별 차트 렌더링 (prepareAccountAssetChartData에서 이미 정렬됨)
            const assetData = prepareAccountAssetChartData(acc);
            renderPieChart(assetChartId, assetData.labels, assetData.data);
            
            // 개별 계좌 - 원화/달러 비중 차트 렌더링 (prepareCurrencyChartData에서 이미 정렬됨)
            const currencyData = prepareCurrencyChartData(acc);
            renderPieChart(currencyChartId, currencyData.labels, currencyData.data);
        });
        
        // 동적으로 추가된 개별 계좌 탭 이벤트 리스너 등록
        attachAccountChartTabListeners();
    }

    // 3. 통합 차트 렌더링 (prepare...ChartData에서 이미 정렬됨)
    const totalItemData = prepareTotalItemChartData();
    renderPieChart(totalItemData.canvasId, totalItemData.labels, totalItemData.data);
    
    const totalAssetData = prepareTotalAssetChartData();
    renderPieChart(totalAssetData.canvasId, totalAssetData.labels, totalAssetData.data);
    
    const totalCurrencyData = prepareCurrencyChartData();
    renderPieChart(totalCurrencyData.canvasId, totalCurrencyData.labels, totalCurrencyData.data);

    // 4. 총 자산 업데이트
    document.getElementById('total-value').textContent = `총 자산: ${formatCurrency(calculateTotalPortfolioValue())}`;
};

/**
 * UI 로직: 개별 계좌 차트 탭 전환 기능 추가 
 */
const attachAccountChartTabListeners = () => {
    document.querySelectorAll('.account-card .tab-btn').forEach(tab => {
        tab.addEventListener('click', () => {
            const accountId = tab.dataset.accountId;
            const chartType = tab.dataset.chartType; // 'item', 'asset', 'currency'
            const container = document.getElementById(`account-${accountId}`);
            
            // 탭 버튼 활성화 상태 변경
            container.querySelectorAll('.tab-btn').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            let targetCanvasId = '';

            // 차트 영역 표시/숨김
            container.querySelectorAll('.chart-wrapper').forEach(wrapper => {
                const wrapperId = wrapper.id;
                let isActive = false;
                
                if (chartType === 'item' && wrapperId === `acc-item-chart-wrapper-${accountId}`) {
                    isActive = true;
                    targetCanvasId = `chart-item-acc-${accountId}`;
                } else if (chartType === 'asset' && wrapperId === `acc-asset-chart-wrapper-${accountId}`) {
                    isActive = true;
                    targetCanvasId = `chart-asset-acc-${accountId}`;
                } else if (chartType === 'currency' && wrapperId === `acc-currency-chart-wrapper-${accountId}`) {
                    isActive = true;
                    targetCanvasId = `chart-currency-acc-${accountId}`;
                }

                if (isActive) {
                    wrapper.classList.add('active');
                } else {
                    wrapper.classList.remove('active');
                }
            });

            if (charts[targetCanvasId]) {
                setTimeout(() => {
                    charts[targetCanvasId].resize();
                }, 100); 
            }
        });
    });
};


// ----------------------------------------------------
// 이벤트 핸들러 및 모달 관리 (데이터 변경 시 자동 저장)
// ----------------------------------------------------

// DOM 요소
const accountModal = document.getElementById('account-modal');
const itemModal = document.getElementById('item-modal');
const addAccountBtn = document.getElementById('add-account-btn');

const accountForm = document.getElementById('account-form');
const itemForm = document.getElementById('item-form');
const exchangeRateInput = document.getElementById('exchange-rate-input');

// 데이터 관리 버튼 DOM
const exportDataBtn = document.getElementById('export-data-btn');
const importDataBtn = document.getElementById('import-data-btn');
const importFileInput = document.getElementById('import-file-input');


// ********** 통합 차트 탭 전환 기능 (이전과 동일) **********
const totalChartTabs = document.querySelectorAll('.card.summary-card .tab-btn');
const totalChartWrappers = document.querySelectorAll('.card.summary-card .chart-wrapper');

totalChartTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        const type = tab.dataset.chartType; 
        let targetCanvasId = '';

        totalChartTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        totalChartWrappers.forEach(wrapper => {
            const wrapperId = wrapper.id;
            let isActive = false;
            
            if (type === 'account-item' && wrapperId === 'account-item-chart-wrapper') {
                isActive = true;
                targetCanvasId = 'total-portfolio-chart';
            } else if (type === 'asset-class' && wrapperId === 'asset-class-chart-wrapper') {
                isActive = true;
                targetCanvasId = 'total-asset-chart';
            } else if (type === 'currency' && wrapperId === 'currency-chart-wrapper') {
                isActive = true;
                targetCanvasId = 'total-currency-chart';
            }

            if (isActive) {
                wrapper.classList.add('active');
            } else {
                wrapper.classList.remove('active');
            }
        });
        
        if (charts[targetCanvasId]) {
             setTimeout(() => {
                charts[targetCanvasId].resize();
            }, 100); 
        }
    });
});

// ********** 데이터 관리 이벤트 리스너 **********
exportDataBtn.onclick = exportData;

importDataBtn.onclick = () => importFileInput.click();
importFileInput.onchange = importData;


// ********** 환율 관리 함수 **********
const updateExchangeRate = () => {
    const newRate = parseInt(exchangeRateInput.value);
    if (newRate >= 1) { 
        EXCHANGE_RATE = newRate;
        updateUI(); 
        saveDataToLocalStorage(); // 환율 변경 시 자동 저장
    } else {
        alert('유효한 (1원 이상의) 환율을 입력해주세요.');
        exchangeRateInput.value = EXCHANGE_RATE;
    }
};

exchangeRateInput.onchange = updateExchangeRate; 

// ********** 모달 및 폼 핸들러 **********

// ... (openAccountModal, openItemModal, close-btn, window.onclick 함수는 이전과 동일)

const accountNameInput = document.getElementById('account-name');
const editAccountIdInput = document.getElementById('edit-account-id');
const accountModalTitle = document.getElementById('account-modal-title');
const accountFormButton = document.getElementById('account-form-button');

const openAccountModal = (accountId = null, accountName = null) => {
    accountNameInput.value = accountName || '';
    editAccountIdInput.value = accountId || '';
    accountModalTitle.textContent = accountId ? '계좌 이름 수정' : '새 계좌 정보 입력';
    accountFormButton.textContent = accountId ? '이름 변경' : '계좌 저장';
    accountModal.style.display = 'block';
};

addAccountBtn.onclick = () => openAccountModal();

const itemNameInput = document.getElementById('item-name');
const itemValueInput = document.getElementById('item-value');
const itemCurrencyInput = document.getElementById('item-currency');
const itemAssetClassInput = document.getElementById('item-asset-class');
const itemAccountIdInput = document.getElementById('item-account-id');
const originalItemNameInput = document.getElementById('original-item-name');
const itemModalTitle = document.getElementById('item-modal-title');
const itemFormButton = document.getElementById('item-form-button');

const openItemModal = (accountId, accountName, itemName = null, itemValue = null, currencyUnit = 'KRW', assetClass = '') => {
    itemAccountIdInput.value = accountId;
    itemNameInput.value = itemName || '';
    itemValueInput.value = itemValue || '';
    itemCurrencyInput.value = currencyUnit;
    itemAssetClassInput.value = assetClass || '';
    originalItemNameInput.value = itemName || '';
    itemModalTitle.textContent = itemName ? `${accountName} - 종목 수정` : `${accountName} 계좌에 종목 추가`;
    itemFormButton.textContent = itemName ? '종목 수정' : '종목 추가';
    itemModal.style.display = 'block';
};

document.querySelectorAll('.close-btn').forEach(btn => {
    btn.onclick = () => document.getElementById(btn.dataset.modal).style.display = 'none';
});

window.onclick = (event) => {
    if (event.target == accountModal) accountModal.style.display = 'none';
    if (event.target == itemModal) itemModal.style.display = 'none';
};

accountForm.onsubmit = (e) => {
    e.preventDefault();
    const accountId = editAccountIdInput.value;
    const newAccountName = accountNameInput.value.trim();

    if (!newAccountName) return;

    if (accountId) {
        const account = accounts.find(acc => acc.id === parseInt(accountId));
        if (account) account.name = newAccountName;
    } else {
        accounts.push({ id: Date.now(), name: newAccountName, items: [] });
    }

    accountModal.style.display = 'none';
    updateUI();
    saveDataToLocalStorage(); // 변경 시 자동 저장
};

itemForm.onsubmit = (e) => {
    e.preventDefault();
    const accountId = parseInt(document.getElementById('item-account-id').value);
    const itemName = document.getElementById('item-name').value.trim();
    const itemValue = parseFloat(document.getElementById('item-value').value);
    const itemCurrency = document.getElementById('item-currency').value;
    const itemAssetClass = document.getElementById('item-asset-class').value;
    const originalItemName = document.getElementById('original-item-name').value.trim();

    if (!itemName || itemValue <= 0 || !itemAssetClass) {
        alert('필수 정보를 정확히 입력하세요.');
        return;
    }

    const account = accounts.find(acc => acc.id === accountId);
    if (!account) return;

    const newItemData = { name: itemName, input_value: itemValue, currency_unit: itemCurrency, asset_class: itemAssetClass };

    if (originalItemName) {
        const itemIndex = account.items.findIndex(item => item.name === originalItemName);
        if (itemIndex > -1) account.items[itemIndex] = newItemData;
    } else {
        if (account.items.some(item => item.name === itemName)) {
            alert('이미 같은 이름의 종목이 존재합니다.');
            return;
        }
        account.items.push(newItemData);
    }

    itemModal.style.display = 'none';
    updateUI();
    saveDataToLocalStorage(); // 변경 시 자동 저장
};

const removeAccount = (accountId) => {
    const account = accounts.find(acc => acc.id === accountId);
    if (account && confirm(`정말로 "${account.name}" 계좌를 삭제하시겠습니까?`)) {
        accounts = accounts.filter(acc => acc.id !== accountId);
        updateUI();
        saveDataToLocalStorage(); // 변경 시 자동 저장
    }
};

const removeItem = (accountId, itemName) => {
    if (confirm(`정말로 "${itemName}" 종목을 삭제하시겠습니까?`)) {
        const account = accounts.find(acc => acc.id === accountId);
        if (account) {
            account.items = account.items.filter(item => item.name !== itemName);
            updateUI();
            saveDataToLocalStorage(); // 변경 시 자동 저장
        }
    }
};

// 초기 로드 시 UI 렌더링
window.onload = () => {
    loadDataFromLocalStorage();
    document.getElementById('exchange-rate-input').value = EXCHANGE_RATE;
};