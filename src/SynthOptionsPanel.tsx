import {
  Alert,
  Button,
  Col,
  Collapse,
  Divider,
  Input,
  InputNumber,
  Row,
  Select,
  Slider,
  Space,
  Switch,
  Typography,
} from 'antd'
import type { GlobalToken } from 'antd/es/theme/interface'
import type { ReactNode } from 'react'
import { DEFAULT_SYNTH_OPTIONS, type SynthesizeOptionsPayload } from './synthOptions'

type Props = {
  value: SynthesizeOptionsPayload
  onChange: (next: SynthesizeOptionsPayload) => void
  token: GlobalToken
}

function setKey<K extends keyof SynthesizeOptionsPayload>(
  v: SynthesizeOptionsPayload,
  key: K,
  val: SynthesizeOptionsPayload[K],
): SynthesizeOptionsPayload {
  return { ...v, [key]: val }
}

function Hint({ children, token }: { children: ReactNode; token: GlobalToken }) {
  return (
    <Typography.Paragraph
      type="secondary"
      style={{ marginBottom: 0, marginTop: 2, fontSize: token.fontSizeSM, lineHeight: 1.5 }}
    >
      {children}
    </Typography.Paragraph>
  )
}

export function SynthOptionsPanel({ value: v, onChange, token }: Props) {
  const set = <K extends keyof SynthesizeOptionsPayload>(
    key: K,
    val: SynthesizeOptionsPayload[K],
  ) => onChange(setKey(v, key, val))

  const refineOn = !v.skip_refine_text

  const speedOptions = Array.from({ length: 10 }, (_, i) => ({
    value: i,
    label: `${i}${i <= 3 ? ' · 偏慢' : i >= 7 ? ' · 偏快' : ' · 默认附近'}`,
  }))

  const panelBody = (
    <>
      <Typography.Paragraph type="secondary" style={{ marginBottom: token.marginMD }}>
        默认无需改动；只有要细调语速、采样或长文分句时再展开试。
      </Typography.Paragraph>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12}>
          <Typography.Text strong>语速</Typography.Text>
          <Hint token={token}>
            对应模型里的 <Typography.Text code>[speed_0]</Typography.Text>～
            <Typography.Text code>[speed_9]</Typography.Text>：数字越小整体越偏慢，越大越偏快。
          </Hint>
          <Select
            style={{ width: '100%', marginTop: token.marginXS }}
            value={v.speed_level}
            options={speedOptions}
            onChange={(n) => set('speed_level', n)}
          />
        </Col>
        <Col xs={24} sm={12}>
          <Typography.Text strong>temperature（温度）</Typography.Text>
          <Hint token={token}>
            声学采样有多“敢随机”：越高语气起伏可能更大，但也更容易飘、不稳定；越低越稳、略平淡。
          </Hint>
          <Slider
            style={{ marginTop: token.marginXS }}
            min={0.05}
            max={1.5}
            step={0.05}
            value={v.temperature}
            onChange={(n) => set('temperature', n)}
          />
        </Col>
        <Col xs={24} sm={12}>
          <Typography.Text strong>top_P</Typography.Text>
          <Hint token={token}>
            核采样：只在累计概率达到 P 的那一批字里抽签。越小越保守、咬字更“正”；越大越多样。
          </Hint>
          <Slider
            style={{ marginTop: token.marginXS }}
            min={0.01}
            max={1}
            step={0.01}
            value={v.top_p}
            onChange={(n) => set('top_p', n)}
          />
        </Col>
        <Col xs={24} sm={12}>
          <Typography.Text strong>top_K</Typography.Text>
          <Hint token={token}>
            每一步只从最有可能的 K 个结果里选。K 越小越整齐；K 越大变化越多。
          </Hint>
          <InputNumber
            style={{ width: '100%', marginTop: token.marginXS }}
            min={1}
            max={256}
            value={v.top_k}
            onChange={(n) => n != null && set('top_k', n)}
          />
        </Col>
        <Col xs={24} sm={12}>
          <Typography.Text strong>repetition_penalty（重复惩罚）</Typography.Text>
          <Hint token={token}>
            越高越不爱重复相近的发音，可减轻口吃感；太高可能听起来不自然。
          </Hint>
          <Slider
            style={{ marginTop: token.marginXS }}
            min={0.5}
            max={2}
            step={0.05}
            value={v.repetition_penalty}
            onChange={(n) => set('repetition_penalty', n)}
          />
        </Col>
        <Col xs={24} sm={12}>
          <Typography.Text strong>max_new_token</Typography.Text>
          <Hint token={token}>
            单次合成允许生成的
            <Typography.Text strong>音频步数上限</Typography.Text>
            （不是字数）。长段落要念完需要足够大；越大越吃内存/越慢，通常 8192 够用。
          </Hint>
          <InputNumber
            style={{ width: '100%', marginTop: token.marginXS }}
            min={256}
            max={8192}
            step={256}
            value={v.max_new_token}
            onChange={(n) => n != null && set('max_new_token', n)}
          />
        </Col>
        <Col xs={24} sm={12}>
          <Typography.Text strong>min_new_token</Typography.Text>
          <Hint token={token}>
            至少生成这么多音频步再考虑结束；一般保持 0 即可，除非你在做特殊实验。
          </Hint>
          <InputNumber
            style={{ width: '100%', marginTop: token.marginXS }}
            min={0}
            max={4096}
            value={v.min_new_token}
            onChange={(n) => n != null && set('min_new_token', n)}
          />
        </Col>
      </Row>

      <Divider style={{ margin: `${token.marginMD}px 0` }}>其它行为</Divider>

      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Space align="start" wrap>
          <Switch
            checked={refineOn}
            onChange={(c) => set('skip_refine_text', !c)}
          />
          <div style={{ flex: '1 1 280px' }}>
            <Typography.Text strong>文本润色</Typography.Text>
            <Hint token={token}>
              先用润色模型把原文理顺再接 TTS，断句/语气有时更好；部分环境会报错，默认关着更稳。
            </Hint>
            {refineOn ? (
              <div
                style={{
                  marginTop: token.marginSM,
                  paddingLeft: token.padding,
                  borderLeft: `2px solid ${token.colorBorder}`,
                }}
              >
                <Typography.Text type="secondary" style={{ fontSize: token.fontSizeSM }}>
                  润色阶段（一般保持默认）
                </Typography.Text>
                <Row gutter={[16, 12]} style={{ marginTop: token.marginXS }}>
                  <Col span={24}>
                    <Typography.Text strong>refine_prompt</Typography.Text>
                    <Hint token={token}>
                      写给润色模型的额外说明，多数情况 <Typography.Text strong>留空</Typography.Text> 即可。
                    </Hint>
                    <Input
                      style={{ marginTop: token.marginXS }}
                      placeholder="通常留空"
                      value={v.refine_prompt}
                      onChange={(e) => set('refine_prompt', e.target.value)}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text strong>refine_temperature</Typography.Text>
                    <Hint token={token}>润色文字时的随机程度，含义与上面的 temperature 类似。</Hint>
                    <Slider
                      style={{ marginTop: token.marginXS }}
                      min={0.05}
                      max={1.5}
                      step={0.05}
                      value={v.refine_temperature}
                      onChange={(n) => set('refine_temperature', n)}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text strong>refine_top_p</Typography.Text>
                    <Hint token={token}>润色时的核采样，越小润色结果越“稳”。</Hint>
                    <Slider
                      style={{ marginTop: token.marginXS }}
                      min={0.01}
                      max={1}
                      step={0.01}
                      value={v.refine_top_p}
                      onChange={(n) => set('refine_top_p', n)}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text strong>refine_top_k</Typography.Text>
                    <Hint token={token}>润色时每步只从最好的 K 个候选里选。</Hint>
                    <InputNumber
                      style={{ width: '100%', marginTop: token.marginXS }}
                      min={1}
                      max={256}
                      value={v.refine_top_k}
                      onChange={(n) => n != null && set('refine_top_k', n)}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text strong>refine_repetition_penalty</Typography.Text>
                    <Hint token={token}>减轻润色文本里词组来回重复。</Hint>
                    <Slider
                      style={{ marginTop: token.marginXS }}
                      min={0.5}
                      max={2}
                      step={0.05}
                      value={v.refine_repetition_penalty}
                      onChange={(n) => set('refine_repetition_penalty', n)}
                    />
                  </Col>
                  <Col xs={24} sm={12}>
                    <Typography.Text strong>refine_max_new_token</Typography.Text>
                    <Hint token={token}>润色模型一次最多新写多少 token；长文可适当加大。</Hint>
                    <InputNumber
                      style={{ width: '100%', marginTop: token.marginXS }}
                      min={32}
                      max={2048}
                      value={v.refine_max_new_token}
                      onChange={(n) => n != null && set('refine_max_new_token', n)}
                    />
                  </Col>
                </Row>
              </div>
            ) : null}
          </div>
        </Space>

        <Space align="start" wrap>
          <Switch checked={v.split_text} onChange={(c) => set('split_text', c)} />
          <div style={{ flex: '1 1 280px' }}>
            <Typography.Text strong>自动分句并拼接</Typography.Text>
            <Hint token={token}>
              按<Typography.Text strong>换行</Typography.Text>、
              <Typography.Text strong>中文句号</Typography.Text>或
              <Typography.Text strong>英文句点+空格</Typography.Text>
              切成多句，各句分别合成后再
              <Typography.Text strong>拼成一条音频</Typography.Text>
              。不是按字数硬切；一整句里没有句号就仍会当一段处理。
            </Hint>
            {v.split_text ? (
              <div
                style={{
                  marginTop: token.marginSM,
                  paddingLeft: token.padding,
                  borderLeft: `2px solid ${token.colorBorder}`,
                }}
              >
                <Typography.Text strong>分句批大小</Typography.Text>
                <Hint token={token}>
                  句数特别多时，模型会<Typography.Text strong>每批最多拿几句</Typography.Text>
                  一起处理（对应 <Typography.Text code>max_split_batch</Typography.Text>
                  ）。默认 4 一般够用；只有分句很多、想微调吞吐时再动。
                </Hint>
                <InputNumber
                  style={{ width: '100%', maxWidth: 200, marginTop: token.marginXS }}
                  min={1}
                  max={32}
                  value={v.max_split_batch}
                  onChange={(n) => n != null && set('max_split_batch', n)}
                />
              </div>
            ) : (
              <Hint token={token}>打开后，下面会出现「分句批大小」。</Hint>
            )}
          </div>
        </Space>

        <Space align="start" wrap>
          <Switch
            checked={v.do_text_normalization}
            onChange={(c) => set('do_text_normalization', c)}
          />
          <div style={{ flex: '1 1 280px' }}>
            <Typography.Text strong>文本规范化</Typography.Text>
            <Hint token={token}>
              把数字、符号、空白等整理成模型更习惯的格式，减少怪读；多数情况建议开着。
            </Hint>
          </div>
        </Space>

        <Space align="start" wrap>
          <Switch
            checked={v.do_homophone_replacement}
            onChange={(c) => set('do_homophone_replacement', c)}
          />
          <div style={{ flex: '1 1 280px' }}>
            <Typography.Text strong>谐音替换</Typography.Text>
            <Hint token={token}>按内置词表把容易念错的词换成更易读的同音形式（偏中文场景）。</Hint>
          </div>
        </Space>

        <div>
          <Typography.Text strong>语言 lang（可选）</Typography.Text>
          <Hint token={token}>
            交给规范化用的语言提示，例如 <Typography.Text code>zh</Typography.Text>、
            <Typography.Text code>en</Typography.Text>；不确定就 <Typography.Text strong>留空</Typography.Text>{' '}
            用默认。
          </Hint>
          <Input
            style={{ marginTop: token.marginXS, maxWidth: 360 }}
            placeholder="留空即可"
            value={v.lang ?? ''}
            onChange={(e) => set('lang', e.target.value.trim() || null)}
          />
        </div>
      </Space>

      <Space style={{ marginTop: token.marginMD }}>
        <Button onClick={() => onChange({ ...DEFAULT_SYNTH_OPTIONS })}>恢复默认参数</Button>
      </Space>

      <Divider style={{ margin: `${token.marginMD}px 0` }} />
      <Typography.Text strong>正文里的小标记（选填）</Typography.Text>
      <Hint token={token}>
        如停顿 <Typography.Text code>[uv_break]</Typography.Text>、
        <Typography.Text code>[break_0]</Typography.Text>…、
        <Typography.Text code>[laugh]</Typography.Text>、<Typography.Text code>[oral_0]</Typography.Text>
        …，直接写在合成文本里即可。
      </Hint>

      <Alert
        style={{ marginTop: token.marginMD }}
        type="info"
        showIcon
        message="本页未提供的项"
        description={
          <ul style={{ marginBottom: 0, paddingLeft: token.paddingLG }}>
            <li>
              流式播放相关 <Typography.Text code>stream_batch</Typography.Text> 等（需{' '}
              <Typography.Text code>stream=True</Typography.Text>）
            </li>
            <li>
              多段参考声 <Typography.Text code>spk_smp</Typography.Text> /{' '}
              <Typography.Text code>txt_smp</Typography.Text>
            </li>
            <li>
              模型加载 <Typography.Text code>chat.load(device / compile / vLLM …)</Typography.Text>
            </li>
          </ul>
        }
      />
    </>
  )

  return (
    <Collapse
      bordered
      defaultActiveKey={[]}
      style={{ background: token.colorBgContainer }}
      items={[
        {
          key: 'synth',
          label: (
            <Space>
              <Typography.Text strong>高级选项</Typography.Text>
              <Typography.Text type="secondary">合成参数（默认折叠，一般不用动）</Typography.Text>
            </Space>
          ),
          children: panelBody,
        },
      ]}
    />
  )
}
