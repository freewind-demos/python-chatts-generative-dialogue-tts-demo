import type { SynthesizeOptionsPayload } from './synthOptions'

export type VoiceDto = {
  id: string
  label: string
  seed: number
  cached: boolean
  note?: string
}

type ApiErrorBody = { detail?: string | Array<{ msg?: string }> }

export function apiErrorMessage(payload: ApiErrorBody): string {
  const d = payload.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d)) return d.map((x) => x.msg ?? JSON.stringify(x)).join('; ')
  return d != null ? JSON.stringify(d) : '请求失败'
}

export async function fetchVoices(): Promise<VoiceDto[]> {
  const r = await fetch('/api/voices')
  if (!r.ok) throw new Error('无法加载音色列表')
  const data = (await r.json()) as { voices?: VoiceDto[] }
  return data.voices ?? []
}

export async function apiPrepare(voiceId: string): Promise<void> {
  const r = await fetch(`/api/voices/${encodeURIComponent(voiceId)}/prepare`, {
    method: 'POST',
  })
  if (!r.ok) {
    const err = (await r.json().catch(() => ({}))) as ApiErrorBody
    throw new Error(apiErrorMessage(err) || r.statusText)
  }
}

export async function apiSynthesize(
  voiceId: string,
  text: string,
  options: SynthesizeOptionsPayload,
): Promise<Blob> {
  const r = await fetch('/api/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voice_id: voiceId, text, options }),
  })
  if (!r.ok) {
    const err = (await r.json().catch(() => ({}))) as ApiErrorBody
    throw new Error(apiErrorMessage(err) || r.statusText)
  }
  return r.blob()
}
