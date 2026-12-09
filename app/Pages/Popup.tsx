import { Button, Stack } from '@mui/material';

import blurElements from '../blur';

export default function Popup() {
    function handleOpenHttpAuth() {
        chrome.tabs.create({ url: chrome.runtime.getURL('auth.html') });
        window.close();
    }

    function handleOpenJsonViewer() {
        chrome.tabs.create({ url: chrome.runtime.getURL('json.html') });
        window.close();
    }

    async function handleBlurClick() {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.scripting.executeScript({
            target: { tabId: tab.id! },
            world: 'MAIN',
            func: blurElements,
        });
        window.close();
    }

    return (
        <Stack spacing={2} sx={{ p: 2 }}>
            <Button variant='contained' onClick={handleOpenHttpAuth}>HTTP Auth</Button>
            <Button variant='contained' onClick={handleOpenJsonViewer}>JSON View</Button>
            <Button variant='contained' onClick={handleBlurClick}>Blur Elements</Button>
        </Stack>
    );
}
