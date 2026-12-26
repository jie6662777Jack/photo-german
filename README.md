# 拍照学德语 / Photo German

拍一张身边的照片，自动标出照片里的东西对应的 A1 德语单词——冠词、复数、中文、发音、例句，一键收藏复习。

Snap a photo of things around you and get the A1 German word for each object pinned right on the photo — article, plural, Chinese meaning, pronunciation and an example sentence, with spaced-repetition review built in.

<!-- 截图占位 / Screenshot placeholder: add screenshots here -->

## 功能 / Features

- 📸 **拍照识别 A1 德语词**：浏览器本地运行的目标检测模型（Transformers.js + YOLOS-tiny），识别照片中的日常物品，匹配内置 314 个日常名词词典（覆盖 COCO 80 类）。照片不上传、不经过任何第三方 API。
  **Photo recognition**: on-device object detection in the browser (Transformers.js + YOLOS-tiny) matched against a built-in dictionary of 314 everyday nouns (all 80 COCO classes mapped). Photos never leave your device; no third-party API, no API key.
- 🔵🔴🟢 **der / die / das 标注**：标签钉在照片对应位置，冠词按颜色区分（der 蓝 / die 红 / das 绿），点开看复数、中文和例句。
  **der / die / das labels**: tags pinned on the photo, colour-coded by article (der blue / die red / das green); tap for plural, meaning and example.
- 🔊 **发音**：单词和例句可点读，跟读练习。
  **Pronunciation**: tap any word or example sentence to hear it and shadow-read.
- ✋ **手动补词**：识别不到的，点照片任意位置，中文/德语搜索词典手动钉标签；可换词、删词、删照片。
  **Manual tagging**: tap anywhere on the photo and search the dictionary in Chinese or German to pin a label yourself; edit or delete tags and photos anytime.
- 🔁 **复习**：间隔重复 1→3→7→14→30 天，每天封顶 20 个，先回忆后揭晓，连对 3 次过一档。
  **Review**: spaced repetition (1→3→7→14→30 days), capped at 20/day, recall-before-reveal, 3 correct in a row to advance.
- 💾 **本地存储**：照片（压缩后）、词条和复习进度存在浏览器 IndexedDB，刷新不丢，无注册无登录。
  **Local storage**: photos, words and review progress live in your browser's IndexedDB. No account, no login.

## 使用方法 / Usage

纯静态站点，无构建步骤。把三个文件放到任意静态托管（GitHub Pages、Netlify、Vercel 等），或本地起一个静态服务器：

Pure static site, no build step. Drop the three files on any static host (GitHub Pages, Netlify, Vercel…), or serve locally:

```bash
python3 -m http.server 8000
# 打开 http://localhost:8000
```

首次识别会下载约 13 MB 模型与运行时（之后浏览器缓存）。建议在手机浏览器打开，直接拍照使用。

First recognition downloads ~13 MB of model + runtime (cached afterwards). Best used in a phone browser with the camera.

## 文件 / Files

| 文件 | 说明 |
| --- | --- |
| `index.html` | 页面与样式 / Page & styles |
| `app.js` | 识别、标注、复习逻辑 / Detection, tagging & review logic |
| `words.js` | 314 词词典：德语、冠词、复数、中文、例句 / Dictionary of 314 nouns |

## 技术 / Tech

- [Transformers.js](https://github.com/huggingface/transformers.js) + Xenova/yolos-tiny（q8 量化，约 9.7 MB）
- 原生 JavaScript，无框架 / Vanilla JS, no framework
- IndexedDB + localStorage

## 协议 / License

[MIT](LICENSE)
