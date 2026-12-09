import { FormEvent, useEffect, useState } from 'react';

import {
    Box,
    Button,
    Checkbox,
    Container,
    FormControlLabel,
    IconButton,
    Paper,
    Stack,
    TextField,
    Typography,
} from '@mui/material';

import {
    Add as AddIcon,
    Delete as DeleteIcon,
} from '@mui/icons-material';

import ChangeThemeButton from '../Components/ChangeThemeButton';

interface Credential {
    url: string;
    login: string;
    password: string;
}

export default function HttpAuth() {
    const [credentials, setCredentials] = useState<(Credential & { id: string })[]>([]);
    const [showPasswords, setShowPasswords] = useState(false);

    useEffect(() => {
        chrome.storage.local.get<{ credentials?: Credential[] }>(['credentials'], (data) => {
            const items: Credential[] = data.credentials ?? [];
            setCredentials(items.map(item => ({ ...item, id: crypto.randomUUID() })));
        });
    }, []);

    function addCredential() {
        setCredentials(items => [
            ...items,
            {
                id: crypto.randomUUID(),
                url: '',
                login: '',
                password: '',
            },
        ]);
    }

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const credentials: Credential[] = [];

        for (const row of form.querySelectorAll('.credential-row')) {
            const input = row.querySelector<HTMLInputElement>('[name="url"]')!;
            input.setCustomValidity('');
            try {
                const websiteUrl = new URL(input.value.includes('://') ? input.value : `https://${input.value}`);
                if (websiteUrl.protocol !== 'https:' || websiteUrl.username !== '' || websiteUrl.password !== '' || websiteUrl.hash !== '') {
                    input.setCustomValidity('请输入 HTTPS 主机名或网址，网址中不能包含账号、密码或片段标识（#）。');
                }
            } catch (error) {
                input.setCustomValidity('请输入有效的主机名或 HTTPS 网址。');
            }

            credentials.push({
                url: input.value,
                login: row.querySelector<HTMLInputElement>('[name="login"]')!.value,
                password: row.querySelector<HTMLInputElement>('[name="pass"]')!.value,
            });
        }

        if (!form.checkValidity()) {
            form.reportValidity();
        } else {
            chrome.storage.local.set({ credentials }, () => {
                window.close();
            });
        }
    }

    return (
        <Container maxWidth='md' sx={{ py: 4 }}>
            <Paper sx={{ p: { xs: 2, sm: 3 } }}>
                <Stack component='form' noValidate onSubmit={save} spacing={3}>
                    <Stack direction='row' sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Typography variant='h5' component='h1'>网站凭据</Typography>
                        <ChangeThemeButton />
                    </Stack>
                    <Typography variant='body2'>
                        请输入完整主机名（可带端口）或 HTTPS 网址。<br />
                        仅支持 HTTPS，未指定端口时使用默认端口443。<br />
                        网址按协议、主机、端口及路径范围匹配，指定的查询参数须完全一致。<br />
                        多条配置匹配时使用最后一条。
                    </Typography>
                    <FormControlLabel
                        control={
                            <Checkbox checked={showPasswords} onChange={event => setShowPasswords(event.target.checked)} />
                        }
                        label='显示密码'
                    />
                    {credentials.map(item => (
                        <Stack
                            key={item.id}
                            className='credential-row'
                            direction={{ xs: 'column', sm: 'row' }}
                            spacing={2}
                            sx={{ alignItems: { sm: 'center' } }}
                        >
                            <TextField
                                required
                                fullWidth
                                name='url'
                                label='主机名或网址'
                                defaultValue={item.url}
                                onInput={event => (event.target as HTMLInputElement).setCustomValidity('')}
                            />
                            <TextField required fullWidth name='login' label='账号' defaultValue={item.login} />
                            <TextField
                                required
                                fullWidth
                                name='pass'
                                label='密码'
                                type={showPasswords ? 'text' : 'password'}
                                defaultValue={item.password}
                            />
                            <IconButton
                                onClick={() => setCredentials(items => items.filter(row => row.id !== item.id))}
                            >
                                <DeleteIcon />
                            </IconButton>
                        </Stack>
                    ))}
                    <Box sx={{ display: 'flex', gap: 2 }}>
                        <Button startIcon={<AddIcon />} onClick={addCredential}>
                            添加凭据
                        </Button>
                        <Button type='submit' variant='contained'>保存</Button>
                    </Box>
                </Stack>
            </Paper>
        </Container>
    );
}
