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
