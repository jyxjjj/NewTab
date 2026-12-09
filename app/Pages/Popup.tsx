import { Button, Stack } from '@mui/material';

export default function Popup() {
    return (
        <Stack spacing={2} sx={{ p: 2 }}>
            <Button
                variant='contained'
                onClick={() => {
                    chrome.tabs.create({ url: chrome.runtime.getURL('options.html') });
                    window.close();
                }}
            >
                HTTP Auth
            </Button>
            <Button variant='outlined' disabled>JSON View</Button>
        </Stack>
    );
}
