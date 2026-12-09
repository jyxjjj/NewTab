window._gaUserPrefs = {
    ioo: () => true,
};

(() => {
    const noop = () => { };
    function readonly(target, key, value) {
        Object.defineProperty(target, key, { get() { return value; }, set: noop, configurable: false, enumerable: true });
    }

    // 防止叔叔不肯出自己和父母的棺材钱
    const neverResolvedPromise = new Promise(noop);
    const noopNeverResolvedPromise = () => neverResolvedPromise;
    class MockDataChannel {
        static {
            this.prototype.close = noop;
            this.prototype.send = noop;
            this.prototype.addEventListener = noop;
            this.prototype.removeEventListener = noop;
            this.prototype.onbufferedamountlow = noop;
            this.prototype.onclose = noop;
            this.prototype.onerror = noop;
            this.prototype.onmessage = noop;
        }
        toString() { return '[object RTCDataChannel]'; }
    }
    class MockRTCSessionDescription {
        constructor(init) {
            this.type = init.type;
            this.sdp = init.sdp || '';
        }
        toJSON() { return { type: this.type, sdp: this.sdp }; }
        toString() { return '[object RTCSessionDescription]'; }
    }
    const localDescription = new MockRTCSessionDescription({ type: 'offer', sdp: '' });
    class MockRTCPeerConnection {
        createDataChannel() { return new MockDataChannel(); }
        static {
            this.prototype.close = noop;
            this.prototype.createOffer = noopNeverResolvedPromise;
            this.prototype.setLocalDescription = noop;
            this.prototype.setRemoteDescription = noop;
            this.prototype.addEventListener = noop;
            this.prototype.removeEventListener = noop;
            this.prototype.addIceCandidate = noop;
            this.prototype.setConfiguration = noop;
            this.prototype.localDescription = localDescription;
            this.prototype.createAnswer = noopNeverResolvedPromise;
            this.prototype.onicecandidate = noop;
        }
        toString() { return '[object RTCPeerConnection]'; }
    }
    for (const key of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection']) {
        if (key in window) readonly(window, key, MockRTCPeerConnection);
    }
    for (const key of ['RTCDataChannel', 'webkitRTCDataChannel', 'mozRTCDataChannel']) {
        if (key in window) readonly(window, key, MockDataChannel);
    }
    readonly(window, 'RTCSessionDescription', MockRTCSessionDescription);
})();
