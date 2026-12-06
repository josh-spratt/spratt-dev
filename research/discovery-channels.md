# Where do engineers find deep-dive Posts like tinygpt?

Ticket: [#101](https://github.com/josh-spratt/spratt-dev/issues/101) (child of map [#99](https://github.com/josh-spratt/spratt-dev/issues/99)).
Researched 2026-12-05. Context: the 6-part "Learning How LLMs Work" (tinygpt) series, written in a learner's voice with a Python repo; about 3–5 hours a week; the goal is returning readers within 3 months.

Source quality: HN, Lobsters, DEV, Hashnode, daily.dev, PyCoder's Weekly, Changelog, TLDR and Hacker Newsletter were read from their own pages. **Reddit blocked every automated fetch** (reddit.com, old.reddit.com, redditinc.com, reddithelp.com), so the subreddit rules below come from secondary sources and are marked as such. Read each sidebar before posting. Traffic numbers come from first-person author write-ups. They are anecdotes, not a dataset.

## Ranked shortlist for jspratt.dev

1. **Hacker News, plain link submission (not Show HN).** Biggest upside, and posting your own work is allowed "part of the time". It costs about 10 minutes per submission. Submit the strongest parts (likely 3, self-attention, and 5, generation), not all six. Expect most tries to sink. One that sticks on the front page brings roughly 2k–36k visitors in a day, but those readers rarely come back on their own, so the site needs an RSS or newsletter hook first.
2. **PyCoder's Weekly submission form.** It's a 2-minute Google Form, the newsletter has 176k Python readers, and tinygpt is Python. Submit every part, since inclusion is curated and not guaranteed.
3. **r/learnmachinelearning** (audience fits a "learning with me" series) and **r/MachineLearning's weekly [D] Self-Promotion Thread** (the only place self-promotion is allowed there). Low effort. Confirm the rules on the sidebar first.
4. **DEV cross-post through RSS import with "Mark the RSS source as canonical URL" turned on.** A one-time 15-minute setup, then every Post syndicates on its own. Modest reach that stays mostly on DEV. Skip Medium and Hashnode unless time is spare.
5. **Lobsters: start the invite now, but it pays off late.** It's invite-only, and new users can't submit their own work for their first 70 days, so self-submitting only works from around part 5 or 6 (or someone else submits it). The `ai` tag fits.

Not worth it for this series: **Show HN** (bans blog posts), **Changelog News** (excludes how-tos and tutorials), **daily.dev sources** (personal blogs aren't eligible), **TLDR AI** (no non-sponsored submission path found), **Hacker Newsletter** (only picks from HN, so it's a free bonus of #1), **r/programming** (ran an LLM-content ban in April 2026, then switched to quality rules; poor fit and risky).

## Findings by channel

### Hacker News

- **Fit:** on-topic is "Anything that good hackers would find interesting". First-principles LLM explainers are a staple. [Guidelines](https://news.ycombinator.com/newsguidelines.html)
- **Self-promotion:** "Please don't use HN primarily for promotion". Your own posts are OK "part of the time". No numeric limit. [Guidelines](https://news.ycombinator.com/newsguidelines.html)
- **Titles:** use the original title, no uppercase or exclamation points, no editorializing, drop the site name and gratuitous numbers. So "(Part 1 of 6)" may get trimmed. [Guidelines](https://news.ycombinator.com/newsguidelines.html)
- **Show HN is wrong for Posts:** "blog posts, sign-up pages, newsletters, lists, and other reading material" are off topic. Show HN is for "things people can run". The tinygpt *repo* could arguably qualify later if it's runnable and polished. [Show HN rules](https://news.ycombinator.com/showhn.html)
- **Frequency / reposts:** "a small number of reposts is ok" if the story hasn't had significant attention in about the last year. Don't delete and resubmit. [FAQ](https://news.ycombinator.com/newsfaq.html)
- **Hard rules:** "Don't solicit upvotes, comments, or submissions". Doing so can get the account or the *site* penalized or banned. So don't ask X, Threads or LinkedIn followers to upvote. [Guidelines](https://news.ycombinator.com/newsguidelines.html), [FAQ](https://news.ycombinator.com/newsfaq.html)
- **Ranking:** points divided by a power of time, plus flags and moderation. Karma doesn't boost rank, so a new account isn't handicapped. [FAQ](https://news.ycombinator.com/newsfaq.html)
- **Effort:** about 10 minutes, plus being around to answer comments for the first few hours.
- **Traffic evidence (first-person):**
  - Solène's blog: about 36,000 visitors on its front-page day, against a normal 1,200 a day. [dataswamp.org](https://dataswamp.org/~solene/2021-07-27-hacker-news-impact.html)
  - Vincent Schmalbach in 2025: front-page posts drew 9.7k, 2.0k, 1.9k, 814 and 656 visitors, with 12–23 s average time on page. Front page doesn't guarantee a flood, and readers skim. [vincentschmalbach.com](https://www.vincentschmalbach.com/analyzing-a-year-of-hacker-news-traffic/)
  - Simon Willison: one viral post drew 959k uniques, 49.5k of them from HN. [simonwillison.net](https://simonwillison.net/2023/Feb/17/analytics/)

### Lobsters

- **Access:** effectively invite-only. The quickest route is someone you recognize from the site or the chat room, and authors of a posted link can reach out in chat. The invite tree is public. [About](https://lobste.rs/about)
- **Self-promotion:** keep it under "a quarter of one's stories and comments in the last year". **New users (first 70 days) can't submit self-promo.** They also can't submit links to domains never seen on the site before, and jspratt.dev is one. [About](https://lobste.rs/about)
- **Fit:** the `ai` tag covers "Developing artificial intelligence, machine learning, LLMs", so a from-scratch GPT fits. `vibecoding` is inactive. `python` also applies. [Tags](https://lobste.rs/tags)
- **Effort:** low per post, but there's a multi-week lead time (invite, then 70 days) and you're expected to take part in the community.
- **Traffic evidence:** no first-person numbers found. Commentators describe it as far smaller than HN. Expect hundreds, not thousands, but a highly technical audience.

### Reddit (secondary sources; reddit.com blocked fetches)

- **r/MachineLearning:** posts use [R]/[D]/[P] tags. Self-promotion is restricted to a recurring "[D] Self-Promotion Thread" for "personal projects, startups, product placements, collaboration needs, blogs etc". The audience skews experienced. A beginner-level explainer as a top-level post would probably be removed. ([aiexpert.network summary](https://aiexpert.network/r-machinelearning/), [thread mirror](https://lr.in.psf.lt/r/MachineLearning/comments/1jpdo7y/d_selfpromotion_thread))
- **r/learnmachinelearning:** about 690k members ([hiveindex](https://thehiveindex.com/communities/r-learnmachinelearning/)). Its self-promotion rules couldn't be confirmed. Best audience fit for a learner-voice series. Check the sidebar.
- **r/programming:** a temporary ban on LLM content in April 2026, later replaced by quality and relevance rules ([Tom's Hardware](https://www.tomshardware.com/tech-industry/artificial-intelligence/the-largest-programming-community-on-reddit-just-banned-all-content-related-to-ai-llms-r-programming-is-prioritizing-only-high-quality-discussions-about-ai), [aiweekly](https://aiweekly.co/alerts/rprogramming-replaces-ai-ban-with-quality-rules)). Hostile to LLM content right now.
- **General Reddit norm:** sitewide anti-spam policy plus per-sub rules. The usual community expectation is that most of your activity isn't your own links. (Reddit's own policy pages returned 403, so this is unverified.)
- **Traffic evidence:** Aldo Cortesi's post (2010) got 23,807 hits from r/programming in 51 hours, against 2,337 from HN. That's old, but it shows a single sub can out-pull HN. [corte.si](https://corte.si/posts/socialmedia/post-lifecycle/)

### Newsletters that take submissions

| Newsletter | Submit? | Audience | Fit for tinygpt |
|---|---|---|---|
| PyCoder's Weekly | Yes, Google Form. Wants "articles you want to share". Considers everything, no guarantee. [Submissions](https://pycoders.com/submissions) | 175,968 subscribers, weekly. [Home](https://pycoders.com/) | **Good.** Python, educational |
| Changelog News | Yes, account required. Self-submissions encouraged, but **excludes "How-to guides and tutorials"**. [Submit](https://changelog.com/news/submit) | Not stated | Poor (tutorial) |
| Python Weekly | No submission path on the site. [Home](https://www.pythonweekly.com/) | Not stated | Good, but you can only hope to be picked |
| TLDR AI | No non-sponsored submission path on the page. [Page](https://tldr.tech/ai) | "1.2M+ readers", daily | Can't target |
| Hacker Newsletter | Hand-curated *from HN* only. [Home](https://hackernewsletter.com/) | "60,000+" | A bonus if HN goes well |
| Deep Learning Weekly | No submission process stated. [About](https://www.deeplearningweekly.com/about) | Not stated | Can't target |

### daily.dev

- "Company blogs and personal blogs aren't eligible" as sources. Individuals can post links themselves or start a Squad. [Suggest a source](https://docs.daily.dev/docs/for-content-creators/suggest-new-source)
- Low priority: posting manually is possible, but there's no automatic feed.

### Cross-posting with canonical links

- **DEV (dev.to):** the API accepts `canonical_url`: "If this post was originally published elsewhere, specify the canonical URL to maintain SEO integrity". [Forem API](https://developers.forem.com/api/v1) Settings > Extensions has "Publishing to DEV Community from RSS" with a "Mark the RSS source as canonical URL" option. Imports arrive as drafts to review. [DEV help](https://dev.to/help/getting-started), [RSS guide](https://dev.to/p/publishing_from_rss_guide) The terms ask for content "not designed primarily for the purposes of promotion or creating backlinks", and posts must carry the full text, not a link-out. [Terms](https://dev.to/terms)
- **Hashnode:** draft or article settings have "Are you republishing?" > "Add Original URL" to set the canonical. [Hashnode docs](https://docs.hashnode.com/help-center/hashnode-editor/how-to-set-a-canonical-link)
- **Medium:** supports a canonical link (via import or the story settings). The help page returned 403, so that's unverified here.
- **Effort and payoff:** setting up DEV once is cheap. Syndicated copies mostly gather readers on that platform. The canonical keeps search credit on jspratt.dev, but few readers click through. Treat it as reach, not as a way to build returning readers.

## Implications for the map

- The channels with real upside (HN, Reddit) bring one-off spikes. Without a feed or newsletter signup on the Post to catch them, spikes don't turn into returning readers.
- Spread submissions across the six parts instead of submitting every part everywhere, to stay within HN's "part of the time" and Lobsters' 25% norms.
- Never ask existing followers on X, Threads or LinkedIn to upvote on HN. It risks a site-level penalty.
