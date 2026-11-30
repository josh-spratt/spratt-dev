---
title: "Learning How LLMs Work: The Corpus & Tokenizer (Part 1 of 6)"
description: "How do LLMs actually work? I build a tiny GPT from scratch, starting with a Shakespeare corpus and two tokenizers: one character per token, then byte-pair encoding."
date: 2026-11-29
draft: false
image: /writing/tinygpt-part-1.webp
tags: [AI, Learning Projects]
---

I have confidently said things like, "It's just predicting the next token!" but what does that even mean? I use AI every day both at work and at home, and I have never dug into how it works. If you want to learn with me, I'd love to have you along for the ride.

## What I decided to do

I decided to do a bit of research, and roll up my sleeves and get my hands dirty to try to understand LLMs better. Originally, my plan was for this to be *one* article, but I quickly realized that there is **a lot** to learn.

- I was heavily inspired by [this Medium article](https://medium.com/@brijeshsoni170/how-does-an-llm-actually-work-a-simple-visual-guide-74fb3830d272) by Brijesh Soni about how LLMs work.
- I'm going hands on, and building a tiny Python version of each of these steps.
  - [Repo link](https://github.com/josh-spratt/tinygpt)

| Part | Topic |
| --- | --- |
| **1 (this post)** | The corpus and the tokenizer |
| 2 | Embeddings |
| 3 | Self-attention |
| 4 | The transformer block |
| 5 | Next-token prediction and generation |
| 6 | Training vs inference |

## The corpus

### What is a corpus?

- A corpus is the *big ol' body of text* that a model learns from.
- Everything the model "knows" has to come from the corpus.
  - It learns which tokens (more on those below) most frequently follow which.
- What's in the data and what's missing from the data shapes what the model does.

### Where did we get our corpus from?

- Who else would provide it other than *Andrej Karpathy*?
- It's called Tiny Shakespeare, and it's a ginormous text file of Shakespeare's plays.
  - It's ~40k lines
  - It's good for learning because it's small, consistent (although hilarious) style, and an obvious format. You tell very quickly if output looks correct or not.

### Loading the data

This module downloads the raw text data from GitHub. Has functions for splitting the data 90/10 for training/testing and describing the data.

**Described data**
```plaintext
Characters:        1,115,394
Lines:             40,000
Words:             202,651
Unique characters: 65
  "\n !$&',-.3:;?ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
Train / val split: 1,003,854 / 111,540 characters
```

**Train/validation split**
We train on 90% and hold back 10%. We do this to check that the model learned general patterns instead of memorizing.

## The tokenizer

### What is a tokenizer?

- Neural networks only do arithmetic on numbers, which means "Hello" by itself is not usable.
- We need a way to translate text into integers (encode), and we need a way to translate those integers back to text (decode).
- That's what the tokenizer is. It chops the text into pieces (tokens), then each of those pieces gets a number.

### Tokenizer 1: one token per character

- This tokenizer was the simplest of the two I learned about. It was intuitive and didn't hurt my brain.
- Take the 65 unique characters in the corpus, sort them, and number them 0-64.
- Two lookup tables exist, string to integer (stoi) and integer to string (itos)
```python
# stoi
{'\n': 0, ' ': 1, '!': 2, '$': 3 ...}

# itos
{0: '\n', 1: ' ', 2: '!', 3: '$' ...}
```
- A simple hello world example:
  - 'Hello world' -> [20, 43, 50, 50, 53, 1, 61, 53, 56, 50, 42]
  - 'l' always appears as 50

### Tokenizer 2: byte-pair encoding (BPE)

- GPT-style models use a version of BPE.
- Find the most common pair of adjacent tokens, make it a new token, repeat.

**Simple example**
```plaintext
start   a a a b d a a a b a c   (11 tokens)
1  aa → Z   Z a b d Z a b a c
2  ab → Y   Z Y d Z Y a c
3  ZY → X   X d X a c           (5 tokens)
X really means aaab: merges build on earlier merges.
```

- In our Shakespeare corpus, here's what the first 20 merges looked like:
```plaintext
merge 1: 'e '
merge 2: 'th'
merge 3: 't '
merge 4: 's '
merge 5: 'ou'
merge 6: 'd '
merge 7: ', '
merge 8: 'er'
merge 9: 'an'
merge 10: 'in'
merge 11: 'y '
merge 12: ':\n'
merge 13: 'en'
merge 14: ' th'
merge 15: 'or'
merge 16: '\n\n'
merge 17: 'ar'
merge 18: 'on'
merge 19: 'o '
merge 20: 'ha'
```

- The key: a merge always joins exactly two tokens that already exist.
  - Merges stack: ' th' can't exist until 'th' does.
  - Encode must replay merges in learned order.
  - Decode unpacks recursively: ' th' to ' ' + 'th' to ' ' + 't' + 'h'. The base case (a plain character means stop) keeps it from going forever.

**Comparing ours against [tiktoken](https://github.com/openai/tiktoken)**
```plaintext
ours:     ['un', 'be', 'li', 'e', 'v', 'ab', 'le']   7 tokens
tiktoken: ['un', 'belie', 'vable']                   3 tokens (GPT-4's cl100k_base)
```

- Why so different? Ours learned 500 merges from ~1MB of Shakespeare. cl100k_base learned ~100k merges from a huge slice of the internet, and it splits text into words before merging.

**Example sentence tokenized 3 different ways**

<figure class="tokens">
<div class="token-row"><p class="token-label">Characters <span>176 tokens</span></p><p class="token-list"><span>F</span><span>o</span><span>u</span><span>r</span><span><i>·</i></span><span>s</span><span>c</span><span>o</span><span>r</span><span>e</span><span><i>·</i></span><span>a</span><span>n</span><span>d</span><span><i>·</i></span><span>s</span><span>e</span><span>v</span><span>e</span><span>n</span><span><i>·</i></span><span>y</span><span>e</span><span>a</span><span>r</span><span>s</span><span><i>·</i></span><span>a</span><span>g</span><span>o</span><span><i>·</i></span><span>o</span><span>u</span><span>r</span><span><i>·</i></span><span>f</span><span>a</span><span>t</span><span>h</span><span>e</span><span>r</span><span>s</span><span><i>·</i></span><span>b</span><span>r</span><span>o</span><span>u</span><span>g</span><span>h</span><span>t</span><span><i>·</i></span><span>f</span><span>o</span><span>r</span><span>t</span><span>h</span><span><i>·</i></span><span>o</span><span>n</span><span><i>·</i></span><span>t</span><span>h</span><span>i</span><span>s</span><span><i>·</i></span><span>c</span><span>o</span><span>n</span><span>t</span><span>i</span><span>n</span><span>e</span><span>n</span><span>t</span><span>,</span><span><i>·</i></span><span>a</span><span><i>·</i></span><span>n</span><span>e</span><span>w</span><span><i>·</i></span><span>n</span><span>a</span><span>t</span><span>i</span><span>o</span><span>n</span><span>,</span><span><i>·</i></span><span>c</span><span>o</span><span>n</span><span>c</span><span>e</span><span>i</span><span>v</span><span>e</span><span>d</span><span><i>·</i></span><span>i</span><span>n</span><span><i>·</i></span><span>L</span><span>i</span><span>b</span><span>e</span><span>r</span><span>t</span><span>y</span><span>,</span><span><i>·</i></span><span>a</span><span>n</span><span>d</span><span><i>·</i></span><span>d</span><span>e</span><span>d</span><span>i</span><span>c</span><span>a</span><span>t</span><span>e</span><span>d</span><span><i>·</i></span><span>t</span><span>o</span><span><i>·</i></span><span>t</span><span>h</span><span>e</span><span><i>·</i></span><span>p</span><span>r</span><span>o</span><span>p</span><span>o</span><span>s</span><span>i</span><span>t</span><span>i</span><span>o</span><span>n</span><span><i>·</i></span><span>t</span><span>h</span><span>a</span><span>t</span><span><i>·</i></span><span>a</span><span>l</span><span>l</span><span><i>·</i></span><span>m</span><span>e</span><span>n</span><span><i>·</i></span><span>a</span><span>r</span><span>e</span><span><i>·</i></span><span>c</span><span>r</span><span>e</span><span>a</span><span>t</span><span>e</span><span>d</span><span><i>·</i></span><span>e</span><span>q</span><span>u</span><span>a</span><span>l</span><span>.</span></p></div>
<div class="token-row"><p class="token-label">Our BPE <span>77 tokens</span></p><p class="token-list"><span>F</span><span>our<i>·</i></span><span>sc</span><span>or</span><span>e<i>·</i></span><span>and<i>·</i></span><span>se</span><span>v</span><span>en<i>·</i></span><span>y</span><span>ear</span><span>s<i>·</i></span><span>a</span><span>g</span><span>o<i>·</i></span><span>our<i>·</i></span><span>fa</span><span>ther</span><span>s<i>·</i></span><span>b</span><span>r</span><span>ough</span><span>t<i>·</i></span><span>for</span><span>th<i>·</i></span><span>on</span><span><i>·</i>this<i>·</i></span><span>con</span><span>t</span><span>in</span><span>ent</span><span>,<i>·</i></span><span>a<i>·</i></span><span>ne</span><span>w</span><span><i>·</i></span><span>n</span><span>ati</span><span>on</span><span>,<i>·</i></span><span>con</span><span>ce</span><span>i</span><span>v</span><span>ed<i>·</i></span><span>in<i>·</i></span><span>L</span><span>i</span><span>b</span><span>er</span><span>t</span><span>y,<i>·</i></span><span>and<i>·</i></span><span>de</span><span>di</span><span>c</span><span>at</span><span>ed<i>·</i></span><span>to<i>·</i>the<i>·</i></span><span>pro</span><span>po</span><span>s</span><span>iti</span><span>on</span><span><i>·</i>that<i>·</i></span><span>all<i>·</i></span><span>m</span><span>en<i>·</i></span><span>are<i>·</i></span><span>c</span><span>rea</span><span>t</span><span>ed<i>·</i></span><span>e</span><span>qu</span><span>al</span><span>.</span></p></div>
<div class="token-row"><p class="token-label">tiktoken <span>34 tokens</span></p><p class="token-list"><span>Four</span><span><i>·</i>score</span><span><i>·</i>and</span><span><i>·</i>seven</span><span><i>·</i>years</span><span><i>·</i>ago</span><span><i>·</i>our</span><span><i>·</i>fathers</span><span><i>·</i>brought</span><span><i>·</i>forth</span><span><i>·</i>on</span><span><i>·</i>this</span><span><i>·</i>continent</span><span>,</span><span><i>·</i>a</span><span><i>·</i>new</span><span><i>·</i>nation</span><span>,</span><span><i>·</i>conceived</span><span><i>·</i>in</span><span><i>·</i>Liberty</span><span>,</span><span><i>·</i>and</span><span><i>·</i>dedicated</span><span><i>·</i>to</span><span><i>·</i>the</span><span><i>·</i>proposition</span><span><i>·</i>that</span><span><i>·</i>all</span><span><i>·</i>men</span><span><i>·</i>are</span><span><i>·</i>created</span><span><i>·</i>equal</span><span>.</span></p></div>
<figcaption>Each box is one token. <i>·</i> marks a space.</figcaption>
</figure>

## Why it matters

- Bigger tokens are more efficient. In tinygpt, the model can only see 128 tokens at once.
- With the character tokenizer, that's 128 characters.
- With the BPE tokenizer, it's about 320 characters.
- Across the whole corpus, the same number of tokens holds ~2.5x more text, and generating takes fewer steps.
- The catch: every token in the vocabulary needs its own row in the model's embedding table, so a bigger vocabulary means a bigger model, and rare tokens get fewer examples to learn from. More on that in the next article.

## What's next

My brain hurts. But, something feels great about understanding a little more about how these models operate. Next on the list is something I know even less about, *embeddings*. I have a feeling I'm going to build up quite a list of jargon.
