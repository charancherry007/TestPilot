/**
 * DOM Inspector Module
 * Handles hover highlighting, tooltips, and element selection.
 */

let isInspectionMode = false;
let highlightEl = null;
let tooltipEl = null;

export function initInspector() {
    if (document.getElementById('xpath-chatbot-highlight')) return;

    highlightEl = document.createElement('div');
    highlightEl.id = 'xpath-chatbot-highlight';
    Object.assign(highlightEl.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '10000',
        border: '2px solid #6366f1',
        backgroundColor: 'rgba(99, 102, 241, 0.1)',
        display: 'none',
        borderRadius: '4px',
        transition: 'all 0.1s ease'
    });

    tooltipEl = document.createElement('div');
    tooltipEl.id = 'xpath-chatbot-tooltip';
    Object.assign(tooltipEl.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '10001',
        backgroundColor: '#1e293b',
        color: '#f8fafc',
        padding: '6px 10px',
        borderRadius: '6px',
        fontSize: '12px',
        fontFamily: 'Inter, sans-serif',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        display: 'none',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.3)',
        whiteSpace: 'nowrap'
    });

    document.body.appendChild(highlightEl);
    document.body.appendChild(tooltipEl);

    // Setup Event Listeners
    document.addEventListener('mouseover', handleMouseOver, true);
    document.addEventListener('click', handleClick, true);
}

export function toggleInspector(enabled) {
    isInspectionMode = enabled;
    if (enabled) {
        initInspector();
    } else {
        if (highlightEl) highlightEl.style.display = 'none';
        if (tooltipEl) tooltipEl.style.display = 'none';
    }
}

function handleMouseOver(e) {
    if (!isInspectionMode) return;
    e.stopPropagation();

    const el = e.target;
    if (el === highlightEl || el === tooltipEl) return;

    const rect = el.getBoundingClientRect();

    highlightEl.style.top = `${rect.top}px`;
    highlightEl.style.left = `${rect.left}px`;
    highlightEl.style.width = `${rect.width}px`;
    highlightEl.style.height = `${rect.height}px`;
    highlightEl.style.display = 'block';

    let info = `<strong>${el.tagName.toLowerCase()}</strong>`;
    if (el.id) info += ` <span style="color:#818cf8">#${el.id}</span>`;

    tooltipEl.innerHTML = info;
    tooltipEl.style.display = 'block';

    let tTop = rect.top - 30;
    if (tTop < 0) tTop = rect.bottom + 10;
    tooltipEl.style.top = `${tTop}px`;
    tooltipEl.style.left = `${rect.left}px`;
}

function handleClick(e) {
    if (!isInspectionMode) return;
    if (e.target.id === 'xpath-chatbot-highlight' || e.target.id === 'xpath-chatbot-tooltip') return;

    e.preventDefault();
    e.stopPropagation();

    const el = e.target;
    const snapshot = {
        tag: el.tagName.toLowerCase(),
        attributes: {},
        text: el.textContent.trim().substring(0, 50)
    };

    for (let attr of el.attributes) {
        snapshot.attributes[attr.name] = attr.value;
    }

    chrome.runtime.sendMessage({
        action: "element_locked",
        data: snapshot
    });
}
