# New Tab

This project is solely intended to address the “Remove Doodle” and “Not Enough Shortcuts” issues.

## Installation

```zsh
cp public/manifest.example.json public/manifest.json
vim public/manifest.json # Optional: add JumpServer watermark removal
npm i
npm run build
```

## Chrome Extension

Load the `dist` folder as an unpacked extension.

## LICENSE

[AGPL-3.0-Only](LICENSE)

### Bilibili Script Attribution

Thanks to the authors of these open-source projects for their work.

| Repository | Author | Version | Commit Hash | License |
| :---: | :---: | :---: | :---: | :---: |
| [Make Bilibili Great Than Ever Before](https://github.com/SukkaW/Make-Bilibili-Great-Than-Ever-Before) | [Sukka](https://github.com/SukkaW) | 1.9.2 + [upstream fixes](CHANGES.md#bilibili) | [51046e5ef213884c8bc7e4da5920dd0199ee39a5](https://github.com/SukkaW/Make-Bilibili-Great-Than-Ever-Before/tree/51046e5ef213884c8bc7e4da5920dd0199ee39a5) | [MIT](https://github.com/SukkaW/Make-Bilibili-Great-Than-Ever-Before/blob/51046e5ef213884c8bc7e4da5920dd0199ee39a5/LICENSE) |
| [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) | [Jeremy Scheff](https://github.com/dumbmatter) | 6.2.9 | [340d71d37810912674b1d9e5d59d6a7f28a16308](https://github.com/dumbmatter/fakeIndexedDB/tree/340d71d37810912674b1d9e5d59d6a7f28a16308) | [Apache-2.0](https://github.com/dumbmatter/fakeIndexedDB/blob/340d71d37810912674b1d9e5d59d6a7f28a16308/LICENSE) |
| [flru](https://github.com/lukeed/flru) | [Luke Edwards](https://github.com/lukeed) | 1.0.2 | [35d9a9aa9d29a6c6a2fb7948be04c1f6dddc3baf](https://github.com/lukeed/flru/tree/35d9a9aa9d29a6c6a2fb7948be04c1f6dddc3baf) | [MIT](https://github.com/lukeed/flru/blob/35d9a9aa9d29a6c6a2fb7948be04c1f6dddc3baf/license) |

Portions of the Bilibili scripts and the cache implementation are adapted from Make Bilibili Great Than Ever Before and flru, respectively. The in-memory IndexedDB implementation uses a browser bundle of fake-indexeddb adapted to use `scheduler.postTask` or `setTimeout` for task scheduling.

## Feature

### Privacy

- Opt out of Google Analytics and block its tracking scripts

- Block WebRTC connections and disable non-proxied UDP on matching sites

### HTTP Auth

- Manage HTTPS Basic authentication credentials from the extension popup

### JSON View

- Automatically display HTTPS JSON pages in the viewer

- Provide tree, chart and editor modes, with JSON formatting, syntax highlighting, line numbers and byte counts

### Blur Elements

- Start from the extension popup, hover over an element and press B to toggle blur, or Esc to exit selection

- Click Blur Elements again to restore all blurred elements

### Bilibili

- Remove the grey effect of the entire site when the uncle Chen is dead.

- Remove uncle Chen's Tears when Blocking Ads.

- Remove P2P (Testing).

- Removes copy restrictions on Bilibili articles.

- Other multiple optimizations.

- Store selected logging, fingerprinting, and PCDN data in memory using IndexedDB, and remove their existing persistent databases.

### JumpServer Watermark Removal

To enable JumpServer watermark removal, add a `content_scripts` entry for `jumpserver.js` to `public/manifest.json`, with `matches` restricted to your JumpServer domain and `run_at` set to `document_idle`.
