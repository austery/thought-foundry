# What survives the handoff? Six engineering patterns across AI Engineer talks

A pizza price can be plausible and still be the wrong price to put in a spreadsheet. A sales agent can write a convincing account of scheduling an email when all it created was a to-do. Both look like successful generations. Only the analyst in the [pricing case][pricing-rule] and the tool record in the [email case][email] can tell the difference. **The common design question is: what evidence would let the next person or system tell success from a convincing imitation, and what can they do if the two differ?**

[Complete inventory: 592 articles (CSV)](2026-11-30-ai-engineer-corpus.csv). The inventory is exhaustive for this checkout; the six patterns are a qualitative synthesis, not six claims about all 592 articles.

## Corpus and method

| Content snapshot | Exact selector | Matches by article date | Date range |
| --- | --- | --- | --- |
| [`thought-foundry-content@c42acd2`][snapshot] | Top-level YAML scalar `speaker === "AI Engineer"` | 2025: **73**; 2026: **519** | 2025-08-06 to 2026-11-30 |

- Scanned 14,344 tracked Markdown files; 14,342 had front matter, all parsed successfully. All 592 matches are in `notes/`, with 592 distinct source video IDs. No `draft`, tag, language or title filter. The CSV preserves source titles (even the placeholder on `y9JtCCZP2MQ`), submodule-relative paths, article and video links, and tags.
- Here `speaker` identifies the **channel**, not the person on stage. No match has a populated `guest`; `people` can name someone merely mentioned. Attributions below use the talk itself, or the team when a name is unclear. Dates are the articles' dates, not independently verified recording dates. Music, recaps and multi-talk recordings belong in the inventory; they do not supply extra independent witnesses.
- Screened titles across the inventory and searched headings and body passages in both languages for decisions and failures, not just topic words: e.g. *correction + expert + replay*, *context + load + without*, or *approval + scope + intervention*. Compared passages across year, team and task; checked the speaker's transcript and spot-checked numerical claims against the raw subtitles. A second upload or rendering of one case is not a replication. For example, the [2025][metr] and [2026][metr-repeat] METR talks discuss the same developer study.
- In each numbered section, the cases are what speakers report; the connecting rule and proposed test are inferences. In the CSV, `cited_in` marks 22 distinct articles used for H1–H6 and three more for the open question Q. A blank is not a negative result. The 2026-heavy conference selection, transcription errors and vendors reporting their own results rule out prevalence estimates, year-on-year trend claims and pooled effect sizes. No speaker's benchmark was independently rerun here.

## H1. A correction is worth more when the next case can use it

At [Zapier (2025)][zapier], support saw the customer's complaint while the logs were fresh; by the time an engineering backlog ticket resurfaced, those logs could be gone. Scout attached a proposed merge request to the ticket. Support tested whether it solved *this customer's* problem, requested changes there and still sent the change to engineering for review. Subsequent tickets and feedback became test cases. Moving verification to support did not mean moving release authority there.

In [global shipping (2026)][shipping], an expert and an engineer reviewed the same execution trace. A screenshot-based procedure said where to click, not which shipment identifier, precondition or local exception made that click correct. The team grouped similar failures, changed the applicable procedure and replayed real cases without production writes. At [Brainbase/Domino's (2026)][pricing-rule], the distinction was smaller: record the **checkout price**, not the crossed-out price; leave a gap if it cannot be verified. A mistaken spreadsheet cell pointed back to a page and a rule. Analysts could [turn exceptions into benchmark cases][pricing-handoff]. The reported [41% to 97% across eleven versions][pricing-result] covers many changes, not the effect of that one rule.

**Test:** Route one recurring error family to the person who can tell the two outcomes apart. Keep the observation, the corrected rule, its scope and an unseen case. Compare repeat errors per eligible case with a queue that only corrects individual answers. An exception in one region or for one client need not become a global instruction.

## H2. The value of context is the decision it changes, not the text it contains

[Barry Zhang and Mahesh Murag (2025)][skills] kept a large skill library available but exposed only its metadata until needed. They also saved a repeatedly generated slide-styling script instead of repeatedly explaining how to write it. The library could grow without putting all its contents in every request. [GitHub's MCP team (2026)][github-tools] found the other half of the problem: most users kept the defaults. Making tool sets configurable was not enough. Narrowing the default surface cut initial context by about 49%; tailoring *one pull-request listing's output* cut its output tokens by over 75%. Those are two different measurements.

Two 2026 reports point in opposite directions for good reason. [Nick Nisi at WorkOS][workos] reported **77% correct with a loaded skill versus 97% without it** on the task he compared. Separately, rewriting over 10,000 lines of generated guidance as 553 lines of recurring pitfalls shortened scenario runs from 68 to 6 minutes. The 97% was the **no-skill** condition, not the result of the rewrite. In [Supabase's comparison][supabase], tools alone missed a product-specific database access rule; adding the skill preserved the intended access. Hiding indispensable guidance behind an optional lookup can be just as bad as always loading the whole manual.

**Test:** Hold the model, tools and tasks fixed. Compare no guidance, the full manual, and only the exceptions with links to the rest. Count cases newly fixed **and** cases newly broken; also measure whether the right guidance was ever opened. A model upgrade can change which facts are worth carrying. This is not a universal prompt-length limit.

## H3. A grader must change its mind for the right reason

In [Aman Khan's synthetic-itinerary demo (2025)][arize-demo], the same evaluation setup could detect the explicit offer of a discount, yet its friendliness labels scarcely agreed with his labels. A good score on the easy distinction said nothing about the hard one. [Lyft's Nick and Ash (2026)][lyft] made a consequential distinction explicit: transferring a customer too early **and** repeating instructions long after a transfer was appropriate both fail. A generic helpfulness score tells the team neither which occurred nor what to fix. They describe calibrating the judge against held-out human labels as a classifier.

[Brian Kennedy at ZoomInfo (2026)][email] showed a judge accepting the scheduled-email story **despite having the failed tool result**. Across 500 production steps that the team relabelled and hand-checked, the old judge accepted 118 it should have sent back. This was not a lack of text. The team changed the question to smaller checks against tool records. In video, [Mayur at Character.ai (2026)][video-judge] found a judge awarding **9.2 for camerawork to a motionless shot**. The team trained on paired preferences and matched encodings to discourage the judge from scoring surface artifacts. Here, unlike email delivery, there is no authoritative database row for a good story.

**Test:** Keep a success narrative constant and swap the underlying receipt from success to failure; the verdict should flip. Keep the receipt fixed and improve only the prose; the verdict should not flip. For taste, use a blinded comparison on a named dimension instead. Report missed failures separately from false alarms; neither an overall agreement rate nor a second model establishes independence.

## H4. Resuming computation, retrying an action and undoing its effect are three different promises

In [Samuel Colvin's Pydantic/Temporal demo (2025)][pydantic], resuming the same workflow took the game straight to question six. The runtime returned the recorded results of earlier model calls; it did not ask the model to recreate its old answers. [Eric Allam at Trigger.dev (2026)][trigger] drew a further boundary: a conversation log can survive a restart without preserving files, processes or an in-memory dataset. A machine snapshot solves a different problem from a message log. Neither by itself retracts an external write.

[Tanmay and Dolly's Evo-Undo experiment (2026)][undo] separated these abilities empirically. Of 600 configuration-evolution tasks, 478 improved capability; **197 of those 478** had recovery defects. A passing forward test could therefore admit a change the system could not reverse. Restoring a setting required knowing its *previous value*; where an external effect had already occurred, the team distinguished compensation from restoration and allowed escalation if neither could be verified.

**Test:** In an isolated test workflow, interrupt the same harmless reservation immediately before and after it is recorded. Check what the service actually recorded, not what the assistant remembers. Require one intended reservation after resume, and separately ask whether cancellation can be verified. A single read-only answer may need none of this machinery; an irreversible operation needs a boundary *before* the write, not an optimistic undo button.

## H5. Ask a human again when the commitment changes, not whenever the tool changes

[Flatfile's data-migration prototype (2025)][flatfile] replaced a wall of text with a visible proposed split of personal details: is **this transformation** right? The user could see what they approved, and a snapshot gave them a way back. [Emil at Wise (2026)][wise] described a *proposed* payment flow, not a production outcome: the customer confirms recipients, amounts and terms. A worker can replan within those terms; an expired quote needs a new proposal. A technical retry does not authorize a second payment. In [Robinhood's data-pipeline reviews (2026)][robinhood], routine changes can clear automatically, but access to sensitive data or a migration changing the *meaning* of the data goes to a person regardless of how confident the agent sounds.

**Test:** Present two similar changes: a different execution order with the same approved outcome, and one with a changed recipient or data meaning. Can the system avoid an interruption on the first and require the right owner on the second? This is not an argument against mandatory review: [BlackRock's team (2025)][blackrock] explicitly designs for a second pair of eyes in regulated workflows. The unit of consent and the required approver are policy decisions, not model predictions.

## H6. Count time and work at the receiving end of the queue

[Joel Becker at METR (2025)][metr] described a randomized study of experienced maintainers working on their own repositories. They believed AI had saved them about 20% of their time; allowing it actually took **19% more time per issue** in that setting. In a separate [350-person enterprise case (2025)][enterprise-roi], PR count rose 14% while rework rose 2.5-fold and the researchers' effective-output proxy did not materially improve. That was an observational before/after comparison, not another randomized trial.

[Brian Scanlan at Intercom (2026)][intercom] reported reaching roughly double PR throughput while identifying review as the new bottleneck. That does not contradict METR: team PR flow is not time per issue for maintainers already fluent in a repository. Nor is it evidence that customer value doubled. The same accounting issue appears one layer down: [FriendliAI's inference team (2026)][inference] observed shared prefixes across model calls separated by tool work in a single agent task. A faster isolated request omits both the waiting and the repeated computation the user ultimately pays for.

**Test:** For comparable tasks at a fixed acceptance/quality bar, track elapsed time from request to accepted result, reviewer minutes, and the fraction reopened. Keep machine time and human time separate; parallel waits do not add up to elapsed time. If first drafts arrive sooner but the reviewer queue or rework grows, credit generation with a speedup, not the entire workflow. If accepted work per reviewer-hour rises without more defects, credit the real gain as well.

## Using the six patterns on one failure

Suppose a pricing analyst rejects a cell marked complete. Before asking for a stronger model, distinguish three failures that look identical in the spreadsheet:

| What actually went wrong? | What to change | What not to count as success |
| --- | --- | --- |
| The agent read the right page but chose the crossed-out price. | Capture the analyst's distinction; test whether a short, task-specific rule fixes the next promotion (H1–H2). | A manually corrected cell. |
| The agent reported a price but there is no observation for that store and delivery method. | Require evidence tied to the cell; keep a failed lookup distinct from a completed one when resuming (H3–H4). | A second model agreeing that the price looks plausible. |
| A bundle changed what “comparable item” means in this market. | Ask the analyst to define the new comparison; don't ask them to approve every ordinary lookup (H5). | Filling every cell by guessing. |

These are diagnostic alternatives, not three additional incidents. In every branch the final question is the same: **can the analyst accept the next sheet in less time, without accepting more wrong prices (H6)?** That links the learning loop to a benefit outside the model.

## Q. An open question for this archive: a relevant article or a usable piece of evidence?

[Jeff Huber at Chroma (2025)][chroma] compared four embedding models on logged chatbot queries and checked whether synthetic queries preserved their ordering by recall@10. The target was finding the right document. [Yuval at AI21 (2026)][ai21] found that different queries favored different chunk sizes; ranking at several sizes, mapping hits to documents and then combining the rankings matched or beat the best fixed size in the reported tests. Extra index memory was roughly 2–5×. Neither result establishes that the retrieved **passage** justifies a claim. [Jacob Lauritzen at Legora (2026)][legora] explains why even a relevant legal authority may not suffice: jurisdiction, a later overruling decision or an exception can change the answer. Legora did not report testing AI21's fusion method.

A small follow-up would use this very inventory. Ask “Does loading a skill improve accuracy?” without naming either vendor. Score (1) whether retrieval finds both WorkOS and Supabase, (2) whether the cited passages preserve the comparison conditions, and (3) how long a reader takes to verify the resulting answer. If article recall rises but readers still mistake 97% for the rewritten skill's score, better retrieval at the article level has not solved the reader's problem. This is a proposed test, not a change to site search.

## Recheck the inventory

From the site repository root, this read-only cross-check lists the same paths as the parsed YAML selector **at this snapshot**. It works here because every matching field uses exactly this spelling on its own line. Use a front-matter parser, not this textual shorthand, for a new snapshot. In the CSV, `content_path` is relative to `src/content/`; `note_url` pins the article, and `source_url` is its original video.

```sh
rev=c42acd237f0a01a3f11c2b29ce52c1d76af4f651
git -C src/content grep -l '^speaker: AI Engineer$' "$rev" -- '*.md'
```

[snapshot]: https://github.com/austery/thought-foundry-content/tree/c42acd237f0a01a3f11c2b29ce52c1d76af4f651
[zapier]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/RmJ4rTLV_x4.md?plain=1#L205-L304
[shipping]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/dQ-_i1tZiws.md?plain=1#L44-L81
[pricing-rule]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/4VmugsE-iP0.md?plain=1#L104-L125
[pricing-handoff]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/4VmugsE-iP0.md?plain=1#L196-L212
[pricing-result]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/4VmugsE-iP0.md?plain=1#L56-L71
[skills]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/CEvIs9y1uog.md?plain=1#L72-L102
[github-tools]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/0n3MKk7r60w.md?plain=1#L50-L75
[workos]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/vy7o1g2iHY8.md?plain=1#L72-L89
[supabase]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/JT3OzDKrucU.md?plain=1#L47-L67
[arize-demo]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/2HNSG990Ew8.md?plain=1#L129-L145
[lyft]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/3z2uT5aDx_Y.md?plain=1#L164-L224
[email]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/DQwcuXgAIA0.md?plain=1#L29-L116
[video-judge]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/b_PmGocP4rc.md?plain=1#L70-L86
[pydantic]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/flf_IKnFYnE.md?plain=1#L565-L644
[trigger]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/svCnShDvgQg.md?plain=1#L55-L104
[undo]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/BT1Mo-fD-g0.md?plain=1#L57-L121
[flatfile]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/CiMVKnX-CNI.md?plain=1#L465-L535
[wise]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/V2UqEUA8NjM.md?plain=1#L154-L235
[robinhood]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/MQiojLnK-E0.md?plain=1#L301-L326
[blackrock]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/08mH36_NVos.md?plain=1#L875-L897
[metr]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/RhfqQKe22ZA.md?plain=1#L100-L143
[metr-repeat]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/k1t2xyWMUdY.md?plain=1#L94-L118
[enterprise-roi]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/JvosMkuNxF8.md?plain=1#L132-L155
[intercom]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/4_VQBbs2iQA.md?plain=1#L45-L89
[inference]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/Hvb2LfMH58c.md?plain=1#L48-L91
[chroma]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/jryZvCuA0Uc.md?plain=1#L111-L145
[ai21]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/r9OwPx_HoV0.md?plain=1#L71-L129
[legora]: https://github.com/austery/thought-foundry-content/blob/c42acd237f0a01a3f11c2b29ce52c1d76af4f651/notes/V-isu4eTHgw.md?plain=1#L250-L258
