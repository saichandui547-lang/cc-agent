import { planner } from './planner.js';
import { executer } from './executer.js';

// DOM Elements
const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');
const chatContainer = document.getElementById('chatContainer');
const plannerSteps = document.getElementById('plannerSteps');
const sqlOutput = document.getElementById('sqlOutput');
const resultsContainer = document.getElementById('resultsContainer');

// State
let isProcessing = false;

// Event Listeners
sendBtn.addEventListener('click', handleUserRequest);
userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleUserRequest();
});

async function handleUserRequest() {
    const text = userInput.value.trim();
    if (!text || isProcessing) return;

    isProcessing = true;
    userInput.value = '';

    // 1. Add User Message
    addMessage(text, 'user');

    // 2. Reset Panels
    resetPanels();

    // 3. Planner Phase
    await runPlanner(text);

    // 4. Executer Phase
    await runExecuter(text);

    isProcessing = false;
}

function addMessage(text, type) {
    const div = document.createElement('div');
    div.className = `message ${type}-message`;
    div.textContent = text;
    chatContainer.appendChild(div);
    chatContainer.scrollTop = chatContainer.scrollHeight;
}

function resetPanels() {
    plannerSteps.innerHTML = '';
    sqlOutput.textContent = '-- Waiting for plan...';
    resultsContainer.innerHTML = '<div class="empty-state">Waiting for execution...</div>';

    // Status updates
    document.querySelector('.planner-badge').textContent = 'Thinking';
    document.querySelector('.planner-badge').style.background = 'rgba(247, 37, 133, 0.2)';

    document.querySelector('.executer-badge').textContent = 'Idle';
}

async function runPlanner(input) {
    const steps = planner.plan(input);

    for (let i = 0; i < steps.length; i++) {
        await delay(600); // Simulate thinking time
        addStep(steps[i], i + 1);
    }

    await delay(500);
    document.querySelector('.planner-badge').textContent = 'Complete';
    document.querySelector('.planner-badge').style.background = 'rgba(76, 201, 240, 0.2)'; // Blueish success
}

function addStep(text, index) {
    const div = document.createElement('div');
    div.className = 'step-card';
    div.innerHTML = `
        <div class="step-title">Step ${index}</div>
        <div class="step-desc">${text}</div>
    `;
    plannerSteps.appendChild(div);
    // Trigger reflow for animation
    void div.offsetWidth;

    // Auto-scroll
    plannerSteps.scrollTop = plannerSteps.scrollHeight;
}

async function runExecuter(input) {
    document.querySelector('.executer-badge').textContent = 'Generating SQL';

    await delay(500);
    const sql = executer.generateSQL(input);

    // Typewriter effect for SQL
    await typeWriter(sql, sqlOutput);

    document.querySelector('.executer-badge').textContent = 'Executing';
    await delay(800); // Network delay

    const results = await executer.execute(input);
    renderResults(results);

    document.querySelector('.executer-badge').textContent = 'Done';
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

    resultsContainer.innerHTML = '';
    resultsContainer.appendChild(table);

    // Add slide-in animation
    table.style.animation = 'fadeIn 0.5s ease-out';
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
