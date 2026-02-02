// ============================================================================
// STATE & DOM ELEMENTS
// ============================================================================

let isProcessing = false;
let currentValidationData = null;
let emailConfig = {
    to: '',
    subject: 'Query Results',
    body: 'Please find the query results attached.'
};

const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');
const chatContainer = document.getElementById('chatContainer');
const plannerSteps = document.getElementById('plannerSteps');
const sqlOutput = document.getElementById('sqlOutput');
const resultsContainer = document.getElementById('resultsContainer');

// ============================================================================
// EVENT LISTENERS
// ============================================================================

sendBtn.addEventListener('click', handleUserRequest);
userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleUserRequest();
});

// Modal backdrop click handler
document.addEventListener('DOMContentLoaded', function () {
    const modal = document.getElementById('validationModal');
    if (modal) {
        modal.addEventListener('click', function (event) {
            if (event.target === modal) {
                closeValidationModal();
            }
        });
    }
});

// ============================================================================
// MAIN REQUEST HANDLER
// ============================================================================

/**
 * Main handler for user request.
 * Orchestrates the planner, SQL generation, execution, and validation steps.
 */
async function handleUserRequest() {
    const userRequest = userInput.value.trim();
    if (!userRequest || isProcessing) return;

    isProcessing = true;
    sendBtn.disabled = true;

    // Clear previous results
    resetPanels();
    addMessage(userRequest, 'user');
    userInput.value = '';

    try {
        // Step 1: Call Planner to get steps
        let steps = [];
        let plannerResponse = await callPlannerAPI(userRequest);
        plannerResponse = JSON.parse(plannerResponse.planner_steps);
        steps = plannerResponse.steps || [];

        // Render planning steps
        if (steps.length > 0) {
            for (let i = 0; i < steps.length; i++) {
                addStep(i + 1, steps[i]);
            }
        }

        document.querySelector('.planner-badge').textContent = 'Completed';
        document.querySelector('.planner-badge').style.background = '#025702';
        document.querySelector('.planner-badge').style.color = '#fff';


        document.querySelector('.executer-badge').textContent = 'Running';
        document.querySelector('.executer-badge').style.background = 'rgba(247, 37, 133, 0.2)';
        document.querySelector('.executer-badge').style.color = 'var(--accent)';

        // Step 2-N: Execute each step sequentially
        if (steps.length > 0) {
            for (let i = 0; i < steps.length; i++) {
                await delay(300);

                // Auto-collapse all previous steps, keep current step expanded
                collapseAllStepsExcept(i + 1);

                const stepElement = document.querySelector('.step-' + (i + 1));
                if (stepElement) {
                    stepElement.classList.add('running');
                }

                let result = null;

                try {
                    if (i === 0) {
                        // Step 1: Generate SQL Query
                        result = await getRequestStatus('GENERATE_QUERY', userRequest);
                    } else if (i === 1) {
                        // Step 2: Validate Query
                        result = await getRequestStatus('VALIDATE_QUERY', sqlOutput.textContent);
                    } else if (i === 2) {
                        // Step 3: Execute SQL Query
                        result = await getRequestStatus('EXECUTE_QUERY', sqlOutput.textContent);
                    } else if (i === 3) {
                        // Step 4: Send Email Results
                        result = await sendEmailWithResults(result, userRequest);
                    }
                } catch (stepError) {
                    console.error(`Step ${i + 1} Error:`, stepError);
                    result = { error: stepError.message };
                }

                // Update step with result
                await handleStepResult(result, i);

                // Mark step as complete
                const stepEl = document.querySelector('.step-' + (i + 1));
                if (stepEl) {
                    stepEl.classList.remove('running');
                    updateBadgeStatus('.step-' + (i + 1) + ' .badge', '✓', '#4cc9f0');
                    const icon = stepEl.querySelector('.collapse-icon');
                    if (icon) icon.textContent = '▼';
                }
            }

            document.querySelector('.executer-badge').textContent = 'Completed';
            document.querySelector('.executer-badge').style.background = '#025702';
            document.querySelector('.executer-badge').style.color = '#fff';
        }

        isProcessing = false;
        sendBtn.disabled = false;

    } catch (error) {
        console.error("Error in handleUserRequest:", error);
        addMessage("Error: " + error.message, 'system');
        isProcessing = false;
        sendBtn.disabled = false;
    }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Add a message to the chat container.
 * @param {string} text - Message text
 * @param {string} type - Message type (user, system, assistant)
 */
function addMessage(text, type) {
    const div = document.createElement('div');
    div.className = `message ${type}-message`;
    div.textContent = text;
    chatContainer.appendChild(div);
    chatContainer.scrollTop = chatContainer.scrollHeight;
}

/**
 * Reset all panels to initial state.
 */
/**
 * Reset all panels to initial state.
 */
function resetPanels() {
    plannerSteps.innerHTML = '';
    sqlOutput.textContent = '';
    resultsContainer.innerHTML = '';

    document.querySelector('.planner-badge').textContent = 'Thinking';
    document.querySelector('.planner-badge').style.background = 'rgba(247, 37, 133, 0.2)';
    document.querySelector('.planner-badge').style.color = 'var(--accent)';
    document.querySelector('.executer-badge').textContent = 'Idle';
    document.querySelector('.executer-badge').style.background = 'rgba(76, 201, 240, 0.2)';
    document.querySelector('.executer-badge').style.color = 'var(--primary)';
    removeSectionCollapse(document.querySelector('#generativeSQL .section-header'));
    removeSectionCollapse(document.querySelector('#results .section-header'));
    removeSectionCollapse(document.querySelector('#ValidationResults .section-header'));
    document.getElementById('generativeSQL').style.display = 'none';
    document.getElementById('results').style.display = 'none';
    document.getElementById('ValidationResults').style.display = 'none';
}
/**
 * Utility delay function.
 * @param {number} ms - Milliseconds to delay
 */
function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Add a step card to the planner.
 * @param {number} stepNum - Step number
 * @param {object} step - Step object with description and details
 */
function addStep(stepNum, step) {
    const stepDiv = document.createElement('div');
    stepDiv.className = `step-card step-${stepNum}`;
    stepDiv.id = `step-${stepNum}`;

    stepDiv.innerHTML = `
        <div class="step-header">
            <div style="display: flex; align-items: center; gap: 10px;">
                <span class="badge">${stepNum}</span>
                <div>
                    <div class="step-title">Step ${stepNum}</div>
                    <span>${step.description}</span>
                </div>
            </div>
            <span class="collapse-icon">▶</span>
        </div>
        <div class="step-content">
            <p>Processing...</p>
        </div>
    `;

    const header = stepDiv.querySelector('.step-header');
    header.addEventListener('click', () => {
        const content = stepDiv.querySelector('.step-content');
        const icon = stepDiv.querySelector('.collapse-icon');
        content.classList.toggle('collapsed');
        icon.textContent = content.classList.contains('collapsed') ? '▶' : '▼';
    });

    plannerSteps.appendChild(stepDiv);
}

/**
 * Update badge status with text and background color.
 * @param {string} selector - CSS selector for the badge
 * @param {string} text - Badge text
 * @param {string} background - Badge background color
 */
function updateBadgeStatus(selector, text, background) {
    const badge = document.querySelector(selector);
    if (badge) {
        badge.textContent = text;
        badge.style.background = background;
    }
}

/**
 * Collapse all steps except the specified one.
 * @param {number} exceptIndex - Step number to keep expanded
 */
function collapseAllStepsExcept(exceptIndex) {
    const allStepHeaders = document.querySelectorAll('.step-header');
    allStepHeaders.forEach((header, index) => {
        const stepCard = header.closest('.step-card');
        const content = stepCard.querySelector('.step-content');
        const icon = header.querySelector('.collapse-icon');

        if (index + 1 !== exceptIndex && content) {
            content.classList.add('collapsed');
            if (icon) icon.textContent = '▶';
        } else if (index + 1 === exceptIndex && content) {
            content.classList.remove('collapsed');
            if (icon) icon.textContent = '▼';
        }
    });
}

/**
 * Toggle collapse state for a section.
 * @param {HTMLElement} header - The section header element
 */
function toggleSectionCollapse(header) {
    const section = header.closest('.collapsible-section');
    if (!section) return;

    const content = section.querySelector('.section-content');
    const arrow = header.querySelector('.collapse-arrow');

    if (content) {
        content.classList.toggle('collapsed');
    }
    if (arrow) {
        arrow.classList.toggle('collapsed');
    }
}


function removeSectionCollapse(header) {
    const section = header.closest('.collapsible-section');
    if (!section) return;

    const content = section.querySelector('.section-content');
    const arrow = header.querySelector('.collapse-arrow');

    if (content) {
        content.classList.remove('collapsed');
    }
    if (arrow) {
        arrow.classList.remove('collapsed');
    }
}

/**
 * Handle and render step results.
 * @param {object} data - Result data from API
 * @param {number} stepIndex - Index of the step
 */
async function handleStepResult(data, stepIndex) {
    if (!data) return;

    const stepContent = document.querySelector(`.step-${stepIndex + 1} .step-content`);
    if (!stepContent) return;

    if (stepIndex === 0 && data.generated_sql) {
        // SQL Generation step
        document.getElementById('generativeSQL').style.display = 'block';
        await typeWriter(data.generated_sql, sqlOutput);
        stepContent.textContent = 'SQL generated successfully';

    } else if (stepIndex === 1 && data.validation) {
        // Validation step
        await delay(500);
        document.getElementById('ValidationResults').style.display = 'block';
        document.querySelector('#generativeSQL .section-header').click(); // Auto-expand SQL section
        renderValidationResults(data);
        stepContent.textContent = 'Validation complete';
    } else if (stepIndex === 2 && data.results) {
        // Execution step
        await delay(500);
        document.getElementById('results').style.display = 'block';
        document.querySelector('#ValidationResults .section-header').click(); // Auto-expand SQL section
        renderResults(data.results);
        stepContent.textContent = `Executed successfully (${data.results.length} rows)`;
    } else if (stepIndex === 3 && data.message) {
        // Email step
        await delay(500);
        stepContent.innerHTML = `<div style="color: #24f072;">✓ ${data.message}</div>`;
        if (data.details) {
            stepContent.innerHTML += `<div style="margin-top: 10px; font-size: 0.9rem; color: var(--text-muted);">Sent to: ${data.details.to}</div>`;
        }
    } else if (data.error) {
        stepContent.textContent = `Error: ${data.error}`;
    }
}

function typeWriter(text, element) {
    return new Promise(resolve => {
        element.textContent = '';
        let i = 0;
        const speed = 15;

        function type() {
            if (i < text.length) {
                element.textContent += text.charAt(i);
                i++;
                setTimeout(type, speed);
            } else {
                // Syntax highlighting mock (simple replacement)
                highlightSQL(element);
                resolve();
            }
        }
        type();
    });
}

function highlightSQL(element) {
    let html = element.textContent;
    const keywords = ['SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'ORDER BY', 'LIMIT', 'GROUP BY', 'SUM', 'COUNT'];

    keywords.forEach(kw => {
        const regex = new RegExp(`\\b${kw}\\b`, 'g');
        html = html.replace(regex, `<span style="color: #ff79c6; font-weight: bold;">${kw}</span>`);
    });

    element.innerHTML = html;
}

/**
 * Render SQL query results as a table.
 * @param {Array} data - Array of result rows
 */
function renderResults(data) {
    if (!data || data.length === 0) {
        resultsContainer.innerHTML = '<div class="empty-state">No results found.</div>';
        return;
    }

    const table = document.createElement('table');
    const headers = Object.keys(data[0]);

    // Header
    const thead = document.createElement('thead');
    const trHead = document.createElement('tr');
    headers.forEach(h => {
        const th = document.createElement('th');
        th.textContent = h;
        trHead.appendChild(th);
    });
    thead.appendChild(trHead);
    table.appendChild(thead);

    // Body
    const tbody = document.createElement('tbody');
    data.forEach(row => {
        const tr = document.createElement('tr');
        headers.forEach(h => {
            const td = document.createElement('td');
            td.textContent = row[h];
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);

    // Store last results globally for dashboard rendering
    window.lastResults = data;

    // Controls (Open Dashboard)
    const controls = document.createElement('div');
    controls.style.display = 'flex';
    controls.style.justifyContent = 'flex-end';
    controls.style.gap = '10px';
    controls.style.margin = '8px 0';

    const openBtn = document.createElement('button');
    openBtn.textContent = 'Open Dashboard';
    openBtn.style.background = 'var(--primary)';
    openBtn.style.color = 'var(primary)';
    openBtn.style.border = 'none';
    openBtn.style.padding = '8px 12px';
    openBtn.style.borderRadius = '6px';
    openBtn.style.cursor = 'pointer';
    openBtn.style.width = '120px';
    openBtn.addEventListener('click', () => openResultsDashboard());

    controls.appendChild(openBtn);

    resultsContainer.innerHTML = '';
    resultsContainer.appendChild(controls);
    resultsContainer.appendChild(table);
}

/**
 * Open the results dashboard modal and render charts/cards
 */
function openResultsDashboard() {
    const modal = document.getElementById('resultsDashboardModal');
    if (!modal) return;
    modal.classList.add('show');

    const data = window.lastResults || [];
    renderDashboard(data);
}

function closeResultsDashboard() {
    const modal = document.getElementById('resultsDashboardModal');
    if (!modal) return;
    modal.classList.remove('show');
}

function renderDashboard(data) {
    const cardsRoot = document.getElementById('dashboardCards');
    const chartEl = document.getElementById('dashboardChart');
    if (!cardsRoot || !chartEl) return;

    // Clear previous
    cardsRoot.innerHTML = '';
    if (chartEl._chart) {
        chartEl._chart.destroy();
        chartEl._chart = null;
    }

    // Summary cards
    const rowCount = Array.isArray(data) ? data.length : 0;
    const keys = rowCount > 0 ? Object.keys(data[0]) : [];

    const cardInfo = [
        { title: 'Total Rows', value: rowCount },
        { title: 'Total Columns', value: keys.length }
    ];

    cardInfo.forEach(ci => {
        const c = document.createElement('div');
        c.className = 'dashboard-card';
        c.innerHTML = `<div class="card-title">${ci.title}</div><div class="card-value">${ci.value}</div>`;
        cardsRoot.appendChild(c);
    });

    // Build chart data: if numeric columns exist, pick first numeric column to chart counts
    if (rowCount > 0) {
        // Find numeric column
        const sample = data[0];
        let numericKey = null;
        for (const k of Object.keys(sample)) {
            if (typeof sample[k] === 'number') { numericKey = k; break; }
            // try to parse
            if (!isNaN(Number(sample[k]))) { numericKey = k; break; }
        }

        const labels = [];
        const values = [];

        if (numericKey) {
            data.forEach((r, i) => {
                labels.push(String(i + 1));
                values.push(Number(r[numericKey]));
            });
        } else {
            // fallback: use counts per row (1..n)
            data.forEach((r, i) => { labels.push(String(i + 1)); values.push(1); });
        }

        const ctx = chartEl.getContext('2d');
        const chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: numericKey || 'Rows',
                    data: values,
                    backgroundColor: 'rgba(76,201,240,0.6)'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                }
            }
        });
        chartEl._chart = chart;
    } else {
        // No data: show empty state
        chartEl.getContext('2d').clearRect(0, 0, chartEl.width, chartEl.height);
    }
}

function renderValidationResults(validationData) {
    const container = document.getElementById('validationResultsContainer');

    if (!validationData || !validationData.validation) {
        container.innerHTML = '<div class="empty-state">No validation results found.</div>';
        return;
    }

    const validation = validationData.validation;

    // Store validation data globally for modal
    currentValidationData = validation;

    // Create main validation wrapper
    const wrapper = document.createElement('div');
    wrapper.className = 'validation-wrapper';

    // Header with overall status and button
    const header = document.createElement('div');
    header.className = 'validation-header';

    const statusColor = validation.overall_status === 'PASS' ? '#24f072' : '#ff6b6b';
    const statusIcon = validation.overall_status === 'PASS' ? '✓' : '✗';

    header.innerHTML = `
        <div class="validation-status">
            <div class="status-badge" style="background-color: ${statusColor}; color: #0a0e17;">
                ${statusIcon}
            </div>
            <div class="status-info">
                <div class="status-title">Overall Status</div>
                <div class="status-value" style="color: ${statusColor}; font-weight: bold;">
                    ${validation.overall_status}
                </div>
            </div>
        </div>
        <button class="validation-summary-btn" style="white-space: nowrap;" onclick="openValidationModal()">
            View Rules
        </button>
    `;
    wrapper.appendChild(header);

    // Simple summary info
    const summary = document.createElement('div');
    summary.className = 'validation-summary-info';
    const passCount = validation.rules?.filter(r => (r.status || r.rule_status) === 'PASS').length || 0;
    const totalCount = validation.rules?.length || 0;
    summary.innerHTML = `
        <div style="padding: 1rem; text-align: center; color: var(--text-muted); font-size: 0.9rem;">
            ${passCount} of ${totalCount} rules passed
        </div>
    `;
    wrapper.appendChild(summary);

    container.innerHTML = '';
    container.appendChild(wrapper);
    wrapper.style.animation = 'fadeIn 0.5s ease-out';
}

function openValidationModal() {
    if (!currentValidationData) {
        console.error('No validation data available');
        return;
    }

    const modal = document.getElementById('validationModal');
    const modalBody = document.getElementById('modalValidationRules');
    const validation = currentValidationData;

    // Create modal content
    const content = document.createElement('div');

    // Status summary
    const statusColor = validation.overall_status === 'PASS' ? '#24f072' : '#ff6b6b';
    const statusIcon = validation.overall_status === 'PASS' ? '✓' : '✗';

    const summary = document.createElement('div');
    summary.className = 'modal-validation-summary';
    summary.innerHTML = `
        <div class="modal-status">
            <div class="modal-status-badge" style="background-color: ${statusColor}; color: #0a0e17;">
                ${statusIcon}
            </div>
            <div class="modal-status-info">
                <div class="modal-status-label">Validation Status</div>
                <div class="modal-status-text" style="color: ${statusColor};">
                    ${validation.overall_status}
                </div>
            </div>
        </div>
        <div class="modal-timestamp">
            ${new Date(validation.validated_at).toLocaleString()}
        </div>
    `;
    content.appendChild(summary);

    // Rules list
    const rulesList = document.createElement('div');
    rulesList.className = 'modal-rules-list';

    if (validation.rules && Array.isArray(validation.rules)) {
        validation.rules.forEach((rule, index) => {
            const ruleStatus = rule.status || rule.rule_status;
            const ruleName = rule.rule_name || rule.name;
            const ruleDesc = rule.description || rule.rule_description || '';
            const ruleId = rule.rule_id || `RULE_${String(index + 1).padStart(2, '0')}`;

            const statusColor = ruleStatus === 'PASS' ? '#24f072' : '#ff6b6b';

            const ruleItem = document.createElement('div');
            ruleItem.className = `modal-rule-item ${ruleStatus === 'PASS' ? 'pass' : 'fail'}`;

            ruleItem.innerHTML = `
                <div class="modal-rule-header">
                    <div class="modal-rule-title">
                        <div class="modal-rule-id">${ruleId}</div>
                        <div class="modal-rule-name">${ruleName}</div>
                    </div>
                    <div class="modal-rule-status" style="background-color: ${statusColor}; color: #0a0e17;">
                        ${ruleStatus}
                    </div>
                </div>
                <div class="modal-rule-desc">${ruleDesc}</div>
            `;

            rulesList.appendChild(ruleItem);
        });
    }

    content.appendChild(rulesList);

    modalBody.innerHTML = '';
    modalBody.appendChild(content);

    modal.classList.add('show');
}

function closeValidationModal() {
    const modal = document.getElementById('validationModal');
    modal.classList.remove('show');
}

// Modal backdrop click handler
document.addEventListener('DOMContentLoaded', function () {
    const modal = document.getElementById('validationModal');
    if (modal) {
        modal.addEventListener('click', function (event) {
            // Close modal if clicking on the backdrop (outside the modal-content)
            if (event.target === modal) {
                closeValidationModal();
            }
        });
    }
});

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// API Functions
async function callPlannerAPI(userQuery) {
    try {
        const response = await fetch('/api/planner', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                user_input: userQuery
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        return data;
    } catch (error) {
        console.error('Error calling planner API:', error);
        return {
            status: 'error',
            message: error.message
        };
    }
}

/**
 * Get request status and execute appropriate API call.
 * @param {string} requestType - Type of request (GENERATE_QUERY, EXECUTE_QUERY, VALIDATE_QUERY)
 * @param {string} data - Input data for the request
 * @returns {object} Response from API
 */
async function getRequestStatus(requestType, data) {
    try {
        if (requestType === 'GENERATE_QUERY') {
            const response = await fetch(`/api/generate_sql`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    request: data,
                    type: requestType
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            return await response.json();

        } else if (requestType === 'EXECUTE_QUERY') {
            const response = await fetch(`/api/execute_sql`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    sql_query: data.replace(/```sql/g, '').replace(/```/g, ''),
                    type: requestType
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            return await response.json();

        } else if (requestType === 'VALIDATE_QUERY') {
            const response = await fetch(`/api/validate_query`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    query: data.replace(/```sql/g, '').replace(/```/g, ''),
                    type: requestType
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            return await response.json();
        } else if (requestType === 'SEND_MAIL') {
            const response = await fetch(`/api/send_mail`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    to: emailConfig.to,
                    subject: emailConfig.subject,
                    body: emailConfig.body,
                    type: requestType
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            return await response.json();
        }
    } catch (error) {
        console.error('Error getting request status:', error);
        return {
            status: 'error',
            message: error.message
        };
    }
}

/**
 * Send email with query results.
 * @param {object} executionResult - Results from SQL execution
 * @param {string} userRequest - Original user request
 * @returns {object} Email sending response
 */
async function sendEmailWithResults(executionResult, userRequest) {
    try {
        // Prepare email body with results
        let emailBody = `Query Results\n\nOriginal Request: ${userRequest}\n\n`;

        if (executionResult && executionResult.results) {
            emailBody += `Results (${executionResult.results.length} rows):\n`;
            emailBody += JSON.stringify(executionResult.results, null, 2);
        } else {
            emailBody += 'No results available.';
        }

        // Use default email config or prompt user
        if (!emailConfig.to) {
            emailConfig.to = prompt('Enter recipient email address:', '');
            if (!emailConfig.to) {
                return {
                    status: 'error',
                    message: 'Email sending cancelled - no recipient provided'
                };
            }
        }

        emailConfig.body = emailBody;

        // Send email
        const response = await fetch('/api/send_mail', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                to: emailConfig.to,
                subject: emailConfig.subject,
                body: emailConfig.body
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        return await response.json();

    } catch (error) {
        console.error('Error sending email:', error);
        return {
            status: 'error',
            message: `Failed to send email: ${error.message}`
        };
    }
}

/**
 * Configure email settings.
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} body - Email body (optional)
 */
function configureEmail(to, subject, body = null) {
    emailConfig.to = to;
    emailConfig.subject = subject;
    if (body) {
        emailConfig.body = body;
    }
    console.log('Email configuration updated:', emailConfig);
}
