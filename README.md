# StarHug Tree · 抱星成树

张开双手，是满天的回忆。合拢双手，是一整个童年。

![A Christmas tree made of ice-blue particles, before and after the star lights up](docs/preview.png)

用指尖画出一道上升的螺旋，看星光慢慢长成圣诞树。打个响指，点亮树顶的星星。再张开双手，照片和视频就会散成一片星空。

A gesture-controlled Christmas photo album for Mac. Grow a tree from 260,000 particles, light the star, and unfold a galaxy of your own photos and videos.

## 在 Mac 上打开

需要 macOS 12 或更新版本、Apple 命令行开发者工具和浏览器。推荐使用最新版 Chrome。第一次使用开发者工具时，在终端运行 `xcode-select --install` 并完成安装。

```bash
git clone https://github.com/dyaljw92-ctrl/starhug-tree.git
cd starhug-tree
./build.sh
open ".build/StarHug Tree.app"
```

应用会在浏览器里打开。首次使用手势时，请允许 **StarHug Tree** 访问摄像头。按 **A** 或直接拖入最多 100 张照片和视频，建议使用 JPEG、PNG 和 H.264 MP4。相册初始为空，刷新页面会清空本次选择，原文件保留在你的设备上。

下次可以直接双击 **StarHug Tree.app**。运行 `open .build` 在访达中找到它，再将应用复制到桌面即可。手势识别和声音由 Mac 应用提供，请通过应用启动。

## 玩法

| 动作 | 效果 |
| --- | --- |
| 食指从低处往上画两圈螺旋 | 星光跟着指尖长成圣诞树 |
| 拇指与中指捏住后做出响指动作 | 点亮树顶的星星 |
| 张开双手 | 展开星空相册 |
| 移动手掌对准照片，拇指和食指轻捏 | 看大图或播放视频，张开手掌返回 |
| 单手握拳约 0.7 秒，或连续拍手两次 | 开始放映，再做一次暂停并回到星空 |
| 双手从两边慢慢合拢 | 把星空收回成点亮的树 |

照片按文件名自然排序，例子是 `1.jpg`、`2.jpg`、`10.jpg`。视频以静帧展示，选中放大后才播放。浏览器若限制自动播放声音，点一下音符即可。

## Run on macOS

Install Apple's Command Line Tools and run the four commands above in Terminal. The build produces a self-contained Mac app in `.build`. Launch the app to open the local experience in your browser. Grant camera access for gestures, or use the keyboard. Press **A** to select media, then **?** for the gesture guide.

| Key | Action |
| --- | --- |
| A | Add local photos and videos |
| C | Advance to the next scene or restart from the galaxy |
| H | Toggle camera gestures |
| P | Start, pause or resume the photo slideshow in the galaxy |
| F / M | Toggle full screen / sound |
| Esc | Close the viewer or return to the beginning |

The slideshow uses natural filename order. Videos open individually. Reloading clears your selection.

## Privacy and development

- The app runs a temporary HTTP server on `127.0.0.1`. Apple Vision processes hand poses locally. The page receives gesture data, with no camera footage or microphone input.
- The browser reads selected media through local object URLs. The app does not upload or save your selection. No API key, cloud service or external model download is needed at runtime.
- The Swift code in `bridge/` handles camera input, gestures, audio and the local server. The browser code in `public/` renders the particles with WebGL and provides a fallback for devices without it.
- Run `./tests/run.sh` with Node.js 18+ and the Apple tools to test synthetic hand poses and slideshow controls without a camera.

## License

[MIT](LICENSE). The bundled Christmas music and gesture effects were generated with OpenAI Sound. Your own photos and videos stay yours.
