# Cloudflare Workers 邮件插件

中文 | [English](README.md)

Cordis 服务 `email` 通过 Worker 的 `EMAIL.send()` 发送验邮、重置密码、订阅确认和联系支持邮件，默认关闭。调用方校验收件人并限流。模板生成八种语言的纯文本及转义后的 HTML 正文。

配置 `saas.emailEnabled` 和 `saas.emailFrom`，并在 Cloudflare Email Sending 验证发件域名。部署将 `EMAIL` 的发件人限定到指定地址，操作链接使用 `AUTH_BASE_URL` 指定的站点。Worker 直接使用绑定发信。[Cloudflare 发信文档](https://developers.cloudflare.com/email-service/get-started/send-emails/)

将插件的数据表应用到 `AUTH_DB`。发送前，通过 D1 原子占用投递键和正文摘要。重复提交使用已接受的结果，结果不明的请求保留占用记录。Cloudflare 返回消息 ID 表示请求已受理，实际送达需在测试邮箱中打开确认邮件验证。

固定版本的上游账号插件负责 DeepSeek 身份认证，未提供业务事务邮件传输。包元数据记载复用判断。先运行包内单元测试和 workerd 测试，再使用受控邮箱验证实际部署。
