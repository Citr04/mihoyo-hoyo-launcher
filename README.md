# 米Hoyo启动器

一个面向 Windows 的米哈游国服（miHoYo）与国际服（HoYoPlay）聚合桌面启动器，基于 Electron + React + TypeScript 构建，支持在同一界面内管理双服游戏、自动扫描本地安装目录、切换区服以及高速分块下载与校验。

## 主要特性

- **双服官方数据聚合**：同时接入国服与国际服 HYP API，支持按游戏单独切换与固定区服（默认原神使用国际服，其余游戏使用国服），配置自动持久化。
- **本地游戏扫描与启动**：支持自动扫描 Windows 注册表定位已安装游戏、手动选择游戏目录、`config.ini` 读写与区服防错配校验，以及进程状态监听。
- **Sophon 分块下载与完整性修复**：支持 Sophon 清单解析（Zstd + Protobuf）、多线程分块下载、增量更新、断点续传、语音包管理与按块 MD5 校验修复，并支持压缩包下载回退。
- **简洁侧栏体验**：支持默认折叠未安装游戏，一键展开/收起。

## 下载安装

前往 [Releases](https://github.com/Citr04/mihoyo-hoyo-launcher/releases) 页面下载最新 Windows 版本：

- **安装包**（`米Hoyo启动器-安装包-x.y.z.exe`）：支持自定义安装路径与创建快捷方式
- **便携版**（`米Hoyo启动器-便携版-x.y.z.exe`）：免安装，双击即可运行

## 本地开发

```bash
# 安装依赖
npm install

# 开发模式启动
npm run dev

# 类型检查
npm run typecheck

# 运行单元测试
npm run test

# 构建渲染进程与主进程
npm run build

# 打包 Windows 安装包与便携版
npm run package:win
```

## 技术栈

- Electron 34 + electron-vite + electron-builder
- React 19 + TypeScript + Tailwind CSS v4
- Vitest + Protobufjs + fzstd
