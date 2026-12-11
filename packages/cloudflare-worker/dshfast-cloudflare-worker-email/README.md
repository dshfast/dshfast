# Email plugin for Cloudflare Workers

[中文](README.zh.md) | English

The Cordis `email` service sends email verification, password reset, subscription confirmation and contact messages through the Worker’s `EMAIL.send()` binding. The plugin is disabled by default. Its consumers authorize recipients and apply rate limits. Templates produce plain text and escaped HTML in the eight supported languages.

Configure `saas.emailEnabled` and `saas.emailFrom`. Onboard the sending domain with Cloudflare Email Sending. The deployment restricts `EMAIL` to this sender and uses the canonical `AUTH_BASE_URL` for action links. The Worker uses its binding directly. [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/get-started/send-emails/)

Apply the plugin schema to `AUTH_DB`. Before sending, D1 atomically reserves a digest of the delivery key and payload. Duplicate accepted attempts reuse the result. Ambiguous attempts stay reserved. A Cloudflare message ID records acceptance; verify delivery by opening the confirmation email in the recipient's inbox.

The pinned upstream account plugin handles DeepSeek identity and has no transactional mail transport. The reuse decision lives in this package’s metadata. Run the package’s email unit and workerd tests, then verify the deployed sender with a controlled mailbox.
