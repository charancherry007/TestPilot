// content.js - DOM Capture Logic
import { toggleInspector } from './inspector.js';

/**
 * Sanitizes and extracts DOM structure.
 * @returns {Object} - Sanitized DOM snapshot.
 */
function captureDOM() {
    const EXCLUDED_TAGS = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'CANVAS', 'SVG', 'HEADER', 'FOOTER', 'NAV'];
    let nodeCount = 0;
    const MAX_NODES = 2000;

    function isVisible(el) {
        if (!el) return false;
        try {
            const style = window.getComputedStyle(el);
            return style.display !== 'none' &&
                style.visibility !== 'hidden' &&
                style.opacity !== '0' &&
                el.offsetWidth > 0 &&
                el.offsetHeight > 0;
        } catch (e) {
            return false;
        }
    }

    function traverse(node, depth = 0) {
        if (!node || nodeCount >= MAX_NODES) return null;
        if (node.nodeType !== Node.ELEMENT_NODE) return null;
        if (EXCLUDED_TAGS.includes(node.tagName)) return null;
        if (!isVisible(node)) return null;
        if (depth > 20) return null;

        nodeCount++;

        if (node.tagName === 'IFRAME') {
            try {
                const iframeDoc = node.contentDocument || node.contentWindow.document;
                if (iframeDoc && iframeDoc.body) {
                    return {
                        tag: 'iframe',
                        attributes: {
                            src: node.src,
                            id: node.id,
                            class: node.className,
                            context: 'same-origin'
                        },
                        children: [traverse(iframeDoc.body, depth + 1)].filter(Boolean)
                    };
                }
            } catch (e) {
                return {
                    tag: 'iframe',
                    attributes: {
                        src: node.src,
                        context: 'cross-origin (blocked)',
                        warning: 'Security restriction prevents access to this iframe content.'
                    }
                };
            }
        }

        const data = {
            tag: node.tagName.toLowerCase(),
            attributes: {},
            text: '',
            children: []
        };

        if (node.shadowRoot) {
            data.shadowRoot = true;
            const shadowChildren = Array.from(node.shadowRoot.children)
                .map(child => traverse(child, depth + 1))
                .filter(Boolean);
            data.children.push(...shadowChildren);
        }

        const SENSITIVE_ATTRS = ['value', 'placeholder', 'aria-label', 'title'];
        const SENSITIVE_PATTERNS = /password|email|phone|zip|card|ssn|birth|address|secret/i;

        for (let attr of node.attributes) {
            const name = attr.name.toLowerCase();
            const isRelevant = ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'DIV', 'IMG'].includes(node.tagName) ||
                node.getAttribute('role') === 'button' ||
                node.hasAttribute('data-testid') ||
                ['id', 'class', 'name', 'role', 'type', 'href', 'alt', 'src'].includes(name) ||
                name.startsWith('data-') ||
                name.startsWith('aria-');

            if (isRelevant) {
                let val = attr.value;
                const isSensitiveField = SENSITIVE_PATTERNS.test(name) ||
                    SENSITIVE_PATTERNS.test(node.name) ||
                    SENSITIVE_PATTERNS.test(node.id) ||
                    node.type === 'password';

                if (isSensitiveField && SENSITIVE_ATTRS.includes(name)) {
                    val = "[REDACTED]";
                }
                data.attributes[name] = val;
            }
        }

        if (node.childNodes.length > 0) {
            let combinedText = "";
            for (let child of node.childNodes) {
                if (child.nodeType === Node.TEXT_NODE) {
                    const text = child.textContent.trim();
                    if (text) combinedText += " " + text;
                } else if (child.nodeType === Node.ELEMENT_NODE) {
                    const childData = traverse(child, depth + 1);
                    if (childData) data.children.push(childData);
                }
            }
            const textContent = combinedText.trim();
            if (textContent) {
                const isSensitiveContainer = SENSITIVE_PATTERNS.test(node.id) ||
                    SENSITIVE_PATTERNS.test(node.className);
                data.text = isSensitiveContainer ? "[REDACTED]" : textContent.substring(0, 100);
            }
        }

        return data;
    }

    const root = document.querySelector('main') || document.querySelector('article') || document.querySelector('[role="main"]') || document.body;

    return {
        url: window.location.href,
        title: document.title,
        timestamp: new Date().toISOString(),
        nodeLimitReached: nodeCount >= MAX_NODES,
        snapshot: traverse(root)
    };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "capture_dom") {
        const snapshot = captureDOM();
        sendResponse({ status: "success", data: snapshot });
    } else if (request.action === "extract_images") {
        const images = Array.from(document.querySelectorAll('img'))
            .map(img => ({
                src: img.src,
                alt: img.alt || img.title || 'No alt text',
                context: img.parentElement?.tagName.toLowerCase() || 'body'
            }))
            .filter(img => img.src && (img.src.startsWith('http') || img.src.startsWith('/')));
        sendResponse({ status: "success", images });
    } else if (request.action === "toggle_inspection") {
        toggleInspector(request.enabled);
        sendResponse({ status: "ok" });
    } else if (request.action === "extract_links") {
        const links = Array.from(document.querySelectorAll('a'))
            .map(a => ({
                href: a.href,
                text: a.innerText.trim() || a.title || 'No text',
                context: a.parentElement?.tagName.toLowerCase() || 'body'
            }))
            .filter(l => l.href && (l.href.startsWith('http') || l.href.startsWith('/')));
        sendResponse({ status: "success", links });
    } else if (request.action === "extract_endpoints") {
        const endpoints = new Set();
        document.querySelectorAll('a[href]').forEach(a => {
            if (a.href.startsWith('http')) endpoints.add(a.href);
        });
        document.querySelectorAll('form[action]').forEach(f => {
            if (f.action.startsWith('http')) endpoints.add(f.action);
        });
        sendResponse({ status: "success", endpoints: Array.from(endpoints) });
    }
    return true;
});
