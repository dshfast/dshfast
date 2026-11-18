# DshFast Newsletter

[中文](README.zh.md) | English

The Workers plugin keeps subscription status in `AUTH_DB`. Public signup requires explicit consent, a valid Turnstile challenge and an enabled Cloudflare Email sender. A same-origin confirmation link carries a random token. D1 stores only its digest and expiry. The recipient must confirm before becoming subscribed.

Keep durable membership and withdrawal records independently of short-lived confirmation tokens. Verified owners can read and withdraw their own membership even while signup is paused. Withdrawing invalidates outstanding confirmation links. Repeated confirmation and concurrent requests must preserve the most recent consent decision.

When replacing a previous provider, reconcile any historical memberships and withdrawals against evidence of consent before enabling the new deployment. Pending and ambiguous rows do not establish consent. The subscriber list is private.
