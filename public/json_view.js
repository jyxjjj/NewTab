chrome.webNavigation.onCompleted.addListener(function (details) {
    if (details.frameId !== 0) {
        return;
    }

    chrome.scripting.executeScript({
        target: { tabId: details.tabId, documentIds: [details.documentId] },
        world: 'ISOLATED',
        func: async function () {
            if (!/^(application\/(?:[\w.-]+\+)?json|text\/json)$/i.test(document.contentType)) {
                return;
            }

            const text = document.body.textContent;
            try {
                JSON.parse(text);
            } catch {
                return;
            }

            const pageUrl = chrome.runtime.getURL('json.html');
            const html = await fetch(pageUrl).then(response => response.text());
            const page = new DOMParser().parseFromString(html, 'text/html');
            for (const link of page.querySelectorAll('link[rel="stylesheet"]')) {
                const url = new URL(link.getAttribute('href'), pageUrl).href;
                const css = await fetch(url).then(response => response.text());
                const style = document.createElement('style');
                style.textContent = css;
                document.head.appendChild(style);
            }
            const script = page.querySelector('script[type="module"][src]');
            await import(new URL(script.getAttribute('src'), pageUrl).href);
        },
    });
}, {
    url: [{ schemes: ['https'] }]
});
