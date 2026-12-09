import { useRef, useState } from 'react';
import type { UIEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { Alert, Button, CssBaseline, Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { createTheme, ThemeProvider } from '@mui/material/styles';

import theme from '../theme';
import '../global.css';

type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
type View = 'tree' | 'chart' | 'editor';

function JsonNode({ value, name, chart }: { value: JsonValue, name?: string, chart: boolean }) {
    const label = name === undefined ? null : <><span className='json-key'>{JSON.stringify(name)}</span>: </>;
    if (value === null || typeof value !== 'object') {
        return <div className='json-value'>{label}<span className={`json-${value === null ? 'null' : typeof value}`}>{JSON.stringify(value)}</span></div>;
    }

    const array = Array.isArray(value);
    const entries = Object.entries(value);
    const heading = <>{label}{array ? '[' : '{'}<span className='json-count'> {entries.length} </span>{array ? ']' : '}'}</>;
    const children = entries.map(([key, child]) => <JsonNode key={key} name={key} value={child} chart={chart} />);
    if (chart) {
        return (
            <div className='json-branch'>
                <div className='json-chart-label'>{heading}</div>
                <div className='json-children'>{children}</div>
            </div>
        );
    }
    return (
        <details className='json-node' open>
            <summary>{heading}</summary>
            <div className='json-children'>{children}</div>
        </details>
    );
}

function Highlight({ text }: { text: string }) {
    const tokens = text.split(/("(?:[^"\\]|\\.)*"\s*:|"(?:[^"\\]|\\.)*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g);
    return tokens.map((token, index) => {
        let kind = '';
        if (token.startsWith('"')) {
            kind = token.endsWith(':') ? 'key' : 'string';
        } else if (token === 'null') {
            kind = 'null';
        } else if (token === 'true' || token === 'false') {
            kind = 'boolean';
        } else if (/^-?\d/.test(token)) {
            kind = 'number';
        }
        return <span key={index} className={kind ? `json-${kind}` : undefined}>{token}</span>;
    });
}

function JsonViewer({ initialText, initialData }: { initialText: string, initialData: JsonValue }) {
    const [text, setText] = useState(initialText);
    const [data, setData] = useState(initialData);
    const [view, setView] = useState<View>(initialText ? 'tree' : 'editor');
    const [error, setError] = useState('');
    const gutter = useRef<HTMLPreElement>(null);
    const highlight = useRef<HTMLPreElement>(null);
    const lines = text.split('\n').length;
    const bytes = new TextEncoder().encode(text).byteLength;

    function changeView(_: unknown, next: View | null) {
        if (!next) {
            return;
        }
        if (next !== 'editor') {
            try {
                setData(JSON.parse(text));
                setError('');
            } catch (error) {
                setError((error as Error).message);
                return;
            }
        }
        setView(next);
    }

    function formatJson() {
        try {
            const value: JsonValue = JSON.parse(text);
            setText(JSON.stringify(value, null, 4));
            setData(value);
            setError('');
        } catch (error) {
            setError((error as Error).message);
        }
    }

    function handleEditorScroll(event: UIEvent<HTMLTextAreaElement>) {
        gutter.current!.scrollTop = event.currentTarget.scrollTop;
        highlight.current!.scrollTop = event.currentTarget.scrollTop;
        highlight.current!.scrollLeft = event.currentTarget.scrollLeft;
    }

    return (
        <main className='json-viewer'>
            <Stack direction='row' sx={{ p: 2, justifyContent: 'flex-end' }}>
                <ToggleButtonGroup exclusive value={view} onChange={changeView} size='small'>
                    <ToggleButton value='tree'>树形</ToggleButton>
                    <ToggleButton value='chart'>图表</ToggleButton>
                    <ToggleButton value='editor'>编辑器</ToggleButton>
                </ToggleButtonGroup>
            </Stack>
            {error && <Alert severity='error' sx={{ mx: 2, mb: 2 }}>{error}</Alert>}
            {view === 'editor' ? (
                <section className='json-editor'>
                    <Stack direction='row' sx={{ px: 2, pb: 2, justifyContent: 'flex-end' }}>
                        <Button variant='contained' onClick={formatJson}>格式化</Button>
                    </Stack>
                    <div className='json-editor-content'>
                        <pre ref={gutter} className='json-lines'>{Array.from({ length: lines }, (_, index) => index + 1).join('\n')}</pre>
                        <div className='json-input'>
                            <pre ref={highlight} className='json-highlight'><Highlight text={text} />{'\n'}</pre>
                            <textarea
                                value={text}
                                wrap='off'
                                spellCheck={false}
                                onChange={event => setText(event.target.value)}
                                onScroll={handleEditorScroll}
                            />
                        </div>
                    </div>
                </section>
            ) : (
                <section className={view === 'chart' ? 'json-chart' : 'json-tree'}>
                    <JsonNode key={view} value={data} chart={view === 'chart'} />
                </section>
            )}
            <footer className='json-bytes'>{bytes.toLocaleString()} Bytes</footer>
        </main>
    );
}

const jsonTheme = createTheme({ palette: { mode: 'dark' }, typography: theme.typography });
const initialText = /^(application\/(?:[\w.-]+\+)?json|text\/json)$/i.test(document.contentType) ? document.body.textContent! : '';
const initialData: JsonValue = initialText ? JSON.parse(initialText) : null;
const container = document.createElement('root');
document.body.replaceChildren(container);

createRoot(container).render(
    <ThemeProvider theme={jsonTheme}>
        <CssBaseline />
        <JsonViewer initialText={initialText} initialData={initialData} />
    </ThemeProvider>
);
