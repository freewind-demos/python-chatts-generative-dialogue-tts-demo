export type SynthesizeOptionsPayload = {
  speed_level: number
  temperature: number
  top_p: number
  top_k: number
  repetition_penalty: number
  max_new_token: number
  min_new_token: number
  skip_refine_text: boolean
  split_text: boolean
  max_split_batch: number
  do_text_normalization: boolean
  do_homophone_replacement: boolean
  lang: string | null
  refine_temperature: number
  refine_top_p: number
  refine_top_k: number
  refine_repetition_penalty: number
  refine_max_new_token: number
  refine_prompt: string
}

export const DEFAULT_SYNTH_OPTIONS: SynthesizeOptionsPayload = {
  speed_level: 5,
  temperature: 0.3,
  top_p: 0.7,
  top_k: 20,
  repetition_penalty: 1.05,
  max_new_token: 8192,
  min_new_token: 0,
  skip_refine_text: true,
  split_text: false,
  max_split_batch: 4,
  do_text_normalization: true,
  do_homophone_replacement: true,
  lang: null,
  refine_temperature: 0.7,
  refine_top_p: 0.7,
  refine_top_k: 20,
  refine_repetition_penalty: 1.0,
  refine_max_new_token: 384,
  refine_prompt: '',
}
