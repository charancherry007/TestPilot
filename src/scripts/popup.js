// popup.js

document.addEventListener('DOMContentLoaded', () => {
    const captureBtn = document.getElementById('capture-btn');
    const statusContainer = document.getElementById('status-container');
    const resultContainer = document.getElementById('result-container');
    const nodeCountSpan = document.getElementById('node-count');
    const domPreview = document.getElementById('dom-preview');
    const copyBtn = document.getElementById('copy-btn');

    let lastSnapshot = null;

    captureBtn.addEventListener('click', async () => {
        // UI Reset
        statusContainer.classList.remove('hidden');
        resultContainer.classList.add('hidden');
        captureBtn.disabled = true;

        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

            if (!tab) {
                throw new Error("No active tab found");
            }

            // Send message to content script
            chrome.tabs.sendMessage(tab.id, { action: "capture_dom" }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error(chrome.runtime.lastError);
                    alert("Content script not ready. Try refreshing the page.");
                    resetUI();
                    return;
                }

                if (response && response.status === "success") {
                    lastSnapshot = response.data;
                    displayResult(lastSnapshot);
                } else {
                    alert("Failed to capture DOM.");
                    resetUI();
                }
            });
        } catch (error) {
            console.error(error);
            alert("Error: " + error.message);
            resetUI();
        }
    });

    function displayResult(data) {
        statusContainer.classList.add('hidden');
        resultContainer.classList.remove('hidden');
        captureBtn.disabled = false;

        // Count nodes (naive recursive count)
        const countNodes = (node) => {
            let count = 1;
            if (node.children) {
                node.children.forEach(child => count += countNodes(child));
            }
            return count;
        };

        const totalNodes = countNodes(data);
        nodeCountSpan.textContent = `${totalNodes} nodes`;

        // Show a snippet
        domPreview.textContent = JSON.stringify(data, null, 2);
    }

    function resetUI() {
        statusContainer.classList.add('hidden');
        resultContainer.classList.add('hidden');
        captureBtn.disabled = false;
    }

    copyBtn.addEventListener('click', () => {
        if (lastSnapshot) {
            navigator.clipboard.writeText(JSON.stringify(lastSnapshot))
                .then(() => {
                    const originalText = copyBtn.textContent;
                    copyBtn.textContent = "Copied!";
                    setTimeout(() => copyBtn.textContent = originalText, 2000);
                })
                .catch(err => console.error('Could not copy', err));
        }
    });
});
