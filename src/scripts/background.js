// background.js
chrome.action.onClicked.addListener((tab) => {
    chrome.sidePanel.setOptions({
        tabId: tab.id,
        path: 'src/public/sidepanel.html',
        enabled: true
    });
    chrome.sidePanel.open({ tabId: tab.id });
});
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "check_link") {
        const fetchOptions = {
            method: 'HEAD',
            headers: {
                'User-Agent': navigator.userAgent,
                'Accept': '*/*'
            }
        };

        const tryFetch = (url, options) => {
            return fetch(url, options)
                .then(res => {
                    // Some sites return 405 (Method Not Allowed) or 403 for HEAD
                    if (!res.ok && (res.status === 405 || res.status === 403) && options.method === 'HEAD') {
                        throw new Error("HEAD not allowed, falling back to GET");
                    }
                    sendResponse({
                        status: res.status,
                        ok: res.ok,
                        statusText: res.statusText
                    });
                })
                .catch(err => {
                    if (options.method === 'HEAD') {
                        // Fallback to GET
                        tryFetch(url, { ...options, method: 'GET' });
                    } else {
                        sendResponse({
                            status: 0,
                            ok: false,
                            error: err.message
                        });
                    }
                });
        };

        tryFetch(request.url, fetchOptions);
        return true;
    }
});

// Auto-Sync on Refresh: Notify sidepanel when a tab finishes loading
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.url && !tab.url.startsWith('chrome://')) {
        chrome.runtime.sendMessage({
            action: "tab_refreshed",
            tabId: tabId
        }).catch(() => {
            // Ignore errors when sidepanel/popup is not open
            console.error("Failed to send message to TestPilot");
        });
    }
});
