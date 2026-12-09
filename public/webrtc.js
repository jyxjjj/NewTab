chrome.privacy.network.webRTCIPHandlingPolicy.set({
    value: 'disable_non_proxied_udp',
    scope: chrome.extension.inIncognitoContext ? 'incognito_session_only' : 'regular',
});
