import React from 'react';

import { createRoot } from 'react-dom/client';

import { CssBaseline } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';

import theme from './theme';

import './global.css';

import Home from './Pages/Home';
import HttpAuth from './Pages/HttpAuth';
import Popup from './Pages/Popup';

let Page = Home;
if (window.location.pathname === '/popup.html') {
    Page = Popup;
} else if (window.location.pathname === '/options.html') {
    Page = HttpAuth;
}

createRoot(document.querySelector('root')!)
    .render(
        <React.StrictMode>
            <ThemeProvider
                theme={theme}
                defaultMode='system'
                modeStorageKey='theme'
                colorSchemeStorageKey='colorScheme'
                noSsr
            >
                <CssBaseline enableColorScheme />
                <Page />
            </ThemeProvider>
        </React.StrictMode>
    );
