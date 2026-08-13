# 參與 DshFast 開發

[简体中文](CONTRIBUTING.zh.md) | 繁體中文 | [English](../CONTRIBUTING.md)

如果你懷疑發現了安全漏洞，請先閱讀[安全政策](SECURITY.zh-Hant.md)，不要公開揭露細節。

## 回報問題或提出改進建議

請先搜尋[現有議題](https://github.com/dshfast/dshfast/issues)。回報問題時，請提供 DshFast 的提交雜湊值、執行環境、可重現問題的最小範例，以及預期結果。提出功能建議時，請說明使用者的需求及驗證改進成效的方法。

## 開發與驗證

請使用 [package.json](../package.json) 指定的 Node.js 和 pnpm 版本，在儲存庫根目錄執行以下指令。

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm check
pnpm --dir apps/web build
```

## 提出合併請求

- 每次聚焦一項變更。說明變更的用途，連結相關議題，並列出已完成和未能完成的測試。
- 變更介面時，請附上使用範例資料的前後對照截圖。移除憑證、個人資料及本機設定。
- 修改有譯本的文件時，請同步更新各語言版本，並在預覽頁面檢查語言切換連結。
- 請僅提交你有權貢獻的內容。請閱讀[授權條款](../LICENSE.md)，並保留第三方聲明。
