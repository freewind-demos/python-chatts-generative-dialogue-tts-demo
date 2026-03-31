# ChatTTS 对话感生成式 TTS Demo

**听感亮点（值得一试）**：在常见开源离线 TTS 里，ChatTTS 的**韵律起伏、语气和对话感**往往比偏「朗读腔」的 Piper、MeloTTS 更自然；本仓库把模型、网页试听和预设音色流程跑通之后，**实听效果相当不错**，很适合作为「高质量离线对话向语音」的参考 Demo。代价是算力与首包体积更大、CPU 上合成更慢——和效果之间的取舍要自己权衡。

## 简介

这个 Demo 用 **ChatTTS** 在本机生成更「像在说话」的语音，支持 **中文与英文**。它比 Piper、MeloTTS **更重**：依赖 PyTorch，首次运行会从 Hugging Face 拉模型，CPU 上可能明显慢于实时。**许可证**：代码为 AGPLv3；权重为 **CC BY-NC 4.0**（学术与非商业向，商用勿直接使用，请先读官方说明）。

项目主页：`https://github.com/2noise/ChatTTS`

## 快速开始

### 环境要求

建议 **Python 3.10+**。官方 FAQ 提到较长音频在 **GPU 上约需数 GB 显存**；Mac 多为 **CPU 或 MPS**，请接受首次合成较慢。

### 安装

```bash
cd python-chatts-generative-dialogue-tts-demo
python3 -m venv .venv
source .venv/bin/activate
pnpm run setup
```

`pnpm run setup` 会执行 `pnpm install` 并用项目根目录下的 `.venv` 安装 `Server/requirements.txt`（请先建好虚拟环境）。执行 **`pnpm dev` 时会通过 `predev` 钩子自动先跑一遍 `setup`**，再启动 API 与 Vite；也可单独多次运行 `pnpm run setup` 更新依赖。

合成若报错 `narrow(): length must be non-negative`，多为 `transformers` 版本过新；请保持 `Server/requirements.txt` 中的 `transformers==4.44.2`（重新执行 `pnpm run setup` 或 `pip install -r Server/requirements.txt`）。

若 `torch` / `torchaudio` 与当前系统不匹配，请到 `https://pytorch.org` 按你的平台安装对应轮子后，再执行：

```bash
pip install ChatTTS
```

### 运行（网页 + API）

一键构建前端并启动服务（默认 API + 静态页 `http://127.0.0.1:28491/`）：

```bash
./Run
```

本地开发：运行 `pnpm dev` 会先经 `predev` 执行 `setup`，再同时启动 FastAPI（`127.0.0.1:28491`）与 Vite（`127.0.0.1:28492`，`/api` 走代理）。若只要 Vite、且 API 已在别处运行，可用 `pnpm run dev:web`（不会跑 `setup`/`predev`）。

### 命令行仅合成（无网页）

默认生成两段示例到当前目录 `output_audio_0.wav` 等：

```bash
source .venv/bin/activate
python Server/main.py --asset-dir ./models
```

自定义多条句子：

```bash
python Server/main.py \
  --asset-dir ./models \
  --text '你好，这是第一句。' \
  --text 'Here is a second English-heavy line.' \
  -o /tmp/chattts-out
```

`--compile` 会在 `chat.load(compile=True)` 时尝试编译部分图；在部分 GPU 环境可能更快，在 CPU / MPS 上若报错请去掉该参数。

## 概念讲解

### 第一部分：ChatTTS 与其他 Demo 的差别

Piper 与 MeloTTS 更偏「朗读」；ChatTTS 针对 **对话场景** 训练，韵律起伏更大，也支持在文本里插入停顿、笑声等标记（见上游 Advanced Usage）。代价是 **自回归生成**：速度更慢、偶尔需要多抽几次才满意。

### 第二部分：`Server/main.py` 在做什么

脚本调用官方 Quick Start 的 `Chat().load()` 与 `infer(texts)`，再把返回的 numpy 波形用 `torchaudio.save` 写成 wav。`save_wav` 兼容不同 `torchaudio` 版本对张量形状的要求。

## 完整示例

```bash
cd python-chatts-generative-dialogue-tts-demo
python3 -m venv .venv && source .venv/bin/activate
pnpm run setup && pnpm run build
./Run
```

## 注意事项

上游在 README 中说明公开权重带轻微高频噪声与有损压缩，用于抑制滥用；若你发现音质与演示视频不一致，属于预期差异。

商业使用必须 **单独核对** ChatTTS 代码与模型许可证；本 Demo 仅用于本机试验与学习。

CPU 合成长段落时请耐心等待；需要更快可考虑 NVIDIA GPU Linux 环境或查阅上游 `Awesome-ChatTTS` 生态里的封装。

## 完整讲解（中文）

三条 Demo 的递进关系可以记成：**Piper 证明离线可行（小、快）→ MeloTTS 在多语与混读上更稳 → ChatTTS 追求更像真人对话**。你已经跑完前两个之后，再用 ChatTTS，会明显感到 **生成时间变长**，但断句与语气可能更自然。若在 Mac 上内存紧张，可先缩短 `--text` 长度，确认流程无误再尝试长文。
