# DSH 工作区选择器

`@muou000/dsh-workspace-chooser` 把不同类型的工作区放进 DeepSeek Harness（DSH）的 **添加工作区** 菜单。本地文件夹是内置选项，SSH 和 WSL 入口分别由对应的插件提供。[npm 包](https://www.npmjs.com/package/@muou000/dsh-workspace-chooser)

## 我需要安装哪些插件？

| 想打开的工作区 | 在 DSH 中添加并启用的包 |
| --- | --- |
| DSH 主机上的本地文件夹 | `@muou000/dsh-workspace-chooser` |
| SSH 服务器 | 选择器 + `@muou000/dsh-ssh` |
| Windows 主机上的 WSL 发行版目录 | 选择器 + `@muou000/dsh-wsl` |
| 同时使用本地、SSH 和 WSL | 三个包全部启用 |

## 首次使用

1. 在 DSH **插件 → 添加插件** 中输入 `@muou000/dsh-workspace-chooser`，安装后确认它已启用。
2. 按上表添加需要的扩展。如果此前只安装了 SSH 或 WSL，也请在插件页显式启用选择器。npm 会下载依赖，DSH 按当前配置中启用的插件决定加载哪些入口。
3. 点击左侧 **工作区** 标题旁的添加按钮，或在新会话的工作区菜单中选择 **添加工作区**。点击 **本地文件夹** 可直接打开系统文件夹选择器。如果当前主机提供网页目录浏览器，则可以在 DSH 内浏览。点击 **WSL 文件夹** 后先选择发行版，点击 **SSH 工作区** 后可选择绑定本地工作区或新建远程工作区。

如果菜单里只有本地文件夹，先检查对应扩展是否启用。WSL 入口还需要 Windows 主机上的 WSL 服务可用。连接参数、发行版要求和终端用法见 [SSH 使用说明](https://github.com/muou000/dsh-ssh#readme) 和 [WSL 使用说明](https://github.com/muou000/dsh-wsl#readme)。

## 开发与发布

包声明的 DSH 兼容范围为 `>=0.2.2-rc.5 <0.3.0`。从仓库根目录使用 Node.js 22 或更高版本构建并检查浏览器入口。

```sh
npm install
npm run build:client
npm run check
```

`npm run check` 会核对构建产物、检查 JavaScript 语法、运行本地文件夹选择器回归测试，并执行 `npm pack --dry-run`。发布时，提交新的包版本和生成的 `client.js`，然后推送与版本一致的 `v<版本号>` 标签。GitHub Actions 使用仓库的 `NPM_TOKEN` 发布公开的 scoped 包。修改跨插件接口时，先发布选择器，待 npm 能解析新版本后再发布依赖它的扩展。[发布工作流](.github/workflows/publish.yml) · [MIT 许可证](LICENSE)
