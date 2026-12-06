# What's the best free way to bring readers back to a static Astro site?

Ticket: [#102](https://github.com/josh-spratt/spratt-dev/issues/102) (child of map [#99](https://github.com/josh-spratt/spratt-dev/issues/99)).
Researched 2026-12-05 against each provider's own pricing and docs pages. Context: fully static Astro site on a Cloudflare Worker with D1; first-party only (no third-party scripts or cookies, see `docs/adr/0001-first-party-visitor-cookie.md`); full-content RSS at `/writing/rss.xml`; a Post every 1–3 weeks; 3–5 hours a week; the Interest question ("Would you subscribe by email if I set it up?") has 0 answers so far.

## Recommendation

**Keep RSS as the always-on return path, and add email with Buttondown's free tier through a plain HTML form, sending each Post by hand.** Revisit when the list nears 100 subscribers.

- The free tier covers the first 100 subscribers, and with 0 Interest answers so far that is plenty of headroom. It costs nothing until there's demand.
- The signup can be a plain `<form>` POST to Buttondown's `embed-subscribe` endpoint: no script, iframe or cookie on jspratt.dev. Buttondown runs any CAPTCHA on its own page after the redirect.
- Sending a Post by hand is about 10 minutes: paste the Markdown and send. At one Post every 1–3 weeks that fits the budget, and RSS-to-email would cost an extra $9/month.
- At 1,000 subscribers it costs $9/month, or $18 with RSS-to-email. That is the cheapest paid automation found: Kit charges $33 and beehiiv puts RSS-to-send on Pro.
- **Runner-up:** Kit's free plan (up to 10,000 subscribers), if a high free ceiling matters more than automation. Its plain-HTML form endpoint isn't documented by Kit itself, though, and RSS campaigns are paid ($33/month at 1k).
- **Not now:** DIY on Resend or Cloudflare Email Service. It is the most first-party option, since the Worker takes the form POST and keeps subscribers in D1. But double opt-in, unsubscribe handling, templates and deliverability are several hours of building. That's a whole week's budget, before anyone has said they want email.

Social follows (X, Threads, Bluesky) cost nothing on the site, because they are plain links. They don't reliably bring readers back, though: the reader only sees a Post if the platform's feed shows it. Treat them as discovery, not a return path, and keep them out of this decision.

## Comparison

| | Free tier | Cost at 1k subscribers | Plain form POST, no embed script? | RSS-to-email automatic? | Effort per Post |
|---|---|---|---|---|---|
| **RSS only** (already live) | Free, no limit | $0 | n/a (nothing to sign up for) | n/a: the feed *is* the full Post | 0 |
| **Buttondown** | First 100 subscribers | $9/mo; $18/mo with RSS-to-email add-on | Yes, documented (`embed-subscribe` as the form `action`) | Paid add-on (+$9/mo) | ~10 min manual send, or 0 with the add-on |
| **Kit** | Up to 10,000 subscribers | $0 sending by hand; $33/mo (Creator) for RSS | Raw HTML embed exists, but Kit recommends its JS embed and doesn't document the POST endpoint | No on Free; RSS campaigns on paid plans | ~10 min manual broadcast |
| **beehiiv** | Up to 2,500 subscribers | $0 sending by hand; $59/mo (Lite) for a custom domain | No form endpoint. The free plan's API (create subscription) needs a secret token, so a Worker proxy | No on Free (RSS-to-send is Pro) | ~10 min manual send |
| **Resend (DIY)** | Marketing: 1,000 contacts; transactional: 3,000/mo, 100/day | $0 up to 1,000 contacts, then paid | Yes, the form posts to our own Worker | Only if we build it (Broadcast API) | 0 once built; several hours to build |
| **Cloudflare Email Service (DIY)** | Free plan sends only to verified addresses in the account | $5/mo Workers Paid (3,000 emails included, then $0.35/1k) | Yes, the form posts to our own Worker | Only if we build it | 0 once built; several hours to build; public beta |
| **Social follows (X, Threads)** | Free | $0 | Plain profile links | Only by posting the link yourself | ~5 min to post a link |

## Findings

### Buttondown

- Free "for your first 100 subscribers". The free tier includes a Markdown editor, sending from a custom domain and a hosted archive. [Pricing](https://buttondown.com/pricing)
- Tiers: $9 up to 1,000, $29 up to 5,000, $79 up to 10,000. [llms.txt](https://buttondown.com/llms.txt)
- RSS-to-email is a "+$9/month" add-on. Pricing assumes at most one email a day to the full list, and counts only active subscribers. [Pricing](https://buttondown.com/pricing)
- "The `embed-subscribe` endpoint must be the `action` of a standard HTML `<form>`." Don't submit to it with `fetch`, because the subscriber may need to follow Buttondown's response to finish CAPTCHA verification. The exact URL is shown in the account's embedding settings. [Building your subscriber base](https://docs.buttondown.com/building-your-subscriber-base)
- Privacy fit: good. A form POST loads nothing third-party on jspratt.dev. The reader lands on Buttondown's page only after choosing to submit.

### Kit (formerly ConvertKit)

- Free plan: "up to 10,000 subscribers", unlimited forms and broadcasts, API access. RSS campaigns and automated sequences are "No" on Free. [Pricing](https://kit.com/pricing)
- At 1,000 subscribers: Creator $33/mo, Pro $66/mo. [Pricing](https://kit.com/pricing)
- Kit offers "the raw HTML version of your Form's code" but recommends its JavaScript embed, and the HTML includes Kit's CSS. [Form embedding basics](https://help.kit.com/en/articles/4009572-form-embedding-basics) The form's `action` URL (`/forms/{id}/subscriptions`) is documented only in third-party guides. Kit's own API route is `POST api.kit.com/v4/forms/{form_id}/subscribers`, which needs an API key, so it has to go through a Worker proxy. [Kit API](https://developers.kit.com/api-reference/forms/add-subscriber-to-form-by-email-address)

### beehiiv

- Free plan: up to 2,500 subscribers, unlimited sends, API access "excluding Send API". No custom domain and no custom HTML on Free. RSS-to-send isn't on Free. [Pricing](https://www.beehiiv.com/pricing)
- Lite at 1,000 subscribers: $59/mo monthly ($49/mo billed annually). [Pricing](https://www.beehiiv.com/pricing)
- Signup without beehiiv's embed means calling the Create subscription API, which takes a bearer token, so it needs a Worker proxy. [Create subscription](https://developers.beehiiv.com/api-reference/subscriptions/create)
- Fit: built for growth features (recommendation network, ads) this site doesn't need.

### Resend (DIY on the Worker)

- Free: transactional 3,000 emails/month and 100/day, 3 domains. Marketing: 1,000 contacts. [Pricing](https://resend.com/pricing)
- The 100/day transactional cap rules out sending a Post to a list as individual transactional emails beyond 100 people. Broadcasts (marketing) are the right tool, and they can be created and sent by API. Resend doesn't automate from RSS. [Broadcasts](https://resend.com/docs/dashboard/broadcasts/introduction)
- Fit: best privacy. The form posts to our own Worker, which could store subscribers in D1 next to the Events. The cost is building and owning double opt-in, unsubscribe handling, the email template and a send step in the deploy.

### Cloudflare Email Service (DIY)

- Public beta. The Worker sends through a `send_email` binding. [Blog](https://blog.cloudflare.com/email-for-agents)
- Sending to arbitrary recipients needs Workers Paid. On the Free plan it "sends only to verified destination addresses in your account". 3,000 emails/month are included, then $0.35 per 1,000. [Pricing](https://developers.cloudflare.com/email-service/platform/pricing/) Workers Paid has "a minimum charge of $5 USD per month". [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- The pricing page doesn't say whether newsletter (bulk) sending is in scope. It's not free in any case, so it's out.

### RSS only

- Already live, full-content, zero effort per Post, no privacy cost. Its limit is that only readers who already use a feed reader can use it. Make it easier to find (a visible "Subscribe via RSS" link at the end of each Post) whatever else is chosen.

### Social follows

- No signup on the site, and no third-party script if they're plain links. Reach depends on each platform's ranking, so a follow doesn't guarantee a Post is seen. Not researched further: it's a discovery channel, not a return path we control.

## Open questions

- Buttondown's exact `embed-subscribe` URL, and whether its free tier adds Buttondown branding to emails: check in the account's settings once it's signed up.
- Whether the Interest answers grow once a real signup form replaces the hypothetical question. Track signups as an Event so the stats page shows them.
