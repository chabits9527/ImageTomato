# ImageTomato

**图片加密与解密 · 纯本地运行的图片混淆工具（番茄混淆 / 番茄加密 / 番茄解密）**

> 关键词：番茄、番茄混淆、番茄加密、番茄解密、小番茄图片混淆、番茄图片加密解密、Gilbert 曲线图片混淆

ImageTomato 是一个零依赖、纯前端的单页图片混淆工具（也常被称为「番茄」「番茄混淆」「番茄加密」「番茄解密」工具）：上传图片后一键**加密混淆**或**解密还原**，所有处理均在浏览器本地通过 Canvas 完成，图片不会上传到任何服务器。页面可打包为单个 HTML 文件离线使用。

> 实现的是「小番茄图片混淆」常用的 **Gilbert（广义 Hilbert）空间填充曲线 + 黄金比例循环偏移** 逐像素置换算法，加密与解密互为逆变换。

![ImageTomato 上传页](docs/images/01-upload.png)

## 立即体验

- **单文件离线版（推荐）**：前往 [Releases](../../releases/latest) 下载 `ImageTomato.html`，双击用任意现代浏览器（Chrome / Edge / Firefox / Safari）打开即可，无需安装、无需联网。
- **源码版**：克隆仓库后直接打开 `index.html`，或启动本地静态服务：

```bash
python3 -m http.server 8000
# 浏览器访问 http://localhost:8000
```

## 功能特性

### 1. 上传与预览

- 支持**点击选择**或**拖拽**上传 JPG / PNG / WebP / GIF 图片，处理前后保持原尺寸。
- 上传后左侧舞台展示图片预览，右侧「当前图片」卡片显示文件名、格式、尺寸、大小与状态（未上传 / 原图 / 已加密 / 已解密）。
- 支持重新上传替换图片。

![上传图片后的工作台](docs/images/02-loaded.png)

### 2. 一键加密 / 解密

- **加密**：按 Gilbert 曲线顺序重排像素，并叠加黄金比例循环偏移，生成混淆图；结果直接替换当前预览。
- **解密**：执行逆置换，还原原图；结果同样直接替换当前预览。
- 可连续点击加密或解密；每次处理带有加载遮罩与结果 Toast 提示。
- 页面内提示：图片若被压缩、缩放，将无法精确还原——请下载 PNG 无损结果并保持原尺寸。

![加密完成后的混淆效果](docs/images/03-encrypted.png)

### 3. 下载与格式

- 输出统一导出为无损 **PNG**。
- 文件名自动添加后缀：加密结果 `原名_encrypted.png`，解密结果 `原名_decrypted.png`。

### 4. 全屏查看器

点击预览图或「放大查看」进入全屏查看器，方便检查像素细节：

- 工具栏：缩小 / 放大、适应屏幕、1:1 原始大小、浏览器全屏、关闭。
- 交互：滚轮缩放、拖拽平移、双击缩放、移动端双指缩放。
- 快捷键：`+` / `-` 缩放，`0` 适应屏幕，`1` 原始大小，`F` 全屏，`Esc` 关闭。

![全屏查看器](docs/images/04-lightbox.png)

### 5. 移动端适配

- 响应式布局，窄屏自动精简文案并在底部固定快捷操作栏（上传 / 加密 / 解密 / 下载）。

![移动端布局](docs/images/05-mobile.png)

## 加密算法说明

设图片尺寸为 `W × H`，总像素数 `N = W × H`：

1. 使用 Gilbert 曲线遍历所有像素，得到长度为 `N` 的坐标序列 `curve[0..N-1]`，其中每个坐标对应线性索引 `y * W + x`。
2. 计算循环偏移量：`offset = round(0.6180339887498949 × N)`，即 `round(((√5 − 1) / 2) × N)`。
3. 以 RGBA 四个字节为一个整体搬运像素：

```text
加密：dst[curve[(i + offset) mod N]] = src[curve[i]]
解密：dst[curve[i]] = src[curve[(i + offset) mod N]]
```

关键实现细节：

- 负数除以 2 使用 `Math.floor` 向下取整，保证曲线方向正确。
- 偏移取整使用 `Math.round`。
- 宽高判定：`W >= H` 时主轴横向，否则纵向。
- 加密与解密方向相反，互为精确逆变换；无损 PNG 下像素与直方图不变。

## 项目结构

```text
ImageTomato/
├── index.html              # 页面结构（上传区、预览舞台、侧栏、全屏查看器）
├── styles.css              # 设计变量、暖色主题与响应式样式
├── app.js                  # Gilbert 置换算法、Canvas 处理、查看器与交互逻辑
├── scripts/
│   └── build-single.js     # 合并构建为单文件 HTML
├── dist/
│   └── ImageTomato.html    # 单文件离线产物（发布到 Releases）
├── docs/
│   └── images/             # README 截图
└── README.md
```

## 构建单文件版本

修改源码后执行：

```bash
node scripts/build-single.js
```

脚本会把 `styles.css` 与 `app.js` 内联进 `index.html`，输出 `dist/ImageTomato.html`，并校验不存在外部资源引用。

## 发布产物

每个版本会在 [GitHub Releases](../../releases) 中附带可直接下载的 `ImageTomato.html`：

- 单个文件、无外部依赖、无需联网
- 所有样式、脚本与 SVG 图标均已内联
- 图片处理完全在浏览器本地完成，不上传任何数据

## 注意事项

- **无损还原**：加密后的图片请下载 PNG 无损文件并保持原尺寸；若经过 JPEG 有损压缩、缩放或平台重压缩，逐像素置换关系会被破坏，解密将无法精确还原。
- **浏览器支持**：推荐使用较新版本的 Chrome / Edge / Firefox / Safari（依赖 Canvas 2D、`createImageBitmap`、Pointer Events 与 Fullscreen API，部分能力不可用时自动降级）。
- 超大图片处理会占用更多内存与时间，页面会在处理失败时给出提示。
