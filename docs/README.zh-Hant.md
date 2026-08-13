# DshFast

[![powered by dsh](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue?style=flat-square)](../LICENSES/AGPL-3.0-only.txt)
[![商業授權](https://img.shields.io/badge/Commercial-License-orange?style=flat-square)](../LICENSES/DshFast-Commercial.md)

[简体中文](README.zh.md) | 繁體中文 | [English](../README.md)

DshFast（`dshfast`）是一套以 DeepSeek Harness 為基礎的開放原始碼專案範本，可用來開發 AI 產品、SaaS 和其他應用程式。

DshFast 遵循「一切皆外掛」的原則，沿用 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的官方外掛，提供身分驗證、資料庫、檔案儲存、付款、多語系支援、電子郵件寄送、電子報訂閱、營運儀表板和 SEO 等功能。你可以依需求搭配官方外掛與自行開發的外掛，打造新產品，並將整個應用程式部署到 Cloudflare Workers 等平台。

DshFast 透過 Git 子模組追蹤 DeepSeek Harness 的官方發行版本，與上游最新版本保持同步。

## 授權條款

DshFast 的自有程式碼提供[兩種授權方式](../LICENSE.md)。**兩種授權都允許商業用途，包括經營付費 SaaS。**

| 使用情境 | 適用授權 |
| --- | --- |
| 個人專案、學習或研究 | AGPL v3 |
| 自行部署未經修改的版本 | AGPL v3 |
| Fork、修改或再散布 DshFast | AGPL v3，須依條款保留相關聲明，並在適用時提供原始碼 |
| 銷售應用程式或經營付費 SaaS | AGPL v3 或 DshFast 商業授權 |
| 發布應用程式或提供託管服務，但不向使用者提供修改後的 DshFast 原始碼 | DshFast 商業授權 |

### 開源授權

你可以依據 [GNU Affero 通用公共授權條款第 3 版](../LICENSES/AGPL-3.0-only.txt)（`AGPL-3.0-only`，僅限第 3 版）免費使用 DshFast。依第 13 條規定，若使用者透過網路與你修改後的版本互動，你必須在顯眼處說明這些使用者如何免費取得該版本對應的原始碼。

### 商業授權

**每份授權供一位開發者使用，專案數量不限。** [DshFast 商業授權](../LICENSES/DshFast-Commercial.md)允許你開發、部署及銷售閉源產品。團隊每增加一位依商業授權使用 DshFast 的開發者，就需要另購一份授權。成品的終端使用者無須購買 DshFast 授權。

商業授權不允許將 DshFast 原始碼以專案範本、入門套件、外掛套件組或可重複使用的原始碼套件等形式再散布。

### 第三方元件

無論選擇哪種授權，DeepSeek Harness 和其他第三方元件都適用各自的授權條款。請保留相關的著作權與授權聲明。

版權所有 © 2026 DshFast
