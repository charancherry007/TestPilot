// sidepanel.js
import {
    searchDOM,
    generateMultipleXPaths,
    getFrameworkSnippet
} from '../modules/xpath-engine.js';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Chart, registerables } from 'chart.js';
Chart.register(...registerables);

document.addEventListener('DOMContentLoaded', () => {
    const chatWindow = document.getElementById('chat-window');
    const userInput = document.getElementById('user-input');
    const sendBtn = document.getElementById('send-btn');
    const clearBtn = document.getElementById('clear-chats');
    const syncBtn = document.getElementById('sync-dom');
    const inspectBtn = document.getElementById('inspect-btn');
    const pageStatus = document.getElementById('page-status');
    const typingIndicator = document.getElementById('typing-indicator');
    const lockedBar = document.getElementById('locked-context');
    const lockedName = document.getElementById('locked-element-name');
    const clearLockedBtn = document.getElementById('clear-locked');
    const frameworkSwitcher = document.getElementById('framework-switcher');
    const switcherTrigger = document.getElementById('switcher-trigger');
    const switcherMenu = document.getElementById('switcher-menu');
    const currentIcon = document.getElementById('current-framework-icon');
    const currentName = document.getElementById('current-framework-name');
    const checkLinksBtn = document.getElementById('check-links');
    const checkImagesBtn = document.getElementById('check-images');
    const aiConsent = document.getElementById('ai-consent');
    const menuTrigger = document.getElementById('menu-trigger');
    const menuContent = document.getElementById('menu-content');
    const actionsDropdown = document.getElementById('actions-dropdown');
    const perfTestBtn = document.getElementById('perf-test');
    const loadTestPanel = document.getElementById('load-test-panel');
    const closeTestBtn = document.getElementById('close-test');
    const endpointDropdown = document.getElementById('endpoint-dropdown');
    const endpointTrigger = document.getElementById('endpoint-trigger');
    const endpointMenu = document.getElementById('endpoint-menu');
    const selectedEndpointText = document.getElementById('selected-endpoint');
    const threadInput = document.getElementById('thread-count');
    const totalRequestsInput = document.getElementById('total-requests');
    const totalRequestsGroup = document.getElementById('total-requests-group');
    const threadsLabel = document.getElementById('threads-label');
    const modeButtons = document.querySelectorAll('.mode-btn');
    const startTestBtn = document.getElementById('start-test');
    const testProgress = document.getElementById('test-progress');
    const progressFill = document.getElementById('progress-fill');
    const testStatus = document.getElementById('test-status');
    const durationInput = document.getElementById('test-duration');

    let currentContext = null;
    let messageHistory = [];
    let inspectionEnabled = false;
    let lockedElement = null;
    let currentFramework = 'playwright';
    let hasConsent = true;
    let testMode = 'concurrent';

    // --- Interactive Listeners ---

    userInput.addEventListener('input', () => {
        userInput.style.height = 'auto';
        userInput.style.height = userInput.scrollHeight + 'px';
        sendBtn.disabled = userInput.value.trim() === '';
    });

    userInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleUserInput();
        }
    });

    sendBtn.addEventListener('click', () => handleUserInput());

    clearBtn.addEventListener('click', () => {
        chatWindow.innerHTML = '';
        messageHistory = [];
        addBotMessage("Conversation cleared. How can I help you?");
    });

    syncBtn.addEventListener('click', syncContext);

    clearLockedBtn.addEventListener('click', () => {
        lockedElement = null;
        lockedBar.classList.add('hidden');
    });

    perfTestBtn.addEventListener('click', async () => {
        menuContent.classList.add('hidden');
        loadTestPanel.classList.remove('hidden');
        await populateEndpoints();
    });

    closeTestBtn.addEventListener('click', () => {
        loadTestPanel.classList.add('hidden');
    });

    startTestBtn.addEventListener('click', runLoadTest);

    modeButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            modeButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            testMode = btn.dataset.mode;

            if (testMode === 'parallel') {
                totalRequestsGroup.classList.add('hidden');
                threadsLabel.textContent = 'Burst Requests';
            } else {
                totalRequestsGroup.classList.remove('hidden');
                threadsLabel.textContent = 'Active Threads';
            }
        });
    });

    endpointTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        endpointDropdown.classList.toggle('open');
        endpointMenu.classList.toggle('hidden');
    });

    aiConsent.addEventListener('change', (e) => {
        hasConsent = e.target.checked;
        addBotMessage(hasConsent ? "AI Analysis enabled." : "AI Analysis disabled.");
    });

    // Broken Link Checker Orchestration
    checkLinksBtn.addEventListener('click', async () => {
        if (checkLinksBtn.classList.contains('loading')) return;

        checkLinksBtn.classList.add('loading');
        addBotMessage("🕵️ Starting comprehensive link audit...");

        const tab = await getActiveTab();
        if (!tab) {
            checkLinksBtn.classList.remove('loading');
            return;
        }

        chrome.tabs.sendMessage(tab.id, { action: "extract_links" }, async (response) => {
            if (chrome.runtime.lastError) {
                addBotMessage("❌ Connection Error: I can't reach the page content. Please refresh the tab and try again.");
                checkLinksBtn.classList.remove('loading');
                return;
            }

            if (!response?.links || response.links.length === 0) {
                addBotMessage("No links found on this page.");
                checkLinksBtn.classList.remove('loading');
                return;
            }

            addBotMessage(`Found ${response.links.length} links. Verifying statuses...`);

            const results = [];
            const batchSize = 5;
            for (let i = 0; i < response.links.length; i += batchSize) {
                const batch = response.links.slice(i, i + batchSize);
                const batchPromises = batch.map(link =>
                    chrome.runtime.sendMessage({ action: "check_link", url: link.href })
                        .then(res => ({ ...link, ...res }))
                        .catch(err => ({ ...link, status: 0, error: err.message }))
                );
                results.push(...(await Promise.all(batchPromises)));
            }

            await generatePDFReport(results);
            addBotMessage("✅ Audit complete! Your detailed PDF report is downloading.");
            checkLinksBtn.classList.remove('loading');
        });
    });

    // Broken Image Checker Orchestration
    checkImagesBtn.addEventListener('click', async () => {
        if (checkImagesBtn.classList.contains('loading')) return;

        checkImagesBtn.classList.add('loading');
        addBotMessage("🖼️ Starting comprehensive image audit...");

        const tab = await getActiveTab();
        if (!tab) {
            checkImagesBtn.classList.remove('loading');
            return;
        }

        chrome.tabs.sendMessage(tab.id, { action: "extract_images" }, async (response) => {
            if (chrome.runtime.lastError) {
                addBotMessage("❌ Connection Error: I can't reach the page content. Please refresh the tab and try again.");
                checkImagesBtn.classList.remove('loading');
                return;
            }

            if (!response?.images || response.images.length === 0) {
                addBotMessage("No images found on this page.");
                checkImagesBtn.classList.remove('loading');
                return;
            }

            addBotMessage(`Found ${response.images.length} images. Verifying statuses...`);

            const results = [];
            const batchSize = 5;
            for (let i = 0; i < response.images.length; i += batchSize) {
                const batch = response.images.slice(i, i + batchSize);
                const batchPromises = batch.map(img =>
                    chrome.runtime.sendMessage({ action: "check_link", url: img.src })
                        .then(res => ({ ...img, ...res }))
                        .catch(err => ({ ...img, status: 0, error: err.message }))
                );
                results.push(...(await Promise.all(batchPromises)));
            }

            await generatePDFReport(results, 'Image');
            addBotMessage("✅ Audit complete! Your detailed image report is downloading.");
            checkImagesBtn.classList.remove('loading');
        });
    });

    async function generatePDFReport(results, type = 'Link') {
        const doc = new jsPDF();
        const timestamp = new Date().toLocaleString();
        const success = results.filter(r => r.ok).length;
        const broken = results.filter(r => !r.ok).length;
        const total = results.length;

        // Header
        doc.setFontSize(22);
        doc.setTextColor(99, 102, 241); // Primary color
        doc.text(`Comprehensive ${type} Audit Report`, 14, 22);

        doc.setFontSize(10);
        doc.setTextColor(150);
        doc.text(`Generated on: ${timestamp}`, 14, 30);

        // Summary Card
        doc.setFillColor(245, 247, 250);
        doc.rect(14, 40, 182, 30, 'F');
        doc.setFontSize(12);
        doc.setTextColor(40);
        doc.text(`Total ${type}s Scanned: ${total}`, 20, 50);
        doc.setTextColor(34, 197, 94); // Green
        doc.text(`Healthy: ${success}`, 20, 60);
        doc.setTextColor(239, 68, 68); // Red
        doc.text(`Broken/Error: ${broken}`, 80, 60);

        // Chart Generation
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 400;
        canvas.style.display = 'none';
        document.body.appendChild(canvas);

        const chart = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: ['Healthy', 'Broken'],
                datasets: [{
                    data: [success, broken],
                    backgroundColor: ['#22c55e', '#ef4444'],
                    borderWidth: 0
                }]
            },
            options: {
                animation: false,
                plugins: { legend: { display: false } }
            }
        });

        const chartImg = canvas.toDataURL('image/png');
        doc.addImage(chartImg, 'PNG', 140, 42, 26, 26);
        document.body.removeChild(canvas);

        // Result Table
        const head = type === 'Link'
            ? [['URL', 'Result', 'Status', 'Anchor Text', 'Context']]
            : [['Source URL', 'Result', 'Status', 'Alt Text', 'Context']];

        const tableData = results.map(r => [
            (r.href || r.src).substring(0, 50) + ((r.href || r.src).length > 50 ? '...' : ''),
            r.ok ? 'Healthy' : 'Broken',
            r.status || (r.ok ? 200 : 'Error'),
            r.text || r.alt || 'No text/alt',
            r.context
        ]);

        if (tableData.length > 0) {
            doc.setFontSize(16);
            doc.setTextColor(40);
            doc.text(`Detailed ${type} Manifest`, 14, 85);

            autoTable(doc, {
                startY: 90,
                head: head,
                body: tableData,
                headStyles: { fillStyle: [99, 102, 241] },
                alternateRowStyles: { fillStyle: [248, 250, 252] },
                didParseCell: function (data) {
                    if (data.section === 'body' && data.column.index === 1) {
                        if (data.cell.raw === 'Broken') {
                            data.cell.styles.textColor = [239, 68, 68]; // Red
                            data.cell.styles.fontStyle = 'bold';
                        } else if (data.cell.raw === 'Healthy') {
                            data.cell.styles.textColor = [34, 197, 94]; // Green
                        }
                    }
                }
            });
        } else {
            doc.setFontSize(14);
            doc.setTextColor(34, 197, 94);
            doc.text(`No ${type.toLowerCase()}s found on this page.`, 14, 90);
        }

        doc.save(`${type}_Audit_Report_${new Date().getTime()}.pdf`);
    }

    async function populateEndpoints() {
        endpointMenu.innerHTML = '<div class="dropdown-option">Searching for endpoints...</div>';
        selectedEndpointText.textContent = 'Select an endpoint...';
        selectedEndpointText.dataset.value = '';

        const tab = await getActiveTab();
        if (!tab) return;

        chrome.tabs.sendMessage(tab.id, { action: "extract_endpoints" }, (response) => {
            if (response?.endpoints && response.endpoints.length > 0) {
                endpointMenu.innerHTML = '';
                response.endpoints.forEach(url => {
                    const opt = document.createElement('div');
                    opt.className = 'dropdown-option';
                    opt.textContent = url;
                    opt.title = url;
                    opt.addEventListener('click', () => {
                        selectedEndpointText.textContent = url.length > 40 ? url.substring(0, 37) + '...' : url;
                        selectedEndpointText.dataset.value = url;
                        endpointMenu.classList.add('hidden');
                        endpointDropdown.classList.remove('open');

                        // Update active state
                        document.querySelectorAll('.dropdown-option').forEach(el => el.classList.remove('active'));
                        opt.classList.add('active');
                    });
                    endpointMenu.appendChild(opt);
                });
            } else {
                endpointMenu.innerHTML = '<div class="dropdown-option">No endpoints found</div>';
            }
        });
    }

    async function runLoadTest() {
        const url = selectedEndpointText.dataset.value;
        const threads = parseInt(threadInput.value);
        const totalRequests = testMode === 'parallel' ? threads : parseInt(totalRequestsInput.value);
        const currentType = testMode.charAt(0).toUpperCase() + testMode.slice(1);

        if (!url) {
            addBotMessage("Please select an endpoint first.");
            return;
        }

        startTestBtn.disabled = true;
        testProgress.classList.remove('hidden');
        progressFill.style.width = '0%';
        testStatus.textContent = `Initializing ${currentType} test...`;

        const results = [];
        const startTime = performance.now();
        const durationLimitMs = parseInt(durationInput.value) * 60 * 1000;
        let isTimedOut = false;

        const checkTimeout = () => {
            if (performance.now() - startTime >= durationLimitMs) {
                isTimedOut = true;
                return true;
            }
            return false;
        };

        if (testMode === 'parallel') {
            // High-Burst Parallel: Fire all at once
            const batch = Array.from({ length: threads }).map(async (_, i) => {
                if (checkTimeout()) return;
                const reqStart = performance.now();
                try {
                    await fetch(url, { mode: 'no-cors' });
                    results.push({ id: i + 1, latency: performance.now() - reqStart, status: 'Complete' });
                } catch (e) {
                    results.push({ id: i + 1, latency: performance.now() - reqStart, status: 'Failed' });
                }
                updateProgress(results.length, totalRequests);
            });
            await Promise.all(batch);
        } else {
            // Sustained Concurrent: Worker Pool
            let requestIndex = 0;
            const workers = Array.from({ length: threads }).map(async () => {
                while (requestIndex < totalRequests && !checkTimeout()) {
                    const id = ++requestIndex;
                    const reqStart = performance.now();
                    try {
                        await fetch(url, { mode: 'no-cors' });
                        results.push({ id, latency: performance.now() - reqStart, status: 'Complete' });
                    } catch (e) {
                        results.push({ id, latency: performance.now() - reqStart, status: 'Failed' });
                    }
                    updateProgress(results.length, totalRequests);
                }
            });
            await Promise.all(workers);
        }

        const totalTime = performance.now() - startTime;
        await generatePerformanceReport(url, threads, results, totalTime, testMode);

        const statusMsg = isTimedOut ? "Test Duration Limit Reached" : "Test Complete";
        addBotMessage(`⚡ ${currentType} ${statusMsg} on ${url}\n- with ${results.length} requests using ${threads} threads/bursts.\n- PDF report generated.`);
        startTestBtn.disabled = false;
        setTimeout(() => testProgress.classList.add('hidden'), 3000);
    }

    function updateProgress(done, total) {
        const pct = Math.min((done / total) * 100, 100);
        progressFill.style.width = `${pct}%`;
        testStatus.textContent = `Completed ${done}/${total} requests...`;
    }

    async function generatePerformanceReport(url, threads, results, totalTime, mode) {
        const doc = new jsPDF();
        const modeTitle = mode.charAt(0).toUpperCase() + mode.slice(1);
        const latencies = results.map(r => r.latency);
        const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
        const max = Math.max(...latencies);
        const min = Math.min(...latencies);
        const rps = (results.length / (totalTime / 1000)).toFixed(2);

        doc.setFontSize(22);
        doc.setTextColor(99, 102, 241);
        doc.text(`${modeTitle} Stress Test Report`, 14, 22);

        doc.setFontSize(10);
        doc.setTextColor(150);
        doc.text(`Target URL: ${url}`, 14, 30);
        doc.text(`Mode: ${modeTitle} (${mode === 'parallel' ? 'Burst' : 'Steady Threads'})`, 14, 35);
        doc.text(`Concurrency/Burst: ${threads}`, 14, 40);
        doc.text(`Total Requests: ${results.length}`, 80, 40);
        doc.text(`Date: ${new Date().toLocaleString()}`, 14, 45);

        // Stats Grid
        doc.setFillColor(245, 247, 250);
        doc.rect(14, 50, 182, 40, 'F');
        doc.setFontSize(12);
        doc.setTextColor(40);
        doc.text(`Average Requests/Sec: ${rps}`, 20, 60);
        doc.text(`Mean Response Latency: ${avg.toFixed(2)}ms`, 20, 70);
        doc.text(`Stability Range (Min/Max): ${min.toFixed(2)}ms - ${max.toFixed(2)}ms`, 20, 80);

        // Performance Graph
        const canvas = document.createElement('canvas');
        canvas.width = 600;
        canvas.height = 300;
        document.body.appendChild(canvas);

        new Chart(canvas, {
            type: 'line',
            data: {
                labels: results.map(r => r.id),
                datasets: [{
                    label: 'Latency (ms)',
                    data: results.map(r => r.latency),
                    borderColor: '#6366f1',
                    tension: 0.1,
                    fill: true,
                    backgroundColor: 'rgba(99, 102, 241, 0.1)'
                }]
            },
            options: {
                animation: false,
                scales: {
                    y: { beginAtZero: true, title: { display: true, text: 'Latency (ms)' } },
                    x: { title: { display: true, text: 'Request ID' } }
                }
            }
        });

        const graphImg = canvas.toDataURL('image/png');
        doc.addImage(graphImg, 'PNG', 14, 100, 182, 80);
        document.body.removeChild(canvas);

        // Detail Table
        autoTable(doc, {
            startY: 190,
            head: [['Request #', 'Latency (ms)', 'Result']],
            body: results.map(r => [r.id, r.latency.toFixed(2) + 'ms', r.status]),
            headStyles: { fillStyle: [99, 102, 241] }
        });

        doc.save(`${modeTitle}_Test_Report_${new Date().getTime()}.pdf`);
    }


    // Custom Switcher Logic
    switcherTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        frameworkSwitcher.classList.toggle('open');
        switcherMenu.classList.toggle('hidden');
    });

    document.querySelectorAll('.switcher-option').forEach(option => {
        option.addEventListener('click', () => {
            currentFramework = option.getAttribute('data-value');

            // Update UI
            document.querySelectorAll('.switcher-option').forEach(opt => opt.classList.remove('active'));
            option.classList.add('active');

            currentIcon.innerHTML = option.querySelector('.icon').innerHTML;
            currentName.textContent = option.querySelector('.name').textContent;

            switcherMenu.classList.add('hidden');
            frameworkSwitcher.classList.remove('open');

            if (lockedElement) {
                addBotMessage(`Switching to ${currentFramework.charAt(0).toUpperCase() + currentFramework.slice(1)} syntax...`);
                processAIResponse("regenerate");
            }
        });
    });

    inspectBtn.addEventListener('click', async () => {
        inspectionEnabled = !inspectionEnabled;
        inspectBtn.classList.toggle('active', inspectionEnabled);

        const tab = await getActiveTab();
        if (tab) {
            chrome.tabs.sendMessage(tab.id, { action: "toggle_inspection", enabled: inspectionEnabled }, (response) => {
                if (chrome.runtime.lastError) {
                    addBotMessage("❌ Inspection Failed: I can't reach the page content. Please refresh the page to enable element targeting.");
                    inspectionEnabled = false;
                    inspectBtn.classList.remove('active');
                    return;
                }
            });
        } else {
            inspectionEnabled = false;
            inspectBtn.classList.remove('active');
        }
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
        if (!frameworkSwitcher.contains(e.target)) {
            switcherMenu.classList.add('hidden');
            frameworkSwitcher.classList.remove('open');
        }

        if (actionsDropdown && !actionsDropdown.contains(e.target)) {
            menuContent.classList.add('hidden');
        }

        if (endpointDropdown && !endpointDropdown.contains(e.target)) {
            endpointMenu.classList.add('hidden');
            endpointDropdown.classList.remove('open');
        }
    });

    // Hamburger Menu Logic
    menuTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        menuContent.classList.toggle('hidden');
    });

    // Close menu when any action is clicked
    document.querySelectorAll('.menu-item').forEach(item => {
        item.addEventListener('click', () => {
            menuContent.classList.add('hidden');
        });
    });

    chrome.runtime.onMessage.addListener((request) => {
        if (request.action === "element_locked") {
            lockedElement = request.data;
            lockedName.textContent = `${lockedElement.tag}${lockedElement.attributes.id ? '#' + lockedElement.attributes.id : ''}`;
            lockedBar.classList.remove('hidden');
            processAIResponse("generate stable xpath");
        }
    });

    chatWindow.addEventListener('click', (e) => {
        const copyBtn = e.target.closest('.copy-btn');
        if (copyBtn) {
            const code = copyBtn.getAttribute('data-code');
            navigator.clipboard.writeText(code).then(() => {
                const originalHTML = copyBtn.innerHTML;
                copyBtn.innerHTML = `
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>`;
                copyBtn.classList.add('success');
                setTimeout(() => {
                    copyBtn.innerHTML = originalHTML;
                    copyBtn.classList.remove('success');
                }, 2000);
            });
        }
    });

    async function getActiveTab() {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab) throw new Error("No active tab");
            if (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:')) {
                addBotMessage("⚠️ Restricted Page: I can't operate on browser settings or internal pages. Please try on a standard website.");
                return null;
            }
            return tab;
        } catch (e) {
            console.error(e);
            return null;
        }
    }

    async function syncContext() {
        pageStatus.textContent = "Syncing...";
        const tab = await getActiveTab();
        if (!tab) {
            pageStatus.textContent = "Offline";
            return;
        }

        chrome.tabs.sendMessage(tab.id, { action: "capture_dom" }, (response) => {
            if (chrome.runtime.lastError) {
                pageStatus.textContent = "Error";
                addBotMessage("❌ Connection Failed: I can't reach this page. Please refresh the browser tab to reconnect.");
                return;
            }

            if (response?.data) {
                currentContext = response.data;
                pageStatus.textContent = "Synced";
                if (currentContext.nodeLimitReached) {
                    addBotMessage("⚠️ Optimized large page capture active.");
                }
            } else {
                pageStatus.textContent = "Error";
            }
        });
    }

    // Initialize
    syncContext();

    function handleUserInput() {
        const text = userInput.value.trim();
        if (!text) return;
        addUserMessage(text);
        userInput.value = '';
        userInput.style.height = 'auto';
        processAIResponse(text);
    }

    function addUserMessage(text) {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message user-msg';
        msgDiv.textContent = text;
        chatWindow.appendChild(msgDiv);
        scrollChat();
    }

    function addBotMessage(text) {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message bot-msg';
        msgDiv.textContent = text;
        chatWindow.appendChild(msgDiv);
        scrollChat();
    }

    async function processAIResponse(query) {
        if (!hasConsent) {
            addBotMessage("Please enable AI Analysis to proceed.");
            return;
        }

        typingIndicator.classList.remove('hidden');
        await new Promise(r => setTimeout(r, 600));

        let bestMatch = lockedElement;
        if (!bestMatch && currentContext?.snapshot) {
            const results = searchDOM(query, currentContext.snapshot);
            if (results.length > 0) bestMatch = results[0];
        }

        if (!bestMatch) {
            typingIndicator.classList.add('hidden');
            addBotMessage("Couldn't find target. Try selecting it first.");
            return;
        }

        const strategies = generateMultipleXPaths(bestMatch, currentFramework, bestMatch.parent);
        let responseText = `Found ${strategies.length} locator strategies:\n\n`;

        strategies.forEach((s, i) => {
            const scoreColor = s.score >= 0.8 ? '#4ade80' : '#fbbf24';
            const fullCode = escapeHTML(getFrameworkSnippet(s.locator, currentFramework));
            const rawLocator = escapeHTML(s.locator);
            const sanitizedStrength = escapeHTML(s.strength);

            responseText += `### ${i + 1}. ${s.type} [Score: <span style="color:${scoreColor}">${s.score.toFixed(1)}</span>]\n`;
            responseText += `<div class="code-container">
                <div class="code-content"><code>${fullCode}</code></div>
                <div class="copy-actions">
                    <button class="copy-btn main-copy" data-code="${fullCode}" title="Copy Full Syntax">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                        </svg>
                        <span>Full</span>
                    </button>
                    <button class="copy-btn raw-copy" data-code="${rawLocator}" title="Copy Raw Locator">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="16 18 22 12 16 6"></polyline>
                            <polyline points="8 6 2 12 8 18"></polyline>
                        </svg>
                        <span>Raw</span>
                    </button>
                </div>
            </div>\n`;
            responseText += `Strength: ${sanitizedStrength}\n\n`;
        });

        typingIndicator.classList.add('hidden');
        await streamBotMessage(responseText);
    }

    async function streamBotMessage(text) {
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message bot-msg';
        chatWindow.appendChild(msgDiv);
        const chunks = text.split(/(\s+)/);
        let current = "";
        for (const chunk of chunks) {
            current += chunk;
            msgDiv.innerHTML = formatMarkdown(current);
            scrollChat();
            await new Promise(r => setTimeout(r, 10));
        }
    }

    function formatMarkdown(text) {
        return text
            .replace(/### (.*?)\n/g, '<h3 style="color:var(--primary); margin-top:10px">$1</h3>')
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/`(.*?)`/g, (match, p1) => `<code>${escapeHTML(p1)}</code>`)
            .replace(/\n/g, '<br>');
    }

    function escapeHTML(str) {
        if (!str) return "";
        return str.toString()
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function scrollChat() {
        chatWindow.scrollTop = chatWindow.scrollHeight;
    }
});
