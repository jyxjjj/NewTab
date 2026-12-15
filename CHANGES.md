# Changes

### Bilibili

The Bilibili scripts include selected fixes from [Make Bilibili Great Than Ever Before](https://github.com/SukkaW/Make-Bilibili-Great-Than-Ever-Before) after version 1.9.2 through commit [34db88d6](https://github.com/SukkaW/Make-Bilibili-Great-Than-Ever-Before/commit/34db88d6dfc311e36ee7051b639d68077d853eed).

- Updated the CDN seed list and added support for mirror names containing hyphens
- Preserved the original host in signed `/v1/resource/` URLs sent through the Bilibili proxy
- Limited HTTP 401 and 403 exclusions to the rejected URL so other signatures on the same host remain available
- Retried media requests on alternate CDN hosts when a P2P redirect was detected
- Used Fetch to handle redirects for eligible media XHR requests while preserving response headers, progress events, cancellation and timeouts
- Fixed `localStorage.key()` returning duplicate or stale keys after updates and removals

Updated the in-memory IndexedDB bundle from fake-indexeddb 6.2.6 to [6.2.9](https://github.com/dumbmatter/fakeIndexedDB/blob/v6.2.9/CHANGELOG.md) for faster index updates, fixes to transaction aborts and typed array keys, and support for iterable store names.
