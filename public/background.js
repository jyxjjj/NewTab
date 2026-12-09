// #region 工具
function createNotification(title, message) {
    chrome.notifications.create({
        type: "basic",
        iconUrl: "newtab/chrome.png",
        title: title,
        message: message
    });
}
// #endregion

// #region WebRTC
chrome.privacy.network.webRTCIPHandlingPolicy.set({
    value: 'disable_non_proxied_udp',
});
// #endregion

// #region HTTP Auth
const attemptedRequests = new Set();

chrome.webRequest.onAuthRequired.addListener(function (details, callback) {
    if (details.isProxy) {
        createNotification("请手动输入代理凭据", "代理认证的账号和密码需要手动输入。");
        callback({});
        return;
    }
    if (details.statusCode !== 401 || details.scheme.toLowerCase() !== "basic") {
        callback({});
        return;
    }

    if (attemptedRequests.has(details.requestId)) {
        callback({});
        return;
    }
    attemptedRequests.add(details.requestId);

    chrome.storage.local.get(["credentials"], function (items) {
        if (chrome.runtime.lastError) {
            createNotification("读取失败", "无法读取已保存的网站凭据，请重试。");
            callback({});
            return;
        }

        const requestUrl = new URL(details.url);
        let credentials;

        if (items.credentials != null) {
            for (const item of items.credentials) {
                let websiteUrl;
                const hasScheme = item.url.includes("://");
                try {
                    websiteUrl = new URL(hasScheme ? item.url : `https://${item.url}`);
                } catch (error) {
                    continue;
                }

                if (websiteUrl.protocol !== "https:" || websiteUrl.username !== "" || websiteUrl.password !== "" || websiteUrl.hash !== "") {
                    continue;
                }

                const pathPrefix = websiteUrl.pathname.endsWith("/") ? websiteUrl.pathname : `${websiteUrl.pathname}/`;
                if (websiteUrl.origin === requestUrl.origin &&
                    (requestUrl.pathname === websiteUrl.pathname || requestUrl.pathname.startsWith(pathPrefix)) &&
                    (websiteUrl.search === "" || websiteUrl.search === requestUrl.search)) {
                    credentials = item;
                }
            }
        }

        if (credentials == null || credentials.login == null || credentials.password == null) {
            callback({});
            return;
        }

        callback({
            authCredentials: {
                username: credentials.login,
                password: credentials.password
            }
        });
    });
}, {
    urls: ["https://*/*"]
}, ["asyncBlocking"]);

chrome.webRequest.onCompleted.addListener(function (details) {
    attemptedRequests.delete(details.requestId);
}, {
    urls: ["https://*/*"]
});

chrome.webRequest.onErrorOccurred.addListener(function (details) {
    attemptedRequests.delete(details.requestId);
}, {
    urls: ["https://*/*"]
});

// #endregion

// #region JSON View
chrome.webRequest.onCompleted.addListener(function (details) {
    const contentType = details.responseHeaders?.find(header => header.name.toLowerCase() === 'content-type')?.value ?? '';
    if (!/^(application\/(?:[\w.-]+\+)?json|text\/json)(?:\s*;|$)/i.test(contentType)) {
        return;
    }

    chrome.scripting.executeScript({
        target: { tabId: details.tabId, frameIds: [details.frameId] },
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
    urls: ["https://*/*"],
    types: ["main_frame"]
}, ["responseHeaders"]);
// #endregion
