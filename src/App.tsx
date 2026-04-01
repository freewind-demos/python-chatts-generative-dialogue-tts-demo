import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Input,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  theme,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { apiPrepare, apiSynthesize, fetchVoices, type VoiceDto } from './api'
import { SynthOptionsPanel } from './SynthOptionsPanel'
import { DEFAULT_SYNTH_OPTIONS, type SynthesizeOptionsPayload } from './synthOptions'

const defaultText =
  '你好，这是网页版 ChatTTS 试听。今天天气不错，我们试试中英文 mixed sentence，Hello world。'

function revokeVoiceAudio(
  audioUrls: Map<string, string>,
  voiceId: string,
): void {
  const u = audioUrls.get(voiceId)
  if (u) {
    URL.revokeObjectURL(u)
    audioUrls.delete(voiceId)
  }
}

export default function App() {
  const { token } = theme.useToken()
  const playerRef = useRef<HTMLAudioElement>(null)
  const audioUrlsRef = useRef<Map<string, string>>(new Map())
  const batchRunningRef = useRef(false)

  const [voices, setVoices] = useState<VoiceDto[]>([])
  const [text, setText] = useState(defaultText)
  const [rowStatus, setRowStatus] = useState<Record<string, string>>({})
  const [audioReady, setAudioReady] = useState<Record<string, boolean>>({})
  const [globalStatus, setGlobalStatus] = useState('')
  const [listError, setListError] = useState('')
  const [listLoading, setListLoading] = useState(true)
  const [batchRunning, setBatchRunning] = useState(false)
  const [busyVoiceId, setBusyVoiceId] = useState<string | null>(null)
  const [synthOpts, setSynthOpts] = useState<SynthesizeOptionsPayload>(() => ({
    ...DEFAULT_SYNTH_OPTIONS,
  }))

  const loadVoices = useCallback(async () => {
    const list = await fetchVoices()
    setVoices(list)
    return list
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setListError('')
      setListLoading(true)
      try {
        await loadVoices()
      } catch (e) {
        if (!cancelled) {
          const m = e instanceof Error ? e.message : String(e)
          setListError(m)
        }
      } finally {
        if (!cancelled) setListLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadVoices])

  useEffect(() => {
    const urls = audioUrlsRef.current
    return () => {
      for (const u of urls.values()) URL.revokeObjectURL(u)
      urls.clear()
    }
  }, [])

  const setStatus = (voiceId: string, msg: string) => {
    setRowStatus((prev) => ({ ...prev, [voiceId]: msg }))
  }

  const downloadAndSynthOne = async (
    voiceId: string,
    body: string,
    refreshList: boolean,
  ): Promise<void> => {
    setStatus(voiceId, '准备说话人…')
    await apiPrepare(voiceId)
    setStatus(voiceId, '合成中…')
    const t0 = performance.now()
    const blob = await apiSynthesize(voiceId, body, synthOpts)
    const sec = (performance.now() - t0) / 1000
    revokeVoiceAudio(audioUrlsRef.current, voiceId)
    const url = URL.createObjectURL(blob)
    audioUrlsRef.current.set(voiceId, url)
    setAudioReady((prev) => ({ ...prev, [voiceId]: true }))
    setStatus(voiceId, `完成，可播放（${sec.toFixed(2)}s）`)
    if (refreshList) {
      await loadVoices()
    }
  }

  const onRowSynth = async (voiceId: string) => {
    const body = text.trim()
    if (!body) {
      setStatus(voiceId, '请先填写文本')
      return
    }
    setBusyVoiceId(voiceId)
    try {
      await downloadAndSynthOne(voiceId, body, true)
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      setStatus(voiceId, m)
    } finally {
      setBusyVoiceId(null)
    }
  }

  const onRowPlay = async (voiceId: string) => {
    const url = audioUrlsRef.current.get(voiceId)
    const player = playerRef.current
    if (!url || !player) return
    player.src = url
    try {
      await player.play()
    } catch {
      setStatus(voiceId, '播放被浏览器拦截，请手动点页面后再试')
    }
  }

  const onSynthAll = async () => {
    const body = text.trim()
    if (!body) {
      setGlobalStatus('请先填写文本')
      return
    }
    if (batchRunningRef.current) return
    batchRunningRef.current = true
    setBatchRunning(true)
    const total = voices.length
    let ok = 0
    try {
      for (let i = 0; i < voices.length; i++) {
        const v = voices[i]
        setGlobalStatus(`批量进行中 ${i + 1}/${total}：${v.label}`)
        setStatus(v.id, '队列中…')
        try {
          await downloadAndSynthOne(v.id, body, false)
          ok++
        } catch (e) {
          const m = e instanceof Error ? e.message : String(e)
          setStatus(v.id, m)
        }
      }
      setGlobalStatus(`全部结束：成功 ${ok}/${total}（可逐行点播放）`)
    } finally {
      batchRunningRef.current = false
      setBatchRunning(false)
    }
    await loadVoices()
  }

  const columns: ColumnsType<VoiceDto> = [
    {
      title: '音色',
      key: 'label',
      ellipsis: true,
      render: (_, v) => (
        <Space direction="vertical" size={2}>
          <Typography.Text strong>{v.label}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
            种子 {v.seed}
            {v.note ? ` · ${v.note}` : ''}
          </Typography.Text>
          <div>
            <Tag color={v.cached ? 'success' : 'default'}>
              {v.cached ? '已缓存' : '未缓存'}
            </Tag>
          </div>
        </Space>
      ),
    },
    {
      title: '状态',
      key: 'status',
      width: 200,
      render: (_, v) => rowStatus[v.id] ?? '—',
    },
    {
      title: '操作',
      key: 'actions',
      width: 200,
      align: 'end',
      render: (_, v) => (
        <Space wrap>
          <Button
            type="primary"
            size="small"
            loading={busyVoiceId === v.id}
            disabled={batchRunning}
            onClick={() => void onRowSynth(v.id)}
          >
            下载并合成
          </Button>
          <Button
            size="small"
            disabled={!audioReady[v.id]}
            onClick={() => void onRowPlay(v.id)}
          >
            播放
          </Button>
        </Space>
      ),
    },
  ]

  return (
    <div
      style={{
        maxWidth: 960,
        margin: '0 auto',
        padding: token.paddingLG,
        minHeight: '100vh',
        background: token.colorBgLayout,
      }}
    >
      <audio ref={playerRef} hidden />
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        ChatTTS 网页 Demo
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        下方列出全部预设音色。每行可单独<strong>下载并合成</strong>（缓存说话人 + 用当前文本生成音频）或
        <strong>播放</strong>
        该音色最近生成的结果。也可用<strong>下载全部并合成</strong>按顺序跑一遍以便试听对比。
      </Typography.Paragraph>

      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <div>
          <Typography.Text strong>合成用文本（所有音色共用）</Typography.Text>
          <Input.TextArea
            style={{ marginTop: token.marginXS }}
            rows={5}
            showCount
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>

        <SynthOptionsPanel value={synthOpts} onChange={setSynthOpts} token={token} />

        <Space align="center" wrap>
          <Button type="primary" loading={batchRunning} onClick={() => void onSynthAll()}>
            下载全部并合成
          </Button>
          {globalStatus ? (
            <Typography.Text type="secondary">{globalStatus}</Typography.Text>
          ) : null}
        </Space>

        <Card size="small" title="音色列表">
          {listError ? <Alert type="error" message={listError} showIcon /> : null}
          <Spin spinning={listLoading}>
            {!listLoading && !listError ? (
              <Table<VoiceDto>
                rowKey="id"
                size="small"
                pagination={false}
                columns={columns}
                dataSource={voices}
              />
            ) : null}
          </Spin>
        </Card>

        <Typography.Paragraph type="secondary" style={{ fontSize: token.fontSizeSM }}>
          Demo 不再限制输入长度；上游 GPT 约{' '}
          <Typography.Text code>4096</Typography.Text> 位置上下文，长中文常会先触达 token
          上限，且单段合成吃内存/显存，极长输入可能极慢、OOM 或报错。若失败可缩短或改用上游{' '}
          <Typography.Text code>split_text</Typography.Text> 分句策略（本 Demo 为稳健默认关掉了分句）。
        </Typography.Paragraph>

        <Typography.Paragraph type="secondary" style={{ fontSize: token.fontSizeSM }}>
          首次请备好 <Typography.Text code>.venv</Typography.Text>。可单独运行{' '}
          <Typography.Text code>pnpm run setup</Typography.Text>；执行{' '}
          <Typography.Text code>pnpm dev</Typography.Text> 时会通过{' '}
          <Typography.Text code>predev</Typography.Text> 自动先跑{' '}
          <Typography.Text code>setup</Typography.Text>，再启动 API（<Typography.Text code>:28491</Typography.Text>
          ）与 Vite（<Typography.Text code>:28492</Typography.Text>）。仅前端、且 API 已单独运行时用{' '}
          <Typography.Text code>pnpm run dev:web</Typography.Text>。全部合成在 CPU 上会较久，请耐心等待。
        </Typography.Paragraph>
      </Space>
    </div>
  )
}
