// Portions adapted from Make Bilibili Great Than Ever Before, see README.md
(() => {
    // flru 1.0.2 by Luke Edwards (MIT), see README.md
    function cache(max) {
        let num, curr, prev;
        const limit = max || 1;
        function keep(key, value) {
            if (++num > limit) {
                prev = curr;
                reset(true);
                ++num;
            }
            curr[key] = value;
        }
        function reset(partial) {
            num = 0;
            curr = Object.create(null);
            if (!partial) prev = Object.create(null);
        }
        reset();
        return {
            clear: reset,
            has(key) { return curr[key] !== undefined || prev[key] !== undefined; },
            get(key) {
                let value = curr[key];
                if (value !== undefined) return value;
                value = prev[key];
                if (value !== undefined) {
                    keep(key, value);
                    return value;
                }
            },
            set(key, value) {
                if (curr[key] !== undefined) curr[key] = value;
                else keep(key, value);
            }
        };
    }

    function disguise(patched, original) {
        const source = original.toString();
        const toString = Function.prototype.toString;
        Object.defineProperties(patched, {
            name: { value: original.name, configurable: true },
            toString: {
                value() { return this === patched ? source : toString.call(this); },
                writable: true,
                configurable: true
            }
        });
    }

    const video = (location.hostname === 'www.bilibili.com' &&
        (location.pathname.startsWith('/video/') || location.pathname.startsWith('/bangumi/play/'))) ||
        (location.hostname === 'player.bilibili.com' && location.pathname === '/player.html');
    const live = location.hostname === 'live.bilibili.com';
    const report = /data\.bilibili\.com|cm\.bilibili\.com|api\.bilibili\.com\/x\/internal\/gaia-gateway\/ExClimbWuzhi/;

    function requestUrl(input) {
        if (typeof input === 'string') return input;
        if ('href' in input) return input.href;
        if ('url' in input) return input.url;
        console.error('Invalid requestInfo', input);
        return null;
    }

    // 播放器画质和设备识别
    if (video || live) {
        const forceKeys = ['bilibili_player_force_DolbyAtmos&8K&HDR', 'bilibili_player_force_hdr', 'bilibili_player_force_8k'];
        for (const key of Object.keys(localStorage)) {
            if (key.startsWith('bilibili_player_force_') && !forceKeys.includes(key)) localStorage.removeItem(key);
        }
        for (const key of forceKeys) {
            if (localStorage.getItem(key) !== '1') localStorage.setItem(key, '1');
        }
        const getItem = sessionStorage.getItem;
        sessionStorage.getItem = function (key) {
            return key === 'enableHEVCError' ? null : getItem.call(this, key);
        };
        Object.defineProperty(navigator, 'userAgent', {
            get() { return 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15'; },
            set() { }
        });
        Object.defineProperty(navigator, 'platform', { get() { return 'MacIntel'; }, set() { } });
        if (matchMedia('(pointer: fine)').matches && matchMedia('(any-hover: hover)').matches &&
            !(matchMedia('(pointer: coarse)').matches && ('ontouchstart' in window || navigator.maxTouchPoints > 0))) {
            Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
        }
    }

    const playurl = /\/\/api\.bilibili\.com\/(?:x\/player\/(?:wbi\/)?playurl|pgc\/player\/web\/(?:v2\/)?playurl|pugv\/player\/web\/playurl)(?:[#/?]|$)/;
    const p2p = /^[^.]*302|302ppio|302kodo|\.mcdn\.bilivideo|szbdyd\.com|\.nexusedgeio\.com|\.ahdohpiechei\.com|\.mountaintoys\.cn|\.bvmlt\.top|yirujs\.com|upos-sz-mirror14b\.bilivideo\.com/;
    const files = cache(400);
    const videos = cache(32);
    const exclusions = cache(256);
    let fileCount = 0;
    let videoCount = 0;
    const hosts = new Map();
    const cdnHosts = new Set();
    const seedHosts = [
        'upos-sz-mirrorali.bilivideo.com',
        'upos-sz-mirrorbos.bilivideo.com',
        'upos-sz-mirror08c.bilivideo.com',
        'upos-sz-mirrorbd.bilivideo.com',
        'upos-sz-mirrorcos.bilivideo.com',
        'upos-sz-mirrorcoso1.bilivideo.com',
        'upos-sz-mirrorcosb.bilivideo.com',
        'upos-sz-staticcos-cmask.bilivideo.com',
        'upos-sz-mirrorcosov.bilivideo.com',
        'upos-sz-mirroraliov.bilivideo.com',
        'upos-sz-estgoss.bilivideo.com',
        'cn-hk-eq-01-01.bilivideo.com',
        'cn-hk-eq-01-03.bilivideo.com',
        'cn-hk-eq-01-09.bilivideo.com',
        'cn-hk-eq-01-13.bilivideo.com'
    ];
    const mirror = /^https?:\/\/(?:upos-\w+-(?!302)[\w-]+|(?:upos|proxy)-tf-[^/]+)\.(?:bilivideo|akamaized)\.(?:com|net)\/upgcxcode/;
    const proxy = /^https?:\/\/(?:(?:\d{1,3}\.){3}\d{1,3}|[^/]+\.mcdn\.bilivideo\.(?:com|cn|net))(?::\d{1,5})?\/v\d\/resource/;
    let lastSuccess = -Infinity;

    function seconds(value) {
        const number = Number(value);
        return Number.isSafeInteger(number) && number > 0 ? number : 0;
    }

    function address(value) {
        const url = new URL(value, location.href);
        let type = 'unknown';
        if (proxy.test(url.href)) {
            type = 'proxy';
        } else if (url.href.includes('/upgcxcode/')) {
            if (p2p.test(url.hostname) || (mirror.test(url.href) && url.searchParams.get('os') === 'mcdn')) type = 'p2p';
            else if (mirror.test(url.href)) type = 'mirror';
            else type = 'bcache';
        } else if (url.href.includes('szbdyd.com')) {
            type = 'source';
        }
        let deadline = seconds(url.searchParams.get('deadline'));
        const expiry = seconds(url.searchParams.get('hdnts')?.match(/(?:^|~)exp=(\d+)/)?.[1] ?? null);
        deadline = deadline && expiry ? Math.min(deadline, expiry) : deadline || expiry;
        return { url, type, deadline };
    }

    function hostState(hostname) {
        if (!hosts.has(hostname)) hosts.set(hostname, { failures: 0, cooldown: 0 });
        return hosts.get(hostname);
    }

    function mediaCandidates(requested, file) {
        const listed = [requested, ...(file?.addresses || [])];
        const candidates = new Map();
        const names = new Set();
        for (const item of file?.addresses || []) {
            if (['mirror', 'bcache'].includes(item.type)) names.add(item.url.hostname);
        }
        for (const name of cdnHosts) names.add(name);
        for (const name of seedHosts) names.add(name);
        const usableNames = [...names].filter(name => !p2p.test(name) && !name.endsWith('.akamaized.net'));
        const add = item => {
            if (!candidates.has(item.url.href)) candidates.set(item.url.href, item);
        };
        const moved = new Set();
        for (const item of listed) {
            const isP2P = ['p2p', 'source', 'proxy'].includes(item.type) || p2p.test(item.url.hostname);
            const key = item.url.pathname + item.url.search;
            add({
                ...item,
                url: isP2P ? item.url : new URL(`https://${item.url.hostname}${key}`),
                tier: isP2P ? 6 : /^(?:upos|proxy)-tf-/.test(item.url.hostname) ? 5 : item.type === 'bcache' ? 1 : 0,
                p2p: isP2P
            });
            if (item.url.pathname.startsWith('/upgcxcode/') && !item.url.hostname.endsWith('.akamaized.net') && !moved.has(key)) {
                moved.add(key);
                for (const name of usableNames) {
                    const isMirror = mirror.test(`https://${name}/upgcxcode/`);
                    add({ ...item, url: new URL(`https://${name}${key}`), type: isMirror ? 'mirror' : 'bcache', tier: isMirror ? 2 : 3, p2p: false });
                }
            }
        }
        const acceptable = [];
        for (const item of candidates.values()) {
            if (!item.p2p) {
                acceptable.push(item);
                continue;
            }
            const url = new URL(item.url);
            if (item.type === 'source') {
                const source = url.searchParams.get('xy_usource');
                if (source) {
                    url.protocol = 'https:';
                    url.hostname = source;
                    url.port = '';
                    acceptable.push({ ...address(url.href), tier: 4, p2p: false });
                }
            } else if (item.type === 'proxy') {
                const proxy = new URL('https://proxy-tf-all-ws.bilivideo.com');
                proxy.searchParams.set('url', url.href);
                acceptable.push({ ...address(proxy.href), deadline: item.deadline, tier: 5, p2p: false });
            }
        }
        return acceptable;
    }

    function isCandidateUsable(item, file, now, nowSec) {
        const excluded = exclusions.get(file?.key);
        return (!item.deadline || item.deadline > nowSec + 60) &&
            (excluded?.get(item.url.hostname) || 0) <= now &&
            (excluded?.get(item.url.href) || 0) <= now;
    }

    function defaultCandidate(candidates, file, now) {
        const nowSec = Date.now() / 1000;
        const usable = candidates.filter(item => isCandidateUsable(item, file, now, nowSec));
        const available = usable.filter(item => hostState(item.url.hostname).cooldown <= now);
        const options = available.length ? available : usable;
        const tier = Math.min(...options.map(item => item.tier));
        const best = options.filter(item => item.tier === tier);
        return best.length ? best[Math.floor(Math.random() * best.length)] : null;
    }

    function replaceP2PUrl(value) {
        const href = String(value);
        if (isKnownNonVideoUrl(href)) return value;
        const requested = address(value);
        const file = files.get(requested.url.pathname);
        if (requested.type === 'unknown' && !file) return value;
        if (!file && ['mirror', 'bcache'].includes(requested.type)) cdnHosts.add(requested.url.hostname);
        const candidates = mediaCandidates(requested, file);
        const original = candidates.find(item => item.url.hostname === requested.url.hostname &&
            item.url.pathname + item.url.search === requested.url.pathname + requested.url.search);
        const now = performance.now();
        const keep = original && isCandidateUsable(original, file, now, Date.now() / 1000) &&
            hostState(original.url.hostname).cooldown <= now;
        const chosen = keep ? original : defaultCandidate(candidates, file, now) ?? original;
        return chosen?.url.href ?? value;
    }

    function readPlayinfo(obj) {
        if (!isObject(obj)) return;
        let dash;
        if (isObject(obj.data) && isObject(obj.data.dash)) dash = obj.data.dash;
        else if (isObject(obj.result)) {
            if (isObject(obj.result.video_info) && isObject(obj.result.video_info.dash)) dash = obj.result.video_info.dash;
            else if (isObject(obj.result.dash)) dash = obj.result.dash;
        }
        if (!dash) return;
        const representations = [];
        for (const [kind, list] of [
            ['video', dash.video],
            ['audio', dash.audio],
            ['audio', isObject(dash.dolby) ? dash.dolby.audio : null],
            ['audio', isObject(dash.flac) ? dash.flac.audio : null]
        ]) {
            if (Array.isArray(list)) {
                for (const item of list) {
                    if (isObject(item)) representations.push([kind, item]);
                }
            } else if (isObject(list)) representations.push([kind, list]);
        }
        const listed = [];
        let videoKey = null;
        for (const [kind, representation] of representations) {
            const urls = new Set();
            for (const value of [representation.baseUrl, representation.base_url, representation.backupUrl, representation.backup_url]) {
                if (typeof value === 'string') urls.add(value);
                else if (Array.isArray(value)) {
                    for (const item of value) {
                        if (typeof item === 'string') urls.add(item);
                    }
                }
            }
            const addresses = [];
            for (const value of urls) {
                let url;
                try { url = new URL(value); }
                catch { continue; }
                const item = address(url.href);
                addresses.push(item);
                if (['mirror', 'bcache'].includes(item.type)) cdnHosts.add(item.url.hostname);
            }
            if (!addresses.length) continue;
            let known;
            for (const item of addresses) {
                known = files.get(item.url.pathname);
                if (known) break;
            }
            videoKey ??= known?.videoKey ?? null;
            listed.push({ kind, representation, addresses, known });
        }
        videoKey ??= `video-${++videoCount}`;
        const videoFiles = [];
        for (const { kind, representation, addresses, known } of listed) {
            const segment = isObject(representation.SegmentBase) ? representation.SegmentBase :
                isObject(representation.segment_base) ? representation.segment_base : null;
            const init = segment ? byteRange(segment.Initialization ?? segment.initialization) : null;
            const index = segment ? byteRange(segment.indexRange ?? segment.index_range) : null;
            const file = {
                key: known?.key ?? `file-${++fileCount}`,
                videoKey,
                kind,
                codecs: typeof representation.codecs === 'string' ? representation.codecs : '',
                bandwidth: Number(representation.bandwidth) || 0,
                segmentBase: init && index ? { init, index } : null,
                addresses
            };
            videoFiles.push(file);
            for (const item of addresses) {
                files.set(item.url.pathname, file);
            }
        }
        videos.set(videoKey, videoFiles);
    }

    function isObject(value) {
        return typeof value === 'object' && value !== null;
    }

    function byteRange(value) {
        return typeof value === 'string' ? toByteRange(/^(\d+)-(\d+)$/.exec(value.trim())) : null;
    }

    function exclude(file, hostname, until) {
        if (!file) return;
        let excluded = exclusions.get(file.key);
        if (!excluded) {
            excluded = new Map();
            exclusions.set(file.key, excluded);
        }
        excluded.set(hostname, until);
    }

    function recordOutcome(value, status, elapsed, redirected = false) {
        const item = address(value);
        if (item.type === 'unknown' && !files.has(item.url.pathname)) return;
        const now = performance.now();
        const hostname = item.url.hostname;
        const host = hostState(hostname);
        const file = files.get(item.url.pathname);
        if (status >= 200 && status < 300 && !redirected) {
            host.failures = 0;
            lastSuccess = now;
            return;
        }
        if (redirected || [404, 410].includes(status)) {
            exclude(file, hostname, Infinity);
            return;
        }
        if ([401, 403].includes(status)) {
            exclude(file, item.url.href, now + 60000);
            return;
        }
        if (!status && now - lastSuccess > 3000) return;
        let delay = 0;
        if ([412, 429, 503].includes(status)) delay = 2000 * (2 ** Math.min(host.failures, 3));
        else if (status >= 500 || !status) delay = 1000 * (2 ** Math.min(host.failures, 5));
        if (!status && elapsed < 1000) delay = 60000 * (2 ** Math.min(host.failures, 2));
        if (delay) {
            host.failures++;
            host.cooldown = Math.max(host.cooldown, now + delay);
        }
    }

    let playinfo = window.__playinfo__;
    let lastPlayinfo = null;
    function readEmbedded(value) {
        if (value !== lastPlayinfo && isObject(value)) {
            lastPlayinfo = value;
            readPlayinfo(value);
        }
    }
    readEmbedded(playinfo);
    try {
        Object.defineProperty(window, '__playinfo__', {
            configurable: true,
            enumerable: true,
            get() { return playinfo; },
            set(value) {
                playinfo = value;
                readEmbedded(value);
            }
        });
    } catch (e) { console.warn('Failed to trap window.__playinfo__', e); }
    document.addEventListener('DOMContentLoaded', () => readEmbedded(window.__playinfo__), { once: true });

    // 直播原画和转发域名
    let forceQuality = true;
    const qualityUrls = cache(300);
    const errors = [];
    const quality = /(live-bvc\/\d+\/live_\d+_\d+)_\w+/;
    const smtcdns = /[\w.]+\.smtcdns.net\/([\w-]+\.bilivideo.com\/)/;
    const beforeFetch = [
        args => {
            const url = requestUrl(args[0]);
            return typeof url === 'string' && report.test(url) ? new Response() : args;
        },
        args => {
            if (!live || !forceQuality) return args;
            const originalUrl = requestUrl(args[0]);
            if (originalUrl === null) return args;
            let url = originalUrl;
            if (quality.test(url)) {
                url = url.replace(quality, '$1').replaceAll(/(\d+)_(?:mini|pro)hevc/g, '$1');
                qualityUrls.set(url, originalUrl);
            }
            url = url.replace(smtcdns, '$1');
            if (url !== originalUrl) args[0] = args[0] instanceof Request ? new Request(url, args[0]) : url;
            return args;
        },
        args => {
            const url = requestUrl(args[0]);
            if (url === null) return args;
            const value = replaceP2PUrl(url);
            if (value !== url) args[0] = args[0] instanceof Request ? new Request(value, args[0]) : value;
            return args;
        }
    ];
    const afterFetch = [
        async (response, fetchArgs, $fetch) => {
            if (!response.redirected) {
                return response;
            }
            const inputUrl = requestUrl(fetchArgs[0]);
            if (!inputUrl || isKnownNonVideoUrl(inputUrl)) {
                return response;
            }
            let requested;
            try {
                const href = inputUrl.startsWith('//') ? 'https:' + inputUrl : inputUrl;
                requested = address(href);
            }
            catch {
                return response;
            }
            const file = files.get(requested.url.pathname) ?? null;
            if (file === null && requested.type === 'unknown') {
                return response;
            }
            let currentResponse = response;
            let currentAddress = requested;
            const tried = new Set([requested.url.hostname]);
            let candidates = null;
            for (let attempt = 0; attempt < MAX_REDIRECT_RETRIES; attempt++) {
                if (!isP2PRedirect(currentResponse)) {
                    return currentResponse;
                }
                currentResponse.body?.cancel().catch(noop);
                if (file !== null) {
                    recordOutcome(currentAddress.url.href, currentResponse.status, 0, true);
                }
                console.warn('[player-interceptor] P2P redirect detected in fetch, retrying on another host', {
                    from: currentAddress.url.hostname,
                    to: currentResponse.url
                });
                candidates ??= mediaCandidates(requested, file);
                const next = defaultCandidate(candidates.filter(candidate => !tried.has(candidate.url.hostname)), file, performance.now());
                if (next === null) {
                    break;
                }
                tried.add(next.url.hostname);
                currentAddress = next;
                const input = fetchArgs[0];
                const nextInput = (typeof input === 'string' || 'href' in input)
                    ? next.url.href
                    : new Request(next.url.href, input);
                currentResponse = await $fetch(nextInput, fetchArgs[1]);
            }
            if (isP2PRedirect(currentResponse)) {
                currentResponse.body?.cancel().catch(noop);
                if (file !== null) {
                    recordOutcome(currentAddress.url.href, currentResponse.status, 0, true);
                }
                throw new window.TypeError('Failed to fetch');
            }
            return currentResponse;
        },
        (response, args) => {
            const url = response.url || requestUrl(args[0]);
            if (url && playurl.test(url)) response.clone().json().then(readPlayinfo).catch(e => console.error(e));
            return response;
        },
        (response, args, fetch) => {
            if (!live || !/\.bilivideo\.|\.m3u8|\.m4s|\.flv/.test(response.url) || response.ok) return response;
            const now = Date.now();
            errors.push(now);
            while (errors[0] < now - 30000) errors.shift();
            if (forceQuality && errors.length >= 5) {
                forceQuality = false;
                console.warn('原画不可用，已切换至播放器选择的清晰度');
                const showNotice = () => {
                    const notice = document.createElement('div');
                    notice.textContent = '原画不可用，已恢复播放器所选清晰度';
                    notice.className = 'newtab-cdn-notice';
                    const style = document.createElement('style');
                    style.textContent = `
                        .newtab-cdn-notice {
                            position: fixed;
                            top: 24px;
                            right: 24px;
                            z-index: 2147483647;
                            max-width: calc(100vw - 48px);
                            box-sizing: border-box;
                            padding: 14px 20px;
                            border-radius: 4px;
                            background: #323232;
                            color: #fff;
                            box-shadow: 0 3px 8px #0006;
                            font-size: 14px;
                        }
                    `;
                    document.head.appendChild(style);
                    document.body.appendChild(notice);
                    setTimeout(() => {
                        notice.remove();
                        style.remove();
                    }, 6000);
                };
                if (document.body) showNotice();
                else document.addEventListener('DOMContentLoaded', showNotice, { once: true });
            }
            if (qualityUrls.has(response.url)) {
                const oldUrl = qualityUrls.get(response.url);
                const request = args[0] instanceof Request ? new Request(oldUrl, args[0]) : oldUrl;
                return fetch(request, args[1]);
            }
            return response;
        }
    ];
    const originalFetch = window.fetch;
    window.fetch = async function (...args) {
        let fetchArgs = args;
        for (const callback of beforeFetch) {
            try {
                const result = callback(fetchArgs);
                if (result === null) return new Response();
                if ('body' in result) return result;
                fetchArgs = result;
            } catch (e) { console.error('Failed to replace fetcherArgs', e, { fetchArgs }); }
        }
        const input = fetchArgs[0];
        const url = input instanceof Request ? input.url : typeof input === 'string' ? input : input?.href;
        const started = performance.now();
        let response;
        try {
            response = await originalFetch.apply(this, fetchArgs);
        } catch (e) {
            try {
                const signal = fetchArgs[1]?.signal ?? (input instanceof Request ? input.signal : null);
                if (url && !signal?.aborted) recordOutcome(url, 0, performance.now() - started);
            } catch (error) { console.error(error); }
            throw e;
        }
        try {
            if (url) {
                const redirected = response.url && ['p2p', 'source', 'proxy'].includes(address(response.url).type);
                recordOutcome(url, response.status, performance.now() - started, redirected);
            }
        } catch (e) { console.error(e); }
        for (const callback of afterFetch) response = await callback(response, fetchArgs, originalFetch);
        return response;
    };
    disguise(window.fetch, originalFetch);

    // 媒体地址和播放接口响应
    const media = new WeakMap();
    const src = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
    Object.defineProperty(HTMLMediaElement.prototype, 'src', {
        ...src,
        set(value) {
            if (!media.has(this)) {
                this.addEventListener('error', () => {
                    if (this.error?.code !== 2) return;
                    const state = media.get(this);
                    recordOutcome(state.url, 0, performance.now() - state.started);
                });
                this.addEventListener('loadeddata', () => recordOutcome(media.get(this).url, 200, 0));
            }
            let url = value;
            try { url = replaceP2PUrl(value); }
            catch (e) { console.error('Failed to handle media src', e, { value }); }
            media.set(this, { url, started: performance.now() });
            src.set.call(this, url);
        }
    });
    const beforeOpen = [
        args => {
            const url = typeof args[1] === 'string' ? args[1] : args[1].href;
            return report.test(url) ? null : args;
        },
        args => {
            const url = typeof args[1] === 'string' ? args[1] : args[1].href;
            const value = replaceP2PUrl(url);
            if (value !== url) args[1] = value;
            return args;
        }
    ];
    const afterResponse = [
        (method, url, response) => {
            if (!playurl.test(url)) return response;
            if (typeof response === 'string') {
                try { readPlayinfo(JSON.parse(response)); }
                catch (e) { console.error(e); }
            } else {
                readPlayinfo(response);
            }
            return response;
        }
    ];
    const noop = () => { };
    const MAX_REDIRECT_RETRIES = 4;
    const xhrHooks = {
        open: beforeOpen,
        response: afterResponse,
        send: [ctx => {
            const request = toMediaXhrRequest(ctx);
            return request?.requested ? serveDirect(request, request.requested, originalFetch) : null;
        }]
    };
    function isKnownNonVideoUrl(href) {
        return href.startsWith('data:') || href.startsWith('blob:') ||
            ['bilibili.com', 'hdslb.com', 'bvc.bilivideo.com', 'bvc-drm.bilivideo.com'].some(host => href.includes(host));
    }
    function isP2PRedirect(response) {
        if (response.type === 'opaqueredirect'
            || response.status === 301
            || response.status === 302
            || response.status === 303
            || response.status === 307
            || response.status === 308) {
            return true;
        }
        if (!response.redirected) {
            return false;
        }
        try {
            return p2p.test(new URL(response.url).hostname);
        }
        catch {
            return false;
        }
    }
    const rangeHeaderRegex = /^bytes=(\d+)-(\d+)$/i;
    function parseRangeHeader(value) {
        return toByteRange(rangeHeaderRegex.exec(value.trim()));
    }
    function toByteRange(match) {
        if (match === null) {
            return null;
        }
        const start = Number(match[1]);
        const end = Number(match[2]);
        return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end ? { start, end } : null;
    }
    function toMediaXhrRequest(ctx) {
        if (ctx.method !== 'GET'
            || !ctx.async
            || ctx.responseType !== 'arraybuffer'
            || ctx.body != null
            || ctx.hasUrlCredentials
            || ctx.withCredentials) {
            return null;
        }
        const { url } = ctx;
        if ((!url.startsWith('https:') && !url.startsWith('http:')) || isKnownNonVideoUrl(url)) {
            return null;
        }
        let range = null;
        for (let i = 0, len = ctx.headers.length; i < len; i++) {
            const [name, value] = ctx.headers[i];
            if (name === 'range') {
                if (range !== null) {
                    return null;
                }
                range = parseRangeHeader(value);
                if (range === null) {
                    return null;
                }
            }
            else if (name !== 'accept') {
                return null;
            }
        }
        let requested;
        try {
            requested = address(url);
        }
        catch {
            return null;
        }
        const file = files.get(requested.url.pathname) ?? null;
        if (file === null && requested.type === 'unknown') {
            return null;
        }
        const candidates = mediaCandidates(requested, file);
        return { ctx, range, file, candidates, requested: candidates.find(item => item.url.href === requested.url.href) ?? null };
    }
    function serveDirect(request, initial, nativeFetch) {
        return (sink) => {
            void (async () => {
                const headers = new Headers();
                for (let i = 0, len = request.ctx.headers.length; i < len; i++) {
                    const [name, value] = request.ctx.headers[i];
                    headers.append(name, value);
                }
                const tried = new Set();
                let current = initial;
                let response = null;
                let started = 0;
                for (let attempt = 0; current !== null && attempt <= MAX_REDIRECT_RETRIES; attempt++) {
                    if (!sink.inFlight) {
                        return;
                    }
                    tried.add(current.url.hostname);
                    started = performance.now();
                    let res;
                    try {
                        res = await nativeFetch(current.url.href, {
                            method: 'GET',
                            headers,
                            mode: 'cors',
                            credentials: 'same-origin',
                            cache: 'default',
                            redirect: current.url.hostname.endsWith('.akamaized.net') ? 'follow' : 'manual',
                            referrerPolicy: 'strict-origin-when-cross-origin',
                            signal: sink.signal
                        });
                    }
                    catch {
                        if (!sink.signal.aborted) recordOutcome(current.url.href, 0, performance.now() - started);
                        sink.error();
                        return;
                    }
                    if (!isP2PRedirect(res)) {
                        response = res;
                        break;
                    }
                    res.body?.cancel().catch(noop);
                    if (request.file !== null) {
                        recordOutcome(current.url.href, res.status, 0, true);
                    }
                    console.warn('[player-interceptor] P2P redirect detected in XHR, retrying on another host', {
                        from: current.url.hostname,
                        to: res.type === 'opaqueredirect' ? 'opaqueredirect' : res.url
                    });
                    current = defaultCandidate(request.candidates.filter(candidate => !tried.has(candidate.url.hostname)), request.file, performance.now());
                }
                if (response === null) {
                    sink.error();
                    return;
                }
                const responseHeaders = [];
                response.headers.forEach((value, name) => {
                    responseHeaders.push([name, value]);
                });
                sink.headersReceived(response.status, responseHeaders, response.statusText);
                if (!sink.inFlight) {
                    response.body?.cancel().catch(noop);
                    return;
                }
                if (!response.body) {
                    recordOutcome(current.url.href, response.status, performance.now() - started);
                    sink.done(new window.ArrayBuffer(0));
                    return;
                }
                const rawLength = response.headers.get('content-length');
                const parsedLength = rawLength === null || rawLength.trim() === '' ? Number.NaN : Number(rawLength);
                const knownTotal = Number.isSafeInteger(parsedLength) && parsedLength >= 0 ? parsedLength : null;
                const chunks = [];
                let loaded = 0;
                const reader = response.body.getReader();
                try {
                    for (;;) {
                        const { done, value } = await reader.read();
                        if (done) {
                            break;
                        }
                        chunks.push(value);
                        loaded += value.byteLength;
                        sink.progress(loaded, knownTotal === null ? loaded : Math.max(knownTotal, loaded));
                    }
                }
                catch {
                    if (!sink.signal.aborted) recordOutcome(current.url.href, 0, performance.now() - started);
                    sink.error();
                    return;
                }
                finally {
                    reader.releaseLock();
                }
                if (sink.ended) {
                    return;
                }
                recordOutcome(current.url.href, response.status, performance.now() - started);
                const buffer = new window.ArrayBuffer(loaded);
                const bytes = new window.Uint8Array(buffer);
                let offset = 0;
                for (let i = 0, len = chunks.length; i < len; i++) {
                    bytes.set(chunks[i], offset);
                    offset += chunks[i].byteLength;
                }
                sink.done(buffer);
            })();
        };
    }
    const NativeXMLHttpRequest = window.XMLHttpRequest;
    const { dispatchEvent: nativeDispatchEvent } = window.EventTarget.prototype;
    const states = new WeakMap();
    const blocked = new WeakSet();
    class SyntheticXhrSink {
        xhr;
        state;
        readyState = 1;
        status = 0;
        statusText = '';
        headers = new Map();
        body = null;
        ended = false;
        committed = false;
        lastProgressAt = -Infinity;
        timer = null;
        controller = new AbortController();
        signal = this.controller.signal;
        constructor(xhr, state) {
            this.xhr = xhr;
            this.state = state;
        }
        get inFlight() {
            return !this.ended && this.readyState !== 4;
        }
        start(responder) {
            if (!this.emitProgress('loadstart', false, 0, 0))
                return;
            const { timeout } = this.xhr;
            if (timeout > 0) {
                this.timer = setTimeout(() => {
                    this.timer = null;
                    if (this.inFlight)
                        this.fail('timeout', 'XMLHttpRequest timed out', 'TimeoutError');
                }, timeout);
            }
            Promise.resolve()
                .then(() => {
                    if (this.ended) return;
                    try {
                        responder(this);
                    } catch (e) {
                        console.error('XMLHttpRequest responder failed', e, { url: this.state.url });
                        this.error();
                    }
                })
                .finally(noop);
        }
        headersReceived(status, headers, statusText = '') {
            if (!this.inFlight || this.committed)
                return;
            this.committed = true;
            this.status = status;
            this.statusText = statusText;
            this.headers = new Map(headers.map(([name, value]) => [name.toLowerCase(), value]));
            this.readyState = 2;
            this.emit('readystatechange');
        }
        progress(loaded, total) {
            if (!this.inFlight || !this.committed)
                return;
            const now = performance.now();
            if (now - this.lastProgressAt < 50)
                return;
            this.lastProgressAt = now;
            this.readyState = 3;
            if (this.emit('readystatechange'))
                this.emitProgress('progress', true, loaded, total);
        }
        done(body) {
            if (!this.inFlight || !this.committed)
                return;
            this.clearTimer();
            if (this.readyState === 2) {
                this.readyState = 3;
                if (!this.emit('readystatechange'))
                    return;
            }
            const length = body.byteLength;
            this.body = body;
            this.readyState = 4;
            if (this.emitProgress('progress', true, length, length)
                && this.emit('readystatechange')
                && this.emitProgress('load', true, length, length)) {
                this.emitProgress('loadend', true, length, length);
            }
            this.ended = true;
        }
        error() {
            if (this.inFlight)
                this.fail('error', 'XMLHttpRequest failed', 'NetworkError');
        }
        abort() {
            if (this.inFlight) {
                this.fail('abort', 'The user aborted a request.', 'AbortError');
            }
            if (this.readyState === 4) {
                this.readyState = 0;
                this.status = 0;
                this.statusText = '';
                this.headers.clear();
                this.body = null;
            }
        }
        terminate() {
            this.ended = true;
            this.clearTimer();
            this.controller.abort(new window.DOMException('XMLHttpRequest re-opened', 'AbortError'));
        }
        fail(type, message, name) {
            this.controller.abort(new window.DOMException(message, name));
            this.clearTimer();
            this.readyState = 4;
            this.status = 0;
            this.statusText = '';
            this.headers.clear();
            this.body = null;
            if (this.emit('readystatechange') && this.emitProgress(type, false, 0, 0)) {
                this.emitProgress('loadend', false, 0, 0);
            }
            this.ended = true;
        }
        clearTimer() {
            if (this.timer !== null) {
                clearTimeout(this.timer);
                this.timer = null;
            }
        }
        emit(type) {
            Reflect.apply(nativeDispatchEvent, this.xhr, [new window.Event(type)]);
            return !this.ended;
        }
        emitProgress(type, lengthComputable, loaded, total) {
            Reflect.apply(nativeDispatchEvent, this.xhr, [new window.ProgressEvent(type, { lengthComputable, loaded, total })]);
            return !this.ended;
        }
    }
    const PatchedXMLHttpRequest = class extends NativeXMLHttpRequest {
        open(...$args) {
            blocked.delete(this);
            const previous = states.get(this)?.fake ?? null;
            let xhrArgs = $args;
            for (const onXhrOpen of xhrHooks.open) {
                try {
                    if (xhrArgs === null) {
                        break;
                    }
                    xhrArgs = onXhrOpen(xhrArgs, this);
                }
                catch (e) {
                    console.error('Failed to replace P2P for XMLHttpRequest.prototype.open', e);
                }
            }
            if (xhrArgs === null) {
                console.debug('XHR aborted', { $args });
                previous?.terminate();
                states.delete(this);
                blocked.add(this);
                return;
            }
            super.open(...xhrArgs);
            previous?.terminate();
            const [, finalUrl, asyncArg, username, password] = xhrArgs;
            let absoluteUrl;
            try {
                absoluteUrl = new URL(finalUrl, window.location.href).href;
            }
            catch {
                absoluteUrl = typeof finalUrl === 'string' ? finalUrl : finalUrl.href;
            }
            states.set(this, {
                method: $args[0],
                originalUrl: $args[1],
                url: absoluteUrl,
                async: xhrArgs.length < 3 || Boolean(asyncArg),
                hasUrlCredentials: username != null || password != null,
                headers: [],
                nativeSent: false,
                canceled: false,
                fake: null,
                response: null,
                lastResponseLength: null
            });
            if (previous && previous.readyState !== 1) {
                Reflect.apply(nativeDispatchEvent, this, [new window.Event('readystatechange')]);
            }
        }
        setRequestHeader(name, value) {
            if (blocked.has(this)) {
                return;
            }
            const state = states.get(this);
            if (state?.fake) {
                throw invalidState('Failed to execute \'setRequestHeader\' on \'XMLHttpRequest\': The object\'s state must be OPENED.');
            }
            super.setRequestHeader(name, value);
            state?.headers.push([name.toLowerCase(), value]);
        }
        send(body) {
            if (blocked.has(this)) {
                return;
            }
            const state = states.get(this);
            if (!state) {
                return super.send(body);
            }
            if (state.fake) {
                throw invalidState('Failed to execute \'send\' on \'XMLHttpRequest\': The object\'s state must be OPENED.');
            }
            if (state.nativeSent) {
                state.nativeSent = true;
                return super.send(body);
            }
            const ctx = {
                method: state.method.toUpperCase(),
                url: state.url,
                async: state.async,
                hasUrlCredentials: state.hasUrlCredentials,
                headers: state.headers,
                body,
                responseType: this.responseType,
                withCredentials: this.withCredentials
            };
            let responder = null;
            for (const onXhrSend of xhrHooks.send) {
                try {
                    responder = onXhrSend(ctx);
                }
                catch (e) {
                    console.error('Failed to call onXhrSend', e);
                    responder = null;
                }
                if (responder) {
                    break;
                }
            }
            if (responder && (ctx.responseType !== 'arraybuffer' || !ctx.async)) {
                console.error('Only async arraybuffer XMLHttpRequest can be answered by a responder', { url: ctx.url });
                responder = null;
            }
            if (!responder) {
                state.nativeSent = true;
                const started = performance.now();
                this.addEventListener('loadend', () => {
                    if (state !== states.get(this) || state.canceled)
                        return;
                    const redirected = this.responseURL && ['p2p', 'source', 'proxy'].includes(address(this.responseURL).type);
                    recordOutcome(state.url, this.status, performance.now() - started, redirected);
                }, { once: true });
                return super.send(body);
            }
            state.fake = new SyntheticXhrSink(this, state);
            state.fake.start(responder);
        }
        abort() {
            const state = states.get(this);
            if (state)
                state.canceled = true;
            const fake = state?.fake;
            if (fake) {
                fake.abort();
            }
            else {
                super.abort();
            }
        }
        get readyState() {
            return states.get(this)?.fake?.readyState ?? super.readyState;
        }
        get status() {
            return states.get(this)?.fake?.status ?? super.status;
        }
        get statusText() {
            return states.get(this)?.fake?.statusText ?? super.statusText;
        }
        get responseURL() {
            const state = states.get(this);
            if (!state?.fake) {
                return super.responseURL;
            }
            return state.fake.status === 0 ? '' : state.url;
        }
        get response() {
            const state = states.get(this);
            if (state?.fake) {
                return state.fake.readyState === 4 ? state.fake.body : null;
            }
            const originalResponse = super.response;
            if (!state) {
                return originalResponse;
            }
            const responseLength = typeof originalResponse === 'string'
                ? originalResponse.length
                : null;
            if (state.lastResponseLength !== responseLength) {
                state.response = null;
                state.lastResponseLength = responseLength;
            }
            if (state.response !== null) {
                return state.response;
            }
            let finalResponse = originalResponse;
            for (const onXhrResponse of xhrHooks.response) {
                try {
                    finalResponse = onXhrResponse(state.method, state.originalUrl, finalResponse, this);
                }
                catch (e) {
                    console.error('Failed to call onXhrResponse', e);
                }
            }
            state.response = finalResponse;
            return finalResponse;
        }
        get responseText() {
            if (states.get(this)?.fake) {
                return super.responseText;
            }
            const response = this.response;
            return typeof response === 'string'
                ? response
                : super.responseText;
        }
        getResponseHeader(name) {
            const fake = states.get(this)?.fake;
            if (!fake) {
                return super.getResponseHeader(name);
            }
            return fake.status === 0 ? null : fake.headers.get(name.toLowerCase()) ?? null;
        }
        getAllResponseHeaders() {
            const fake = states.get(this)?.fake;
            if (!fake) {
                return super.getAllResponseHeaders();
            }
            if (fake.status === 0) {
                return '';
            }
            return Array.from(fake.headers.keys()).sort().map(name => `${name}: ${fake.headers.get(name)}\r\n`).join('');
        }
    };
    const patchedKeys = Object.getOwnPropertyNames(PatchedXMLHttpRequest.prototype);
    for (let i = 0, len = patchedKeys.length; i < len; i++) {
        const key = patchedKeys[i];
        if (key === 'constructor') {
            continue;
        }
        Object.defineProperty(PatchedXMLHttpRequest.prototype, key, { enumerable: true });
        const value = Object.getOwnPropertyDescriptor(PatchedXMLHttpRequest.prototype, key)?.value;
        const native = Object.getOwnPropertyDescriptor(NativeXMLHttpRequest.prototype, key)?.value;
        if (typeof value === 'function' && typeof native === 'function') {
            disguise(value, native);
        }
    }
    disguise(PatchedXMLHttpRequest, NativeXMLHttpRequest);
    function invalidState(message) {
        return new window.DOMException(message, 'InvalidStateError');
    }
    window.XMLHttpRequest = PatchedXMLHttpRequest;
})();
