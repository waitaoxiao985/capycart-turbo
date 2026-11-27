# 🚗 卡皮巴拉火箭车 · CapyCart Turbo 🚀

> **飙最野的车 · 护最脆的奶茶** 🧋✨  
> 基于 **Three.js + TypeScript + Vite** 构建的 3D 玩具盒风格卡皮巴拉货运竞速与乐高赛道工坊网页游戏，零外部音视频资源，纯浏览器本地运行与分享。

🌐 **在线试玩（GitHub Pages）**：[https://waitaoxiao985.github.io/capycart-turbo/](https://waitaoxiao985.github.io/capycart-turbo/)

---

## ✨ 核心特色

### 1. 竞速 × 护货双重玩法
- 驾驶卡皮巴拉火箭车，车顶叠放 **5 件易碎货物**（披萨 🍕、波霸奶茶 🧋、西瓜 🍉、神秘金箱 🎁）。
- 高速过弯、跳跃落地与撞击障碍都会累积 **晃动危险度（Wobble Stress）**，一旦超限货物就会弹出掉落！
- 结合 **时间成绩** 与 **货物留存数** 综合评定 `SSS / S / A / B / C` 等级与趣味称号。

### 2. 五大官方锦标赛道
| 关卡 | 赛道名称 | 副标题 | 金 / 银 / 铜牌线 |
| :---: | :--- | :--- | :--- |
| 1 | **阳光配送第一单** | 新手热身 · 加速跳台初体验 | 12.0s / 16.0s / 22.0s |
| 2 | **秋名山奶茶弯** | 丝滑漂移 · 连续 S 弯氮气秀 | 16.5s / 22.0s / 30.0s |
| 3 | **大摆锤狂想曲** | 小心脑壳 · 巨型糖果锤阵 | 18.0s / 24.0s / 32.0s |
| 4 | **弹簧蹦迪断桥** | 空中飞豚 · 弹跳垫与滚筒障碍 | 20.0s / 27.0s / 36.0s |
| 5 | **卡皮巴拉终极魔鬼城** | 全机关融合 · 猪突猛进冲 SSS | 26.0s / 34.0s / 45.0s |

### 3. 🛠️ 3D 乐高赛道工坊 & 自证发布
内置 **10 种模块化 3D 赛道积木**：
- `🏁 起点`、`🎯 终点`、`🛣️ 直道`、`↩️ 左弯`、`↪️ 右弯`
- `📐 斜坡`、`⚡ 加速带`、`🔨 大摆锤`、`🟢 弹簧垫`、`🌀 滚筒`

支持多层高度（Elevation `Y: 0 ~ 5`）与四向旋转拼接；完成搭建后进入 **试跑自证通关模式**，亲自冲线即可生成附带 **实时驾驶残影（Ghost）** 的挑战分享链接！

### 4. 👻 残影竞速 & 零后端挑战分享
- 每局最佳成绩与行车轨迹自动保存于浏览器 `localStorage`，实时显示领先/落后时间差（`Ghost Delta`）。
- 使用 `lz-string` 与帧差分压缩编码（`CAPY-...` 口令 / `#c=...` URL Hash），无需服务器即可把自制赛道 + 个人残影一键发给好友同台 PK。

### 5. 🎵 纯 Web Audio API 程序化音频
内置 `SoundEngine` 实时合成引擎轰鸣、漂移胎噪、氮气喷射、倒计时、机关碰撞音效与动感电子 BGM，全程零外部音频文件依赖。

---

## 🎮 操作说明

### 竞速模式
| 按键 / 操作 | 功能 |
| :--- | :--- |
| `W` / `↑` | 油门加速 |
| `S` / `↓` | 刹车 / 倒车 |
| `A` `D` / `←` `→` | 左右转向（高速转向触发漂移积攒氮气） |
| `Shift` | 释放火箭氮气（Nitro Boost） |
| `Space` | 车辆跳跃 |
| `R` | 0.1 秒瞬时重开 |
| 移动端 / 触控按钮 | 屏幕底部左右转向、跳跃与氮气虚拟按键 |

### 3D 乐高赛道工坊
| 按键 / 操作 | 功能 |
| :--- | :--- |
| 鼠标左键 | 放置当前选中积木 |
| 鼠标右键 | 删除悬停位置的积木 |
| 鼠标拖拽 | 旋转观察视角 |
| 鼠标滚轮 | 缩放视图 |
| `Q` / `E` | 逆时针 / 顺时针旋转积木方向 |
| 高度 `▲` / `▼` | 调整当前铺设层高 |

---

## 🗂️ 项目结构

```text
.
├── .github/workflows/
│   └── deploy-pages.yml      # GitHub Pages 自动构建与部署工作流
├── index.html                # 页面入口与基础全屏样式
├── package.json              # 依赖与构建脚本
├── vite.config.ts            # Vite 配置（base: './' 适配静态托管）
└── src/
    ├── main.ts               # 应用启动入口
    ├── constants.ts          # 全局物理与赛道网格常量
    ├── types.ts              # 核心 TypeScript 类型定义
    ├── art/                  # Three.js 场景、卡皮巴拉赛车、货物、赛道与特效
    │   ├── capybaraCart.ts
    │   ├── cargoModels.ts
    │   ├── materials.ts
    │   ├── trackMeshes.ts
    │   └── vfx.ts
    ├── audio/                # Web Audio API 程序化音效与 BGM 合成器
    │   └── SoundEngine.ts
    ├── editor/               # 3D 网格射线拾取与乐高赛道编辑器
    │   └── TrackEditor.ts
    ├── game/                 # 主游戏循环、相机控制与状态调度
    │   └── GameEngine.ts
    ├── levels/               # 官方赛道定义与分享口令编解码器
    │   ├── officialTracks.ts
    │   └── shareCodec.ts
    ├── physics/              # 车辆物理、赛道碰撞、货物晃动、评分与残影系统
    │   ├── cargoPhysics.ts
    │   ├── ghostSystem.ts
    │   ├── trackCollision.ts
    │   └── vehiclePhysics.ts
    └── ui/                   # 玩具盒风格 HUD、菜单、编辑器与分享弹窗
        ├── UIManager.ts
        └── styles.css
```

---

## 🛠️ 本地开发与构建

环境要求：**Node.js >= 20**、**npm**

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器 (默认 http://localhost:5173)
npm run dev

# 3. TypeScript 类型检查 + 生产构建 (输出至 dist/)
npm run build

# 4. 本地预览生产构建产物
npm run preview
```

---

## 🚀 部署说明

仓库已配置 [deploy-pages.yml](.github/workflows/deploy-pages.yml)：每当向 `main` 分支推送代码时，GitHub Actions 会自动执行 `npm ci` 与 `npm run build`，并将 `dist/` 目录发布至 GitHub Pages。

---

## 📄 开源协议

本项目基于个人学习与娱乐创作构建，欢迎 Fork、自制趣味赛道并分享挑战口令！
