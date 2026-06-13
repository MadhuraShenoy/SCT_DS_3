// App Logic - Bank Marketing Decision Tree Classifier

// Global state
let activeTab = 'overview';
let modelData = window.modelData || {};
let samples = modelData.samples || [];
let filteredSamples = [...samples];
let currentPage = 1;
const rowsPerPage = 10;

// Chart references to allow updates/destruction
let ageChartInstance = null;
let jobChartInstance = null;
let euriborChartInstance = null;
let importanceChartInstance = null;
let rocChartInstance = null;

// Initialize Dashboard
document.addEventListener('DOMContentLoaded', () => {
    if (!window.modelData) {
        console.error("Model data not loaded. Please ensure model_data.js is generated.");
        return;
    }
    
    initFormInputs();
    renderDecisionTree();
    initEDACharts();
    initPerformanceMetrics();
    initExplorerTable();
    
    // Set default values for form to ensure it has valid inputs
    loadDefaultPredictorValues();
});

// Tab Switcher
function switchTab(tabId) {
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.classList.remove('active');
    });
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    const targetPanel = document.getElementById(`panel-${tabId}`);
    if (targetPanel) {
        targetPanel.classList.add('active');
        activeTab = tabId;
        
        // Find matching tab button by checking onclick attribute
        const buttons = document.querySelectorAll('.tab-btn');
        buttons.forEach(btn => {
            if (btn.getAttribute('onclick').includes(`'${tabId}'`)) {
                btn.classList.add('active');
            }
        });
    }
}

// Populate Live Predictor Form options from metadata
function initFormInputs() {
    const cats = modelData.metadata.categorical;
    
    // Helper to populate select element
    const populateSelect = (elementId, optionsList) => {
        const select = document.getElementById(elementId);
        if (!select) return;
        select.innerHTML = '';
        optionsList.forEach(opt => {
            const el = document.createElement('option');
            el.value = opt;
            el.textContent = opt;
            select.appendChild(el);
        });
    };
    
    populateSelect('input-job', cats.job);
    populateSelect('input-marital', cats.marital);
    populateSelect('input-education', cats.education);
    populateSelect('input-default', cats.default);
    populateSelect('input-housing', cats.housing);
    populateSelect('input-loan', cats.loan);
    populateSelect('input-contact', cats.contact);
    populateSelect('input-month', cats.month);
    populateSelect('input-day_of_week', cats.day_of_week);
    populateSelect('input-poutcome', cats.poutcome);
    
    // Fill numeric inputs default hints
    const nums = modelData.metadata.numeric;
    document.getElementById('hint-age').textContent = `Range: ${nums.age.min} - ${nums.age.max} (Mean: ${Math.round(nums.age.mean)})`;
    document.getElementById('hint-campaign').textContent = `Range: ${nums.campaign.min} - ${nums.campaign.max} (Mean: ${nums.campaign.mean.toFixed(1)})`;
    document.getElementById('hint-previous').textContent = `Range: ${nums.previous.min} - ${nums.previous.max}`;
    document.getElementById('hint-euribor3m').textContent = `Range: ${nums.euribor3m.min.toFixed(2)} - ${nums.euribor3m.max.toFixed(2)} (Mean: ${nums.euribor3m.mean.toFixed(2)})`;
    document.getElementById('hint-emp_var_rate').textContent = `Range: ${nums['emp.var.rate'].min.toFixed(1)} - ${nums['emp.var.rate'].max.toFixed(1)}`;
    document.getElementById('hint-cons_price_idx').textContent = `Range: ${nums['cons.price.idx'].min.toFixed(2)} - ${nums['cons.price.idx'].max.toFixed(2)}`;
    document.getElementById('hint-cons_conf_idx').textContent = `Range: ${nums['cons.conf.idx'].min.toFixed(1)} - ${nums['cons.conf.idx'].max.toFixed(1)}`;
    document.getElementById('hint-nr_employed').textContent = `Range: ${nums['nr.employed'].min.toFixed(0)} - ${nums['nr.employed'].max.toFixed(0)}`;
}

// Load default median/mean values to predictor form
function loadDefaultPredictorValues() {
    const nums = modelData.metadata.numeric;
    document.getElementById('input-age').value = Math.round(nums.age.default);
    document.getElementById('input-campaign').value = Math.round(nums.campaign.default);
    document.getElementById('input-pdays').value = 999;
    document.getElementById('input-previous').value = Math.round(nums.previous.default);
    document.getElementById('input-euribor3m').value = nums.euribor3m.default.toFixed(3);
    document.getElementById('input-emp_var_rate').value = nums['emp.var.rate'].default.toFixed(1);
    document.getElementById('input-cons_price_idx').value = nums['cons.price.idx'].default.toFixed(3);
    document.getElementById('input-cons_conf_idx').value = nums['cons.conf.idx'].default.toFixed(1);
    document.getElementById('input-nr_employed').value = nums['nr.employed'].default.toFixed(1);
}

// Compute EDA stats and plot Chart.js figures
function initEDACharts() {
    // 1. Age Success Chart (Group continuous age values)
    const ageBins = { '< 30': { total: 0, yes: 0 }, '30 - 39': { total: 0, yes: 0 }, '40 - 49': { total: 0, yes: 0 }, '50 - 59': { total: 0, yes: 0 }, '60+': { total: 0, yes: 0 } };
    
    samples.forEach(s => {
        let bin = '60+';
        if (s.age < 30) bin = '< 30';
        else if (s.age < 40) bin = '30 - 39';
        else if (s.age < 50) bin = '40 - 49';
        else if (s.age < 60) bin = '50 - 59';
        
        ageBins[bin].total++;
        if (s.y === 'yes') ageBins[bin].yes++;
    });
    
    const ageLabels = Object.keys(ageBins);
    const ageSuccessRates = ageLabels.map(l => ageBins[l].total > 0 ? (ageBins[l].yes / ageBins[l].total) * 100 : 0);
    
    const ctxAge = document.getElementById('chart-age-success').getContext('2d');
    ageChartInstance = new Chart(ctxAge, {
        type: 'bar',
        data: {
            labels: ageLabels,
            datasets: [{
                label: 'Subscription Rate (%)',
                data: ageSuccessRates,
                backgroundColor: 'rgba(6, 182, 212, 0.6)',
                borderColor: '#06b6d4',
                borderWidth: 2,
                borderRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8', callback: value => value + '%' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });

    // 2. Job Success Chart
    const jobStats = {};
    samples.forEach(s => {
        if (!jobStats[s.job]) jobStats[s.job] = { total: 0, yes: 0 };
        jobStats[s.job].total++;
        if (s.y === 'yes') jobStats[s.job].yes++;
    });
    
    const jobLabels = Object.keys(jobStats).sort((a,b) => {
        const rateA = jobStats[a].yes / jobStats[a].total;
        const rateB = jobStats[b].yes / jobStats[b].total;
        return rateB - rateA; // Sort descending success rate
    });
    
    const jobSuccessRates = jobLabels.map(l => (jobStats[l].yes / jobStats[l].total) * 100);

    const ctxJob = document.getElementById('chart-job-success').getContext('2d');
    jobChartInstance = new Chart(ctxJob, {
        type: 'bar',
        data: {
            labels: jobLabels,
            datasets: [{
                label: 'Subscription Rate (%)',
                data: jobSuccessRates,
                backgroundColor: 'rgba(16, 185, 129, 0.6)',
                borderColor: '#10b981',
                borderWidth: 2,
                borderRadius: 6
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8', callback: value => value + '%' }
                },
                y: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });

    // 3. Euribor success chart (Economic Environment indicator)
    // Euribor ranges: < 1.0, 1.0 - 2.0, 2.0 - 3.0, 3.0 - 4.0, > 4.0
    const euriborBins = { '< 1.5': { total: 0, yes: 0 }, '1.5 - 3.0': { total: 0, yes: 0 }, '3.0 - 4.5': { total: 0, yes: 0 }, '> 4.5': { total: 0, yes: 0 } };
    samples.forEach(s => {
        let bin = '> 4.5';
        if (s.euribor3m < 1.5) bin = '< 1.5';
        else if (s.euribor3m < 3.0) bin = '1.5 - 3.0';
        else if (s.euribor3m < 4.5) bin = '3.0 - 4.5';
        
        euriborBins[bin].total++;
        if (s.y === 'yes') euriborBins[bin].yes++;
    });
    
    const euriborLabels = Object.keys(euriborBins);
    const euriborSuccessRates = euriborLabels.map(l => euriborBins[l].total > 0 ? (euriborBins[l].yes / euriborBins[l].total) * 100 : 0);
    const euriborSampleCounts = euriborLabels.map(l => euriborBins[l].total);

    const ctxEur = document.getElementById('chart-euribor-success').getContext('2d');
    euriborChartInstance = new Chart(ctxEur, {
        type: 'line',
        data: {
            labels: euriborLabels,
            datasets: [
                {
                    label: 'Subscription Rate (%)',
                    data: euriborSuccessRates,
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.3,
                    yAxisID: 'y'
                },
                {
                    label: 'Sample Clients Evaluated',
                    data: euriborSampleCounts,
                    type: 'bar',
                    backgroundColor: 'rgba(255, 255, 255, 0.05)',
                    borderColor: 'rgba(255, 255, 255, 0.1)',
                    borderWidth: 1,
                    yAxisID: 'y1',
                    borderRadius: 4
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    position: 'left',
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8', callback: value => value + '%' }
                },
                y1: {
                    position: 'right',
                    grid: { drawOnChartArea: false },
                    ticks: { color: '#64748b' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8' }
                }
            },
            plugins: {
                legend: {
                    labels: { color: '#f8fafc' }
                }
            }
        }
    });
}

// Build decision tree recursively in HTML
function renderDecisionTree() {
    const container = document.getElementById('tree-container');
    if (!container || !modelData.tree) return;
    
    container.innerHTML = '';
    const rootNodeHtml = buildTreeNodeHtml(modelData.tree);
    container.appendChild(rootNodeHtml);
}

function buildTreeNodeHtml(node) {
    const nodeWrapper = document.createElement('div');
    nodeWrapper.className = 'tree-node-wrapper';
    
    const nodeElement = document.createElement('div');
    nodeElement.className = 'tree-node';
    nodeElement.id = `tree-node-${node.node_id}`;
    
    const card = document.createElement('div');
    card.id = `node-card-${node.node_id}`;
    
    if (node.type === 'split') {
        card.className = 'node-card split-node';
        
        const questionEl = document.createElement('div');
        questionEl.className = 'node-question';
        questionEl.textContent = node.question;
        
        const sampleEl = document.createElement('div');
        sampleEl.className = 'node-metrics';
        sampleEl.textContent = `Samples: ${node.n_samples}`;
        
        card.appendChild(questionEl);
        card.appendChild(sampleEl);
        nodeElement.appendChild(card);
        
        // Render children
        const childrenContainer = document.createElement('div');
        childrenContainer.className = 'node-children';
        
        const leftHtml = buildTreeNodeHtml(node.left);
        const rightHtml = buildTreeNodeHtml(node.right);
        
        childrenContainer.appendChild(leftHtml);
        childrenContainer.appendChild(rightHtml);
        
        nodeElement.appendChild(childrenContainer);
    } else {
        // Leaf Node
        const isYes = node.prediction === 'yes';
        card.className = `node-card leaf-node ${isYes ? 'leaf-yes' : 'leaf-no'}`;
        
        const outcomeEl = document.createElement('div');
        outcomeEl.className = `node-outcome ${isYes ? 'outcome-yes' : 'outcome-no'}`;
        outcomeEl.textContent = isYes ? 'Predict: YES' : 'Predict: NO';
        
        const detailsEl = document.createElement('div');
        detailsEl.className = 'node-metrics';
        detailsEl.innerHTML = `Probability: ${(node.probability * 100).toFixed(1)}%<br>Samples: ${node.n_samples}`;
        
        card.appendChild(outcomeEl);
        card.appendChild(detailsEl);
        nodeElement.appendChild(card);
    }
    
    nodeWrapper.appendChild(nodeElement);
    return nodeWrapper;
}

// Populate model metrics cards and charts
function initPerformanceMetrics() {
    const metrics = modelData.metrics;
    
    document.getElementById('perf-accuracy').textContent = (metrics.accuracy * 100).toFixed(2) + '%';
    document.getElementById('perf-precision').textContent = (metrics.precision * 100).toFixed(2) + '%';
    document.getElementById('perf-recall').textContent = (metrics.recall * 100).toFixed(2) + '%';
    document.getElementById('perf-f1').textContent = metrics.f1.toFixed(3);
    
    // Confusion Matrix
    document.getElementById('cm-tn').textContent = metrics.confusion_matrix.tn.toLocaleString();
    document.getElementById('cm-fp').textContent = metrics.confusion_matrix.fp.toLocaleString();
    document.getElementById('cm-fn').textContent = metrics.confusion_matrix.fn.toLocaleString();
    document.getElementById('cm-tp').textContent = metrics.confusion_matrix.tp.toLocaleString();
    
    // Feature Importance Plot
    const importances = modelData.feature_importances;
    // Show top 10 features to keep it clean
    const topImportances = importances.slice(0, 10);
    const impLabels = topImportances.map(i => i.feature);
    const impValues = topImportances.map(i => i.importance);
    
    const ctxImp = document.getElementById('chart-feature-importance').getContext('2d');
    importanceChartInstance = new Chart(ctxImp, {
        type: 'bar',
        data: {
            labels: impLabels,
            datasets: [{
                label: 'Relative Gini Importance',
                data: impValues,
                backgroundColor: 'rgba(6, 182, 212, 0.6)',
                borderColor: '#06b6d4',
                borderWidth: 2,
                borderRadius: 6
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    beginAtZero: true,
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' }
                },
                y: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { size: 10 } }
                }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
    
    // ROC Curve Plot
    const roc = metrics.roc;
    const ctxRoc = document.getElementById('chart-roc').getContext('2d');
    rocChartInstance = new Chart(ctxRoc, {
        type: 'line',
        data: {
            datasets: [
                {
                    label: 'Decision Tree ROC (AUC = ' + roc.auc.toFixed(3) + ')',
                    data: roc.fpr.map((fpr, i) => ({ x: fpr, y: roc.tpr[i] })),
                    borderColor: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.05)',
                    borderWidth: 3,
                    fill: true,
                    pointRadius: 1,
                    pointHoverRadius: 5
                },
                {
                    label: 'Random Guess Reference',
                    data: [{x: 0, y: 0}, {x: 1, y: 1}],
                    borderColor: 'rgba(255, 255, 255, 0.15)',
                    borderDash: [5, 5],
                    borderWidth: 1.5,
                    fill: false,
                    pointRadius: 0
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    type: 'linear',
                    position: 'bottom',
                    title: { display: true, text: 'False Positive Rate (FPR)', color: '#f8fafc' },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' },
                    min: 0,
                    max: 1
                },
                y: {
                    title: { display: true, text: 'True Positive Rate (TPR / Sensitivity)', color: '#f8fafc' },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8' },
                    min: 0,
                    max: 1
                }
            },
            plugins: {
                legend: {
                    labels: { color: '#f8fafc' }
                }
            }
        }
    });
}

// Live Predictor Logic
const form = document.getElementById('predictor-form');
form.addEventListener('submit', (e) => {
    e.preventDefault();
    
    // Clear highlights on tree diagram
    document.querySelectorAll('.node-card').forEach(c => {
        c.classList.remove('active-path');
    });
    
    // Get form inputs as a key-value dictionary
    const formData = new FormData(form);
    const clientData = {};
    for (let [key, val] of formData.entries()) {
        // Attempt to parse float/numeric
        if (val !== '' && !isNaN(val)) {
            clientData[key] = parseFloat(val);
        } else {
            clientData[key] = val;
        }
    }
    
    // Perform tree traversal
    const pathSteps = [];
    const predictionResult = traverseTree(modelData.tree, clientData, pathSteps);
    
    // Update results display
    document.getElementById('result-placeholder').style.display = 'none';
    document.getElementById('result-display').style.display = 'block';
    
    // Prediction Outcome Card
    const outcomeEl = document.getElementById('prediction-outcome');
    const gaugeCard = document.getElementById('prediction-gauge-card');
    const probPctEl = document.getElementById('prediction-prob-pct');
    const probFillEl = document.getElementById('prediction-prob-fill');
    
    const probPct = (predictionResult.probability * 100).toFixed(1) + '%';
    probPctEl.textContent = probPct;
    probFillEl.style.width = probPct;
    
    if (predictionResult.prediction === 'yes') {
        outcomeEl.textContent = 'Predicted: WILL SUBSCRIBE';
        outcomeEl.className = 'prediction-outcome outcome-yes';
        gaugeCard.style.borderLeft = '6px solid var(--color-success)';
    } else {
        outcomeEl.textContent = 'Predicted: WILL NOT SUBSCRIBE';
        outcomeEl.className = 'prediction-outcome outcome-no';
        gaugeCard.style.borderLeft = '6px solid var(--color-danger)';
    }
    
    // Render steps
    const stepList = document.getElementById('decision-path-steps');
    stepList.innerHTML = '';
    
    pathSteps.forEach((step, idx) => {
        const item = document.createElement('div');
        item.className = 'step-item active-step';
        
        const num = document.createElement('span');
        num.className = 'step-number';
        num.textContent = `Node ${step.node_id}:`;
        
        const desc = document.createElement('span');
        desc.className = 'step-desc';
        desc.textContent = step.description;
        
        const evalEl = document.createElement('div');
        if (step.is_leaf) {
            evalEl.className = 'step-eval';
            evalEl.innerHTML = `Reached terminal leaf node. Prediction rate: <strong>${(step.probability * 100).toFixed(1)}%</strong>`;
        } else {
            evalEl.className = `step-eval ${step.eval_result ? 'true-eval' : 'false-eval'}`;
            evalEl.innerHTML = `Condition evaluated to <strong>${step.eval_result ? 'YES (Left Branch)' : 'NO (Right Branch)'}</strong>`;
        }
        
        item.appendChild(num);
        item.appendChild(desc);
        item.appendChild(evalEl);
        stepList.appendChild(item);
        
        // Highlight this card in the Decision Tree tab
        const treeCard = document.getElementById(`node-card-${step.node_id}`);
        if (treeCard) {
            treeCard.classList.add('active-path');
        }
    });
});

// Traverses the nested JSON decision tree
function traverseTree(node, clientData, steps) {
    if (node.type === 'leaf') {
        steps.push({
            node_id: node.node_id,
            is_leaf: true,
            description: `Leaf prediction: ${node.prediction.toUpperCase()}`,
            probability: node.probability
        });
        return node;
    }
    
    const featureName = node.feature;
    const threshold = node.threshold;
    
    // Check if the split feature is one-hot encoded
    const isOneHotSplit = featureName.includes('_');
    let clientVal = 0.0;
    let description = '';
    
    if (isOneHotSplit) {
        // e.g. job_retired. Extract raw feature key and category val
        const idx = featureName.indexOf('_');
        const origCol = featureName.substring(0, idx);
        const splitVal = featureName.substring(idx + 1);
        
        // Compare client input value with the split category
        const clientValRaw = clientData[origCol];
        clientVal = (clientValRaw === splitVal) ? 1.0 : 0.0;
        
        description = `Check categorical condition: ${node.question} (Client profile has ${origCol} = '${clientValRaw}')`;
    } else {
        // Numeric split, e.g., euribor3m
        clientVal = clientData[featureName];
        description = `Check numerical condition: ${node.question} (Client profile value = ${clientVal})`;
    }
    
    // In scikit-learn:
    // Left branch is taken if value <= threshold (True)
    // Right branch is taken if value > threshold (False)
    const conditionMet = (clientVal <= threshold);
    
    steps.push({
        node_id: node.node_id,
        is_leaf: false,
        description: description,
        eval_result: conditionMet
    });
    
    const nextNode = conditionMet ? node.left : node.right;
    return traverseTree(nextNode, clientData, steps);
}

// Data Explorer Logic
function initExplorerTable() {
    renderTable();
}

function renderTable() {
    const tbody = document.getElementById('table-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    const startIdx = (currentPage - 1) * rowsPerPage;
    const endIdx = Math.min(startIdx + rowsPerPage, filteredSamples.length);
    
    const pageRows = filteredSamples.slice(startIdx, endIdx);
    
    if (pageRows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="13" style="text-align: center;">No matching clients found.</td></tr>';
        document.getElementById('pagination-info').textContent = 'Showing 0 to 0 of 0 entries';
        document.getElementById('btn-prev').disabled = true;
        document.getElementById('btn-next').disabled = true;
        return;
    }
    
    pageRows.forEach(row => {
        const tr = document.createElement('tr');
        
        // Define columns
        const cols = [
            row.age,
            row.job,
            row.marital,
            row.education,
            row.default,
            row.housing,
            row.loan,
            row.poutcome,
            row.euribor3m.toFixed(3),
            row['emp.var.rate'].toFixed(1),
            `<span class="${row.y === 'yes' ? 'badge-yes' : 'badge-no'}">${row.y.toUpperCase()}</span>`,
            `<span class="${row.predicted_y === 'yes' ? 'badge-yes' : 'badge-no'}">${row.predicted_y.toUpperCase()} (${(row.prediction_probability * 100).toFixed(0)}%)</span>`,
            `<button class="load-btn" onclick="loadClientIntoPredictor('${row.age}', '${row.job}', '${row.marital}', '${row.education}', '${row.default}', '${row.housing}', '${row.loan}', '${row.contact}', '${row.month}', '${row.day_of_week}', '${row.campaign}', '${row.pdays}', '${row.previous}', '${row.poutcome}', '${row.euribor3m}', '${row['emp.var.rate']}', '${row['cons.price.idx']}', '${row['cons.conf.idx']}', '${row['nr.employed']}')">Load 🔮</button>`
        ];
        
        cols.forEach((colVal, idx) => {
            const td = document.createElement('td');
            td.innerHTML = colVal;
            tr.appendChild(td);
        });
        
        tbody.appendChild(tr);
    });
    
    // Update pagination labels
    document.getElementById('pagination-info').textContent = `Showing ${startIdx + 1} to ${endIdx} of ${filteredSamples.length} entries`;
    document.getElementById('btn-prev').disabled = (currentPage === 1);
    document.getElementById('btn-next').disabled = (endIdx >= filteredSamples.length);
}

function changePage(direction) {
    currentPage += direction;
    renderTable();
}

function handleExplorerSearch() {
    const query = document.getElementById('explorer-search').value.toLowerCase();
    const filterY = document.getElementById('explorer-filter-y').value;
    
    applyFilters(query, filterY);
}

function handleExplorerFilter() {
    const query = document.getElementById('explorer-search').value.toLowerCase();
    const filterY = document.getElementById('explorer-filter-y').value;
    
    applyFilters(query, filterY);
}

function applyFilters(query, filterY) {
    filteredSamples = samples.filter(s => {
        // Text search matching job, marital, education
        const textMatches = (
            s.job.toLowerCase().includes(query) ||
            s.marital.toLowerCase().includes(query) ||
            s.education.toLowerCase().includes(query)
        );
        
        // Subscription filter
        const yMatches = (filterY === 'all' || s.y === filterY);
        
        return textMatches && yMatches;
    });
    
    currentPage = 1;
    renderTable();
}

// Action button from table to populate form and simulate
function loadClientIntoPredictor(age, job, marital, education, defaultCredit, housing, loan, contact, month, dayOfWeek, campaign, pdays, previous, poutcome, euribor3m, empVarRate, consPriceIdx, consConfIdx, nrEmployed) {
    // Populate form fields
    document.getElementById('input-age').value = age;
    document.getElementById('input-job').value = job;
    document.getElementById('input-marital').value = marital;
    document.getElementById('input-education').value = education;
    document.getElementById('input-default').value = defaultCredit;
    document.getElementById('input-housing').value = housing;
    document.getElementById('input-loan').value = loan;
    document.getElementById('input-contact').value = contact;
    document.getElementById('input-month').value = month;
    document.getElementById('input-day_of_week').value = dayOfWeek;
    document.getElementById('input-campaign').value = campaign;
    document.getElementById('input-pdays').value = pdays;
    document.getElementById('input-previous').value = previous;
    document.getElementById('input-poutcome').value = poutcome;
    document.getElementById('input-euribor3m').value = parseFloat(euribor3m).toFixed(3);
    document.getElementById('input-emp_var_rate').value = parseFloat(empVarRate).toFixed(1);
    document.getElementById('input-cons_price_idx').value = parseFloat(consPriceIdx).toFixed(3);
    document.getElementById('input-cons_conf_idx').value = parseFloat(consConfIdx).toFixed(1);
    document.getElementById('input-nr_employed').value = parseFloat(nrEmployed).toFixed(1);
    
    // Switch to simulator tab
    switchTab('predictor');
    
    // Trigger submit on form programmatically
    document.getElementById('predictor-form').dispatchEvent(new Event('submit'));
}
window.loadClientIntoPredictor = loadClientIntoPredictor; // Expose to global scope for HTML inline calls
window.switchTab = switchTab;
window.changePage = changePage;
window.handleExplorerSearch = handleExplorerSearch;
window.handleExplorerFilter = handleExplorerFilter;
