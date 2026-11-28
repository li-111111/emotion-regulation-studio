# 缓一步 · Serena 本机语音包

1. 将整个 ZIP 解压到任意目录，双击 `Start-Serena.cmd`。看到监听 `127.0.0.1:8801` 后，保持该窗口运行。
2. 打开缓一步 0.8.0 或更新版本。在「连接与隐私 → 动态语音来源」选择「本机 Serena · 温柔女声」，保存后点「试听动态语音」。
3. 对话与简短引导共用这项设置。固定开场和引导直接播放随应用附带的配音。其他话由本机 Serena 生成，需要等几秒，速度取决于 CPU。关闭语音包窗口会停止服务。

本包适用于支持 AVX2 的 Windows x64 电脑。语音走本机回环地址，需要约 2.4 GB 解压空间，无需 Node.js、语音密钥或修改 `.env`。如需让大模型理解自由表达和规划任务，可按项目说明另外配置规划网关。

## 来源与授权

- Windows CPU 运行时来自 [CrispASR 0.8.55 发布页](https://github.com/CrispStrobe/CrispASR/releases/tag/v0.8.55)。许可及第三方组件清单位于 `runtime/`。
- Qwen 团队提供的 [Qwen3‑TTS 1.7B CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) 与 [Tokenizer 12Hz](https://huggingface.co/Qwen/Qwen3-TTS-Tokenizer-12Hz) 使用 Apache‑2.0。语音模型和解码器采用 cstr 发布的 Q8_0 GGUF，随包文件改为简短名称。[语音模型](https://huggingface.co/cstr/qwen3-tts-1.7b-customvoice-GGUF) · [解码器](https://huggingface.co/cstr/qwen3-tts-tokenizer-12hz-GGUF) · [许可全文](models/LICENSE-APACHE-2.0.txt)
