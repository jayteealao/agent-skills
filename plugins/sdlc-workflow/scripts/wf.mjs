#!/usr/bin/env node
/**
 * scripts/wf.mjs — the deterministic parts of /wf, in code. skills/wf/scripts/wf.mjs runs it.
 *
 *   dispatch <root> [--host claude|codex|pi] [--json] [--] <token>...
 *             Step 0 of SKILL.md: the key, the reference and where the key's arguments start.
 *             Pass a token that does not match ^[A-Za-z0-9#._/-]+$ as @. A `contracts:` line names
 *             the contracts that the call reads before its reference; an intake gets a `branch:`
 *             line (and a `stop:` line when it stops). A `close-ask:` line names
 *             each open workflow whose branch is merged. A `first-run:` line says that the repo has
 *             no .ai/ folder, so the setup runs before the key. It commits and fetches nothing; a
 *             `records: ask` or `records: stop` line comes only when the records need the person.
 *             Example: wf.mjs dispatch . --host claude -- implement demo api
 *   help     [<command>]
 *             the commands, or the forms and the flags of one command (also <command> --help)
 *             Example: wf.mjs help record
 *   describe [--full] [--json]
 *             every command form in a line each (--full: every form with its about and one example)
 *             Example: wf.mjs describe
 *   skill-dir
 *             the absolute folder of the wf skill, the `<skill-dir>` of every reference. An agent
 *             that has no `skill-dir:` line runs it through the stable entry point, never a search
 *             Example: node "$HOME/.sdlc/bin/wf.mjs" skill-dir
 *   records  <link|status|sync|push|flush|close|retry|dismiss|migrate> [<root>] [<project>|<slug>] [--problems] [--dry-run] [--json]
 *             the records repo: link a project (its records move into the clone, and each
 *             workflow gets its issue), show the clone (--problems: only the failed pushes, the
 *             conflicts and the files in no commit, at most 40 lines), pull the work of other
 *             machines, push the clone, close a workflow (send it; it stays owned until the push lands), the
 *             two answers to a records question of the dispatch (retry: commit the workflow again
 *             and push and flush in the background; dismiss: ask again only about a newer
 *             failure), and move the live branches of an older version onto the main branch once.
 *             flush sends the records now and waits for the push: exit 1 when it did not land
 *             (with <slug>: when that workflow was not sent)
 *             Example: wf.mjs records status . --problems
 *             Example: wf.mjs records flush . demo
 *             Example: wf.mjs records migrate --dry-run
 *   records  claim <root> <slug> [--json]
 *             make this computer the owner of a workflow: fetch and apply, write the owner file,
 *             send it. The work starts when the push lands; exit 1 when another computer owns it
 *             Example: wf.mjs records claim . demo
 *   records  take <root> <slug> [--json]
 *             the claim of a workflow that another computer owns, after the person said yes: its
 *             later work there is parked, not lost
 *             Example: wf.mjs records take . demo
 *   records  release <root> <slug> [--to <machine>] [--json]
 *             send the workflow, then give it up (--to: hand it to that computer), then send
 *             that. When a push fails, this computer stays the owner
 *             Example: wf.mjs records release . demo --to laptop
 *   records  decline <root> <slug>
 *             the answer no to a claim or take-over question: the key does not run here (exit 1)
 *             Example: wf.mjs records decline . demo
 *   records  parked <root> [--json]
 *             the copies that a sync parked on conflict branches: another computer owned their
 *             workflow, or the remote changed a workflow with no owner after this computer's
 *             last sync (another computer, or a session on a wf older than the compose sync)
 *             Example: wf.mjs records parked .
 *   records  parked show <root> <branch> [--json]
 *             the files that a parked copy holds and the remote does not
 *             Example: wf.mjs records parked show . conflict/laptop-0123456789ab
 *   records  parked take <root> <branch> <path>
 *             copy one file of a parked copy into the live folder; only the owner of its workflow
 *             Example: wf.mjs records parked take . conflict/laptop-0123456789ab notes/demo/notes.md
 *   records  parked drop <root> <branch>
 *             delete a parked copy, after the person said yes
 *             Example: wf.mjs records parked drop . conflict/laptop-0123456789ab
 *   records  join <url> [--cloud --project <p>] [--json]
 *             clone the records repo for this computer, with the settings of every system (no
 *             line-end conversion, long paths), and check the image store. --cloud: a cloud
 *             session, with no blobs and a sparse checkout of one project, named cloud-<id>
 *             Example: wf.mjs records join ../records.git
 *   records  images <root> [--fetch] [--json]
 *             the images of the records outside git (records.images in the machine config): the
 *             references, the images that wait for the store, and the images that stay on
 *             another computer. --fetch brings the absent images of the project in
 *             Example: wf.mjs records images . --fetch
 *   records  rewrite <list|check|backup|export|mirror|verify> [<dir>] [--archive <path>]... [--json]
 *             the steps of the history rewrite, which change neither the clone nor the remote:
 *             list the images and archives of the history, check that no process writes, make a
 *             bundle and restore it, give the images of HEAD their references (export), write a
 *             rewritten mirror into <dir>, and verify it. The force push is the person's
 *             Example: wf.mjs records rewrite list
 *   msg      <post|list|read> <root> <slug> [<id>] [--kind k --text t] [--to <project>] [--unread]
 *             messages between machines and projects: one file each in the workflow's inbox/.
 *             --kind is handoff, review-request, question-for-project or note.
 *             --to reads a project that is not linked here from the records repo, and a post
 *             to it pushes only the message file
 *             Example: wf.mjs msg post . demo --kind note --text "the API is ready"
 *   design   init <root>
 *             make .ai/design/: the manifest, tokens.css, the git rule, the repo entry
 *             Example: wf.mjs design init .
 *   design   next <root> <slug>
 *             the one next action of the design stage of a workflow, from disk
 *             Example: wf.mjs design next . demo --json
 *   design   status <root> <slug> [--full]
 *             the open threads, the drift, the last check, the newest round and version, and the next action;
 *             the first 12 of each list and the count of the rest (--full: every one)
 *             Example: wf.mjs design status . demo
 *   design   doctor <root>
 *             which browser a check uses, whether the server runs, whether the records are linked, the viewports
 *             Example: wf.mjs design doctor .
 *   design   foundation <root>
 *             the tokens and the components; exit 1 until a new screen can be drawn, with the command for each missing part
 *             Example: wf.mjs design foundation .
 *   design   component add <root> <key> [--title t] [--code file --name n] [--workflow slug]
 *             add a component: --code names the code that has it; with no --code it is new
 *             Example: wf.mjs design component add . button --code src/components/ui/button.tsx --name Button
 *   design   component link <root> <key> --code file --name n
 *             record the code of a new component, after the build makes it
 *             Example: wf.mjs design component link . order-row --code src/components/OrderRow.tsx --name OrderRow
 *   design   component remove <root> <key> [--force]
 *             take a component out of the library; --force when a screen still uses it
 *             Example: wf.mjs design component remove . order-row
 *   design   component spec <root> <key> [--variants "dim=a|b; dim2=x|y"] [--states "default hover ..."] [--kind component|layout]
 *             declare the variants and states of a component and add an empty cell for each case it lacks; with no option, print its spec and problems
 *             Example: wf.mjs design component spec . button --variants "tone=solid|ghost" --states "default hover pressed focus disabled"
 *   design   components <root> [--workflow slug]
 *             the component library, each with its code and its screens
 *             Example: wf.mjs design components .
 *   design   components scan <root>
 *             the components of the product code, each with the command that adds it
 *             Example: wf.mjs design components scan .
 *   design   components none <root> --reason r
 *             record that the product has no reusable parts
 *             Example: wf.mjs design components none . --reason "A terminal surface"
 *   design   components verify <root> <slug> [--slice s]
 *             exit 1 when the code does not have or use a component of the screens
 *             Example: wf.mjs design components verify . demo
 *   design   screen add <root> <key> [--title t] [--area a] [--flow f] [--order n] [--workflow slug] [--slice s]
 *             add a screen, or change its fields
 *             Example: wf.mjs design screen add . basket --area checkout --workflow demo
 *   design   screen remove <root> <key> [--force]
 *             take a screen off the surface; --force when an approval or a contract names it
 *             Example: wf.mjs design screen remove . basket-old
 *   design   screen rename <root> <old> <new> [--force]
 *             give a screen a new key, in the manifest, its page, the links and the layout
 *             Example: wf.mjs design screen rename . basket cart
 *   design   list <root> [--workflow slug]
 *             the screens (one workflow with --workflow), their states and links
 *             Example: wf.mjs design list .
 *   design   explore add <root> <key> [--title t] [--link slug]
 *             record an explore sketch
 *             Example: wf.mjs design explore add . nav-ideas --link demo
 *   design   tokens <root>
 *             write tokens.css from DESIGN.md (the root, .agents/context/ or docs/)
 *             Example: wf.mjs design tokens .
 *   design   tokens import <root> <file.tokens.json...>
 *             read W3C design token files (from Figma, Penpot or Tokens Studio; one file per theme, the default first) and print them as the token tables of DESIGN.md
 *             Example: wf.mjs design tokens import . light.tokens.json dark.tokens.json
 *   design   track <root> [--check]
 *             keep .ai/design/ tracked in git
 *             Example: wf.mjs design track . --check
 *   design   check <root> [key...] [--workflow slug]
 *             the screen checks, in each viewport and state; the last line is the one next action
 *             Example: wf.mjs design check . --workflow demo
 *   design   review-pack <root> <slug> [--size n]
 *             one packet for each batch of screens changed since the last review, for a team of reviewer agents; prints each packet file
 *             Example: wf.mjs design review-pack . demo
 *   design   review-done <root> <slug> [--packet file...]
 *             record the review: the fingerprints of the screens it read and the threads that the reviewers added
 *             Example: wf.mjs design review-done . demo
 *   design   round <root> <slug> [--reason r]
 *             save the pages as a draft, with the decisions since the last draft
 *             Example: wf.mjs design round . demo
 *   design   approve <root> <slug> [key...] [--slice s] [--reason r] [--witness A-<n>]
 *             record the approval from the answer event: commit, version, pictures, 02c-craft.md
 *             Example: wf.mjs design approve . demo
 *   design   waive <root> <slug> [--cause c --reason r] [--review --reason r]
 *             accept one cause of a token, component, layout or library failure for a workflow, so the approval goes on over it; with no --cause, list the waivers. With --review, the person waives the review of the screens changed since the last review, and the approval question comes next
 *             Example: wf.mjs design waive . demo --cause "#aa0000" --reason "The brand red of the partner logo"
 *   design   versions <root> <slug>
 *             the approved versions and the rounds of a workflow
 *             Example: wf.mjs design versions . demo
 *   design   approved <root> <slug>
 *             the pages of the newest approved version, each with its approval picture, for the build
 *             Example: wf.mjs design approved . demo
 *   design   restore <root> <slug> <version>
 *             put the pages of a version back, as a new round that needs a new approval
 *             Example: wf.mjs design restore . demo v1
 *   design   rounds drop <root> <slug>
 *             delete the rounds of a closed workflow (close moves them to its history)
 *             Example: wf.mjs design rounds drop . demo
 *   design   viewports <root> [name=WxH...]
 *             the viewports of the surface; with pairs, set them
 *             Example: wf.mjs design viewports . phone=375x812 desktop=1280x800
 *   design   areas <root> [area...]
 *             the areas in the order of the navigation; with names, set the order
 *             Example: wf.mjs design areas . home checkout account
 *   design   refs check <root>
 *             exit 1 when a reference is not a readable file in the repo
 *             Example: wf.mjs design refs check .
 *   design   refs add <root> <key> --file f [--kind k] [--link l] [--note n]
 *             record a reference file
 *             Example: wf.mjs design refs add . mood --file docs/mood.png --kind image
 *   design   comments <root> [key...] [--workflow slug]
 *             the open comment threads, as untrusted data for a round
 *             Example: wf.mjs design comments . --workflow demo
 *   design   comments reply <root> <key> <thread> --text t [--resolve]
 *             answer a thread, and close it with --resolve
 *             Example: wf.mjs design comments reply . basket 1a2b3c4d --text "Moved the total up" --resolve
 *   design   comments add <root> <key> --text t --author a [--selector s] [--state st] [--viewport v] [--label l]
 *             open a thread as an agent (author agent or review:<model>); the same open finding is not added twice
 *             Example: wf.mjs design comments add . basket --author review:sonnet --selector ".total" --state default --viewport phone --text "Token role: the total uses --text as its background; use --surface"
 *   design   capture-path <root> <slug> <slice> <key>
 *             where verify writes the capture of a built screen
 *             Example: wf.mjs design capture-path . demo api basket
 *   design   captures <root> <slug> <slice>
 *             the captures of a slice; a linked project commits them to the records
 *             Example: wf.mjs design captures . demo api
 *   design   state <root>
 *             the canvas data, as JSON
 *             Example: wf.mjs design state .
 *   design   publish <root> [--out file]
 *             one self-contained canvas page (no comments, no layout saves)
 *             Example: wf.mjs design publish .
 *   design   migrate <root> [slug...] [--check]
 *             move the boards of each workflow onto the surface, once; --check only plans
 *             Example: wf.mjs design migrate . --check
 *   design   server start [--port n]|stop|status
 *             the one design server of this computer
 *             Example: wf.mjs design server status
 *   design   server url [<root>] [--workflow slug] [--no-start]
 *             start the server when it is stopped, and print the address for this computer and for the phone
 *             Example: wf.mjs design server url . --workflow demo
 *   design   server install|uninstall
 *             the Windows scheduled task that starts the server at logon
 *             Example: wf.mjs design server install
 *   modernize <root> <slug> [--check] [--json]
 *             convert an old workflow: the record files into the YAML layout, and the stages
 *             shape and handoff into intake and ship in the index (--check: only report)
 *             Example: wf.mjs modernize . demo --check
 *   page     <brief|put|check> <root> <slug> [--json]
 *             the page of a brainstorm: the brief of the page agent, the check and move of its
 *             draft (.draft/page.html → page/index.html), or the check of the page in place
 *             Example: wf.mjs page check . demo
 *   gh       <flush|status> [<root>] [<slug>] [--json]
 *             the GitHub layer: send the queued issue edits and comments in order until the
 *             queue is empty, or show what is queued and parked. Each state change of a workflow
 *             queues one progress edit by itself. A network error gets one more try after 5 s; an
 *             entry that fails three flushes is parked, so the rest go on. Each flush writes its
 *             result to the records log. With <root> <slug>, flush also imports the comments of
 *             that workflow's issue into its inbox
 *             Example: wf.mjs gh status .
 *   gh       backfill <root> [--json]
 *             queue one progress edit for each workflow of the project, so a workflow from
 *             before the layer gets its issue; an issue that another machine made is reused
 *             Example: wf.mjs gh backfill .
 *   doctor   <root> [--json]
 *             the checks of a project: a warn: line for each pre-push command that is in no suite
 *             of the test profile; exit 0
 *             Example: wf.mjs doctor .
 *   setup    <root> [--about "<one line>"] [--ignore] [--full] [--json]
 *             the first-run setup: the .ai/ tree, the project line, the merge method and the gaps
 *             of ship (--ignore: add .ai/ to .gitignore, after the person said yes); one line and
 *             the gaps to close next (--full: every fact)
 *             Example: wf.mjs setup . --about "a CLI for photo backups"
 *   close    <root> <slug> [--reason r] [--note n] [--decline]
 *             close a workflow: the close record and the index fields (--decline: record the
 *             person's no to the close question, so it is not asked again)
 *             Example: wf.mjs close . demo --reason merged
 *   status   <root> [<slug>] [--full] [--json]
 *             every workflow with its group and next command; with a slug, its stage files,
 *             slices (with the verify result and the convergence), cost and next routes; --json
 *             lists the open slices and counts the closed ones (--full: every slice)
 *             Example: wf.mjs status . demo
 *   status   <root> <slug> --brief [--json]
 *             where the workflow stands, in one block under 2 KB: the stage and the slice, step
 *             n of N, the open questions and deferrals, the last driver run, the next command
 *             Example: wf.mjs status . demo --brief
 *   status   <root> --away now|<time>|off [--json]
 *             the away window of the project on this computer: now starts it when the person
 *             says they are going away ("going to bed", "away mode"); a time (7:30, 7am, ISO)
 *             starts it with that end; off ends it. Any interaction of the person ends it too.
 *             While it is on, only a question that needs the person is pushed
 *             Example: wf.mjs status . --away 7am
 *   status   <root> [<slug>] --view <metrics|trace> [--period <words>] [--json]
 *             read-only views. metrics: the delivery metrics of the project over a period in words
 *             (the last 30 days by default), each with its source or why it is not available.
 *             trace (with a slug): each acceptance criterion by slice, test, evidence rung and
 *             commit, the state of its evidence (current, stale, failed, missing), and the orphans
 *             Example: wf.mjs status . --view metrics --period "since November"
 *   target   <root> [<slug>|pr#N|#N|<N>|<branch>] [--json]
 *             the first argument of handoff, ship, retro, recap and status: {scope, slugs, branch}.
 *             A slug wins, then a PR (its head branch by gh pr view), then a branch: its roster
 *             is every workflow whose index names that branch. No argument: the one open
 *             workflow (ambiguous: true lists several). Exit 1 when nothing resolves
 *             Example: wf.mjs target . pr#12 --json
 *   index    <root> [--check]
 *             rebuild .ai/workflows/INDEX.md from the 00-index.md files
 *             Example: wf.mjs index . --check
 *   cost     <root> <slug> [--json]
 *             the sums of the slug's cost ledger (cost-<yyyy-mm>.jsonl) per key
 *             Example: wf.mjs cost . demo
 *   stamp    <type> [--slug s] [--slice x]
 *             the frontmatter template of an artifact type, with every required field
 *             Example: wf.mjs stamp plan --slug demo --slice api
 *   board    add <root> <slug> <item|thread|area|work|log|sketch|budget|brief> (--file <entries.json> | --key k [--kind k]
 *                [--thread t] [--text x] [--why w] [--source s] [--name n] [--area a] [--side s]
 *                [--state s]) [--board <file>]
 *             add entries of one kind to the brainstorm board; the file holds one entry or a
 *             list. The whole board is checked against the schema before the write, and every
 *             board form that writes renders the person's document from the board in the same
 *             call (01-brainstorm.md, design-notes/brainstorm-design.md, or the slug-mode slice).
 *             --board names the board file when it is not brainstorm-board.json (a slug-mode
 *             board, or brainstorm-board-design.json of a feature); every board form takes it
 *             Example: wf.mjs board add . ideas item --key cap-warns --kind decision --thread limits --text "A cap warns." --source person
 *   board    apply <root> <slug> --file <change.json> [--board <file>]
 *             one batch in one write: {"add": {"<kind>": [...]}, "set": {"<key>": {...}}, "board": {...},
 *             "close": {"areas": [...] | "open", "marks": {"<key>": "<mark>"}},
 *             "summary": "...", "story": {"session": n, "text": "..."}, "briefs": {"<area>": "..."}, "remove": [...]}
 *             Example: wf.mjs board apply . ideas --file .draft/batch.json
 *   board    digest <root> <slug> [--area a[,b...]] [--full] [--file <close.json>] [--board <file>]
 *             read the scope, writing nothing. Compact by default: per area the counts, and the text
 *             only of what the person must look at (the items not settled, with the proposed mark,
 *             and the cuts that wait), and the planned questions of done; --area gives the item
 *             texts of those areas, --full of every area; --file shows the board as that close
 *             would leave it
 *             Example: wf.mjs board digest . ideas --area seeing-the-cost --json
 *   board    set <root> <slug> [<key>] <field=value>... [--board <file>]
 *             set fields of one entry by its key, or of the board itself with no key; a value is
 *             read as JSON when it parses, else as text; field=null removes the field
 *             Example: wf.mjs board set . ideas cap-warns scope=keep core=true
 *   board    prose <root> <slug> <summary|story|brief|carried> (--file <text file> | --text x)
 *                [--session n] [--date YYYY-MM-DD] [--area a] [--heading h] [--board <file>]
 *             set the summary, the story of a session (the current one by default), the brief of
 *             an area, or a carried section (an empty text removes it)
 *             Example: wf.mjs board prose . ideas summary --file .draft/summary.md
 *   board    render <root> <slug> [--check] [--board <file>]
 *             render the person's document from the board now; --check writes nothing and exits 1
 *             when the document does not show the board
 *             Example: wf.mjs board render . ideas
 *   board    adopt <root> <slug> [--board <file>]
 *             read the prose of a hand-written document (the summary, the area briefs, the
 *             session stories, and any other section) into the board, after a snapshot of both
 *             files to history/, then render; text that maps to no field is kept word for word
 *             Example: wf.mjs board adopt . ideas
 *   board    move <root> <slug> <item>... (--to <thread> | --new <thread> --name n [--area a]) [--board <file>]
 *             move items into a thread; --new makes the thread first
 *             Example: wf.mjs board move . ideas cap-warns cap-per-run --new caps --name "Spending caps" --area cost
 *   board    regroup <root> <slug> <thread>... --to <area> [--board <file>]
 *             move threads into another area
 *             Example: wf.mjs board regroup . ideas caps alerts --to cost
 *   board    remove <root> <slug> <item>... [--board <file>]
 *             remove items that nothing else on the board names (a work packet, a brief, a
 *             budget, a sketch, a tension, a replaced-by)
 *             Example: wf.mjs board remove . ideas old-idea
 *   receipt  <root> <slug> <slice> [--suites a,b] [--json]
 *             run the suites of the test profile (the implement suites, or --suites) at HEAD,
 *             and write .test-receipt-<slice>.json only when every suite passed; exit 1 else.
 *             A tracked change outside .ai that HEAD lacks goes into its dirty list, with its hash.
 *             With no implement suite in the profile: a receipt of none, exit 0 (record
 *             stage-done implement writes it too)
 *             Example: wf.mjs receipt . demo api
 *   receipt  <root> <slug> <slice> --check [--json]
 *             exit 0 when the receipt still names the tree: no code commit after its sha, and the
 *             changes of its dirty list with the same hashes; exit 1 and the reason else
 *             Example: wf.mjs receipt . demo api --check
 *   slice    drop <root> <slug> <slice> --reason r [--decision <id>] [--json]
 *             drop a slice from the roster: the roster, the slice record and the index say
 *             dropped, with the reason; its stage records stay. A slice with commits (its code
 *             stays in the branch) needs --decision, a live decision of the person
 *             Example: wf.mjs slice drop . demo docs --reason "the API docs cover it"
 *   slice    move <root> <slug> <slice> --to <slug> --reason r [--after s | --before s] [--json]
 *             move a slice to the roster of another workflow, with its stage records, steps,
 *             checks, scoped decisions (and, between packets, the packet-wide ones as copies),
 *             the reds owed to it, its open findings and talk; the source says dropped, with
 *             moved-to. --after s waits for s, --before s makes s wait (s has not started); the
 *             default is the end. Refused while the driver of the source holds the slice; a started
 *             slice moves only after its run ended, and keeps its commits in moved-commits
 *             Example: wf.mjs slice move . demo ui --to demo-ui --reason "its own PR"
 *   slice    add <root> <slug> <slice> --scope s (--ac a | --ac-file f) [--title t] [--after x,y] [--before x,y]
 *                [--files f,g] [--complexity c] [--ux-impact u] [--made-for k] [--affects m:role,m]
 *                (--placement <05i-issue-k.md> | --by person --decision <id>) [--json]
 *             add a slice to the roster during a run: its slice record and its roster row. Only a
 *             rung-5 placement of issue place, or a decision of the person, adds one; the same
 *             placement a second time changes nothing. --ac is one criterion a line; --ac-file is a
 *             JSON list of criteria (a wf tool call gives ac as a list). --before
 *             names slices that now wait for it, and none of them may have started. <slice> is
 *             lower-case words joined by -, and the roster stays within the slice and step
 *             limits of the project. --affects (only with --by person) names the shared measures
 *             that the slice moves, each with its role when the measure declares roles; a split pair warns
 *             Example: wf.mjs slice add . demo cache-key --scope "the cache key includes the user" --ac "Given logout When login Then no stale page" --after auth --placement 05i-issue-t12.md
 *   slice    carry <root> <slug> <slice> --issue <id> --text t
 *                (--placement <05i-issue-k.md> | --by person --decision <id>) [--json]
 *             carry an issue into the scope of a slice whose implement has not started: the slice
 *             record lists it under Carried Issues and sets carried-at, so a plan written
 *             before it is refreshed before the implement. Only a rung-3 or rung-4 placement does it
 *             Example: wf.mjs slice carry . demo web --issue T-12 --text "stale cache key" --placement 05i-issue-t12.md
 *   slice    split <root> <slug> <slice> --part "<slice>:<ac>,<ac>;<new>:<ac>" --decision <id> [--keep built] [--reason r] [--json]
 *             cut a slice that has not started into parts: each acceptance criterion (a 1-based
 *             position, or an AC-<n> label) goes to one part, and the part named after the slice
 *             keeps its slug and its records. The parts run in the order given, the slices that
 *             waited for it wait for the last part, the estimate is divided by the share of
 *             criteria, and its decisions follow the criteria they name (else every part). The
 *             parts are joined by ; (a repeated --part joins the same way). --keep built cuts a
 *             started or verifying slice: the part named after it keeps the criteria that verify
 *             passed, its plan, implement record, commits and status; the other parts are defined
 *             Example: wf.mjs slice split . demo engine --part "engine:1,2;engine-rules:3,4" --decision D-12
 *   slice    merge <root> <slug> <slice> --from <slice>,<slice> --decision <id> [--reason r] [--json]
 *             join slices that have not started into <slice>: their criteria, carried issues,
 *             estimates and decisions; each slice of --from is dropped, "merged into <slice>".
 *             Refused when the joined estimate passes the step limit (slices.maxSteps)
 *             Example: wf.mjs slice merge . demo api --from api-docs --decision D-13
 *   change   propose <root> <slug> <file> --why <w> [--json]
 *             propose a change set of the slices of a workflow (slice-move, slice-order,
 *             slice-split, slice-merge, slice-affects) and of its shared measures (measure-add, measure-edit,
 *             measure-end; measures.json) from a JSON file: it runs on a temporary copy of the folders
 *             it touches, every check runs, and the diff is kept in changes.json as the one question
 *             for the person; the live folders do not change
 *             Example: wf.mjs change propose . demo changes.json --why "the docs belong to the screen"
 *   change   approve|refuse <root> <slug> [--leave c2,c3] --words <w> [--json]
 *             the person applies the waiting set, without the changes that --leave names (one
 *             commit, the files before kept in history/change-<n>/), or refuses it
 *             Example: wf.mjs change approve . demo --leave c2 --words "yes, without the merge"
 *   change   undo <root> <slug> <n> [--words <w>] [--json]
 *             the person puts an applied set back, when no file that it wrote changed since
 *             Example: wf.mjs change undo . demo 1 --words "it was wrong"
 *   change   show <root> <slug> [<n>] [--json]
 *             a change set, or every set of the workflow, the one that waits and the measures it sees
 *             Example: wf.mjs change show . demo 1
 *   issue    place <root> <slug> <id> [--apply] [--running a,b] [--review-open] [--final] [--as a] [--json]
 *             place the issue <id> of the talk from its investigation 05i-issue-<key>.md: the
 *             lowest rung of the ladder that holds, written into the record. --apply does it: a
 *             talk request to the stage that takes it, slice carry, slice add, the next packet of
 *             a campaign list, or a held question to the person (outside the confirmed scope,
 *             rung 7). An applied placement is not applied again; a refusal of its target ("cannot:"),
 *             or a target that ended without it, places it one rung higher; an answer of the person
 *             to the held question is applied. --running names the stages that run now
 *             Example: wf.mjs issue place . demo T-12 --apply --running implement:web
 *   report   add <root> [<slug>] --kind bug|feature|docs|friction --title t --body b [--severity high|medium|low]
 *                [--area a] [--stage s] [--command c] [--error e] [--json]
 *             file a report about wf itself, not about the product: a command that fails or
 *             does what its docs do not say, a feature it lacks, a doc that the code contradicts,
 *             a step that cost time for no gain. Triaged when it is filed: its area (the op or
 *             stage it names), its severity, and the earlier report it repeats. Kept on this
 *             computer in <sdlc home>/reports/; the person decides in the Reports app. --title
 *             is at least 8 characters
 *             Example: wf.mjs report add . demo --kind bug --title "campaign split refuses after a stop" --body "..."
 *   report   list [--state new|build|later|reject|built|all] [--json]
 *             the groups of reports, the highest priority first (new ones when no --state)
 *             Example: wf.mjs report list --state build
 *   report   show <id> [--json]
 *             one group: the report, each sighting of it, the choice of the person
 *             Example: wf.mjs report show R-20261127-a1b2c3
 *   report   decide <id> <decision> [--note n] [--json]
 *             the choice of the person on a group, build, later or reject (the Reports app
 *             writes the same file);
 *             an agent of a run is refused
 *             Example: wf.mjs report decide R-20261127-a1b2c3 build --note "next release"
 *   report   built <id> --commit <sha> [--release v] [--note n] [--json]
 *             the commit that built a group the person chose to build
 *             Example: wf.mjs report built R-20261127-a1b2c3 --commit HEAD
 *   decide   add <root> <slug> --answer a [--key k] [--question q] [--kind k] [--by b] [--class c] [--replaces D-1,D-2]
 *                [--packet p] [--slice s] [--files f,g] [--stage s] [--rewrote f,g] [--source s] [--list <brainstorm>] [--not-similar] [--witness w] [--full] [--json]
 *             Example: wf.mjs decide add . demo --key db --question "Which database?" --answer postgres
 *   decide   add <root> <slug> --file <answers.json> [--by b] [--stage s] [--full] [--json]
 *             record a decision; a live entry with the same key and scope is superseded, and
 *             each record that names it gets superseded-decisions.<old id>: <new id>. A file
 *             prints the ids it added, superseded and settled (--full: each entry).
 *             --kind: answer (default), steer, approval, try-out, delegate, note, settled.
 *             --by: person, policy, delegate, stage (or standing:<id>). --class:
 *             implementation-detail or intent-bearing. answer, approval, try-out and delegate
 *             need --key; settled needs --class. A build stage (plan, implement, verify, review)
 *             writes no steer: a hand-off is a note, its own choice a settled entry. A note
 *             names --slice (an open slice: not complete or dropped) or --files; before the
 *             workflow has slices it may name neither, and is then for the whole workflow until
 *             the slice stage narrows it. --file is a non-empty JSON list of entries, or
 *             { answers } / { decisions }, each with the fields of the flags (key, question,
 *             answer, kind, by, class, stage, slice, files); --by is the default of the entries with no
 *             by, never person: an entry by the person says so. --list <brainstorm>:
 *             a steer for every packet of that list that is not done. A steer that repeats a live
 *             one is refused: --replaces <id> or --not-similar
 *             Example: wf.mjs decide add . demo --file .ai/workflows/demo/.draft/answers.json
 *   decide   list <root> <slug> [--packet p] [--slice s] [--files f,g] [--by b] [--kind k[,k2]] [--rules] [--since D-012] [--id D-1,D-2] [--grep text] [--limit n] [--all] [--full] [--json]
 *             the live entries in a scope (--id: those entries by id or key, live or not; --grep: the
 *             entries and rules whose key, question or answer match the text, any case) (--all: every entry, the history too; --by standing: the
 *             cases that a standing answer settled), one short line each, the newest that fit
 *             12,000 characters (--limit n: the newest n; --full: every field), then the held
 *             questions (state held). Use it to read what is decided;
 *             use decide answered to test one key before a question is asked
 *             Example: wf.mjs decide list . demo --slice api
 *   decide   end <root> <slug> <id>[,<id>...] --reason r [--json]
 *             end a live entry that has no successor: a steer that no longer holds, or a note
 *             that was handled; the entry leaves every list and every brief. Several ids end in
 *             one call with one reason and one confirmation (<slug>:D-n names an entry of
 *             another workflow); each is checked to be live before any is ended
 *             Example: wf.mjs decide end . demo D-050 --reason "the tests run once for the slice now"
 *   decide   tidy <root> <slug> [--apply] [--full] [--json]
 *             the steers and notes against the roster: those of a slice that is done (ended),
 *             steers that a build stage wrote for one open slice (made notes), and the live
 *             steers left for the person; --apply makes the first two changes, --full lists
 *             the third
 *             Example: wf.mjs decide tidy . demo
 *   rule     add <root> --text t [--key k] [--check-text c] [--list <brainstorm>] [--json]
 *            add a standing rule of the project (.ai/sdlc-config.json `rules`): each brief of each
 *            workflow prints the rules, so a rule of the whole project is written once, not as a
 *            steer of every workflow; a rule with the same key is replaced. --check-text is the
 *            check of the rule, one sentence that the review applies to each diff; --key of a live
 *            rule with --check-text and no --text sets the check of that rule. --list <brainstorm>: a rule
 *            of that list only, read by its packets that are not done from their next stage (a running
 *            build is told)
 *            Example: wf.mjs rule add . --key one-shared-body --text "One body model for every player." --check-text "a player is drawn from the one shared body model"
 *   rule     list <root> [--list <brainstorm>] [--json]
 *            the standing rules of the project
 *            Example: wf.mjs rule list .
 *   rule     audit <root> [--all] [--workflow <slug>] [--json]
 *            the issues that code finds in the rules of the project and the live steers of its
 *            open workflows (--all: closed ones too), grouped, each with its entries, a quote
 *            and the ids to end: a steer that asks for what the plugin now does another way, a
 *            copy of a rule, one key with other words in several workflows, a live entry that a
 *            later one replaces, a steer that leans on an ended entry or names a file or a
 *            dropped slice that is gone, steers of closed slices. --workflow: the issues of one
 *            workflow and its every steer, for the reading pass (reference/rules-audit.md)
 *            Example: wf.mjs rule audit .
 *   carried  import <root> [--file f] [--from <slug>] [--check] [--json]
 *            move the old carried list of the project (.scratch/carried-reds.txt, one red a
 *            line: <test>  # <why>) into wf: a line that names one open slice is carried to it,
 *            with a note; every other line waits in the unplaced list for the person; a line
 *            already in wf is skipped. --from names the workflow whose decision ids the lines
 *            name. A drive runs it at its start when the file is there. Each red gets the
 *            command that runs it: carried-run of .ai/sdlc-config.json ({binary}, {test},
 *            {filter}, {name}), else cargo nextest run -E '<filter>' in a cargo project
 *            Example: wf.mjs carried import . --from decision-gap-repairs --check
 *   carried  list <root> [--names] [--json]
 *            the carried reds of the project: owed by a slice, or waiting for the person.
 *            --names: one name a line, for a launcher that leaves them out of full runs
 *            Example: wf.mjs carried list . --names
 *   carried  place <root> <name> --to <slug>:<slice> --reason r
 *            the person places a red on an open slice, which then owes it
 *            Example: wf.mjs carried place . "engine::it gate::golden" --to defence:keeper-depth --reason "it rewrites the depth read"
 *   carried  drop <root> <name> --reason r [--to <slug>:<slice>]
 *            the person takes a red out of wf: from the unplaced list and every slice that
 *            owes it, or from the one slice of --to
 *            Example: wf.mjs carried drop . "engine::it gate::golden" --reason "the test was deleted"
 *   rule     end <root> <key> --reason r [--json]
 *            take a rule out of the project
 *            Example: wf.mjs rule end . one-shared-body --reason "the keeper has its own body now"
 *   rule     candidates <root> [--json]
 *            the steers that say the same in 3 or more workflows of the project
 *            Example: wf.mjs rule candidates .
 *   rule     adopt <root> --from <slug>:<id> [--key k] [--check-text c] [--json]
 *            make one steer a rule of the project, and end each steer of any workflow that says the same
 *            Example: wf.mjs rule adopt . --from demo:D-012
 *   decide   answered <root> <slug> --key k[,k2] [--packet p] [--slice s] [--files f,g] [--json]
 *             exit 0 and the entry when a live entry answers the key, exit 1 when none does
 *             (several keys: one line each, exit 0 when every one is answered). A
 *             standing answer (key standing:<kind>) answers each key <kind>:<case>.
 *             Use it before a question is asked; use decide list to read every decision
 *             Example: wf.mjs decide answered . demo --key db
 *   decide   hold <root> <slug> --key k --question q --stage s [--slice s]
 *                [--options "a|b"] [--recommended a] [--class intent|default:<key>] [--blocks id,id] [--json]
 *             publish a question that a running stage holds while it continues: the entry goes
 *             into open-questions of the index, sent at once (--blocks: the causes it blocks); a
 *             second hold of the key replaces it; an answer of the person, a delegate or a
 *             standing rule settles it, and decide add refuses a stage answer under the key.
 *             --class default:<key> (or a key of the standing keys): when a standing answer of
 *             the key is the recommended option, or the person chose it the last three times,
 *             the question is recorded by standing rule and not held; --class intent is always held
 *             Example: wf.mjs decide hold . demo --key db --question "Which database?" --stage implement
 *   decide   wait <root> <slug> --key k[,k2] [--stage s] [--slice s] [--packet p] [--files f,g]
 *                [--seconds n] [--json]
 *             block until each held question of the keys has an answer. One call blocks for
 *             4 minutes at most (--seconds sets that time): give the shell call a timeout of
 *             5 minutes. It prints each answer, or "still waiting" (run the command again at
 *             once; the wait has no limit). It writes a waiting line to the driver journal
 *             Example: wf.mjs decide wait . demo --key db --stage implement
 *   decide   drop <root> <slug> <questions.json> [--packet p] [--slice s] [--json]
 *             split a list of questions ({key, ...}) into the ones to ask and the answered ones
 *             Example: wf.mjs decide drop . demo .ai/workflows/demo/.draft/questions.json
 *   decide   import <root> <slug>
 *             copy po-answers.md and steer.md into the store; a second run adds nothing
 *             Example: wf.mjs decide import . demo
 *   talk     post <root> <slug> --as a --to x[,y] --text t [--kind info|request|handover|done]
 *                [--refs a,b] [--wants-reply --fallback f] [--key k] [--issue [--issue-kind k] [--blocking-stage s]] [--json]
 *             post a message to the agents of the run. --as is your name: <stage>:<slice>,
 *             driver or session. --to is a slice, <stage>:<slice>, driver, session or all, never
 *             person and never a slice that is complete or dropped; a slice that has not
 *             started reads it when it starts. --wants-reply needs
 *             --fallback, what you do when no reply comes. A message informs or requests; it
 *             never binds, and a decision of the person is never asked here. --issue: an issue
 *             outside your own acceptance criteria, for the placer of the run (--to defaults to
 *             driver; the lead of an orchestrate run is session). Give the reproduction in the
 *             text and the files in --refs: a second report with the same refs joins the open thread.
 *             --issue-kind: regression, bug, flaky or docs (the driver takes them in that order);
 *             --blocking-stage: the stage (<stage> or <stage>:<slice>) that cannot go on without it.
 *             A post as session with no --to goes to session: the session that watches the run
 *             Example: wf.mjs talk post . demo --as verify:api --to web --kind handover --text "fix in abc123: the cache key" --refs abc123
 *             Example: wf.mjs talk post . demo --as implement:api --issue --text "npm test -- cache: stale key after logout" --refs src/cache.ts
 *   talk     reply <root> <slug> <id> --as a --text t [--refs a,b] [--wants-reply --fallback f] [--json]
 *             answer a message in its thread; the reply goes to its sender
 *             Example: wf.mjs talk reply . demo T-4 --as implement:web --text "merged at step 5"
 *   talk     read <root> <slug> --as a [--open] [--all] [--thread id] [--after id] [--peek] [--issues] [--json]
 *             the messages for you that you have not seen, with their receipts written
 *             (--open: every open message for you, for the start of a stage; --all: closed
 *             ones too; --peek: no receipt). Read at each reading point that your prompt names.
 *             --issues: the open issues of the run with their placement and refusals (--all
 *             adds the closed ones); it writes no receipt
 *             Example: wf.mjs talk read . demo --as implement:web
 *   talk     close <root> <slug> <id> --as a [--reason r] [--json]
 *             the matter of a message is handled: its thread leaves every inbox
 *             Example: wf.mjs talk close . demo T-4 --as implement:web --reason "merged"
 *   talk     ping <root> <slug> <id> --as a [--json]
 *             a message is urgent now: an agent that waits sees it at once
 *             Example: wf.mjs talk ping . demo T-4 --as session
 *   talk     wait <root> <slug> --as a [--after id] [--job id] [--key k[,k2]] [--claim r]
 *                [--lease-min n] [--why w] [--seconds n] [--json]
 *             block until a message arrives for you, or what you wait for is there: the end
 *             of a job (--job), the answer of the person to a held question (--key), or a
 *             shared resource (--claim). One call blocks for 4 minutes at most: give the
 *             shell call a timeout of 5 minutes, and run it again at "still waiting"
 *             Example: wf.mjs talk wait . demo --as verify:api --job J-20261125T140001Z-ab12
 *   talk     claim <root> <slug> <resource> --as a [--lease-min n] [--why w] [--json]
 *             ask once for a shared resource of the project; exit 1 when another holds it
 *             Example: wf.mjs talk claim . demo test-machine --as verify:api
 *   talk     release <root> <slug> <resource> --as a [--json]
 *             Example: wf.mjs talk release . demo test-machine --as verify:api
 *   talk     resources <root> <slug> [--json]
 *             the shared resources that the config of the project names (`resources`), and
 *             who holds each one now
 *             Example: wf.mjs talk resources . demo
 *   talk     job <root> <slug> --as a [--name n] [--claim r] [--cwd d] [--max-min m] [--reason r] [--json] -- <command>
 *             start a long command as its own process, with its output in a log file, and
 *             return at once. --max-min ends it after m minutes (2 hours by default). A command
 *             line runs in a POSIX shell: Git Bash on Windows. It runs in the folder of the call
 *             (the checkout of a tool call); --cwd names another. With --claim the job keeps the resource that you hold and gives
 *             it back at its end. Wait for the end with talk wait --job. A job that proves (the
 *             whole command of the full, heavy or golden suite, the command of a measure) while
 *             a held question of the slice waits or a fix branch of it is not merged is refused
 *             unless --reason says why it runs now; the reason is recorded
 *             Example: wf.mjs talk job . demo --as verify:api --name end-run --claim test-machine -- npm test
 *   talk     jobs <root> <slug> [--stop [--as a]] [--json]
 *             the jobs of the workflow; --stop ends the ones that still run (with --as, only
 *             the jobs that this actor started)
 *             Example: wf.mjs talk jobs . demo
 *   talk     list <root> <slug> [--thread id] [--after id] [--open] [--full] [--json]
 *             every thread of the run and who holds each resource: the audit of the talk, one
 *             row per thread (--thread id: the messages of that thread; --full: of every thread)
 *             Example: wf.mjs talk list . demo --open
 *   control  stop <root> <slug> [--after current|step|plan|implement|verify|review] [--json]
 *             ask the run of <slug> to stop: after the agent that runs now (current, the
 *             default), after the next step that ends (step: step done tells the implement
 *             agent to end), or after the next stage of that name that ends
 *             Example: wf.mjs control stop . demo --after step
 *   control  clear <root> <slug> [--force] [--json]
 *             take the stop request back; one made after the last run ended stays unless --force
 *             Example: wf.mjs control clear . demo
 *   control  show <root> <slug> [--json]
 *             the stop request of <slug>, and where it lands
 *             Example: wf.mjs control show . demo
 *   control  redirect <root> <slug> --to <actor> --text t [--json]
 *             change the course of an agent of the run: a post of the session of kind redirect.
 *             The agent's next step start is refused until it replies "done: ..." or "cannot: ..."
 *             in the thread. It does not bind: a rule of the person is a steer
 *             Example: wf.mjs control redirect . demo --to verify:api --text "check the v2 endpoint"
 *   step     start <root> <slug> <slice> <n> [--title t]
 *             Example: wf.mjs step start . demo api 3 --title "add the route"
 *   step     done <root> <slug> <slice> <n> (--sha s|HEAD | --no-change) [--no-start]
 *             end step n: it needs its start (step start; --no-start when the step was done
 *             before its start was recorded), and --sha a commit made since that start, or
 *             --no-change when the step changed no file
 *             Example: wf.mjs step done . demo api 3 --sha HEAD
 *   step     check <root> <slug> <slice> [--name n [--name n2 ...] (--run "<command>" | --job <id> |
 *                --result not-met|not-run [--sha s|HEAD] | --env-fault "<reason>" | --unchanged)
 *                [--optional] [--note t] [--known "<red test>" --reason r] [--carried-from <base commit> --base-job <id> |
 *                --carry-to <slice>|<slug>:<slice> --reason r [--red "<binary_id> <test>"]] |
 *                --owe <slice>|@review [--sha <verified head>] [--reason r]] [--json]
 *             record the result of one slice check of the plan, with the commit that it ran
 *             on. A check is met only by an exit code that wf saw: --run runs the command
 *             here (8 minutes at most), --job takes the exit code and the commit of a job
 *             that ended (talk job), and refuses a job that ran in another checkout than the
 *             one of the call (--checkout, or the folder of the call). A change that no commit holds refuses when it is in a
 *             planned file of the slice; another one is named in the proof with its hash.
 *             --env-fault records a check that could not run for a fault of the environment
 *             (an emulator that did not boot): not-run, and never a fix round. A red that
 *             leaves the slice at its fix-round limit is recorded, and the result says to
 *             route back (warning and next). With no --name: the checks of the slice and what blocks
 *             the end of the stage (exit 1 when something blocks). record stage-done refuses
 *             an implement while a required check did not run on the last code of the slice,
 *             and a verify that says pass while a check is not met. --carried-from is for a
 *             red of an earlier slice: --base-job names a job that ran the same check at the
 *             base commit of the slice and failed there. --carry-to gives a red to a later open
 *             slice that has its own work in that code (--reason says what): it is no fix
 *             round and no unmet check here, and the verify of that slice does not pass until
 *             it records the same check met. --red names the red test of the check, the name
 *             that carried list --names prints. --owe: the verify of the slice passed at its
 *             verified head (--sha, else verified-head of its record), and a merge joined its fix
 *             commits with other work: each slice check of its plan and measure it affects becomes
 *             an owed pass of the next slice (or of the packet review, @review), named
 *             "<slice>: <check>". That slice records it met, and its verify does not pass before.
 *             --unchanged meets an owed pass with no run when no file outside the records changed
 *             since that verified head. A run of the command of a profile suite writes the suite
 *             receipt, as profile run does (--job: not of a suite that selects from SDLC_BASE).
 *             --name more than once, with --job: each check is judged from that one job (the
 *             measures that one command prints). --known names a red test of the run (--job or
 *             --run) as a known red of the slice, once, with --reason; a run whose only red tests
 *             are known reds meets the check, and its proof names them. A --run of the whole
 *             full, heavy or golden suite while the work of the slice is not settled (a held
 *             question waits, a fix branch is not merged) needs --reason, which is recorded
 *             Example: wf.mjs step check . demo api --name "guard set" --run "npm run guards"
 *             Example: wf.mjs step check . demo api --owe web
 *             Example: wf.mjs step check . demo api --name "guard set" --job J-1 --known "net retries" --reason "flaky on the shared runner"
 *   step     stop <root> <slug> <slice> [--reason r] [--kind fail|gate|question]
 *             Example: wf.mjs step stop . demo api --kind gate --reason "the plan names a manual check"
 *   step     retry <root> <slug> <slice>
 *             Example: wf.mjs step retry . demo api
 *   step     complete <root> <slug> <slice> [--sha s|HEAD] [--skip n,... --reason r]
 *             record a plan step in steps.jsonl: done needs the step commit or --no-change; a
 *             gate of the plan or a question to the person is a stop of its own kind, and only a
 *             fail counts toward the split question; complete refuses an open step unless --skip
 *             Example: wf.mjs step complete . demo api --sha HEAD
 *   step     where <root> <slug> [<slice>] [--json]
 *             the done steps of the slice, the step that runs, the next open step, the hard-stops.
 *             Only the steps of one slice: status --brief gives where the whole workflow stands
 *             Example: wf.mjs step where . demo api
 *   profile  show <root> [--json]
 *             the suites of the test profile with their commands and times, and the check budget
 *             Example: wf.mjs profile show .
 *   profile  set <root> <suite> --command c --estimate seconds [--env "NAME=value;NAME=value"]
 *             the command of a suite and the estimate of intake, with no run. --env sets the variables that the suite needs (PATH=$HOME/.bun/bin:$PATH), exported in its shell before the command; an empty --env clears them
 *             Example: wf.mjs profile set . fast --command "npm test" --estimate 30
 *   profile  record <root> <suite> <seconds>
 *             a real run of a suite: its time replaces the estimate
 *             Example: wf.mjs profile record . fast 42
 *   profile  run <root> <suite> [--reason r] [--json]
 *             run the command of a suite in the root, record its time and a suite receipt; exit 1
 *             when it fails. A suite that profile covered reports covered does not run again, and
 *             a fourth whole run in one stage is refused, unless --reason says why. A whole run of
 *             the full, heavy or golden suite while the work of the stage is not settled (a held
 *             question waits, a fix branch is not merged) is refused too, unless --reason says why
 *             Example: wf.mjs profile run . fast
 *   profile  covered <root> <suite> [--sha s] [--json]
 *             what the suite receipts cover at the code as it is (or at --sha): covered (do not run
 *             it again), partly (rerun the failed tests and the tests of the changed files, with
 *             the affected command it prints) or not covered; exit 0 only when covered
 *             Example: wf.mjs profile covered . full
 *   profile  affected <root> [--files a,b] [--slug s --slice x] [--json]
 *             the command that runs only the tests of the changed files, for the runner of the
 *             profile (cargo and nextest by crate, gradle by module and class, node --test by
 *             import); with no --files, the files changed since the first step of the slice
 *             Example: wf.mjs profile affected . --files src/a.rs,src/b.rs
 *   profile  timebox <root> <stage> [--work seconds] [--json]
 *             the time box of a stage agent, from the suites that the stage runs
 *             Example: wf.mjs profile timebox . verify
 *   profile  budget <root> [--preset fast-loop|balanced|thorough] [--slice s] [--long s] [--json]
 *             the check budget of the repo: the longest slice check and the longest long run (none:
 *             no limit); with no option, show it
 *             Example: wf.mjs profile budget . --preset fast-loop
 *   profile  hooks <root> [--json]
 *             each command of the pre-push and pre-commit hooks of the repo (lefthook.yml,
 *             .husky/, .pre-commit-config.yaml, .git/hooks), its file and the suite that runs it
 *             Example: wf.mjs profile hooks .
 *   progress set <root> <slug> [--stage s] [--slice x] [--status running|waiting|stopped|done]
 *                [--run id] [--driver d] [--reason r] [--resume cmd] [--walk all|slice:<slice>]
 *             write progress.json: where a run stands. --walk: what the run drives (every slice, or
 *             one slice), which the staging of a relaunch gives back
 *             Example: wf.mjs progress set . demo --stage implement --slice api --status running
 *   progress show <root> <slug> [--json]
 *             where the driver run stands, a dead run as stopped, with the ETA of the slice. Only
 *             the run: status --brief gives where the whole workflow stands
 *             Example: wf.mjs progress show . demo
 *   progress evidence <root> <slug> <slice> [--json]
 *             what a reviewer reads to judge whether a running slice does its plan: the goal and
 *             each plan step with what the record says of it and its commit, the commits since the
 *             slice started (each with its step, or none), the files the plan names that did not
 *             change, the tests that changed, the steers, notes and rules with their checks, and
 *             the slice checks. It judges nothing (reference/yolo/_fidelity.md)
 *             Example: wf.mjs progress evidence . demo api
 *   progress watch <root> <slug> [--once] [--full] [--json]
 *             the live view of a driver run, for a second terminal: where the run stands, each
 *             running agent of a Codex run with its minutes and the command it is in, and the
 *             last lines of the commentary. It prints again every 5 seconds until the run ends;
 *             --once prints one time. A frame after the first prints only the lines that changed
 *             (--once: since the last --once of the run); --full prints the whole view
 *             Example: wf.mjs progress watch . demo
 *   watch    start <root> <slug> [--driver-pid <pid>] [--json]
 *             start the yolo watch of the run as a job of the workflow, out of the caller's
 *             process tree, for 24 hours at most; a second start while it runs returns that job.
 *             The watch numbers its events in .ai/run/<slug>/watch-events.jsonl, which
 *             wf_wait { for: "run", source: "watch" } reads (reference/yolo/_commentary.md)
 *             Example: wf.mjs watch start . demo
 *   defer    check <root> <slug> [--next <slice>] [--json]
 *             run the clearing-probe of each open deferral; exit 1 when the next slice needs
 *             an open deferral now (a person task)
 *             Example: wf.mjs defer check . demo --next ui
 *   brief    <root> <slug> <stage> [<slice>] [--full] [--json]
 *             the brief of a stage agent: the stage card, the slice and its acceptance criteria,
 *             the plan sections of the stage, and the live decisions in scope: the rules, steers and
 *             notes within 12,000 characters, the decisions within 10,000, each the newest first
 *             (--json: the text and what is missing; --full adds each part)
 *             Example: wf.mjs brief . demo implement api
 *   findings add <root> <slug> <found.json> [--source review|audit|pr-bot|packet] [--slice x]
 *                [--dimensions a,b] [--files a,b] [--run id] [--json]
 *             merge the findings of one run into findings.yaml by the merge law; --files (or
 *             affectedFiles of found.json) is the scope: a finding in another file is dropped.
 *             found.json is a list, or { findings, affectedFiles }; each finding has severity
 *             (BLOCKER|HIGH|MED|LOW|NIT, in capitals), dimension (never empty), issue, and file
 *             and line when it has a place. --source packet: the findings of an audit about
 *             the packet; a packet run never resolves an earlier one, and the slice stage places each
 *             Example: wf.mjs findings add . demo .ai/workflows/demo/.draft/found.json --source review --slice api
 *   findings place <root> <slug> <id> [--slice s] [--to <later packet>] [--drop] [--reason r] [--decision D-n] [--json]
 *             place a packet finding: on a slice of the packet (its plan covers it, verify checks it),
 *             deferred to a later packet, or dropped; deferred and dropped need --reason, and a finding
 *             that carries the person's approval needs --decision, an answer of the person. The slice
 *             stage does not end while one waits
 *             Example: wf.mjs findings place . demo F-4 --slice api
 *   findings approve <root> <slug> [<id>[,<id>...]] [--all] [--json]
 *             the person approves packet findings as work of the packet, in one call: one approval
 *             entry of the person, and each finding keeps the person's weight
 *             Example: wf.mjs findings approve . demo --all
 *   findings list <root> <slug> [--source s] [--slice x] [--open] [--full] [--json]
 *             the entries of the ledger (--open: open, deferred and could-not-fix only), one
 *             row each: id, severity, status, place, the issue cut to 120 characters (--full: every field)
 *             Example: wf.mjs findings list . demo --open
 *   findings set <root> <slug> <id> <status> [--reason r] [--commit sha] [--decision D-n] [--refuted-by a]
 *             the triage status of one entry; --commit names the commit of a fix step;
 *             --decision names the live answer of the person that dismisses or keeps a finding
 *             (dismissed and kept-by-person need it); --refuted-by names the refuter that refuted
 *             a finding against the code: it dismisses with --reason and no person, unless the
 *             person kept the finding; resolved and refuted come only from a review
 *             Example: wf.mjs findings set . demo F-3 fixed --commit 1a2b3c
 *   packet   scope <root> <slug> [--json]
 *             everything that binds a packet of a list: its shape and fold, its steers and the list
 *             steers (folded or not), the rules of its list, its packet findings (placed or not), the
 *             questions held, and the folds gone stale
 *             Example: wf.mjs packet scope . ideas-p3-match-engine
 *   packet   fold <root> <slug> [--json]
 *             after the slice stage wrote the shape again with each live steer (its own and its
 *             list's) cited in the section that it binds: mark each folded; a steer that the shape
 *             does not cite stops the fold
 *             Example: wf.mjs packet fold . ideas-p3-match-engine
 *   findings table|metrics <root> <slug> [--source s] [--slice x] [--json]
 *             the verdict and the findings table, or the metric fields, of a review file
 *             (the source defaults to review, the scope to the whole packet)
 *             Example: wf.mjs findings table . demo --slice api
 *   record   put <root> <slug> [<draft>...] [--json]
 *             check each draft (.draft/<old name>.md, or every draft) and write it into its
 *             section of the record files; a draft with errors stays, and exit 1. A draft that
 *             was put stays in .draft/.put/ until record stage-done: edit it and put it again
 *             Example: wf.mjs record put . demo 04-plan-api.md
 *   record   get <root> <slug> <name>... [--section <heading>|--field <path>|--outline|--fields a,b]
 *                [--full] [--json]
 *             records as Markdown with frontmatter; several names in one call. --section prints
 *             the text under one ## heading, --field one value by a path of record set,
 *             --outline the fields and the ## headings with their sizes, --fields only those
 *             fields. A record over 8 KB prints its outline, in --json too; --full prints all of it
 *             Example: wf.mjs record get . demo 04-plan-api --section "Steps"
 *   record   draft <root> <slug> <name> [--json]
 *             write one record as its draft (.draft/<old name>.md) to change its body: edit the
 *             draft, then run record put. A stage record that does not exist yet gets the
 *             skeleton of its type: the frontmatter template and each section with its purpose
 *             Example: wf.mjs record draft . demo 04-plan-api
 *   record   edit <root> <slug> <name> --section <heading> --from <file> | --replace <old> --with <new>
 *             change a body in place with the checks of put, and no draft: the text under one
 *             ## heading becomes the text of the file, or one exact text is replaced (refused
 *             when it matches nothing or more than once)
 *             Example: wf.mjs record edit . demo 05-implement-api --replace "- [ ] AC-2" --with "- [x] AC-2"
 *   record   set <root> <slug> <name> <path=value>... [--reopen "<reason>"]
 *             merge fields into one record; a value reads as YAML, null deletes the field.
 *             Paths: field=v, a.b=v, list[<slug>].field=v, list[0].field=v, list+=v, list-=v.
 *             A value outside the enum of the schema is refused with the allowed values. A roster
 *             status moves defined → in-progress → complete, or to dropped; --reopen moves a
 *             complete slice back to in-progress, with its reason. The roster keeps the slice
 *             limits of the project unless limit-override names an answer of the person. On
 *             06-verify, result=pass is refused while metric-acceptance-met is under its total,
 *             a metric is met only on a mock rung, or the interactive check is deferred. The
 *             cleared-by of a runtime-evidence deferral is probe:<what ran> or a live D-n.
 *             A <name> of get, draft, edit and set is the record name with or without .md
 *             and its number, index, or a stage name (implement-api, 05-implement, review);
 *             a name that fits several records lists them, and exit 1
 *             Example: wf.mjs record set . demo 03-slice slices[api].status=in-progress
 *   record   stage-done <root> <slug> <stage> [<slice>] [--next "<invocation>"] [--status s] [--reason r] [--decision <id>]
 *             the end of a stage in the index: current-stage, progress.<stage>, next-command,
 *             next-invocation (the default route of the stage, or --next) and workflow-files.
 *             --status is not-started, in-progress, complete or skipped; a skip needs --reason,
 *             and a skip of design, implement, verify, review or ship a decision of the person
 *             Example: wf.mjs record stage-done . demo implement api
 *   record   list|where|migrate <root> <slug> [<old path>]
 *             the records of a workflow; the new place of an old path; move a workflow of
 *             the old layout into the record files, with redirects.yaml, and work out its
 *             derived fields again (total-slices, best-first-slice, the counts, the roster
 *             copies): run it on a workflow whose stored counts were written by hand
 *             Example: wf.mjs record list . demo
 *   record   evidence <root> <slug> [--check] [--json]
 *             the size of the evidence; delete the oldest runs over the 200 MB cap (put does
 *             this too), never the newest run (--check: say what it would delete)
 *             Example: wf.mjs record evidence . demo --check
 *   consent  check|grant|revoke <root> <slug> [--witness A-<n>] [--json]
 *             whether the model may start /wf for the workflow (its own consent, or its list's);
 *             grant records it only from the answer event of the person's yes to the consent
 *             question, which the question hook wrote; check exits 1 and prints the question
 *             Example: wf.mjs consent check . demo
 *   base     check <root> [--base b] [--remote r] [--json]
 *             fetch the base and compare it with the remote one: fast-forward a base that is only
 *             behind; exit 1 when it has diverged (cut no branch from it)
 *             Example: wf.mjs base check . --base main
 *   worktree add <root> <slug> <name> <commit> [--json]
 *             make a detached copy of the repo at <commit> in .scratch/worktrees/<slug>/<name>/
 *             and print its path; the same copy at the same commit is kept
 *             Example: wf.mjs worktree add . demo before HEAD~3
 *   worktree remove <root> <slug> [<name>] [--json]
 *             remove the copies of the workflow, or one of them; a copy that holds a link is kept
 *             and reported; exit 1 when a copy stays
 *             Example: wf.mjs worktree remove . demo
 *   slice-files <root> <slug> [<slice> <other slice>] [--with <slug,...>] [--json]
 *             the planned files of the slices: with two slices, the files that both change
 *             (`shared`; `known` is false when one of them has no file list); with none, each
 *             pair that shares a file and each depends-on edge whose slices share no file;
 *             --with other workflows: which of them can run at the same time (`fleet`), with
 *             the pairs that share a file or a branch, and those with no file list (`unknown`)
 *             Example: wf.mjs slice-files . demo api web --json
 *   ship     facts <root> [--base b] [--json]
 *             the merge rules of the repo: allowed methods, rulesets, protection, merge queue
 *             Example: wf.mjs ship facts . --base main
 *   ship     ready <root> [<slug>] [--allow-no-plan] [--json]
 *             the gaps before ship that a script sees; with a slug, each gap is a person task of
 *             the workflow; exit 1 when there is a gap; --allow-no-plan leaves out the no-plan gap;
 *             a repo with no remote has no GitHub gap and answers local: true
 *             Example: wf.mjs ship ready . demo
 *   ship     merge <root> <slug> [--pr N] [--method merge|rebase|squash] [--print] [--override <id>] [--keep-branch]
 *             merge the PR by --method or else the method of the facts, or print the one
 *             command when a review or a merge queue is in the way (exit 3); a PR merge never
 *             deletes the branch (ship finish does); refuses a dont-ship ledger, a handoff not
 *             ready, and an open deferral unless --override names a live answer of the person
 *             with the key ship-override:<slug>; a repo with no remote and no PR needs the handoff
 *             verdict local-ready, merges into the local base (merge makes a merge commit),
 *             deletes the branch (unless --keep-branch) and marks the workflow shipped
 *             Example: wf.mjs ship merge . demo --method rebase
 *   ship     finish <root> <slug> [--keep-branch] [--override <id>]
 *             after the merge: fast-forward and switch to the base, delete the branch here and
 *             on the remote (unless --keep-branch), and mark the workflow shipped; refuses on
 *             the same stops as ship merge; with no remote, the local finish of ship merge
 *             Example: wf.mjs ship finish . demo --keep-branch
 *   drive    <root> <slug> [<slice>] [--answered <file.json>] [--delegate] [--resume <run>]
 *            [--review-findings] [--fidelity-missing <k1,k2>] [--time-box <minutes>] [--detach] [--no-watch] [--json]
 *            [--no-plan-ahead] [--no-verify-behind] [--pair-slices] [--foreground]
 *             run the yolo driver under Node, each agent as one `codex exec` call; prints the
 *             outcome, and keeps the run's records in .scratch/wf/drive/<run>/. --review-findings:
 *             the slug-wide review fixes only the findings that the campaign walk put in the ledger.
 *             --fidelity-missing: the carried decisions with no ## Decision Fidelity row; the review writes them.
 *             --no-plan-ahead, --no-verify-behind and --pair-slices set the overlap of the walk.
 *            
 *             --detach: start the driver and its watch as their own processes and return at once;
 *             the watch sends the news of the run to the Codex session that ran the command
 *             (--no-watch starts none). The command runs outside the sandbox of Codex: inside
 *             it, it refuses before any agent starts. On Codex, drive.detachDefault: true in
 *             .ai/sdlc-config.json detaches with no --detach; --foreground keeps the run here
 *             Example: wf.mjs drive . demo api --detach
 *   inbox    <root> [--json]
 *             everything that waits on the person, across every workflow, oldest first: the slug,
 *             the kind, what is asked, since when, and what the person types to answer it. It
 *             reads the disk only (lib/inbox.mjs lists the sources) and calls no network
 *             Example: wf.mjs inbox . --json
 *   obligation add <root> --source s --kind k --what w --owner o [--due <date>] [--after <event>] [--json]
 *             an obligation after ship that no finding or deferral holds: what is owed, by whom,
 *             and its due date or the event it waits on. The source is the record that holds it
 *             (<slug>/<record>); a second add of the same source and kind adds nothing
 *             Example: wf.mjs obligation add . --source demo/04c-experiment --kind experiment-readout --what "read out the experiment" --owner "web team" --due 2027-01-15
 *   obligation link <root> <id> --workflow <slug> [--json]
 *             a workflow works on the obligation; the ship of that workflow satisfies it
 *             Example: wf.mjs obligation link . ob-3 --workflow remove-beta-flag
 *   obligation satisfy <root> [<id>] [--workflow <slug>] [--commit <sha>] [--evidence <record>] [--json]
 *             with an id: that obligation, with its commit or evidence record; with --workflow and
 *             --commit (the ship): each obligation linked to the workflow
 *             Example: wf.mjs obligation satisfy . --workflow remove-beta-flag --commit 1a2b3c4
 *   obligation extend <root> <id> --due <date> [--json]
 *             a new due date for an open obligation (an experiment extended)
 *             Example: wf.mjs obligation extend . ob-2 --due 2027-02-01
 *   obligation trigger <root> --event e [--json]
 *             an event happened: each open obligation that waits on it (--after) is due now
 *             Example: wf.mjs obligation trigger . --event "readout done: demo"
 *   obligation list <root> [--open] [--json]
 *             the obligations of the project with their state, a due one marked (--open: pending
 *             and linked only)
 *             Example: wf.mjs obligation list . --open
 *   obligation cancel <root> <id> --reason r [--json]
 *             only the person cancels an obligation, with the reason; an agent of a run is refused
 *             Example: wf.mjs obligation cancel . ob-3 --reason "the flag was removed by hand"
 *   flaky    quarantine <root> <slug> <test> --decision <key> --until <date> [--suite s] [--json]
 *             skip a flaky test until a date, on the person's answer to the CI-red question (the
 *             key of that answer in the workflow). At the expiry the test is back in verification
 *             Example: wf.mjs flaky quarantine . demo "cart total rounds" --decision ci-red:cart --until 2026-12-19
 *   flaky    list <root> [--json]
 *             the flaky tests (failed and passed at one commit, from the suite receipts), the
 *             quarantines that hold, and the expired ones, back in verification
 *             Example: wf.mjs flaky list .
 *   requires <root> <slug> <stage> [--mode m]... [--slice s] [--on-resume] [--max-bytes n] [--json]
 *             the inputs of a stage run in one call, from the Requires table of the stage
 *             reference: each artifact with its content (or its named sections), each procedure
 *             with whether to read it, and the missing rows. Over --max-bytes (60 KB) the largest
 *             artifacts come as their outline. Exit 1 when a missing input stops the stage
 *             Example: wf.mjs requires . demo plan --slice api --json
 *   standing <suggest|list> <root> [--json]
 *             the standing answers of the project: suggest lists the questions whose last three
 *             answers of the person are the same, with no standing answer and no declined offer
 *             Example: wf.mjs standing suggest .
 *   standing <check|clear|decline> <root> <key> [--json]
 *             check: exit 0 and the standing answer of a key, exit 1 when none; clear: ask the
 *             question again; decline: the person said no to the offer, so it is not made again
 *             Example: wf.mjs standing check . ship-merge
 *   standing set <root> <key> --answer a --question q --by person [--json]
 *             set a standing answer, only on the person's yes to the offer: the answer and the
 *             question in the person's words
 *             Example: wf.mjs standing set . pr-wanted --answer "No — keep the commit" --question "Make it the standing answer?" --by person
 *   solutions match <root> [--words "w"] [--files a,b] [--json]
 *             the learnings of past work that match the words and the paths of the work, from
 *             .ai/solutions/INDEX.md and the solutions.globalDir corpus, best first, with their tags
 *             Example: wf.mjs solutions match . --words "token refresh" --files src/auth/session.ts
 *   docs-drift check <root> [--base ref] [--json]
 *             the tracked docs that name what the diff of base...HEAD deletes, renames or removes
 *             (paths, symbols, flags: definite), and the lines that name a path it edits (mentions)
 *             Example: wf.mjs docs-drift check . --base origin/main
 */
import { spawn, spawnSync } from 'node:child_process';
import { fromGitBashPath, undoGitBashPath, unrepairedWarning } from '../lib/msys.mjs';
// The enums that a usage error lists with the forms (hintOf).
import { BY as DECISION_BY, KINDS as DECISION_KINDS } from '../lib/decisions.mjs';
import { SOURCES as FINDING_SOURCES, STATUSES as FINDING_STATUSES } from '../lib/findings.mjs';
import { STATUSES as PROGRESS_STATUSES } from '../lib/progress.mjs';
import { STOP_KINDS, stopKind } from '../lib/steps.mjs';
import { hostname } from 'node:os';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildBrief } from '../lib/brief.mjs';
import { clip, compact, fitLines, jsonText } from '../lib/output-budget.mjs';
import { BOOLEAN_FLAGS } from '../lib/cli-flags.mjs';
import { SKILL_DIR } from '../lib/skill-dir.mjs';
import { putChecked } from '../lib/record-put.mjs';
import { skeletonBody, skeletonFor } from '../lib/skeletons.mjs';
import { driveArgs, driveScript, readRun } from '../lib/drive.mjs';
import { detachDefaultOf, frameDelta, readLastFrame, runThreadOf, runView, runViewLines, sandboxProblem, sessionThread, startDetached, writeLastFrame } from '../lib/drive-detach.mjs';
import { STOP_AFTER, appendJournalLine, appendRunEnd, journalPath, stopCheck, stopLands, writeControl } from './yolo-watch.mjs';
import { WAIT_CALL_MS, heldQuestions, waitForAnswers } from '../lib/decide-wait.mjs';
import { parseJsonLines, stageOf } from '../lib/live-events.mjs';
import { checkConsent, grantConsent, revokeConsent } from '../lib/consent.mjs';
import { endAway, notePerson, readAway, setAway } from '../lib/presence.mjs';
import { closeCandidates, closeWorkflow } from '../lib/closing.mjs';
import { needsSetup, setupProject } from '../lib/setup.mjs';
import { MAX_FAILS, backfill, flushOutbox, issueComments, layerOf, layerStatus, noteMessage, readOutbox } from '../lib/github-layer.mjs';
import { afterChange } from '../lib/after-change.mjs';
import { SAVED, closeRecords, commitWorkflow, dismissRecords, flushRecords, inBackground, linkProject, logRecordsEvent, machineName, migrateLive, productRepoGapLines, productRepoGaps, pullRecords, pushRecords, recordsProblems, recordsStatus, syncRecords } from '../lib/records-sync.mjs';
import { claimWorkflow, dropParked, listParked, releaseWorkflow, showParked, takeParked } from '../lib/records-owners.mjs';
import { recordsLine } from '../lib/records-line.mjs';
import { importComments, listMessages, postMessage, readMessage } from '../lib/messages.mjs';
import { checkPage, pageBrief, putPage } from '../lib/brainstorm-page.mjs';
import { modernizeWorkflow } from '../lib/modernize.mjs';
import { runDesign } from '../lib/design-cli.mjs';
import { baseCheck, defaultRun, finishShip, isLocalRepo, localFinish, mergeCommand, readyGaps, shipFacts } from '../lib/last-mile.mjs';
import { addScratchWorktree, removeScratchWorktrees, leftoverBranches } from '../lib/scratch-worktree.mjs';
import { fleetReport, fleetText, orderReport, orderText, pairOf, samePlace, sliceFiles } from '../lib/slice-files.mjs';
import { addDecision, answeredBy, applyTidy, decisionBrief, decisionLine, decisionShort, decisionsOf, dropAnswered, endDecision, importLegacy, liveDecisions, tidyPlan } from '../lib/decisions.mjs';
import { rosterOf } from '../lib/roster-edit.mjs';
import { OLD_LIST, REVIEW_TARGET, passName, runOf, testOf, addCarried, addKnownRed, knownRedsOf, unknownReds, addOwedPasses, carriedInto, carriedLine, carriedNow, carriedTests, carryTarget, checkCarry, dropCarried, isPass, knownNames, parseCarriedList, planImport, readCarried, readUnplaced, writeUnplaced } from '../lib/carried-reds.mjs';
import { SCOPE_RECORDS, bindingScope } from '../lib/scope-hint.mjs';
import { auditOf, auditRules, auditText, existsIn } from '../lib/rules-audit.mjs';
import { deriveWorkflow } from '../lib/roster.mjs';
import { addRule, adoptRule, endRule, readRules, ruleCandidates, ruleCheckLine, ruleLine } from '../lib/project-rules.mjs';
import { SAFE_TOKEN, UNSAFE, diskFacts, dispatch, dispatchLine } from '../lib/dispatch.mjs';
import { contractsFor, contractsLine, shortBaseOn, talkOpen } from '../lib/contracts.mjs';
import { branchLine } from '../lib/intake-branch.mjs';
import { smallPathAt, smallPathLine } from '../lib/small-path.mjs';
import { checkDeferrals, deferralLine, shipStops } from '../lib/deferrals.mjs';
import { OPEN_STATUSES, approveFindings, findingsTable, mergeRun, metricsOf, placeFinding, readLedger, setStatus, unplacedFindings, updateLedger, verdictOf, writeLedger } from '../lib/findings.mjs';
import { touchedSince } from '../lib/findings-evidence.mjs';
import { driverLive, markBusy, progressLine, progressOf, readProgress, runOwner, writeDriverOutcome, writeProgress } from '../lib/progress.mjs';
import { pruneEvidence } from '../lib/evidence.mjs';
import { COPY_LIMIT, copiesInList, foldPacket, foldState, listPackets, listSteersOf, packetOfWorkflow, packetScope, scopeText, similarSteers, tellBuilding } from '../lib/packet-scope.mjs';
import { DRAFT_DIR, INDEX_HEADER, INDEX_NAME, clearKept, docText, draftPath, draftsOf, frontmatterOfDoc, keptPath, listDocs, markSuperseded, migrateWorkflow, outlineOf, putDraft, readDoc, redirectOf, sectionText, setFields, updateFields } from '../lib/records.mjs';
import { parse as parseYaml, stringify as stringifyYaml } from '../lib/yaml.mjs';
import { PATH_FORMS, getPath } from '../lib/record-path.mjs';
import { PROGRESS_VALUES, SLICE_STAGES, SMALL_STAGE_FILES, STAGE_FILES, stageDone, stageFileOf } from '../lib/stage-done.mjs';
// The stem of the record of each stage that writes one per slice.
const PREFIX_OF_STAGE = Object.fromEntries(SLICE_STAGES);
import { addSlice, carrySlice, dropSlice, mergeSlices, moveSlice, splitSlice } from '../lib/slice-ops.mjs';
import { changeCommand, workflowScope } from '../lib/change-set.mjs';
import { limitsOf } from '../lib/limits.mjs';
import { placeAndApply } from '../lib/issue-apply.mjs';
import { unheldAsks } from '../lib/issue-asks.mjs';

/**
 * Hold each issue that a placement left with the person and no question carries (lib/issue-asks.mjs).
 * The end of a slice and the end of each stage sweep, so an ask never waits unasked. Returns the keys.
 */
function holdUnheldAsks(dir) {
  try {
    return unheldAsks(dir).map((a) => { holdQuestion(dir, { key: a.key, question: a.question, stage: 'yolo', options: a.options, recommended: a.recommended }); return a.key; });
  } catch { return []; }
}
import { placementLine } from '../lib/issue-place.mjs';
import { DECISIONS as REPORT_DECISIONS, addReport, builtReport, decideReport, groupLine, groups as reportGroups, readAll as readReports, reportsDir } from '../lib/reports.mjs';
import { callerActor, personOnly } from '../lib/actor.mjs';
import { BOARD_KINDS, PROSE_KINDS, boardAdd, boardAdopt, boardApply, boardDigest, boardFieldArgs, boardMove, boardProse, boardRegroup, boardRemove, boardRender, boardSet } from '../lib/board-ops.mjs';
import { stepUndoLines } from '../lib/step-undo.mjs';
import { appendStep, branchOf, checkoutTop, commitIdentity, gitRevParse, lastSlice, planDocOf, planProblems, planRevision, readPlan, readSteps, sameCheckout, sliceRefusal, stepCheckout, whereLine, whereOf } from '../lib/steps.mjs';
import { hostProcess, isMainModule, runShell } from '../lib/proc.mjs';
import { writeFileAtomic } from '../lib/atomic-write.mjs';
import { notFoundLine } from '../lib/agent-shell.mjs';
import { withFileLock } from '../lib/file-lock.mjs';
import { runTalk } from '../lib/talk-cli.mjs';
import { implementNameOf, lateSteerLine, lateSteers, openRedirects, openRequests, stageStartOf, unhonouredSteers, unreadNoticeIn } from '../lib/talk-notice.mjs';
import { MAX_FIX_ROUNDS, RESULTS as CHECK_RESULTS, addCheck, checkLine, checksOf, checksSection, fixRounds, isProse, planChecks, readChecks, requiredChecks, sliceCheckState } from '../lib/slice-checks.mjs';
import { CHECK_RUN_MINUTES } from '../lib/enums.mjs';
import { noteUnsettled, provesSuite, settledState, unsettledMessage } from '../lib/settled.mjs';
import { judgeMeasure, measureOfCheck, measureOfSliceCheck, measuresOf, packetPairWarnings, rejudgeRow } from '../lib/measures.mjs';
import { jobState, listJobs } from '../lib/jobs.mjs';
import { owedAtReviewGate, redTestGate, verifyGate } from '../lib/stage-gates.mjs';
import { actorOf, markRead, markSeen, messageLine, post as talkPost, readTalk, unreadFor } from '../lib/talk.mjs';
import { STAGE_SUITES, SUITES, BUDGET_PRESETS, budgetLine, expectedRun, noCommand, overLongBudget, overrunVerdict, profileLines, readBudget, readProfile, recordRun, setBudget, setSuite, suiteCommand, timeBox } from '../lib/test-profile.mjs';
import { hookSuites } from '../lib/repo-hooks.mjs';
import { SUITE_LOG_DIR, runSuiteLogged } from '../lib/run-files.mjs';
import { WHOLE_SUITES, closeWholeRuns, coverageLine, coveredAt, dirtyOf, failedTestsOfLog, noteWholeRun, readWholeRuns, runningStage, wholeRunVerdict, wholeRunsOf, writeSuiteReceipt } from '../lib/suite-runs.mjs';
import { NO_NARROWER, affectedTests, suiteEnv } from '../lib/test-select.mjs';
import { fidelityEvidence, untouchedNoChangeLine, untouchedNoChangeSteps } from '../lib/fidelity.mjs';
import { NO_SUITE, implementSuites, noSuiteReceipt, receiptState, treeChanges } from '../lib/test-receipt.mjs';
import { loadRegistry, reservedWords } from '../lib/registry.mjs';
import { TERMINAL_WORKFLOW_STATUSES, scanWorkflowIndexes } from '../lib/workflow-index.mjs';
import { releaseLaunchClaim, stageYoloDriver } from './stage-yolo-driver.mjs';
import { linkedProject, localWorkflowsRoot, projectConfigPath, prototypeEnv, recordsHome, runRoot, workflowDir, workflowsRoot } from '../lib/records-root.mjs';
import { briefText, costSummary, count, sinceAwayText, statusBrief, statusOf, stepGit } from '../lib/wf-status.mjs';
import { resolveTarget, targetText } from '../lib/wf-target.mjs';
import { refuseNoteToDoneSlice, refuseStageAnswerToHeld, checkDecideAll, checkDismissDecision, decideAdd, refuseUncoveredStandingEntry, defOfType, editRecord, holdQuestion, noRecord, pick, recordName, resolveRecord, resolveRef, schemaOf, setRecordPaths, settleQuestion } from '../lib/wf-ops.mjs';
import { inboxOf, inboxText } from '../lib/inbox.mjs';
import { REQUIRES_MAX_BYTES, resolveRequires } from '../lib/requires-resolve.mjs';
import { STANDING_RULE_BY, readStanding, runStanding, standingCover, standingKeyOf, standingMigration, standingOffer, standingRule } from '../lib/standing.mjs';
import { questionWarning } from '../lib/question-lint.mjs';
import { agentFix, asFix, defectFix, fixLines, personFix, refuse } from '../lib/fix.mjs';

// The status and record bodies live in lib/, so the library calls the same functions.
export { briefText, defOfType, setRecordPaths, statusBrief, statusOf };

// scripts/ sits one level under the plugin root.
const PLUGIN_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const USAGE = 'Usage: wf.mjs <dispatch|skill-dir|status|target|index|cost|stamp|decide|packet|talk|step|progress|profile|defer|brief|findings|record|consent|base|ship|close|setup|gh|records|msg|page|modernize|design|drive> ...';
const REFERENCE_ROOT = join(PLUGIN_ROOT, 'skills', 'wf', 'reference');

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const wfRoot = workflowsRoot;
// JSON goes out lean (no null or empty-string field) and on one line.
const out = (v) => process.stdout.write(`${typeof v === 'string' ? v : jsonText(v)}\n`);

// A refusal names its fix (lib/fix.mjs), and hintOf prints it as the last lines: `fix.who:`,
// `fix.do:`, then `fix: <command>` when a command makes the repair.
// An argument as a shell word in a fix line.
const word = (s) => (/^[A-Za-z0-9#._/:\\=,+-]+$/.test(String(s)) ? String(s) : `"${String(s).replace(/"/g, '\\"')}"`);
const ARGS_FIX = 'Run the command again with the arguments that its forms above name.';
/** A call that misses an argument or names a wrong verb: hintOf prints the forms of the command. */
const usage = (message) => refuse(message, agentFix(ARGS_FIX));
/** A slug that names no workflow: status lists the workflows of the root. */
const noFolder = (message, root) => refuse(message, agentFix('List the workflows with status, then run the command again with a slug that it names.', `wf.mjs status ${word(root)}`));
/** A repair that the agent makes alone. */
const redo = (message, doText, command = null) => refuse(message, agentFix(doText, command));
/** A repair that only the person makes. */
const ask = (message, doText) => refuse(message, personFix(doText));
/** The fix lines of a failed result on stderr; the result itself prints on stdout as before. */
const printFix = (fix) => { const lines = fixLines(fix ?? agentFix('Read the reason above, repair what it names, then run the command again.')); process.stderr.write(`${lines.join('\n')}\n`); };

function flags(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') { pos.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const name = a.slice(2);
      if (BOOLEAN_FLAGS.has(name)) opt[name] = true;
      else {
        // Git Bash puts its install path in front of `/wf`: the repair is silent, and only a
        // value that it cannot repair warns.
        const { value } = undoGitBashPath(argv[(i += 1)]);
        const warn = unrepairedWarning(`--${name}`, value);
        if (warn) process.stderr.write(warn);
        // `--mode` may repeat (requires): the values join with a comma. `--part` repeats (slice
        // split), one part each: the values join with a semicolon. `--name` and `--known` repeat
        // (step check: several checks of one job, several known reds): the values join with a newline.
        opt[name] = name === 'mode' && opt.mode != null ? `${opt.mode},${value}` : name === 'part' && opt.part != null ? `${opt.part};${value}` : (name === 'name' || name === 'known') && opt[name] != null ? `${opt[name]}\n${value}` : value;
      }
    } else pos.push(fromGitBashPath(a));
  }
  return { pos, opt };
}

// ---------------------------------------------------------------- drive

/** The yolo driver on Codex: the script runs here, and each agent runs as `codex exec`. */
async function runDrive(pos, opt) {
  const [root, slug, slice] = pos;
  if (!root || !slug) throw usage('drive: <root> <slug> are required');
  const projectRoot = resolve(root);
  // The driver process of a detached launch stages again: the launch checked and claimed it already.
  const child = process.env.SDLC_DRIVE_CHILD === '1';
  const staged = stageYoloDriver(projectRoot, { slug, takeOver: Boolean(opt['take-over']), preflight: !child });
  const answered = opt.answered ? JSON.parse(readFileSync(resolve(opt.answered), 'utf8')) : null;
  if (answered && !Array.isArray(answered)) { releaseLaunchClaim(projectRoot, slug); throw redo('drive: --answered must name a JSON array of answers', 'Write the answers file as a JSON array of answers, then run drive again.'); }
  const run = opt.resume || opt.run || `${nowIso().replace(/[-:]/g, '')}-${slug}`;
  const runDir = join(projectRoot, '.scratch', 'wf', 'drive', run);
  // Inside the sandbox of a Codex shell command no agent can start: say so now, not after the first stage fails.
  const sandboxed = process.env.SDLC_CODEX_ENTRY ? null : sandboxProblem();
  if (sandboxed) { releaseLaunchClaim(projectRoot, slug); throw ask(`drive: ${sandboxed}`, 'The person approves this same command to run outside the sandbox of Codex (the approval prompt of the command, or a session with full access). Then run it again.'); }
  // On Codex, drive.detachDefault starts the run detached unless the person asked for the foreground.
  if (opt.detach || (!child && !opt.foreground && detachDefaultOf(projectRoot))) return detachDrive({ pos, opt, projectRoot, slug, run, runDir, pin: staged.pin });
  if (opt.resume && !existsSync(runDir)) throw redo(`drive: no earlier run ${run} in .scratch/wf/drive/`, 'Run drive again with no --resume to start a new run, or with the name of a run folder in .scratch/wf/drive/.');
  // The old carried list of the project moves into wf before the first stage reads its carried reds.
  // A line that names no open slice waits for the person; the drive goes on either way.
  if (existsSync(resolve(projectRoot, OLD_LIST))) {
    try {
      const m = await importCarried(projectRoot);
      if (m.placed.length || m.unplaced.length) process.stderr.write(`[drive ${run}] carried reds: imported ${m.placed.length} from ${OLD_LIST} onto their slices; ${m.unplaced.length} wait for the person (wf.mjs carried list)\n`);
    } catch (e) { process.stderr.write(`[drive ${run}] carried reds: the import of ${OLD_LIST} failed: ${e.message}\n`); }
  }
  // A work packet runs the reference of its pinned plugin version.
  const args = driveArgs({ projectRoot, referenceRoot: staged.pin ? join(staged.pin.skillDir, 'reference') : REFERENCE_ROOT, slug, run, staged, slice, answered, delegate: Boolean(opt.delegate), reviewFindings: Boolean(opt['review-findings']), fidelityMissing: opt['fidelity-missing'] ? String(opt['fidelity-missing']).split(',').map((k) => k.trim()).filter(Boolean) : null, planAhead: !opt['no-plan-ahead'], verifyBehind: !opt['no-verify-behind'], pairSlices: Boolean(opt['pair-slices']) });
  // The journal gets the end of this run whatever happens, so a watch of the run ends with it.
  // The last step of the driver writes the same line; a second end of one run appends nothing.
  const endRun = (stoppedAt, reason) => { try { appendRunEnd(projectRoot, slug, stoppedAt, Date.now(), { run, reason, agent: 'drive' }); } catch { /* the watch then ends by its own rules */ } };
  let r;
  try {
    r = await driveScript({
      source: readFileSync(staged.scriptPath, 'utf8'), args, cwd: projectRoot, runDir,
      resume: opt.resume ? readRun(runDir) : undefined,
      timeoutMs: opt['time-box'] ? Number(opt['time-box']) * 60_000 : undefined,
      say: (line) => process.stderr.write(`[drive ${run}] ${line}\n`),
    });
  } catch (e) {
    endRun('driver', `the driver stopped with an error: ${e.message}`);
    throw e;
  }
  endRun(r.result?.ok ? null : (r.result?.stoppedAt ?? 'driver'), r.result?.ok ? null : (r.result?.reason ?? 'the driver gave no outcome'));
  // The outcome stays on this machine for `status --brief`.
  try {
    const o = r.result ?? {};
    writeDriverOutcome(join(wfRoot(projectRoot), slug), { run, driver: 'yolo', host: 'codex', ok: Boolean(o.ok), status: o.ok ? 'done' : o.questions?.length ? 'waiting' : 'stopped', stoppedAt: o.stoppedAt ?? null, reason: o.reason ?? null, route: o.route ?? null, questions: Array.isArray(o.questions) ? o.questions.length : 0 });
  } catch { /* status --brief then shows the progress record only */ }
  out(opt.json ? { run, runDir, ...r } : { run, outcome: r.result, agents: r.totals.agents, failed: r.totals.failed, usage: r.totals.usage });
  return r.result && r.result.ok ? 0 : 3;
}

/** `drive --detach`: the driver and its watch run as their own processes, and this command returns. */
function detachDrive({ pos, opt, projectRoot, slug, run, runDir, pin }) {
  if (opt.resume && !existsSync(runDir)) throw redo(`drive: no earlier run ${run} in .scratch/wf/drive/`, 'Run drive again with no --resume to start a new run, or with the name of a run folder in .scratch/wf/drive/.');
  const self = fileURLToPath(import.meta.url);
  const pass = ['answered', 'time-box', 'fidelity-missing'].filter((k) => opt[k] != null).flatMap((k) => [`--${k}`, k === 'answered' ? resolve(String(opt[k])) : String(opt[k])]);
  const bools = ['delegate', 'review-findings', 'take-over'].filter((k) => opt[k]).map((k) => `--${k}`);
  const driveArgv = [self, 'drive', projectRoot, ...pos.slice(1), ...pass, ...bools, ...(opt.resume ? ['--resume', run] : ['--run', run]), '--json'];
  const thread = opt['no-watch'] ? null : (opt.thread ?? sessionThread());
  const watchArgv = opt['no-watch'] ? null : [join(PLUGIN_ROOT, 'scripts', 'yolo-watch.mjs'), projectRoot, slug, ...(thread ? ['--queue', thread] : ['--max-minutes', '1440'])];
  const r = startDetached({ projectRoot, slug, run, driveArgv, watchArgv, thread });
  const view = `wf.mjs progress watch ${word(projectRoot)} ${slug}`;
  if (opt.json) out({ ok: true, ...r, view, ...(pin ? { pin } : {}) });
  else {
    if (pin?.newer) out(`plugin: this packet runs ${pin.version}; ${pin.newer} is installed and applies at the next packet.`);
    if (pin?.pinLost) out(`plugin: the copy of ${pin.pinLost} was gone, so this packet now runs ${pin.version}.`);
    out(`drive: run ${r.run} started (pid ${r.pid}). Its records are in ${r.runDir}`);
    out(thread ? `watch: started (pid ${r.watchPid}). It sends the news of the run to this session (${thread}): end your turn, and handle each watch message as yolo/_commentary.md says.`
      : r.watchPid ? `watch: started (pid ${r.watchPid}), but this command names no Codex session (CODEX_THREAD_ID is not set), so no news is sent. Look at the run with the view below.`
        : 'watch: none (--no-watch)');
    out(`view: ${view}`);
  }
  return 0;
}

/**
 * The offer of a standing answer after an answer of the person to a standing key, or null. It is
 * said on stderr (a warning of the MCP call), and its calls come back as `next` of the JSON.
 */
function standingOfferNote(root, key) {
  let offer = null;
  try { offer = standingOffer(root, key); } catch { offer = null; }
  if (offer) process.stderr.write(`wf.mjs: standing-offer: ${offer.key}: ask the person once: "${offer.offer}" On yes: standing set ${offer.key} --answer "${offer.answer}" --by person; on no: standing decline ${offer.key}\n`);
  return offer;
}

/**
 * The standing answers to migrate on this run, or null: never for an agent (WF_ACTOR) and never
 * while a driver of the project runs, so no run is interrupted; once marked, never again.
 */
function standingMigrateOf(projectRoot) {
  // The main session calls through the MCP server as `session`; any other actor is an agent of a run.
  const actor = String(process.env.WF_ACTOR ?? '').trim();
  if (actor && actor !== 'session') return null;
  try {
    if (readStanding(projectRoot).migrated) return null;
    const base = wfRoot(projectRoot);
    if (!existsSync(base)) return null;
    if (readdirSync(base, { withFileTypes: true }).some((e) => e.isDirectory() && !e.name.startsWith('.') && driverLive(join(base, e.name), e.name))) return null;
    return standingMigration(projectRoot);
  } catch { return null; }
}

// ---------------------------------------------------------------- dispatch

/** The route.confirm setting of the project: 'all' (the default) or 'build-only'. */
function routeConfirmOf(projectRoot) {
  try { return JSON.parse(readFileSync(join(projectRoot, '.ai', 'sdlc-config.json'), 'utf8'))?.route?.confirm === 'build-only' ? 'build-only' : 'all'; } catch { return 'all'; }
}

async function runDispatch(pos, opt) {
  const [root, ...tokens] = pos;
  if (!root) throw usage('dispatch: <root> is required');
  const safe = tokens.map((t) => (t === UNSAFE || SAFE_TOKEN.test(t) ? t : UNSAFE));
  const projectRoot = resolve(root);
  // An interactive /wf (no WF_ACTOR: the person's own command, on every host) is an interaction
  // of the person: it ends an away window and starts the since-away view (lib/presence.mjs).
  if (!String(process.env.WF_ACTOR ?? '').trim() && existsSync(join(projectRoot, '.ai'))) {
    try { notePerson(projectRoot); } catch { /* a note that cannot be written never stops the dispatch */ }
  }
  // The dispatch commits nothing and fetches nothing: a records commit pushes in the background,
  // and the pull runs at a claim or take-over, at `records sync` and at `msg list`.
  const r = dispatch(loadRegistry(PLUGIN_ROOT), safe, diskFacts(projectRoot), { host: opt.host ?? null });
  const linked = linkedProject(projectRoot);
  const layer = layerOf(projectRoot);
  const target = linked || layer ? slugAtDispatch(projectRoot, r, safe) : null;
  // The folder of the workflow that the call names, status too: every reference path is in it.
  const wfSlug = slugAtDispatch(projectRoot, r, safe, { reads: true });
  r.wfDir = wfSlug ? workflowDir(projectRoot, wfSlug) : null;
  // One records line, or none when all is well: the owner of the workflow, the last
  // push, and the last flush of the GitHub layer.
  // A call of the MCP server only reads (SDLC_MCP_READ=1): no claim, no pull, no rebuild, nothing in the background.
  const readOnly = process.env.SDLC_MCP_READ === '1';
  const rec = recordsLine(projectRoot, { target: linked ? target : null, host: opt.host ?? null, claim: !readOnly });
  r.records = rec.line;
  // The registry is generated in the clone: a pull at the claim that moved a folder rebuilds it.
  if (rec.pulled) await reconcileIndex(projectRoot);
  // The open workflows whose branch is merged: the person is asked whether to close each one.
  // A PR answer older than the cache time is checked in the background, for the next call.
  const stale = [];
  r.closeAsk = closeCandidates(projectRoot, await scanWorkflowIndexes({ projectRoot }), { offline: true, stale });
  r.standingMigrate = standingMigrateOf(projectRoot);
  if (stale.length && !readOnly) closeCheckInBackground(projectRoot);
  // A repo with no .ai/ folder runs the setup before the key. Status and the router only read.
  r.firstRun = Boolean(r.key && r.key !== 'status' && needsSetup(projectRoot));
  // A new intake: whether a well-defined job of up to two slices takes the small path with no
  // path question, and the branch its commits go on (lib/small-path.mjs).
  if (r.key === 'intake' && r.branch && ['default', 'resume-brief'].includes(r.branch.branch)) r.smallPath = smallPathAt(projectRoot, r.branch.branch);
  // The queued GitHub edits and the person's comments on the issue of the workflow come in the
  // background, so the call does not wait on the network.
  if (!readOnly && layer && (target || readOutbox().length)) flushInBackground(target ? [projectRoot, target] : []);
  r.skillDir = SKILL_DIR;
  // The contracts that this call reads before its reference (SKILL.md, Role).
  r.contracts = contractsFor({ key: r.reference === 'reference/route.md' ? null : r.key, references: [r.reference, r.branch?.reference].filter(Boolean), host: opt.host ?? null, talk: talkOpen(r.wfDir), shortBase: shortBaseOn() });
  if (opt.json) { out({ ...r, line: dispatchLine(r, safe) }); return 0; }
  const lines = [dispatchLine(r, safe)];
  if (r.reason) lines.push(`reason: ${r.reason}`);
  if (r.firstInput) lines.push(`first-input: ${r.firstInput}`);
  if (r.branch) lines.push(branchLine(r.branch));
  if (r.smallPath) lines.push(smallPathLine(r.smallPath));
  lines.push(contractsLine(r.contracts));
  if (r.hostNote) lines.push(`host-note: ${r.hostNote}`);
  if (r.aliasOf) lines.push(`alias-of: ${r.aliasOf}`);
  // A mode that moved: typed by the person, it warns once; read from a stored command, it says nothing.
  if (r.modeAlias) lines.push(`alias-of: ${r.modeAlias.to} (${r.modeAlias.stored ? 'stored: say nothing' : `typed: ${r.modeAlias.from} moved`})`);
  if (r.nextOf) lines.push(`next-of: ${r.nextOf} → /wf ${r.tokens.join(' ')}${r.nextReason ? ` (${r.nextReason})` : ''}`);
  for (const s of r.subkeys ?? []) lines.push(`sub-key: ${r.key} ${s.name} → ${s.reference}`);
  for (const c of r.closeAsk) lines.push(`close-ask: ${c.slug} (${c.reason})`);
  if (r.standingMigrate) lines.push(`standing-migrate: ${r.standingMigrate.keys.map((k) => `${k.key}${k.conflict ? ' (workflows disagree)' : ''}`).join(', ')}: before the key, ask once per "Migration" in "Standing answers" of reference/_gate-question.md (wf_query { "op": "standing list" })`);
  if (r.firstRun) lines.push('first-run: reference/setup.md');
  // The router asks less when the project set route.confirm to build-only.
  if (r.reference === 'reference/route.md' && routeConfirmOf(projectRoot) === 'build-only') lines.push('route-confirm: build-only');
  // The one folder of the workflow: each `<wf-dir>/` path of a reference is in it.
  if (r.wfDir) lines.push(`wf-dir: ${r.wfDir}`);
  // The folder of the skill: a sub-agent gets it in its prompt, so it never searches for wf.mjs.
  lines.push(`skill-dir: ${r.skillDir}`);
  if (r.records) lines.push(r.records);
  out(lines.join('\n'));
  return 0;
}

// ---------------------------------------------------------------- status


// A record by its old file name, in either layout.
const frontmatterOf = (dir, name) => frontmatterOfDoc(dir, name);


function statusText(s) {
  if (s.error) return s.error;
  if (s.workflows) {
    if (!s.workflows.length) return 'No workflows found. Start one with `/wf intake <description>`.';
    const rows = s.workflows.map((w) => [w.slug, w.group, `${w.status ?? '?'}${w.stale ? ' (stale)' : ''}`, w.stage ?? '-', w.next ?? '-'].join('\t'));
    const runs = s.workflows.filter((w) => w.progress && w.progress.state !== 'done').map((w) => `${w.slug}: ${progressLine(w.progress)}`);
    // What changed since the person's last interaction on this computer comes first.
    const away = sinceAwayText(s.sinceAway);
    return [...(away ? [away, ''] : []), 'slug\tgroup\tstatus\tstage\tnext', ...rows, ...(runs.length ? ['', ...runs] : [])].join('\n');
  }
  const lines = [`${s.workflow.slug}: ${s.workflow.status} at ${s.workflow.stage ?? '-'}`];
  if (s.workflow.progress) lines.push(`run: ${progressLine(s.workflow.progress)}`);
  for (const st of s.stages) if (st.present) lines.push(`  ${st.file}\t${st.status ?? '-'}`);
  for (const sl of s.slices) lines.push(`  slice ${sl.slice}\t${SLICE_STAGES.map(([k]) => `${k}=${sl[k] ?? '-'}`).join(' ')}${sl.result ? ` result=${sl.result}${sl.convergence ? ` convergence=${sl.convergence}` : ''}` : ''}`);
  const c = s.carried;
  for (const e of c?.owed ?? []) lines.push(`  ${e.kind === 'pass' ? 'pass' : 'carried red'} owed by ${e.slice}: ${e.name} (from ${e.from}: ${e.reason})`);
  for (const e of c?.out ?? []) lines.push(`  carried red out of ${e.slice}: ${e.name} to ${e.to} (${e.reason})`);
  for (const e of c?.base ?? []) lines.push(`  red at the base of ${e.slice}: ${e.name}`);
  for (const e of c?.known ?? []) lines.push(`  known red of ${e.slice}: ${e.name} (${e.reason})`);
  // Why the last run stopped: what, why, and the next action.
  for (const l of s.stopped?.lines ?? []) lines.push(`  ${l}`);
  lines.push(`next: ${s.next.invocation ?? '-'}`);
  return lines.join('\n');
}


// ---------------------------------------------------------------- index

export { INDEX_HEADER };

const rowOf = (fm, slug) => [slug, fm.status ?? '', fm['workflow-type'] ?? 'standard', fm.branch ?? '', fm['updated-at'] ?? ''].join('\t');

function parseIndex(text) {
  const rows = new Map();
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    rows.set(line.split('\t')[0], line);
  }
  return rows;
}

/** The worktree checkout of each local branch: a prototype's workflow lives in its worktree. */
function worktreesByBranch(root) {
  const r = spawnSync('git', ['worktree', 'list', '--porcelain'], { cwd: root, encoding: 'utf8' });
  const map = new Map();
  if (r.status !== 0) return map;
  let path = null;
  for (const line of r.stdout.split(/\r?\n/)) {
    if (line.startsWith('worktree ')) path = line.slice(9);
    else if (line.startsWith('branch refs/heads/') && path) map.set(line.slice(18), path);
  }
  return map;
}

/** Rebuild INDEX.md. Pure apart from its reads; `write` writes the file when it changed. */
export async function reconcileIndex(root, { write = true } = {}) {
  const file = join(wfRoot(root), 'INDEX.md');
  const existed = existsSync(file);
  const before = existed ? readFileSync(file, 'utf8') : '';
  const old = parseIndex(before);
  const rows = new Map();
  const reserved = reservedWords(loadRegistry(PLUGIN_ROOT));
  const invalid = [];
  for (const w of await scanWorkflowIndexes({ projectRoot: root })) {
    if (w.classification !== 'invalid') { rows.set(w.directorySlug, rowOf(w.frontmatter, w.directorySlug)); continue; }
    // A folder whose 00-index.md does not parse keeps the row it had: only a missing folder loses its row.
    invalid.push({ slug: w.directorySlug, reason: w.invalidReason });
    if (old.has(w.directorySlug)) rows.set(w.directorySlug, old.get(w.directorySlug));
  }
  // A prototype row stays while its branch has a worktree that holds the workflow.
  const trees = worktreesByBranch(root);
  for (const [slug, line] of old) {
    if (rows.has(slug)) continue;
    const [, , type, branch] = line.split('\t');
    const tree = type === 'prototype' && branch ? trees.get(branch) : null;
    const fm = tree ? frontmatterOf(workflowDir(tree, slug), INDEX_NAME) : null;
    if (fm) rows.set(slug, rowOf(fm, slug));
  }
  const sorted = [...rows.keys()].sort((a, b) => a.localeCompare(b));
  const text = `${[INDEX_HEADER, ...sorted.map((s) => rows.get(s))].join('\n')}\n`;
  const added = sorted.filter((s) => !old.has(s));
  const removed = [...old.keys()].filter((s) => !rows.has(s));
  const updated = sorted.filter((s) => old.has(s) && old.get(s) !== rows.get(s));
  const changed = text !== before.replace(/\r\n/g, '\n');
  // The whole file goes in one rename, so a reader never sees a part of it.
  if (write && changed && (rows.size || existed)) writeFileAtomic(file, text);
  return {
    bootstrapped: !existed && rows.size > 0, changed, count: rows.size, added, removed, updated, invalid,
    reserved: sorted.filter((s) => reserved.has(s)),
  };
}

/**
 * Update or add the row of one workflow in INDEX.md from its index, and keep the header and the
 * sort. With no INDEX.md yet, it rebuilds the whole file. A workflow with no readable index leaves
 * the file as it is. Returns `{ changed }`.
 */
export async function refreshIndexRow(root, slug) {
  const file = join(wfRoot(root), 'INDEX.md');
  if (!existsSync(file)) return { changed: (await reconcileIndex(root)).changed };
  const fm = frontmatterOf(join(wfRoot(root), slug), INDEX_NAME);
  if (!fm) return { changed: false };
  // The file is read under its lock, just before the new text is made: two sessions that
  // refresh other rows at once both keep their row.
  return withFileLock(file, () => {
    const before = readFileSync(file, 'utf8');
    const rows = parseIndex(before);
    rows.set(slug, rowOf(fm, slug));
    const sorted = [...rows.keys()].sort((a, b) => a.localeCompare(b));
    const text = `${[INDEX_HEADER, ...sorted.map((s) => rows.get(s))].join('\n')}\n`;
    if (text === before.replace(/\r\n/g, '\n')) return { changed: false };
    writeFileAtomic(file, text);
    return { changed: true };
  });
}

/** The commands that change the index of a workflow: their success refreshes its INDEX.md row. */
function indexChanged(cmd, pos) {
  if (cmd !== 'record' || !pos[1] || !pos[2]) return false;
  const [verb, , , ...rest] = pos;
  if (verb === 'stage-done') return true;
  if (verb === 'set') return recordName(rest[0] ?? '') === INDEX_NAME;
  // A put with no names puts every draft, so the index may be one of them.
  if (verb === 'put') return !rest.length || rest.some((p) => recordName(p.split(/[\\/]/).pop()) === INDEX_NAME);
  return false;
}

function indexText(r) {
  const lines = [];
  if (r.bootstrapped) lines.push(`Bootstrapped .ai/workflows/INDEX.md with ${r.count} workflows.`);
  else if (r.changed) lines.push(`Reconciled INDEX.md: ${r.added.length} added, ${r.removed.length} removed, ${r.updated.length} updated.`);
  for (const s of r.removed) lines.push(`Removed stale row: ${s} (directory missing).`);
  for (const w of r.invalid) lines.push(`Workflow ${w.slug} has an unreadable 00-index.md (${w.reason}); its row is kept as it was.`);
  for (const s of r.reserved) lines.push(`Slug ${s} is a /wf command word, so a /wf form that names it as a command does not reach it.`);
  return lines.join('\n') || 'INDEX.md is in sync.';
}

// ---------------------------------------------------------------- cost

function costText(agg) {
  if (!agg) return 'No cost ledger.';
  const ctx = contextText(agg.contexts);
  if (agg.note) return [agg.note, ...ctx].join('\n');
  const head = 'key\tturns\tsubagents\tinput\toutput\tcache-read\tcache-write\texternal-in\texternal-out';
  const line = (k, a) => [k, a.turns, a.subagents, a.input, a.output, a.cacheRead, a.cacheWrite, a.externalInput, a.externalOutput].join('\t');
  return [head, ...Object.entries(agg.byKey).map(([k, a]) => line(k, a)), line('total', agg.total), ...ctx].join('\n');
}

/** The stage contexts: the median start, peak and carry-in prompt of each key's stage runs. */
function contextText(contexts) {
  if (!contexts) return [];
  const line = (k, c) => [k, c.runs, c.start, c.peak, c.carryIn, c.maxPeak].join('\t');
  return ['', 'stage context (median prompt tokens)', 'key\truns\tstart\tpeak\tcarry-in\tmax-peak',
    ...Object.entries(contexts.byKey).map(([k, c]) => line(k, c)), line('all', contexts.total)];
}

// ---------------------------------------------------------------- stamp


const yamlScalar = (v) => (typeof v === 'string' ? (v === '' || /[:#\-[\]{},&*!|>'"%@`]|^\s|\s$|^(true|false|null|\d)/.test(v) ? JSON.stringify(v) : v) : JSON.stringify(v));

export function stampOf(type, { slug = '<slug>', slice = null, now = nowIso() } = {}) {
  const schema = schemaOf();
  const def = defOfType(schema, type);
  if (!def) throw redo(`stamp: no artifact type ${type} in the schema`, 'Run stamp again with an artifact type of schemas/frontmatter.schema.json.');
  const lines = ['---'];
  for (const key of def.required ?? []) {
    const p = resolveRef(schema, def.properties?.[key] ?? {});
    const ptype = Array.isArray(p.type) ? p.type[0] : p.type;
    let value;
    let note = '';
    if (key === 'schema') value = 'sdlc/v1';
    else if (key === 'type') value = type;
    else if (key === 'slug') value = slug;
    else if ((key === 'slice-slug' || key === 'slice') && slice) value = slice;
    else if (/-at$/.test(key)) value = now;
    else if (p.const !== undefined) value = p.const;
    else if (p.enum) { value = p.enum[0]; note = `  # one of: ${p.enum.join(' | ')}`; }
    else if (ptype === 'array') value = [];
    else if (ptype === 'integer' || ptype === 'number') value = 0;
    else if (ptype === 'boolean') value = false;
    else if (ptype === 'object') value = {};
    else value = '';
    const text = Array.isArray(value) ? '[]' : value && typeof value === 'object' ? '{}' : yamlScalar(value);
    lines.push(`${key}: ${text}${note}`);
  }
  lines.push('---');
  return lines.join('\n');
}

// ---------------------------------------------------------------- decide

// `--slice slug-wide` is no slice: the entry is scoped to the whole workflow, as in the file form.
/**
 * A new steer that says what a live steer says is refused, with the steer it repeats: the same key in
 * another scope, or most of the same words, here or in the list steers of a packet. --replaces names
 * the steer it takes the place of; --not-similar says it is new. A steer whose words are live in two
 * other packets of the list is refused: one list steer, or one rule of the list, says it once.
 */
function refuseRepeatedSteer(dir, slug, opt) {
  const text = String(opt.answer ?? '');
  const pk = packetOfWorkflow(dir);
  if (pk && !opt.list) {
    const copies = copiesInList(pk, text);
    if (copies.length >= COPY_LIMIT - 1) throw refuse(`decide add: the same steer is live in ${copies.length} other packets of ${pk.source} (${copies.slice(0, 5).join(', ')}): a third copy is a list steer`, agentFix(`Say it once for the list: decide add . ${pk.source} --list ${pk.source} --kind steer --answer "<the steer>" (what to build), or rule add . --list ${pk.source} --text "<the rule>" (how the work runs); then end the copies with decide end.`));
  }
  if (opt.replaces || opt['not-similar']) return;
  const pool = [...decisionsOf(dir).map((e) => ({ ...e, from: slug })), ...listSteersOf(pk).map((e) => ({ ...e, id: `${pk.source}:${e.id}`, from: `list ${pk.source}` }))];
  const hits = similarSteers(pool, { key: null, text });
  if (hits.length) throw refuse(`decide add: the steer repeats ${hits.map((h) => `${h.id}${h.key ? ` [${h.key}]` : ''} (${h.why})`).join(', ')}`, agentFix(`When it takes the place of that steer, run it again with --replaces ${hits[0].id.includes(':') ? '<the id>' : hits[0].id}; when it says something new, run it again with --not-similar.`));
}

const scopeOf = (opt) => ({ packet: opt.packet, slice: opt.slice && opt.slice !== 'slug-wide' ? opt.slice : undefined, files: opt.files });

/** The roster states of a slice that is no longer worked on. */
const CLOSED_SLICES = new Set(['complete', 'completed', 'skipped', 'dropped', 'done']);

/**
 * The default JSON of `status <slug>`: the count of the slices by roster state, and the rows of
 * the open slices only. `--full` gives the row of every slice.
 */
function statusSummary(s) {
  if (!Array.isArray(s?.slices)) return s;
  const counts = {};
  for (const r of s.slices) { const k = r.roster ?? 'none'; counts[k] = (counts[k] ?? 0) + 1; }
  const open = s.slices.filter((r) => !CLOSED_SLICES.has(String(r.roster ?? '')));
  return { ...s, sliceCounts: counts, slices: open, ...(open.length < s.slices.length ? { slicesNote: `${s.slices.length - open.length} closed slices are counted, not listed: status --full lists every slice` } : {}) };
}

/** The characters of a default `decide list`: the newest entries that fit. */
export const DECIDE_LIST_BUDGET = 12_000;

/** The ids that a `decide add --file` added, superseded and settled. */
function addedSummary(rows) {
  return { added: rows.map((r) => r.entry.id), superseded: rows.flatMap((r) => r.superseded), settled: rows.filter((r) => r.settled).map((r) => r.entry.key) };
}

/** Ids that follow each other as `D-012..D-056 (45)`, else the list. */
function idRun(ids) {
  const n = (id) => Number(String(id).replace(/\D/g, ''));
  if (ids.length > 2 && ids.every((id, i) => !i || n(id) === n(ids[i - 1]) + 1)) return `${ids[0]}..${ids.at(-1)} (${ids.length})`;
  return ids.length > 2 ? `${ids.join(', ')} (${ids.length})` : ids.join(', ');
}

const addedText = (sum) => [`added ${idRun(sum.added)}`, ...(sum.superseded.length ? [`superseded ${idRun(sum.superseded)}`] : []), ...(sum.settled.length ? [`settled ${sum.settled.join(', ')}`] : [])].join('; ');


// The running agent that waits: the newest agent-start of the journal for the stage and the
// slice. The waiting line takes its run and its seq, so a watch that emits from a seq sends it.
function waitingAgent(journal, stage, slice) {
  let lines = [];
  try { lines = parseJsonLines(readFileSync(journal, 'utf8')).lines; } catch { /* no journal: the line names the stage only */ }
  const start = lines.findLast((l) => {
    if (!l || l.event !== 'agent-start') return false;
    const at = stageOf(l);
    return (!stage || at.stage === stage) && (!slice || at.slice === slice);
  });
  const pick = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return start
    ? pick({ run: start.run, seq: start.seq, agent: start.agent, phase: start.phase, stage: stageOf(start).stage, slice: stageOf(start).slice })
    : pick({ stage, slice });
}

// The held line of a question: news for the watch of the live run, never a gate. A journal with no
// run, or whose newest run has ended, gets no line: no watch reads it, and a line after the run
// end would read as a run that still runs.
function heldLine(projectRoot, slug, q) {
  try {
    const journal = journalPath(projectRoot, slug);
    if (!existsSync(journal)) return;
    const last = parseJsonLines(readFileSync(journal, 'utf8')).lines.findLast((l) => l && typeof l === 'object');
    if (!last || last.event === 'run-end') return;
    const who = waitingAgent(journal, q.stage, q.slice ?? null);
    appendJournalLine(journal, null, { ...who, event: 'held', fields: JSON.stringify({ keys: [q.key], key: q.key, question: q.question, ...(q.blocks?.length ? { blocks: q.blocks } : {}) }) });
  } catch { /* the hold stands: the look-in and decide list still name it */ }
}

/** A held question in `decide list --json`: no id yet, state held. */
const heldBrief = (q) => Object.fromEntries(Object.entries({
  key: q.key, state: 'held', question: q.question, stage: q.stage ?? null, slice: q.slice ?? null,
  options: q.options, recommended: q.recommended, blocks: q.blocks, 'held-at': q['held-at'],
}).filter(([, v]) => v !== undefined && v !== null && !(Array.isArray(v) && !v.length)));

/** A held question in the text of `decide list`. */
function heldListLine(q) {
  const where = [q.stage ? `stage=${q.stage}` : null, q.slice ? `slice=${q.slice}` : null, q.blocks?.length ? `blocks=${q.blocks.join(',')}` : null].filter(Boolean).join(' ');
  return `HELD [${q.key}] ${clip(q.question ?? '', 100)} (held for the person${q['held-at'] ? ` since ${q['held-at']}` : ''}${where ? `; ${where}` : ''}; decide wait --key ${q.key})`;
}

export function runDecide(pos, opt) {
  const [verb, root, slug0, arg] = pos;
  if (!verb || !root || !slug0) throw usage('decide: <add|list|answered|end|tidy|hold|wait|drop|import> <root> <slug> are required');
  let slug = slug0;
  let dir = join(wfRoot(resolve(root)), slug);
  if (!existsSync(dir)) throw noFolder(`decide: no workflow folder ${dir}`, root);
  switch (verb) {
    case 'add': {
      // A brainstorm with a list: --packet <key> writes into the store of that packet once it is
      // open, and --list makes a list steer, which binds every packet of the list that is not done.
      if (opt.list && !opt.file) {
        // --list <brainstorm>: the entry goes into the store of that brainstorm, from any workflow.
        if (opt.list === true || !existsSync(join(wfRoot(resolve(root)), String(opt.list), 'work', 'index.md'))) throw refuse(`decide add --list: ${opt.list === true ? 'no brainstorm named' : `${opt.list} has no list`}: a list steer is a steer of the brainstorm whose list it binds`, agentFix('Run it again with --list <the slug of the brainstorm whose list it binds>, or with no --list for a steer of this workflow.'));
        slug = String(opt.list); dir = join(wfRoot(resolve(root)), slug);
        if ((opt.kind ?? 'steer') !== 'steer') throw refuse('decide add --list: a list entry is a steer', agentFix('Run it again with --kind steer, or with no --list.'));
        if (opt.packet || opt.slice) throw refuse('decide add --list: a list steer binds the whole list: it names no packet or slice', agentFix('Run it again with no --packet and no --slice.'));
        opt = { ...opt, kind: 'steer' };
      }
      const isList = existsSync(join(dir, 'work', 'index.md'));
      const packets = opt.packet ? String(opt.packet).split(',').map((s) => s.trim()).filter(Boolean) : [];
      if (isList && packets.length >= COPY_LIMIT) throw refuse(`decide add: one steer for ${packets.length} packets is a list steer, not ${packets.length} copies`, agentFix(`Run it again as one list steer: decide add . ${slug} --list ${slug} --kind steer --answer "<the steer>". For how the work runs, a rule of the list: rule add . --list ${slug} --text "<the rule>".`));
      if (isList && packets.length === 1 && !opt.file) {
        const p = listPackets(dir).find((x) => x.key === packets[0] || x.slug === packets[0]);
        const home = p ? join(wfRoot(resolve(root)), p.slug) : null;
        if (home && frontmatterOfDoc(home, INDEX_NAME)) {
          // The packet is open: its own store is the one place its stages read.
          process.stderr.write(`wf.mjs: decide add: ${p.key} is open: the entry goes into its own store (${p.slug})\n`);
          slug = p.slug; dir = home; opt = { ...opt, packet: undefined };
        }
      }
      if (opt.file) {
        // Every answer of a file in one call: [{ key, question, answer, by, kind, stage, slice, files }].
        const doc = JSON.parse(readFileSync(resolve(opt.file), 'utf8'));
        const list = Array.isArray(doc) ? doc : doc.answers ?? doc.decisions ?? [];
        if (!list.length) throw redo(`decide add: ${opt.file} holds no answers`, 'Write the answers into the file as a JSON array, or give one answer with --answer, then run decide add again.');
        // --by is the default of the entries with no by, but never the person: each entry by the person says so.
        if (opt.by === 'person') process.stderr.write('wf.mjs: --by person is not a default of a file: each entry by the person names by: person itself; the entries with no by are by stage\n');
        const defaults = { by: opt.by && opt.by !== 'person' ? opt.by : null, stage: opt.stage ?? null, kind: opt.kind ?? null, cls: opt.class ?? null };
        // Each entry is proven on its own, and the call writes all of them or none.
        checkDecideAll(dir, list, defaults, { root: resolve(root) });
        const rows = list.map((a) => decideAdd(dir, a, { ...defaults, root: resolve(root) }));
        for (const k of new Set(rows.filter((x) => x.entry?.by === 'person').map((x) => x.entry.key))) standingOfferNote(resolve(root), k);
        // What changed, not the store: the ids added, superseded and settled (--full: each entry).
        if (opt.full) out(opt.json ? rows : rows.flatMap((r) => [decisionLine(r.entry), ...r.superseded.map((id) => `supersedes ${id}`), ...(r.settled ? [`settled ${r.entry.key}`] : [])]).join('\n'));
        else { const sum = addedSummary(rows); out(opt.json ? compact(sum) : addedText(sum)); }
        return 0;
      }
      refuseNoteToDoneSlice(dir, { kind: opt.kind, slice: opt.slice });
      refuseStageAnswerToHeld(dir, { key: opt.key, kind: opt.kind, by: opt.by });
      refuseUncoveredStandingEntry(dir, { key: opt.key, answer: opt.answer, by: opt.by }, resolve(root));
      if (opt.kind === 'steer') refuseRepeatedSteer(dir, slug, opt);
      const r = addDecision(dir, {
        kind: opt.kind, key: opt.key, question: opt.question, answer: opt.answer, by: opt.by,
        ...(opt.witness ? { witness: String(opt.witness) } : {}),
        scope: opt.list ? { list: slug } : scopeOf(opt), stage: opt.stage, source: opt.source, class: opt.class,
        replaces: opt.replaces ? String(opt.replaces).split(',').map((s) => s.trim()).filter(Boolean) : [],
        rewrote: opt.rewrote ? String(opt.rewrote).split(',').map((s) => s.trim()).filter(Boolean) : [],
      }, { root: resolve(root) });
      // Each record that names a superseded entry gets a marker that names the new one.
      const marked = markSuperseded(dir, r.superseded, r.entry.id);
      const settled = !['steer', 'note', 'settled'].includes(r.entry.kind) && settleQuestion(dir, r.entry.key);
      // A list steer binds the packets whose build is running from their next stage: tell them now.
      const told = opt.list ? tellBuilding(dir, { text: `A new list steer of ${slug} binds this packet from its next stage: ${r.entry.id}${r.entry.key ? ` [${r.entry.key}]` : ''}: ${String(r.entry.answer).slice(0, 300)}`, key: `list-steer-${r.entry.id}` }) : [];
      // An answer of the person to a standing key: the offer of a standing answer, when it is due.
      const offer = r.entry.by === 'person' ? standingOfferNote(resolve(root), r.entry.key) : null;
      out(opt.json ? { ...(opt.full ? { ...r, marked, settled, told } : compact({ id: r.entry.id, key: r.entry.key, superseded: r.superseded, marked, settled: Boolean(settled), ...(told.length ? { told } : {}) })), ...(offer ? { next: offer.next } : {}) } : [decisionLine(r.entry), ...r.superseded.map((id) => `supersedes ${id}`), ...marked.map((n) => `marked ${n}`), ...(settled ? [`settled ${r.entry.key}`] : []), ...(told.length ? [`told the running build of ${told.join(', ')}`] : [])].join('\n'));
      return 0;
    }
    case 'list': {
      const all = decisionsOf(dir, { all: Boolean(opt.all) });
      // The questions held for the person are in the index until they are answered: the list shows
      // each one with state held, so a search of the list for a held key finds it. A read of kinds
      // or of one author is a read of entries only.
      let held = opt.kind || opt.by ? [] : heldQuestions(dir);
      if (opt.slice && opt.slice !== 'slug-wide') held = held.filter((q) => !q.slice || q.slice === opt.slice);
      if (opt.id) { const ids = new Set(String(opt.id).split(',').map((s) => s.trim()).filter(Boolean)); held = held.filter((q) => ids.has(q.key)); }
      let rows = opt.all ? all : liveDecisions(all, scopeOf(opt), { by: opt.by, kind: opt.kind });
      // --rules: the standing rules of the project come first, so one command gives an agent
      // every rule that binds it.
      let rules = opt.rules ? readRules(resolve(root), { slug }) : [];
      // --id D-1,D-2: those entries, live or not. --grep <text>: the entries whose key, question
      // or answer holds the text (a regular expression, any case), the rules too: what an agent
      // piped the list through rg for.
      if (opt.id) { const ids = new Set(String(opt.id).split(',').map((s) => s.trim()).filter(Boolean)); rows = decisionsOf(dir, { all: true }).filter((e) => ids.has(e.id) || ids.has(e.key)); }
      if (opt.grep) {
        let re;
        try { re = new RegExp(String(opt.grep), 'i'); } catch { re = new RegExp(String(opt.grep).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); }
        rows = rows.filter((e) => re.test(`${e.key ?? ''}\n${e.question ?? ''}\n${e.answer ?? ''}`));
        rules = rules.filter((r) => re.test(`${r.key ?? ''}\n${r.text ?? ''}`));
        held = held.filter((q) => re.test(`${q.key ?? ''}\n${q.question ?? ''}`));
      }
      // --since <id>: only the entries that are newer, for an agent that reads the list again while it works.
      if (opt.since) {
        const num = (id) => Number(String(id ?? '').replace(/\D/g, '')) || 0;
        const mark = all.find((e) => e.id === opt.since)?.at ?? null;
        rows = rows.filter((e) => num(e.id) > num(opt.since));
        rules = mark ? rules.filter((r) => String(r.at ?? '') > String(mark)) : [];
      }
      // --limit n: the newest n entries.
      let dropped = 0;
      const limit = opt.limit !== undefined ? Math.max(0, Number(opt.limit) || 0) : null;
      if (limit !== null && rows.length > limit) { dropped = rows.length - limit; rows = rows.slice(rows.length - limit); }
      // The default is a short line (or a short entry) each, the newest that fit the budget;
      // --full gives every field of every entry.
      if (!opt.full) {
        const fit = fitLines(rows.map((e) => (opt.json ? JSON.stringify(decisionBrief(e)) : decisionShort(e))), DECIDE_LIST_BUDGET, { fromEnd: true });
        dropped += fit.more;
        rows = rows.slice(fit.more);
      }
      const tell = `${dropped} older entries not shown: narrow with --slice, --kind or --since <id>, page with --limit n, or read every field with --full`;
      if (opt.json) {
        if (dropped) process.stderr.write(`wf.mjs: ${tell}\n`);
        const list = [...(opt.full ? rows : rows.map(decisionBrief)), ...held.map(heldBrief)];
        out(opt.rules ? { rules, decisions: list } : list);
        return 0;
      }
      const lines = [...rules.map((r) => [`RULE ${ruleLine(r)} (project rule)`, ruleCheckLine(r)].filter(Boolean).join('\n  ')),...(dropped ? [tell] : []), ...rows.map(opt.full ? decisionLine : decisionShort), ...held.map(heldListLine)];
      out(lines.length ? lines.join('\n') : opt.since ? `no entries after ${opt.since}` : 'no decisions');
      return 0;
    }
    case 'end': {
      if (!arg) throw usage('decide end: <id> is required');
      // Several entries in one call (one confirmation of the person): D-1,D-2, and <slug>:D-n for
      // an entry of another workflow of the project. Each is checked before any is ended.
      const items = String(arg).split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
        const m = /^(?:(.+):)?(D-\d+)$/.exec(x);
        if (!m) throw usage(`decide end: ${x} is not an id: give D-n, or <slug>:D-n for another workflow`);
        const other = m[1] && m[1] !== slug ? join(wfRoot(resolve(root)), m[1]) : dir;
        if (!existsSync(other)) throw noFolder(`decide end: no workflow ${m[1]}`, root);
        return { slug: m[1] ?? slug, dir: other, id: m[2] };
      });
      if (items.length > 1) {
        if (!String(opt.reason ?? '').trim()) throw redo('decide end: --reason is required', 'Run the command again with --reason "<why these entries no longer hold>".');
        for (const it of items) {
          if (!liveDecisions(decisionsOf(it.dir)).some((x) => x.id === it.id)) throw refuse(`decide end: ${it.slug}:${it.id} is not a live entry`, agentFix('Leave it out of the list: it was ended or replaced already, or the id is wrong.'));
        }
      }
      const done = items.map((it) => {
        const e = endDecision(it.dir, it.id, opt.reason);
        // Each record that names the entry says that it ended.
        return { slug: it.slug, entry: e, marked: markSuperseded(it.dir, [it.id], 'ended') };
      });
      if (done.length === 1) out(opt.json ? { ...done[0].entry, marked: done[0].marked } : [decisionLine(done[0].entry), ...done[0].marked.map((n) => `marked ${n}`)].join('\n'));
      else out(opt.json ? done : done.flatMap((d) => [`${d.slug} ${decisionLine(d.entry)}`, ...d.marked.map((n) => `marked ${n}`)]).join('\n'));
      return 0;
    }
    case 'tidy': {
      // The roster says which slices are done: a steer or a note of a done slice has no reader left.
      const statusOf = Object.fromEntries(rosterOf(dir).map((s) => [s.slug, s.status]));
      const plan = opt.apply ? applyTidy(dir, statusOf) : tidyPlan(decisionsOf(dir), statusOf);
      if (opt.apply && plan.end.length) markSuperseded(dir, plan.end.map((r) => r.id ?? r), 'ended');
      if (opt.json) { out({ applied: Boolean(opt.apply), ...plan }); return 0; }
      const did = opt.apply ? '' : 'would be ';
      out([
        `${plan.end.length} ${did}ended: the steer or note of a slice that is complete, skipped or dropped`,
        `${plan.toNote.length} ${did}made a note: a steer that a build stage wrote for one open slice`,
        `${plan.review.length} for the person: live steers with no slice, or of an open slice (${plan.review.reduce((n, r) => n + r.chars, 0)} characters; ${plan.review.filter((r) => r.fromStage).length} written by a build stage)`,
        ...(opt.apply ? [] : ['Run the command again with --apply to make the first two changes. The third list changes only by decide end, decide add --replaces, or rule add.']),
        ...(opt.full ? plan.review.map((r) => `  ${r.id} ${String(r.at ?? '').slice(0, 10)} ${r.fromStage ? '(stage) ' : ''}${r.slice ? `[${r.slice}] ` : ''}${r.key ?? '(no key)'} — ${r.chars} characters`) : []),
      ].join('\n'));
      return 0;
    }
    case 'answered': {
      if (!opt.key) throw usage('decide answered: --key is required');
      // --key a,b,c: each key in one call, one line (or one item) each; exit 0 when all are answered.
      const keys = String(opt.key).split(',').map((k) => k.trim()).filter(Boolean);
      if (keys.length > 1) {
        const store = decisionsOf(dir);
        const heldAll = heldQuestions(dir);
        const each = keys.map((key) => {
          const entry = answeredBy(store, key, scopeOf(opt));
          const held = entry ? null : heldAll.find((q) => q.key === key) ?? null;
          return { key, answered: Boolean(entry), entry, ...(held ? { held: true } : {}) };
        });
        out(opt.json ? { keys: each } : each.map((x) => (x.entry ? decisionLine(x.entry) : x.held ? `${x.key}: held for the person, not answered yet (decide wait --key ${x.key})` : `not answered: ${x.key}`)).join('\n'));
        return each.every((x) => x.answered) ? 0 : 1;
      }
      const hit = answeredBy(decisionsOf(dir), opt.key, scopeOf(opt));
      // A key that waits for the person says so: a held question is in the index, not in the store.
      const held = hit ? null : heldQuestions(dir).find((q) => q.key === opt.key) ?? null;
      const wait = held ? `held for the person, not answered yet: ${held.question ?? held.text ?? opt.key}. Wait for the answer with decide wait --key ${opt.key}; do not ask it again.` : null;
      out(opt.json ? { answered: Boolean(hit), entry: hit, ...(held ? { held: true, question: held.question ?? held.text ?? null } : {}) } : hit ? decisionLine(hit) : held ? `${opt.key}: ${wait}` : `not answered: ${opt.key}`);
      return hit ? 0 : 1;
    }
    case 'hold': {
      // A question that a standing answer of the project covers, or whose recommended option the
      // person chose the last three times, is recorded by standing rule and not asked. A question
      // of intent is always asked.
      const standingKey = standingKeyOf(opt.key, opt.class);
      const cover = standingKey ? standingCover(resolve(root), standingKey, opt.recommended) : null;
      if (cover) {
        const d = decideAdd(dir, { key: opt.key, question: opt.question, answer: cover.answer, by: STANDING_RULE_BY, kind: 'answer', stage: opt.stage ?? null, slice: opt.slice, questionClass: opt.class ?? null }, { root: resolve(root) });
        const v = { settled: true, by: STANDING_RULE_BY, id: d.entry.id, key: opt.key, answer: cover.answer, source: cover.source, revoke: cover.revoke };
        out(opt.json ? v : `settled ${opt.key} by standing rule (${d.entry.id}): ${cover.answer}. Go on with this answer; do not wait. The person asks again with: ${cover.revoke}`);
        return 0;
      }
      const r = holdQuestion(dir, {
        key: opt.key, question: opt.question, stage: opt.stage, slice: opt.slice,
        options: opt.options ? String(opt.options).split('|').map((s) => s.trim()).filter(Boolean) : [],
        recommended: opt.recommended,
        blocks: opt.blocks ? String(opt.blocks).split(',').map((s) => s.trim()).filter(Boolean) : [],
      });
      // The watch tells the session at once: a held line in the journal of a live run raises the
      // question event, as the waiting line of decide wait does.
      heldLine(resolve(root), slug, r.entry);
      // A plain question: an id with no words, or a workflow word, comes back as a warning.
      const plain = questionWarning([r.entry.question, ...(r.entry.options ?? [])].filter((t) => typeof t === 'string'));
      // While the person is away (status --away), a question that a standing answer could settle
      // waits in the inbox and is not pushed; a question that only the person answers still is.
      let away = null;
      try { away = readAway(resolve(root)); } catch { away = null; }
      const quiet = Boolean(away?.active && standingKey && opt.class !== 'intent');
      const awayNote = quiet ? `the person is away since ${away.since}${away.until ? ` until ${away.until}` : ''}: this question waits in the inbox and is not pushed; wait for it as usual` : null;
      out(opt.json ? { ...r, ...(plain ? { warning: plain } : {}), ...(away?.active ? { away: { since: away.since, until: away.until }, push: !quiet } : {}) } : `${r.replaced ? 'held again' : 'held'} ${r.entry.key}: ${r.entry.question}${plain ? `\nwarning: ${plain}` : ''}${awayNote ? `\n${awayNote}` : ''}`);
      return 0;
    }
    case 'wait': {
      const journal = journalPath(resolve(root), slug);
      const who = waitingAgent(journal, opt.stage, opt.slice && opt.slice !== 'slug-wide' ? opt.slice : null);
      // The journal line is news for the watch, never a gate: a failed append does not end the wait.
      const line = (event, fields) => {
        try { appendJournalLine(journal, null, { ...who, event, fields: JSON.stringify(fields) }); } catch { /* the wait goes on */ }
      };
      const seconds = Number(opt.seconds);
      const talkActor = opt.stage ? actorOf(opt.stage, opt.slice) : null;
      const r = waitForAnswers(dir, {
        keys: String(opt.key ?? '').split(','), scope: scopeOf(opt),
        callMs: Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : WAIT_CALL_MS,
        onStart: ({ until, questions }) => line('waiting', { keys: questions.map((q) => q.key), until: new Date(until).toISOString() }),
        // A message of another agent for the stage that waits ends this call: the stage reads it, then waits on.
        interrupt: talkActor ? () => { const u = unreadFor(readTalk(dir), talkActor); return u.messages.length || u.pings.length ? u : null; } : null,
        onEnd: ({ state }) => line('wait-end', { state }),
      });
      if (r.interrupt?.messages.length) markRead(dir, talkActor, r.interrupt.messages.map((m) => m.id));
      if (r.interrupt?.pings.length) markSeen(dir, talkActor);
      out(opt.json ? r : [
        ...(r.interrupt ? [...r.interrupt.messages.map((m) => `message: ${messageLine(m, { full: true })}`), ...r.interrupt.pings.map((p) => `PING about ${p.of} of ${p.from}: "${p.text}" — it is urgent now. Answer it before you wait on.`), 'A message informs or requests; it does not bind. Act on each one or reply with your reason (talk reply), then:'] : []),
        ...r.answered.map((a) => `answered: ${decisionLine(a.entry)}`),
        ...(r.state === 'waiting' ? [`still waiting for: ${r.open.join(', ')}. Run this command again now.`] : []),
      ].join('\n'));
      return 0;
    }
    case 'drop': {
      if (!arg) throw usage('decide drop: <questions.json> is required');
      const doc = JSON.parse(readFileSync(resolve(arg), 'utf8'));
      const questions = Array.isArray(doc) ? doc : doc.questions ?? [];
      const r = dropAnswered(decisionsOf(dir), questions, scopeOf(opt));
      out(opt.json ? r : [`ask: ${r.ask.length}`, ...r.answered.map((q) => `answered: ${q.key} by ${q.decision}`)].join('\n'));
      return 0;
    }
    case 'import': {
      const r = importLegacy(dir);
      out(opt.json ? r : `imported ${r.added}, already held ${r.skipped}`);
      return 0;
    }
    default:
      throw usage(`decide: unknown verb ${verb}`);
  }
}

/** A line of the driver journal for a wait of the talk: the watch reads that the agent waits. */
function talkJournal(projectRoot, slug, stage, slice, event, fields) {
  const journal = journalPath(projectRoot, slug);
  const who = waitingAgent(journal, ['session', 'driver'].includes(stage) ? null : stage, slice && slice !== 'slug-wide' ? slice : null);
  appendJournalLine(journal, null, { ...who, event, fields: JSON.stringify(fields) });
}

// ---------------------------------------------------------------- step


/**
 * `control redirect`: the session changes the course of an agent of the run. It is a post of the
 * session of kind redirect (lib/talk-notice.mjs); an agent of a run does not redirect another.
 */
function controlRedirect(projectRoot, slug, opt) {
  const caller = callerActor();
  if (caller && caller !== 'session' && caller !== 'unknown') throw refuse(`control redirect: only the session redirects an agent, and this call runs as ${caller}`, agentFix('Post your message with talk post --kind request, or post an issue with talk post --issue.'));
  const to = String(opt.to ?? '').trim();
  if (!/^[a-z][a-z0-9-]*:[A-Za-z0-9][A-Za-z0-9._-]*$/.test(to)) throw redo(`control redirect: --to must name one agent, <stage>:<slice>${to ? `, not ${to}` : ''}`, 'Run the command again with --to, the name of the agent in the talk (implement:api).');
  if (!String(opt.text ?? '').trim()) throw redo('control redirect: --text is required', 'Run the command again with --text, the new course in one or two plain sentences.');
  const r = talkPost(join(wfRoot(projectRoot), slug), { by: 'session', to: [to], kind: 'redirect', text: opt.text });
  const note = `${to} reads it at its next reading point, and its next step start is refused until it replies "done: ..." or "cannot: ..." in the thread.`;
  return opt.json ? { ...r.entry, note } : `${messageLine(r.entry)}
${note}`;
}

// The writer of the result of one step check of several (--name given more than once).
const EMIT = Symbol('emit');

export function runStep(pos, opt) {
  const [verb, root, slug, slice, n] = pos;
  if (!verb || !root || !slug) throw usage('step: <start|done|stop|retry|complete|check|where> <root> <slug> are required');
  const projectRoot = resolve(root);
  const dir = join(wfRoot(projectRoot), slug);
  if (!existsSync(dir)) throw noFolder(`step: no workflow folder ${dir}`, root);
  // A step commit in a worktree of the project is resolved there; its branch decides, not the checkout.
  // --checkout names that worktree when the call runs from another folder.
  const checkout = stepCheckout(projectRoot, opt.checkout ? resolve(String(opt.checkout)) : process.cwd());
  const branch = branchOf(checkout);
  const head = () => gitRevParse(checkout, 'HEAD');
  const sha = () => {
    if (!opt.sha) return null;
    const s = gitRevParse(checkout, opt.sha);
    if (!s) throw redo(`step: ${opt.sha} is not a commit of ${checkout}`, 'Run the command again with --sha set to a commit of the checkout, such as HEAD after the step commit.');
    return s;
  };
  if (verb === 'where') {
    const target = slice ?? lastSlice(dir);
    if (!target) { out(opt.json ? { slice: null } : 'no steps recorded'); return 0; }
    const w = whereOf(dir, target, stepGit(projectRoot, dir));
    out(opt.json ? w : whereLine(w));
    return 0;
  }
  if (!slice) throw usage(`step ${verb}: <slice> is required`);
  // The name of the implement agent of the slice in the talk of the run.
  const me = `implement:${slice}`;
  // The same step command with other arguments, for the fix line of a refusal.
  const again = (v, s, tail = '') => `wf.mjs step ${v} ${word(root)} ${word(slug)} ${word(s)}${tail}`;
  // Three fix rounds that left a slice check failing: no fourth round. The reds go forward: each
  // check that is still red is recorded not met, and the verify of the slice rules on it (the stage
  // that finds a red fixes it). A fourth round is refused at the start or the end of a step.
  const planRevOf = () => planRevision(planDocOf(dir, slice)?.body ?? '');
  // The rounds count from the start of the current run of the slice: after the last complete or
  // retry, and from the first step that started on the plan as it is now (a replan after a stop
  // is a new run).
  const ROUNDS_OUT_FIX = `Start no fourth round, and undo no step of the plan to make a test pass. The reds go forward to the verify of the slice: record each check that is still red as not met, with its class in --note (own bug, claim re-read for the new play, or carry with --carry-to); settle each red test of the receipt in red-tests of the implement record as deferred, fixed-by verify, with its class; then end the stage with record stage-done implement. When steps of the plan are not done yet, stop instead: step stop --kind fail --reason "${MAX_FIX_ROUNDS} fix rounds failed".`;
  const fourthRound = () => {
    const all = readSteps(dir).filter((r) => r.slice === slice);
    const lastEnd = all.map((r, i) => (r.event === 'complete' || r.event === 'retry' ? i : -1)).filter((i) => i >= 0).at(-1) ?? -1;
    const starts = all.slice(lastEnd + 1).filter((r) => r.event === 'start');
    const rev = planRevOf();
    // The plan changed after the last start: no step ran on it yet, so no round either.
    if (rev && starts.at(-1)?.planRev && starts.at(-1).planRev !== rev) return null;
    let runStart = null;
    let seen = null;
    for (const s of starts) {
      if (runStart === null || (s.planRev && seen && s.planRev !== seen)) runStart = s.at ?? null;
      if (s.planRev) seen = s.planRev;
    }
    const rounds = runStart ? fixRounds(dir, slice, runStart) : 0;
    if (rounds < MAX_FIX_ROUNDS) return null;
    return {
      message: `${rounds} fix rounds of ${slice} left a slice check failing (the limit is ${MAX_FIX_ROUNDS})`,
      fix: ROUNDS_OUT_FIX,
      command: `wf.mjs record stage-done ${word(root)} ${word(slug)} implement ${word(slice)}`,
    };
  };
  const refuseFourthRound = (v) => {
    const r = fourthRound();
    if (r) throw refuse(`step ${v}: no fourth fix round: ${r.message}`, agentFix(ROUNDS_OUT_FIX, r.command));
  };
  if (['start', 'done', 'complete'].includes(verb)) {
    const refused = sliceRefusal(dir, slug, slice);
    const one = refused && /its one slice is (\S+)$/.exec(refused)?.[1];
    if (refused) throw refuse(`step ${verb}: ${refused}`, one ? agentFix('Run the step command again with the one slice of the workflow.', again(verb, one, n != null ? ` ${n}` : '')) : agentFix('Run the step command again with a slice that the error names.'));
  }
  if (verb === 'check') {
    const refused = sliceRefusal(dir, slug, slice);
    if (refused) throw refuse(`step check: ${refused}`, agentFix('Run the command again with a slice that the error names.'));
    // Several --name with one --job: each check is judged from the one run (the measures that one
    // command prints), in one call.
    const names = String(opt.name ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
    if (names.length > 1) {
      if (!opt.job) throw refuse('step check: several --name record the checks of one job: give --job <id>', agentFix('Start the command once as a job (talk job), wait for its end with talk wait --job, then run step check again with one --name for each check and --job <its id>.'));
      const alone = ['run', 'result', 'env-fault', 'unchanged', 'owe', 'carry-to', 'carried-from', 'base-job', 'red'].filter((k) => opt[k] != null && opt[k] !== false);
      if (alone.length) throw refuse(`step check: several --name take no --${alone[0]}`, agentFix(`Run step check once for the check that needs --${alone[0]}.`));
      const each = [];
      for (const name of names) runStep(pos, { ...opt, name, [EMIT]: (v) => each.push(v) });
      out(opt.json ? each : each.join('\n'));
      return 0;
    }
    if (names.length) opt = { ...opt, name: names[0] };
    // A run that proves, while the work of the slice is not settled (lib/settled.mjs), runs only for a reason.
    const unsettledGate = (what, command, via) => {
      const st = settledState(dir, { slug, slice, checkout });
      if (st.settled) return;
      if (!opt.reason) throw refuse(`step check: ${unsettledMessage(what, st)}`, agentFix('Record this check once the work is settled, or run step check again with --reason "<why it runs now>".'));
      noteUnsettled(projectRoot, slug, { stage: runningStage(projectRoot)?.stage ?? null, slice, via, command, reason: opt.reason, state: st });
    };
    const planBody = planDocOf(dir, slice)?.body ?? '';
    // --owe: the verify of this slice passed at its verified head, and its fix commits then joined
    // other work. Each slice check of the plan is owed once more on the merged code: by the next
    // slice, or by the packet review (@review) when none follows.
    if (opt.owe != null) {
      if (opt.name) throw refuse('step check: --owe writes the owed passes of every slice check of the slice; it takes no --name', agentFix('Run the command again without --name.'));
      const to = String(opt.owe).trim();
      if (to !== REVIEW_TARGET) {
        const roster = rosterOf(dir);
        const at = roster.findIndex((s) => s.slug === to);
        if (at < 0 || to === slice) throw refuse(`step check: --owe ${to} is no other slice of ${slug}`, agentFix(`Give --owe the next slice of the roster, or ${REVIEW_TARGET} when no slice follows.`));
        if (['complete', 'skipped', 'dropped'].includes(String(roster[at].status))) throw refuse(`step check: the slice ${to} is ${roster[at].status}, so its verify will not run the owed passes`, agentFix(`Give --owe a slice whose verify has not run, or ${REVIEW_TARGET}.`));
      }
      const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
      const verified = opt.sha ?? frontmatterOfDoc(dir, stageFileOf(dir, '06-verify', slice, index))?.['verified-head'] ?? null;
      const v = verified ? gitRevParse(checkout, String(verified)) : null;
      if (!v) throw refuse(`step check: --owe needs the verified head of ${slice}: ${verified ? `${verified} is not a commit here` : 'its verify record names no verified-head'}`, agentFix('Run the command again with --sha <the commit that the verify of the slice passed at>.'));
      // The checks of the plan and each live measure that the slice affects, as its verify judged them.
      const checks = requiredChecks(dir, slice, planBody).map(({ measure: _m, ...c }) => c);
      const owed = addOwedPasses(dir, { from: { slug, slice, sha: v }, to, checks, reason: opt.reason ?? 'its fix commits joined other work in a merge', merge: gitRevParse(checkout, 'HEAD') }, { rows: readChecks(dir) });
      const already = checks.filter((c) => !owed.some((e) => e.of === String(c.name).trim())).map((c) => passName(slice, c.name));
      // `names`: every pass of the slice owed to the target now; `none`: the slice has no check, so nothing is owed.
      out(opt.json ? { to, owed, names: [...owed.map((e) => e.name), ...already], none: !checks.length } : [
        checks.length ? `${owed.length} owed pass(es) of ${slice} to ${to}${already.length ? ` (${already.length} already owed)` : ''}` : `${slice} has no slice checks: nothing is owed`,
        ...owed.map((e) => `- ${carriedLine({ ...e, state: 'owed' })}`),
        ...already.map((n) => `- ${n}: already owed`),
      ].join('\n'));
      return 0;
    }
    // With no --name: the checks of the slice and what still blocks its end.
    if (!opt.name) {
      const st = sliceCheckState(dir, slice, { checkout, planBody });
      const rows = checksOf(dir, slice);
      const into = carriedInto(dir, slice, readChecks(dir));
      if (opt.json) { out({ checks: rows, ...st, carriedIn: into }); return st.blocking.length ? 1 : 0; }
      out([...(rows.length ? rows.map(checkLine) : ['no check is recorded']), ...into.map((e) => `carried in: ${carriedLine(e)}`), ...st.blocking.map((b) => `blocks the end of the stage: ${b}`), ...(st.unmet.length ? [`${st.unmet.length} not met: verify rules on each one`] : [])].join('\n'));
      return st.blocking.length ? 1 : 0;
    }
    // A red that a later slice takes: the target is checked before the check runs.
    let carry = null;
    if (opt['carry-to'] != null) {
      const to = carryTarget(opt['carry-to'], slug);
      const toDir = to.slug === slug ? dir : join(wfRoot(projectRoot), to.slug);
      if (!existsSync(toDir)) throw refuse(`step check: --carry-to names no workflow ${to.slug}`, agentFix('Give --carry-to <slice> of this workflow, or <slug>:<slice> of a workflow of this project.'));
      checkCarry({ from: { slug, slice }, to, roster: rosterOf(toDir), reason: opt.reason, result: 'not-met' });
      carry = { to, toDir };
    }
    // --red names the red test of the check, the name that a launcher reads from carried list --names.
    if (opt.red != null && !carry) throw refuse('step check: --red names the test of a red that --carry-to gives to a later slice', agentFix('Run the command again with --carry-to <slice> and --reason, or leave --red out.'));
    if (opt.red != null && !testOf(opt.red)) throw refuse(`step check: --red "${opt.red}" is not "<binary_id> <test>"`, agentFix('Give --red the red test as two words: its binary id and its test name, as a test list prints it.'));
    // A check passes by an exit code that wf saw: of a job of this run (--job), or of a command that wf runs here (--run).
    const endedJob = (id, flag) => {
      const j = jobState(projectRoot, slug, id);
      if (j.state !== 'done' || j.stopped || j.timedOut || j.exit == null) throw refuse(`step check: the job ${id} has no exit code (${j.state === 'done' ? (j.stopped ? 'stopped' : 'ended at its time limit') : j.state})`, agentFix(`Wait for the end of the job with talk wait --job ${id}, then run step check again with ${flag} ${id}. A job that was stopped proves nothing: start the check again.`));
      if (!j.head) throw refuse(`step check: the job ${id} did not run in a git checkout`, agentFix('Start the check with talk job --cwd <the checkout>, then run step check again.'));
      return j;
    };
    let proof = null;
    let notFound = null;
    let dirtyNamed = [];
    let sha = opt.sha;
    let result = opt.result;
    // A change to a planned file of the slice is work of the slice that no commit holds: it
    // refuses. A change outside the plan (an IDE folder, the local settings of another session)
    // is named in the proof with its hash, as a receipt names it. A slice with no planned files
    // cannot tell the two apart, so every change refuses.
    const planned = sliceFiles(dir, slice).files;
    const sliceWork = (changed) => (planned.length ? changed.filter((f) => planned.some((p) => samePlace(p, f))) : changed);
    const notCommitted = (who, blocking, at, then) => refuse(`step check: ${who} code of the slice that is not committed (${blocking.slice(0, 3).join(', ')}${blocking.length > 3 ? `, and ${blocking.length - 3} more` : ''}), and a check is recorded at ${at}`, agentFix(`Commit the work of the slice, then ${then}.${planned.length ? '' : ' The plan names no files of the slice, so every change that is not committed counts as its work.'}`));
    // A check named measure:<id> is a shared measure that the slice affects: with no --run, --job or
    // --result its own command runs, and the value it prints is judged against its band.
    // A pass that an earlier slice owes this one (lib/carried-reds.mjs): its run is marked, so it is
    // no check of this plan. A pass of a measure is judged by its band, as the slice that owes it was.
    const checkName = String(opt.name).trim();
    const owedPass = carriedInto(dir, slice, readChecks(dir)).find((e) => isPass(e) && e.name === checkName && e.state === 'owed') ?? null;
    const owedToReview = carriedInto(dir, REVIEW_TARGET, readChecks(dir)).find((e) => isPass(e) && e.from?.slice === slice && (e.name === checkName || e.of === checkName) && e.state === 'owed') ?? null;
    const passOf = (owedPass ?? owedToReview)?.of ?? null;
    const passMeasureId = measureOfCheck(passOf);
    const measure = passMeasureId != null
      ? measureOfSliceCheck(dir, (owedPass ?? owedToReview).from.slice, passOf) ?? measuresOf(dir).find((m) => m.id === passMeasureId) ?? null
      : measureOfSliceCheck(dir, slice, opt.name);
    // A measure:<id> that is no live measure is an ordinary check when the plan lists it with its own command.
    const ofSlice = (owedPass ?? owedToReview)?.from.slice ?? slice;
    const listed = !measure && planChecks(checksSection(ofSlice === slice ? planBody : planDocOf(dir, ofSlice)?.body ?? '')).some((c) => c.name === String(passOf ?? opt.name).trim());
    if (measureOfCheck(passOf ?? opt.name) != null && !measure && !listed) throw refuse(`step check: ${slice} affects no live measure ${measureOfCheck(passOf ?? opt.name)}`, agentFix('Name a measure that the slice affects (step check with no --name lists its checks), or change its effect map with a change set (slice-affects).'));
    // A red already carried that only changes the slice that takes it needs no new run: the carry
    // keeps the result and the commit of the row that carried it.
    const prior = checksOf(dir, slice).find((r) => r.name === String(opt.name).trim()) ?? null;
    const noProof = !opt.run && !opt.job && !opt.result && opt['env-fault'] == null && !opt.unchanged;
    const ownerOnly = !!(carry && noProof && prior?.result === 'not-met' && prior.carried?.to);
    if (ownerOnly) { result = 'not-met'; sha = prior.sha; proof = prior.proof ?? null; }
    // A carry records a red that already ran: it never runs the command of a measure by default.
    if (measure && noProof && !ownerOnly && (carry || opt['carried-from'] != null)) throw refuse(`step check: a carried ${opt.name} needs the run that proved it red: give --job <id> or --result not-met --sha <sha>`, agentFix(`Run the command again with --job <the id of the job that ran ${measure.proof.command}>, or with --result not-met --sha <the commit it ran on>.`));
    if (measure && noProof && !ownerOnly) opt.run = measure.proof.command;
    // A measure is proved by its own command only: a run or a job of another command does not judge it.
    const sameCommand = (c) => String(c ?? '').replace(/\s+/g, ' ').trim();
    const measureCommandFix = () => agentFix(`Run step check --name ${opt.name} alone: wf runs ${measure.proof.command} and judges its value. A longer run is a job of that command (talk job), then --job <its id>.`);
    if (measure && opt.run && sameCommand(opt.run) !== sameCommand(measure.proof.command)) throw refuse(`step check: ${opt.name} is proved by its command ${measure.proof.command}, not by ${opt.run}`, measureCommandFix());
    if (opt['env-fault'] != null && (opt.job || opt.run || opt.result)) throw refuse('step check: --env-fault records a check that did not run: give it alone, with no --run, --job or --result', agentFix('Run the command again with --name and --env-fault "<what failed in the environment>" only.'));
    if (opt['env-fault'] != null) result = 'not-run';
    // --unchanged settles an owed pass with no run when no file outside the records changed since the
    // verified head of the slice that owes it (committed, in the work tree, or untracked): the pass
    // at that head still holds. A measure is judged again against its band as it is now.
    let band = null;
    if (opt.unchanged) {
      if (opt.run || opt.job || opt.result || opt['env-fault'] != null || carry || opt['carried-from'] != null) throw refuse('step check: --unchanged records an owed pass with no run: give it alone, with --name', agentFix(`Run the command again with --name "${checkName}" --unchanged only.`));
      const e = owedPass ?? owedToReview;
      if (!e) throw refuse(`step check: --unchanged settles only an owed pass, and ${slice} owes no pass "${checkName}"`, agentFix('Run the check through wf: step check --name "<the check>" --run "<its command>". step check with no --name lists the owed passes.'));
      const d = spawnSync('git', ['-C', checkout, 'diff', '--name-only', e.from.sha, '--', '.', ':!.ai'], { encoding: 'utf8', windowsHide: true });
      const u = spawnSync('git', ['-C', checkout, 'ls-files', '--others', '--exclude-standard', '--', '.', ':!.ai'], { encoding: 'utf8', windowsHide: true });
      const code = d.status === 0 && u.status === 0 ? [...new Set(`${d.stdout}\n${u.stdout}`.split(/\r?\n/).filter(Boolean))] : null;
      const runIt = agentFix(`Run the check on the code as it is now: step check --name "${checkName}"${e.command ? ` --run "${e.command}"` : ' --run "<its command>"'}.`);
      if (code === null) throw refuse(`step check: git cannot compare the code with ${String(e.from.sha).slice(0, 8)}, the verified head of ${e.from.slice}`, runIt);
      if (code.length) throw refuse(`step check: code changed since ${String(e.from.sha).slice(0, 8)}, the verified head of ${e.from.slice} (${code.slice(0, 3).join(', ')}${code.length > 3 ? `, and ${code.length - 3} more` : ''}), so the pass is not unchanged`, runIt);
      let value = null;
      if (measure) {
        const at = checksOf(dir, e.from.slice).filter((r) => r.name === e.of && r.result === 'met').at(-1) ?? null;
        const judged = at ? rejudgeRow(at, measure) : null;
        if (!judged || judged.result !== 'met') throw refuse(`step check: ${e.of} of ${e.from.slice} is ${judged ? `not met against its band now (${judged.note})` : 'recorded met by no run'}, so the pass is not unchanged`, runIt);
        value = at.proof?.value ?? null;
        band = { met: true, value, why: null };
      }
      proof = { by: 'unchanged', exit: 0, since: e.from.sha, ...(e.command ? { command: e.command } : {}), ...(value != null ? { value } : {}), ...(measure?.band ? { band: measure.band } : {}) };
      sha = 'HEAD';
      result = 'met';
    } else if (opt.job) {
      const j = endedJob(opt.job, '--job');
      if (measure && sameCommand(j.command) !== sameCommand(measure.proof.command)) throw refuse(`step check: ${opt.name} is proved by its command ${measure.proof.command}; the job ${opt.job} ran ${j.command ?? 'another command'}`, measureCommandFix());
      // The commit of a job is the HEAD of the folder it ran in: a job of another checkout (the
      // main one, while the slice lives in a worktree) would stamp a commit that is not the slice's.
      const jobTop = j.top ?? checkoutTop(j.cwd) ?? j.cwd;
      if (jobTop && !sameCheckout(jobTop, checkout)) throw refuse(`step check: the job ${opt.job} ran in ${jobTop}, and this check is of the checkout ${checkout}: its commit ${String(j.head).slice(0, 8)} is not the slice's`, agentFix(`Start the check again in the checkout of the slice with talk job --cwd ${word(checkout)}, then run step check again with --job <its id>.`));
      // A job of an older runner kept the paths alone, with no hash.
      const changed = (j.dirty ?? []).map((d) => (typeof d === 'string' ? { path: d, hash: null } : d)).filter((d) => d?.path && !isProse(d.path));
      const blocking = sliceWork(changed.map((d) => d.path));
      if (blocking.length) throw notCommitted(`the job ${opt.job} ran on`, blocking, 'the commit of the job', 'start the check again as a job and record that run');
      dirtyNamed = changed;
      notFound = j.notFound ?? null;
      proof = { by: 'job', id: j.id, exit: j.exit, log: j.log, command: j.command, ...(j.shell ? { shell: j.shell } : {}), ...(notFound ? { notFound } : {}), ...(dirtyNamed.length ? { dirty: dirtyNamed } : {}) };
      sha = j.head;
      result = j.exit === 0 && !notFound ? 'met' : 'not-met';
      // A job of the command of a suite is a run of that suite: its receipt lets a later stage at
      // the same code reuse it (profile covered).
      // A suite that selects its tests from SDLC_BASE and SDLC_CHANGED_FILES (the affected suite) ran
      // with a selection that the job may not have had: only step check --run writes its receipt.
      const jobSuite = SUITES.find((x) => { const c = readProfile(projectRoot)[x]?.command; return x !== 'affected' && c && !/\bSDLC_(?:BASE|CHANGED_FILES)\b/.test(c) && sameCommand(c) === sameCommand(j.command); }) ?? null;
      if (jobSuite) {
        const secs = Number.isFinite(Date.parse(j.startedAt)) && Number.isFinite(Date.parse(j.endedAt)) ? Math.round((Date.parse(j.endedAt) - Date.parse(j.startedAt)) / 100) / 10 : null;
        writeSuiteReceipt(projectRoot, { suite: jobSuite, command: j.command, sha: j.head, result: result === 'met' ? 'pass' : 'fail', exit: j.exit, failed: j.exit === 0 ? [] : failedTestsOfLog(j.log), dirty: (j.dirty ?? []).map((d) => (typeof d === 'string' ? { path: d, hash: null } : d)).filter((d) => d?.path), seconds: secs, log: j.log, ...(j.shell ? { shell: j.shell } : {}), ...(notFound ? { notFound } : {}), slug, slice, stage: runningStage(projectRoot)?.stage ?? null, via: 'step check' });
      }
    } else if (opt.run) {
      // A check that wf runs here is recorded at HEAD: code that is not committed is in no commit of the slice.
      const diff = spawnSync('git', ['-C', checkout, 'diff', '--name-only', 'HEAD', '--', '.', ':!.ai'], { encoding: 'utf8', windowsHide: true });
      const changed = diff.status === 0 ? diff.stdout.split(/\r?\n/).filter(Boolean).filter((f) => !isProse(f)) : [];
      const blocking = sliceWork(changed);
      if (blocking.length) throw notCommitted('the checkout has', blocking, 'HEAD', 'run step check --run again');
      if (changed.length) dirtyNamed = treeChanges(checkout).filter((d) => changed.includes(d.path));
      const before = gitRevParse(checkout, 'HEAD');
      // A check whose command is a suite of the test profile: a passing receipt that covers HEAD
      // is its proof, and its expected time is known before it runs.
      const prof = readProfile(projectRoot);
      const same = (c) => String(c ?? '').replace(/\s+/g, ' ').trim();
      const suiteName = SUITES.find((s) => prof[s]?.command && same(prof[s].command) === same(opt.run)) ?? null;
      const cov = suiteName && before ? coveredAt(projectRoot, suiteName, before, { command: prof[suiteName].command }) : null;
      if (cov?.state === 'covered') {
        proof = { by: 'receipt', exit: 0, command: String(opt.run), ...(cov.receipt.log ? { log: cov.receipt.log } : {}), ...(cov.receipt.shell ? { shell: cov.receipt.shell } : {}) };
        sha = before;
        result = 'met';
      } else {
        if (suiteName) {
          const gate = budgetGate(projectRoot, prof, suiteName, { stage: runningStage(projectRoot) ?? { stage: 'implement' }, reason: opt.reason ? String(opt.reason) : null, files: () => suiteEnv(checkout, { slug, slice, dir }).SDLC_CHANGED_FILES.split('\n').filter(Boolean), what: 'step check' });
          if (gate.expected.seconds != null && gate.expected.seconds > CHECK_RUN_MINUTES * 60) throw refuse(`step check: ${gate.line}: longer than the ${CHECK_RUN_MINUTES} minutes of a check that wf runs here`, agentFix('A longer check is a job: start it with talk job, wait with talk wait --job, then run step check again with --job <its id>.'));
          if (provesSuite(prof, suiteName)) unsettledGate(`the whole run of the ${suiteName} suite`, String(opt.run), 'step check --run');
          process.stderr.write(`${gate.line}\n`);
        } else {
          // A command that ran longer than a check that wf runs here, the last time it ran as a job, is a job again.
          const last = listJobs(projectRoot, slug).find((j) => !j.stopped && sameCommand(j.command) === sameCommand(opt.run) && Number.isFinite(Date.parse(j.endedAt)) && Number.isFinite(Date.parse(j.startedAt)));
          const secs = last ? (Date.parse(last.endedAt) - Date.parse(last.startedAt)) / 1000 : 0;
          if (secs > CHECK_RUN_MINUTES * 60) throw refuse(`step check: ${opt.run} ran ${Math.round(secs / 60)} minutes as the job ${last.id}, longer than the ${CHECK_RUN_MINUTES} minutes of a check that wf runs here`, agentFix('Start it as a job with talk job, wait with talk wait --job, then run step check again with --job <its id> (several measure checks of one job: one --name each, in one call).'));
        }
        const logDir = join(runRoot(projectRoot), SUITE_LOG_DIR);
        mkdirSync(logDir, { recursive: true });
        const log = join(logDir, `check-${String(opt.name).replace(/[^A-Za-z0-9_.-]+/g, '-').slice(0, 40)}-${Date.now()}.log`);
        // The command runs in the shell that its docs are written for: Git Bash on Windows (lib/agent-shell.mjs).
        // A command past its time is ended with its whole process tree, not only its shell.
        const t0 = Date.now();
        const r = runShell(String(opt.run), { cwd: checkout, shell: 'agent', timeoutMs: CHECK_RUN_MINUTES * 60_000, env: { ...process.env, ...suiteEnv(checkout, { slug, slice, dir }) } });
        const sh = { name: r.shell };
        writeFileAtomic(log, `${r.stdout ?? ''}${r.stderr ?? ''}`);
        if (r.error?.code === 'ETIMEDOUT' || r.status == null) throw refuse(`step check: the command did not end in ${CHECK_RUN_MINUTES} minutes`, agentFix('A longer check is a job: start it with talk job, wait with talk wait --job, then run step check again with --job <its id>.'));
        // A command that the shell did not find proves nothing: `if rg ...; then fail; fi` exits 0 with no rg.
        notFound = notFoundLine(r.status, `${r.stdout ?? ''}${r.stderr ?? ''}`);
        proof = { by: 'run', exit: r.status, log, command: String(opt.run), shell: sh.name, ...(notFound ? { notFound } : {}), ...(dirtyNamed.length ? { dirty: dirtyNamed } : {}) };
        sha = before;
        result = r.status === 0 && !notFound ? 'met' : 'not-met';
        // A run of the command of a suite writes its receipt, as profile run does: a later stage at
        // the same code reuses it instead of running it again.
        if (suiteName && before) writeSuiteReceipt(projectRoot, { suite: suiteName, command: prof[suiteName].command, sha: before, result: result === 'met' ? 'pass' : 'fail', exit: r.status, failed: r.status === 0 ? [] : failedTestsOfLog(log), dirty: dirtyOf(checkout), seconds: Math.round((Date.now() - t0) / 100) / 10, log, shell: r.shell, ...(notFound ? { notFound } : {}), slug, slice, stage: runningStage(projectRoot)?.stage ?? null, via: 'step check' });
      }
    }
    if (measure && proof && proof.by !== 'unchanged') {
      let text = '';
      try { text = proof.log ? readFileSync(proof.log, 'utf8') : ''; } catch { text = ''; }
      band = judgeMeasure(measure, { exit: proof.exit, text });
      proof = { ...proof, ...(band.value != null ? { value: band.value } : {}), ...(measure.band ? { band: measure.band } : {}) };
      if (result === 'met' && !band.met) result = 'not-met';
    }
    // Known reds (lib/carried-reds.mjs): --known names red tests of this run once as known reds of
    // the slice; a run whose only red tests are known reds meets the check, and its proof names them.
    const knownAsked = String(opt.known ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
    const testRun = proof && (proof.by === 'job' || proof.by === 'run') && proof.log && !measure;
    if (knownAsked.length && !testRun) throw refuse('step check: --known names red tests of a test run: give it with --job <id> or --run "<command>"', agentFix(measure ? `A measure is judged by its band, not by red tests: run step check --name ${opt.name} again without --known.` : 'Run the command again with --job <the id of the job that ran the tests> and --known "<the red test>".'));
    if (knownAsked.length && carry) throw refuse('step check: give --known or --carry-to, not both', agentFix('A known red stays with this slice; a red that a later slice fixes is carried. Run the command again with one of them.'));
    const failedNow = testRun && proof.exit !== 0 ? failedTestsOfLog(proof.log) : [];
    const sameTest = (a, b) => String(a).replace(/\s+/g, ' ').trim() === String(b).replace(/\s+/g, ' ').trim();
    const notRed = knownAsked.filter((t) => !failedNow.some((f) => sameTest(f, t)));
    if (notRed.length) throw refuse(`step check: ${notRed[0]} is no red test of this run${failedNow.length ? ` (its red tests: ${failedNow.slice(0, 5).join('; ')})` : ': its log names no red test'}`, agentFix('Give --known each red test as the log of the run names it, or leave --known out.'));
    for (const t of knownAsked) addKnownRed(dir, { name: t, check: opt.name, from: { slug, slice }, slice, reason: opt.reason, sha, log: proof.log });
    if (result === 'not-met' && failedNow.length && !notFound && !unknownReds(failedNow, knownRedsOf(dir, slice)).length) {
      result = 'met';
      proof = { ...proof, known: failedNow };
    }
    // The base job of a carried measure ran its command, and is red when its value is out of band.
    const base = opt['base-job'] ? endedJob(opt['base-job'], '--base-job') : null;
    let baseRed = false;
    if (base && measure) {
      if (sameCommand(base.command) !== sameCommand(measure.proof.command)) throw refuse(`step check: ${opt.name} is proved by its command ${measure.proof.command}; the base job ${opt['base-job']} ran ${base.command ?? 'another command'}`, measureCommandFix());
      let text = '';
      try { text = base.log ? readFileSync(base.log, 'utf8') : ''; } catch { text = ''; }
      baseRed = !judgeMeasure(measure, { exit: base.exit, text }).met;
    }
    // The red tests of this check that slices took before, and the ones that this carry gives: one
    // test (--red), each test again when only the owner changes, else the check as a whole.
    const dirOf = (s) => (s === slug ? dir : join(wfRoot(projectRoot), s));
    const redsAt = (t) => carriedNow(dirOf, carryTarget(t.to, slug), (e) => !isPass(e) && e.from?.slug === slug && e.from?.slice === slice && (e.check ?? e.name) === checkName && (!t.test || e.name === t.test));
    // A row of an older release names no test: the entry of the slice that took it does.
    const before = !carry || prior?.result !== 'not-met' ? [] : prior.carried?.tests ?? carriedTests(prior).flatMap((t) => {
      const found = redsAt({ to: t.to }).entries.map((e) => ({ ...t, test: e.name }));
      return found.length ? found : [t];
    });
    const redNow = opt.red != null ? String(opt.red).trim().replace(/\s+/g, ' ') : null;
    const given = redNow ? [redNow] : ownerOnly && before.length ? before.map((t) => t.test) : [checkName];
    // A carry of the whole check replaces what was carried before; a carry of one test leaves the others.
    const moving = redNow || ownerOnly ? before.filter((t) => given.includes(t.test)) : before;
    const carrySpec = carry ? (carry.to.slug === slug ? carry.to.slice : `${carry.to.slug}:${carry.to.slice}`) : null;
    const carryTests = carry ? [...before.filter((t) => !moving.includes(t)), ...given.map((test) => ({ test, to: carrySpec, reason: String(opt.reason).trim() }))] : [];
    const row = addCheck(dir, { slice, name: opt.name, result, sha, required: !opt.optional, note: opt.note, envFault: opt['env-fault'] ?? null, carriedFrom: opt['carried-from'], proof, base, baseRed, owes: owedPass?.from?.slice ?? null,
      ...(carry && result === 'not-met' ? { carryTo: carrySpec, carryReason: opt.reason, carryTests: carryTests.some((t) => t.test !== checkName) ? carryTests : null } : {}) }, {
      resolve: (name) => gitRevParse(checkout, name),
      isAncestor: (base, tip) => spawnSync('git', ['-C', checkout, 'merge-base', '--is-ancestor', base, tip], { windowsHide: true }).status === 0,
    });
    // The red goes into the workflow of the slice that takes it, with a note that its stages read.
    const carriedOut = [];
    for (const red of carry && row.carried?.to ? given : []) {
      // A red that this slice carried to another slice before moves: it leaves the store of that
      // slice (a drop row), and the new entry keeps where it went (moves).
      const moves = [];
      for (const t of moving.filter((x) => given.length === 1 || x.test === red)) {
        const old = carryTarget(t.to, slug);
        if (old.slug === carry.to.slug && old.slice === carry.to.slice) continue;
        // The slice that took it may have moved to another workflow since: the red went with it.
        const now = redsAt(t);
        for (const e of now.entries) {
          dropCarried(now.dir, { name: e.name, to: now.slice, reason: `carried on to ${carry.to.slug}:${carry.to.slice}` });
          moves.push(...(e.moves ?? []));
        }
        moves.push({ at: row.at, from: `${old.slug}/${old.slice}`, to: `${carry.to.slug}/${carry.to.slice}`, why: String(opt.reason).trim() });
      }
      carriedOut.push(addCarried(carry.toDir, { name: red, check: row.name, command: proof?.command ?? null, from: { slug, slice }, to: carry.to, reason: opt.reason, sha: row.sha ?? null, log: proof?.log ?? null, moves }));
      const fixIt = `step check --name "${row.name}"${proof?.command ? ` --run "${proof.command}"` : ''}`;
      addDecision(carry.toDir, {
        kind: 'note', by: 'stage', scope: { slice: carry.to.slice },
        key: `carried-red:${slug === carry.to.slug ? '' : `${slug}:`}${slice}:${red}`.slice(0, 200),
        question: `A red that ${slug}:${slice} carried to this slice`,
        answer: `The check "${row.name}"${red !== row.name ? ` (the test ${red})` : ''} is red${row.sha ? ` at ${row.sha.slice(0, 8)}` : ''}. This slice takes it because: ${String(opt.reason).trim()}. Fix it here, then record it met with ${fixIt}: the verify of this slice does not pass while it is owed.`,
      }, { root: projectRoot });
    }
    // A red after the last fix round that the limit allows: the row is kept, and the result says
    // the reds go forward to verify. The write succeeded, so the call does not fail. A red carried out is no round.
    const routeBack = row.result === 'not-met' && !row.carried?.to ? fourthRound() : null;
    // A fix commit after the last step that undoes part of a step of the plan: a warning, never a refusal.
    const undone = stepUndoLines(checkout, dir, slice);
    const missing = notFound ? [`not met: the shell (${proof.shell ?? 'unknown'}) did not find a command: ${notFound}. Put the tool on the PATH, or write the check without it, then run step check again.`] : [];
    const named = [...(band?.why ? [`not met: ${measure.id}: ${band.why}`] : []), ...(dirtyNamed.length ? [`recorded ${dirtyNamed.length} change(s) outside the planned files of the slice that are in no commit: ${dirtyNamed.map((d) => d.path).join(', ')}`] : [])];
    const carriedNote = carry && !carriedOut.length ? [`${row.result}: nothing is carried (--carry-to takes a red)`] : carriedOut.flatMap((c) => [
      `carried${c.check ? ` the test ${c.name}` : ''} to ${carry.to.slug}:${carry.to.slice}: owed there until that slice records "${row.name}" met`,
      ...(testOf(c.name) ? [] : [`note: the carried red is named "${c.name}", which is no "<binary_id> <test>": carried list --names leaves it out. Name the red test with --red when you carry a check.`]),
    ]);
    (opt[EMIT] ?? out)(opt.json ? { ...row, ...(carriedOut.length ? { carriedTo: carriedOut.length === 1 ? carriedOut[0] : carriedOut } : {}), ...(knownAsked.length ? { knownAdded: knownAsked } : {}), ...(routeBack ? { warning: `rounds out: ${routeBack.message}`, next: routeBack.fix } : {}), ...(undone.length ? { undoes: undone } : {}) } : [checkLine(row), ...carriedNote, ...missing, ...named, ...(knownAsked.length ? [`known reds of ${slice} now: ${knownAsked.join('; ')} (${opt.reason})`] : []), ...(proof && (proof.exit !== 0 || notFound) ? [`output: ${proof.log}`] : []), ...(routeBack ? [`warning: rounds out: ${routeBack.message}`, `next: ${routeBack.fix}`] : []), ...undone.map((u) => `warning: ${u}`)].join('\n'));
    return 0;
  }
  const step = n == null ? null : Number(n);
  const where = () => whereOf(dir, slice, stepGit(projectRoot, dir));
  const commitThenDone = `git commit -m "<what step ${step} does>" && ${again('done', slice, ` ${step} --sha HEAD`)}`;
  // A done follows the start of its step (--no-start: a step done before its start was recorded).
  const needStart = () => {
    if (opt['no-start']) return;
    const run = readSteps(dir).filter((r) => r.slice === slice);
    const from = run.map((r, i) => (r.event === 'complete' ? i + 1 : 0)).reduce((a, b) => Math.max(a, b), 0);
    if (!run.slice(from).some((r) => r.event === 'start' && r.step === step)) throw refuse(`step done: step ${step} of ${slice} has no start`, agentFix(`Record the start first (step start), or run step done again with --no-start when the step was done before its start was recorded.`, again('start', slice, ` ${step}`)));
  };
  const done = () => {
    if (opt['no-change']) {
      if (opt.sha) throw refuse('step done: give --sha or --no-change, not both', agentFix('Run step done again with --no-change and no --sha.', again('done', slice, ` ${step} --no-change`)));
      needStart();
      return { slice, event: 'done', step, noChange: true, head: head(), branch };
    }
    if (!opt.sha) throw refuse('step done: --sha <commit> is required, or --no-change for a step that changed no file', agentFix('Run step done again with --sha HEAD after the step commit, or with --no-change when the step changed no file.', again('done', slice, ` ${step} --sha HEAD`)));
    const s = sha();
    needStart();
    // A step commit moves HEAD: the sha of the start, or of another done step, is not this step's commit.
    const run = readSteps(dir).filter((r) => r.slice === slice);
    let from = 0;
    run.forEach((r, i) => { if (r.event === 'complete') from = i + 1; });
    const current = run.slice(from);
    const start = [...current].reverse().find((r) => r.event === 'start' && r.step === step);
    // A step that was committed before its start row was written: the commit is new since the last done step, so it is the commit of this step.
    const lastDone = current.filter((r) => r.event === 'done' && r.step !== step && r.sha).at(-1)?.sha ?? null;
    const committedEarly = Boolean(lastDone) && lastDone !== s;
    if (start?.head && start.head === s && !committedEarly) throw refuse(`step done: ${s.slice(0, 8)} is the HEAD at the start of step ${step}, so the step made no commit. Commit the step first, or run step done with --no-change when the step changed no file`, agentFix('Commit the step, then run step done with --sha HEAD.', commitThenDone));
    const owner = current.find((r) => r.event === 'done' && r.step !== step && r.sha === s);
    if (owner) throw refuse(`step done: ${s.slice(0, 8)} is the commit of step ${owner.step}. Commit step ${step} first; a failed commit hook leaves HEAD where it was`, agentFix('Commit the step, then run step done with --sha HEAD.', commitThenDone));
    return { slice, event: 'done', step, sha: s, ...commitIdentity(checkout, s), branch };
  };
  const complete = () => {
    const w = where();
    const skip = opt.skip ? String(opt.skip).split(',').map((x) => Number(x.trim())).filter(Number.isInteger) : [];
    if (skip.length && !opt.reason) throw refuse('step complete: --skip needs --reason', agentFix('Run step complete again with --reason, the reason for the skip.', again('complete', slice, ` --skip ${skip.join(',')} --reason "<why>"`)));
    const open = w.steps.filter((s) => !w.done.some((d) => d.n === s.n) && !skip.includes(s.n)).map((s) => s.n);
    if (open.length) throw refuse(`step complete: steps ${open.join(', ')} of the plan are open. Do them, or name them with --skip`, agentFix('Do the open steps first, or name them with --skip and a --reason.', again('complete', slice, ` --skip ${[...skip, ...open].join(',')} --reason "<why>"`)));
    // A steer of the person that came after the stage began is honoured, and the record says how.
    const unnamed = unhonouredSteers(dir, slice, stageStartOf(dir, slice));
    if (unnamed.length) {
      // The implement record is read through the records layer: a yaml layout has no .md file.
      const rec = implementNameOf(dir, slice).replace(/\.md$/, '');
      throw refuse(`step complete: the steer${unnamed.length > 1 ? 's' : ''} ${unnamed.map((x) => x.id).join(', ')} came after this stage began, and ## Steers honoured of the implement record ${rec} does not name ${unnamed.length > 1 ? 'them' : 'it'}`, agentFix(`Honour each steer, then give the implement record ${rec} a section ## Steers honoured with one line per steer: "<id> — how the slice honours it" (record edit --section "Steers honoured" when the section is there; else record draft, add the section to the draft, and record put). Then run step complete again.`, `wf.mjs record draft ${word(root)} ${word(slug)} ${rec}`));
    }
    // A request for the agent (an issue delivered to the slice is one) is answered before the stage ends.
    let requests = [];
    try { requests = openRequests(readTalk(dir), me); } catch { requests = []; }
    if (requests.length) throw refuse(`step complete: ${requests.map((r) => `${r.id} from ${r.by}`).join(', ')} asked ${me} for work, and ${me} has not answered`, agentFix(`Read it with talk read --as ${me}. Do what it asks, then reply in its thread: "done: <what changed>", or "cannot: <why>". Then run step complete again.`, `wf.mjs talk reply ${word(root)} ${word(slug)} ${requests[0].id} --as ${me} --text "done: <what changed>"`));
    const plan = readPlan(planDocOf(dir, slice)?.body ?? '');
    // A step done with no change whose planned files no commit touched may be skipped work: a
    // warning, read before the complete row ends the run of steps that the evidence reads.
    try { untouchedWarning = untouchedNoChangeLine(untouchedNoChangeSteps(fidelityEvidence(projectRoot, slug, slice, { checkout }))); } catch { untouchedWarning = null; }
    return { slice, event: 'complete', sha: sha(), planHash: plan.hash, ...(skip.length ? { skipped: skip.map((x) => ({ n: x, reason: opt.reason })) } : {}), branch };
  };
  let untouchedWarning = null;
  const rows = {
    // The revision of the plan that the step starts on: a replan starts a new run of fix rounds.
    start: () => { const rev = planRevOf(); return { slice, event: 'start', step, title: opt.title ?? null, head: head(), branch, ...(rev ? { planRev: rev } : {}) }; },
    done,
    // A stop that waits on the person is a question, whatever kind the caller gave: it does not count toward the split.
    stop: () => ({ slice, event: 'hard-stop', reason: opt.reason ?? null, kind: stopKind(opt.kind, opt.reason, { held: heldQuestions(dir).some((q) => !q.slice || q.slice === slice) }) }),
    retry: () => ({ slice, event: 'retry' }),
    complete,
  };
  if (!rows[verb]) throw usage(`step: unknown verb ${verb}`);
  if (verb === 'start' || verb === 'done') {
    // A step is a step of the plan.
    const w = where();
    if (!Number.isInteger(step) || (w.steps.length && !w.steps.some((s) => s.n === step))) throw refuse(`step ${verb}: ${n ?? '(no n)'} is not a step of the plan of ${slice}; its steps are ${w.steps.map((s) => s.n).join(', ') || 'none'}`, agentFix('Run the command again with the number of a step of the plan.'));
    // An implement that hard-stopped SPLIT_AFTER_STOPS times waits for the person: split the slice, or try again.
    if (verb === 'start' && w.splitQuestion) throw refuse(`step start: the implement of ${slice} hard-stopped ${w.hardStops} times: the person decides whether to split the slice`, agentFix('Hold the question for the person with decide hold. On a split, run slice split; when the person says to try again, run step retry, then start the step.', again('retry', slice)));
    refuseFourthRound(verb);
    // A redirect of the session holds the next step until the agent answers it in its thread.
    const redirects = verb === 'start' ? openRedirects(readTalk(dir), me) : [];
    if (redirects.length) throw refuse(`step start: the session redirected ${me} (${redirects.map((r) => r.id).join(', ')}), and ${me} has not answered`, agentFix(`Read it with talk read --as ${me}, change course as it asks, then reply in its thread: "done: <what changed>", or "cannot: <why>". Then start the step again.`, `wf.mjs talk reply ${word(root)} ${word(slug)} ${redirects[0].id} --as ${me} --text "done: <what changed>"`));
  }
  const line = appendStep(dir, rows[verb]());
  // The progress record follows the step of the slice.
  if (verb === 'start') {
    const total = whereOf(dir, slice).total;
    const was = readProgress(dir);
    writeProgress(dir, { stage: 'implement', slice, step: { n: step, of: total || null, title: opt.title ?? null }, ...(was?.status && !(was.status === 'done' && !was.driver) ? {} : { status: 'running' }) });
  } else if (verb === 'complete') {
    // Outside a driver nothing else ends the run: a finished implement is done, not a dead run.
    writeProgress(dir, { slice, step: null, ...(readProgress(dir)?.driver ? {} : { status: 'done' }) });
  }
  // The end of a slice holds each issue that a placement left with the person and no question carries.
  const heldAsks = verb === 'complete' ? holdUnheldAsks(dir) : [];
  // A stop request of the person after a step (control stop --after step) ends the stage after this
  // step: the agent reads `next` and returns, and the driver ends the run cleanly. A stop after the
  // current agent does not cut the agent short.
  let stop = null;
  if (verb === 'done') {
    try { const c = stopCheck(projectRoot, slug); if (c.stop && c.request?.after === 'step') stop = c.reason; } catch { stop = null; }
  }
  const stopNext = stop ? `stop requested (${stop}): end the stage now. Record where it stands, do not start step ${Number(line.step) + 1}, and return.` : null;
  // A step only writes: a whole suite run inside the step, outside a fix round, is named.
  let warning = null;
  if (verb === 'done') {
    try {
      const startAt = [...readSteps(dir)].reverse().find((r) => r.slice === slice && r.event === 'start' && r.step === step)?.at ?? null;
      const from = Date.parse(startAt ?? '');
      const fixAt = readChecks(dir).filter((c) => c.slice === slice && c.result === 'not-met').map((c) => Date.parse(c.at ?? '')).filter(Number.isFinite);
      const inStep = readWholeRuns(projectRoot, slug).filter((r) => r.event === 'run' && r.stage === 'implement' && r.slice === slice && r.step === step && !r.reason
        && Number.isFinite(from) && Date.parse(r.at) >= from && !fixAt.some((t) => t >= from && t <= Date.parse(r.at)));
      if (inStep.length) warning = `step ${step} ran ${inStep.length} whole suite run(s) (${[...new Set(inStep.map((r) => r.suite))].join(', ')}): a step only writes (format, lint and type checks); the tests run once after the last step`;
    } catch { warning = null; }
  }
  if (verb === 'complete' && untouchedWarning) warning = untouchedWarning;
  // Each step is a reading point: the messages for the agent that it has not read, and the
  // steers of the person that came after the stage began.
  const notice = verb === 'start' || verb === 'done' ? unreadNoticeIn(dir, me) : null;
  const late = verb === 'start' || verb === 'done' ? lateSteers(dir, slice, stageStartOf(dir, slice)) : [];
  out(opt.json ? { ...line, ...(stopNext ? { next: stopNext } : {}), ...(warning ? { warning } : {}), ...(notice ? { notice } : {}), ...(late.length ? { steers: late.map(lateSteerLine) } : {}), ...(heldAsks.length ? { heldAsks } : {}) } : [`${line.event} ${slice}${line.step ? ` step ${line.step}` : ''}${line.sha ? ` ${line.sha.slice(0, 8)}` : ''}${line.noChange ? ' (no change)' : ''}${line.kind && line.kind !== 'fail' ? ` (${line.kind})` : ''}`, ...(warning ? [`warning: ${warning}`] : []), ...(notice ? [`notice: ${notice}`] : []), ...late.map(lateSteerLine), ...(heldAsks.length ? [`held for the person: ${heldAsks.join(', ')} (an issue that a placement left with the person)`] : []), ...(stopNext ? [`next: ${stopNext}`] : [])].join('\n'));
  return 0;
}

// ---------------------------------------------------------------- profile

// The lines that name the log of a suite run, and the end of the log when the suite failed.
const suiteLogLines = (r) => [
  ...(r.notFound ? [`the shell (${r.shell ?? 'unknown'}) did not find a command: ${r.notFound}. Put the tool on the PATH, or change the command of the suite with profile set.`] : []),
  `log: ${r.log}`, ...(r.tail ? ['the end of the log:', r.tail] : []),
];

// The golden files are made again in review, or in a slice whose plan has a step for it.
function goldenAllowed(projectRoot, stage) {
  if (stage.stage === 'review') return true;
  if (stage.stage !== 'implement' || !stage.slice) return false;
  const plan = readPlan(planDocOf(join(wfRoot(projectRoot), stage.slug), stage.slice)?.body ?? '');
  return plan.steps.some((s) => /\bgolden\b/i.test(`${s.title ?? ''} ${(plan.texts.get(s.n) ?? []).join(' ')}`));
}

// Before a run over its limit: the expected time against the budget, the standing answer of
// check-budget, and the narrower set of the changed files. Throws the refusal; returns the line of
// the expected time that the caller prints.
function budgetGate(projectRoot, profile, suite, { stage = null, reason = null, files = () => [], what }) {
  const e = expectedRun(profile, suite, { stage: stage?.stage ?? null });
  const rule = e.over ? standingRule(projectRoot, 'check-budget') : null;
  const v = overrunVerdict(e, { standingAnswer: rule?.answer ?? null, reason });
  if (v.allow) return { line: v.line, expected: e };
  const sel = affectedTests(projectRoot, files(), { profile });
  const offer = sel.command ? `the narrower set: ${sel.command} (${sel.why})` : sel.unknown ? NO_NARROWER : sel.why;
  throw refuse(`${what}: ${v.message}. ${offer}`, agentFix(sel.command
    ? `Run the narrower set instead (${sel.command}), move the whole run to the packet end, or run the command again with --reason "<why the whole run is needed now>".`
    : 'Move the run to the packet end, take a faster path of _long-runs.md, or run the command again with --reason "<why the whole run is needed now>".'));
}

export function runProfile(pos, opt) {
  const [verb, root, a, b] = pos;
  if (!verb || !root) throw usage('profile: <show|set|record|run|covered|affected|timebox|budget|hooks> <root> are required');
  const projectRoot = resolve(root);
  if (verb === 'show') {
    const p = readProfile(projectRoot);
    const lines = profileLines(p);
    out(opt.json ? p : lines.length ? lines.join('\n') : 'no test profile');
    return 0;
  }
  if (verb === 'set') {
    if (!a || !opt.command || opt.estimate == null) throw usage('profile set: <suite> --command c --estimate seconds are required');
    const s = setSuite(projectRoot, a, { command: opt.command, estimateSeconds: Number(opt.estimate), env: opt.env === undefined ? undefined : opt.env === true ? '' : opt.env });
    out(opt.json ? s : `${a}: \`${s.command}\` (${s.estimateSeconds}s estimated)${s.env ? `, with ${Object.keys(s.env).join(', ')}` : ''}`);
    return 0;
  }
  if (verb === 'record') {
    if (!a || b == null) throw usage('profile record: <suite> <seconds> are required');
    const s = recordRun(projectRoot, a, Number(b));
    out(opt.json ? s : `${a}: ${s.measuredSeconds}s measured`);
    return 0;
  }
  if (verb === 'covered') {
    // What the suite receipts cover: a covered suite does not run again.
    if (!a) throw usage('profile covered: <suite> is required');
    const c = coveredAt(projectRoot, a, opt.sha ?? null, { command: readProfile(projectRoot)[a]?.command ?? null });
    const sel = c.state === 'partly' && c.changed.length ? affectedTests(projectRoot, c.changed, { profile: readProfile(projectRoot) }) : null;
    const { receipt, ...rest } = c;
    out(opt.json ? { ...rest, at: receipt?.sha ?? null, ...(sel ? { affected: sel.command } : {}) } : [coverageLine(c), ...(sel?.command ? [`affected: ${sel.command}`] : [])].join('\n'));
    return c.state === 'covered' ? 0 : 1;
  }
  if (verb === 'affected') {
    // The command that runs the tests of the changed files only.
    const env = suiteEnv(projectRoot, { slug: opt.slug ?? null, slice: opt.slice ?? null });
    const files = opt.files ? String(opt.files).split(',').map((f) => f.trim()).filter(Boolean) : env.SDLC_CHANGED_FILES.split('\n').filter(Boolean);
    const sel = affectedTests(projectRoot, files, { profile: readProfile(projectRoot) });
    out(opt.json ? { ...sel, files, base: opt.files ? null : env.SDLC_BASE } : sel.command ? `${sel.command}\n(${sel.why})` : `no command: ${sel.why}`);
    return 0;
  }
  if (verb === 'run') {
    // Run the command of a suite in the project root, and record its time: no timer by hand.
    if (!a) throw usage('profile run: <suite> is required');
    // One read: the run records only the suite time, so the budget stays the same.
    const profile = readProfile(projectRoot);
    const suite = profile[a];
    if (!suite?.command) throw noCommand(a, 'profile run: ');
    const reason = opt.reason ? String(opt.reason) : null;
    // A whole run never repeats on code that a green run of the suite covered.
    const cov = coveredAt(projectRoot, a, null, { command: suite.command });
    if (cov.state === 'covered' && !reason) {
      out(opt.json ? { suite: a, command: suite.command, pass: true, covered: true, passedAt: cov.receipt.sha, reason: cov.reason } : `${a}: covered, not run again (${cov.reason})`);
      return 0;
    }
    const stage = runningStage(projectRoot);
    // The expected time is known before the run starts; a run over the limit of the budget waits
    // for a reason or the standing answer of check-budget.
    const changedNow = () => (cov.state === 'partly' && cov.changed.length ? cov.changed : suiteEnv(projectRoot, stage ? { slug: stage.slug, slice: stage.slice } : {}).SDLC_CHANGED_FILES.split('\n').filter(Boolean));
    const gate = budgetGate(projectRoot, profile, a, { stage, reason, files: changedNow, what: 'profile run' });
    // With --json the expected time is a field of the result; a line before it would break the parse.
    if (!opt.json) process.stderr.write(`${gate.line}\n`);
    if (stage && WHOLE_SUITES.includes(a)) {
      // The golden files are made again only by a planned step or by the review.
      if (a === 'golden' && !goldenAllowed(projectRoot, stage)) throw refuse(`profile run: the golden suite runs only in review, or in a slice whose plan has a step that regenerates the golden files (now: ${stage.stage}${stage.slice ? ` ${stage.slice}` : ''})`, agentFix('Leave the golden files to the review, or plan a step "regenerate the golden files" in the slice that changes them.'));
      const v = wholeRunVerdict(wholeRunsOf(projectRoot, stage.slug, stage.stage, stage.slice).length, { reason, suite: a });
      if (!v.allow) throw refuse(`profile run: ${v.message.replace(/^wf: /, '')}`, agentFix('Run the failed tests and the tests of the changed files with profile affected. When the whole run is needed, run profile run again with --reason "<why>".', `wf.mjs profile affected ${word(root)}`));
      if (v.warn) process.stderr.write(`${v.message}\n`);
      // A run that proves waits until the work of the stage is settled, or runs for a reason.
      if (provesSuite(profile, a)) {
        const st = settledState(join(wfRoot(projectRoot), stage.slug), { slug: stage.slug, slice: stage.slice, checkout: projectRoot });
        if (!st.settled && !reason) throw refuse(`profile run: ${unsettledMessage(`the whole run of the ${a} suite`, st)}`, agentFix('Screen with profile affected or the fast suite until the work is settled, then run the whole suite once. When it must run now, run profile run again with --reason "<why it runs now>".', `wf.mjs profile affected ${word(root)}`));
        if (!st.settled) noteUnsettled(projectRoot, stage.slug, { stage: stage.stage, slice: stage.slice, via: 'profile run', command: suite.command, reason, state: st });
      }
      noteWholeRun(projectRoot, { suite: a, command: suite.command, via: 'profile run', reason, stage });
    }
    const t0 = Date.now();
    // The output of the suite goes to a log file, not to the terminal of the agent.
    markBusy(projectRoot, `the ${a} suite`);
    let r;
    const dirty = dirtyOf(projectRoot);
    const headNow = spawnSync('git', ['-C', projectRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).stdout?.trim() || null;
    try { r = runSuiteLogged(projectRoot, a, suiteCommand(suite), { env: suiteEnv(projectRoot, stage ? { slug: stage.slug, slice: stage.slice } : {}) }); } finally { markBusy(projectRoot, null); }
    const seconds = Math.round((Date.now() - t0) / 100) / 10;
    const pass = r.status === 0;
    const head = pass ? headNow : null;
    const failed = pass ? [] : failedTestsOfLog(r.log);
    if (headNow && !r.error) writeSuiteReceipt(projectRoot, { suite: a, command: suite.command, sha: headNow, result: pass ? 'pass' : 'fail', exit: r.status, failed, dirty, seconds, log: r.log, shell: r.shell, ...(r.notFound ? { notFound: r.notFound } : {}), ...(stage ? { slug: stage.slug, stage: stage.stage, slice: stage.slice } : {}) });
    // A time that cannot be recorded is a warning: the suite ran, and its result stands.
    // What went into the profile, so a reader needs no profile show after the run.
    let recorded = null;
    if (!r.error) {
      try { const e = recordRun(projectRoot, a, seconds, { passedAt: head }); recorded = { measuredSeconds: e.measuredSeconds, measuredAt: e.measuredAt }; } catch (e) { process.stderr.write(`wf.mjs: the time of the ${a} suite was not recorded: ${e.message}\n`); }
    }
    const budget = readBudget(profile);
    // The expected time was printed before the run; a long-run warning after it still stands.
    if (overLongBudget(profile, seconds)) {
      process.stderr.write(`WARNING: the ${a} suite took ${seconds}s, over the long-run budget of ${budget.long}s. Before the next run, offer the faster paths of _long-runs.md: run the touched part, a pilot, a sample, a split, or the packet end.\n`);
    }
    out(opt.json
      ? { suite: a, command: suite.command, seconds, expectedSeconds: gate.expected.seconds, expected: gate.line, pass, exit: r.status, log: r.log, shell: r.shell, ...(r.notFound ? { notFound: r.notFound } : {}), ...(r.tail ? { tail: r.tail } : {}), ...(head ? { passedAt: head } : {}), ...(failed.length ? { failed } : {}), recorded }
      : [`${a}: ${pass ? `pass at ${head ? head.slice(0, 8) : 'an unknown commit'}` : `fail (exit ${r.status ?? r.error?.code})`} in ${seconds}s, recorded`, ...(failed.length ? [`failed: ${failed.join('; ')}`] : []), ...suiteLogLines(r)].join('\n'));
    return pass ? 0 : 1;
  }
  if (verb === 'timebox') {
    if (!a) throw usage('profile timebox: <stage> is required');
    const suites = STAGE_SUITES[a] ?? [];
    const box = timeBox(readProfile(projectRoot), suites, { workSeconds: Number(opt.work ?? 0) || 0 });
    out(opt.json ? { stage: a, suites, ...box } : `${a}: ${Math.round(box.seconds / 60)} minutes${box.from.length ? ` (${box.from.join(', ')})` : ' (no suite time; the floor)'}`);
    return 0;
  }
  if (verb === 'budget') {
    // The check budget of the repo. With no option, show it; with an option, set it.
    const change = ['preset', 'slice', 'long', 'end'].some((k) => opt[k] !== undefined);
    const b = change
      ? setBudget(projectRoot, { preset: opt.preset ?? null, slice: opt.slice, long: opt.long, end: opt.end })
      : readBudget(readProfile(projectRoot));
    const line = budgetLine({ budget: b });
    out(opt.json ? (b ?? { budget: null }) : line ?? 'no budget: ask the budget question of _check-budget.md once for the repo');
    return 0;
  }
  if (verb === 'hooks') {
    const hooks = hookSuites(projectRoot, readProfile(projectRoot));
    const line = (h) => `${h.hook}: \`${h.command}\` (${h.source}) — ${h.suite ? `in ${h.suite}` : 'in no suite'}`;
    out(opt.json ? hooks : hooks.length ? hooks.map(line).join('\n') : 'no push or commit hook');
    return 0;
  }
  throw usage(`profile: unknown verb ${verb}`);
}

// ---------------------------------------------------------------- findings

export function runFindings(pos, opt) {
  const [verb, root, slug, a, b] = pos;
  if (!verb || !root || !slug) throw usage('findings: <add|list|set|place|approve|table|metrics> <root> <slug> are required');
  const dir = join(wfRoot(resolve(root)), slug);
  if (!existsSync(dir)) throw noFolder(`findings: no workflow folder ${dir}`, root);
  const ledger = readLedger(dir);
  // --source packet: the findings of an audit about the packet, which the slice stage places.
  const source = opt.source ?? null;
  // A review file shows one source and one scope: the packet (no slice) unless --slice names one.
  const scope = { source: source ?? 'review', slice: opt.slice ?? null };
  switch (verb) {
    case 'add': {
      if (!a) throw usage('findings add: <found.json> is required');
      const doc = JSON.parse(readFileSync(resolve(a), 'utf8'));
      const found = Array.isArray(doc) ? doc : doc.findings ?? [];
      const dimensions = opt.dimensions ? String(opt.dimensions).split(',').map((d) => d.trim()).filter(Boolean) : (doc.dimensions ?? []);
      const files = opt.files ? String(opt.files).split(',').map((f) => f.trim()).filter(Boolean) : (Array.isArray(doc.affectedFiles) ? doc.affectedFiles : null);
      // An open entry that the run did not find again resolves only on evidence: the scout cleared
      // it (`cleared` of found.json), or git shows that its lines changed since it was last seen.
      const evidence = source === 'packet' ? {} : { cleared: Array.isArray(doc.cleared) ? doc.cleared : [], touched: touchedSince(stepCheckout(resolve(root))) };
      // The merge reads the ledger again under its lock, so a parallel writer loses no entry.
      const r = updateLedger(dir, (now) => {
        // A packet run adds and finds again; it never resolves an earlier packet finding.
        const m = mergeRun(now, found, { ...scope, source: source ?? 'review', dimensions, files, run: opt.run ?? null, ...evidence, ...(source === 'packet' ? { resolvable: [], slice: null } : {}) });
        writeLedger(dir, m.ledger);
        return m;
      });
      out(opt.json ? { added: r.added, resurfaced: r.resurfaced, resolved: r.resolved, unconfirmed: r.unconfirmed, outOfScope: r.outOfScope, verdict: r.verdict } : `added ${r.added.length}, seen again ${r.resurfaced.length}, resolved ${r.resolved.length}${r.unconfirmed.length ? `, not confirmed ${r.unconfirmed.length} (${r.unconfirmed.join(', ')}: still open)` : ''}${r.outOfScope.length ? `, dropped ${r.outOfScope.length} outside the work packet` : ''}: ${r.verdict}`);
      return 0;
    }
    case 'metrics': {
      const m = metricsOf(ledger, scope);
      out(opt.json ? m : Object.entries(m).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`).join('\n'));
      return 0;
    }
    case 'list': {
      const rows = ledger.findings.filter((f) => (!source || f.source === source) && (opt.slice == null || f.slice === opt.slice) && (!opt.open || OPEN_STATUSES.has(f.status)));
      // A compact row each: the evidence, the fix and the history only with --full.
      const short = (f) => compact({ id: f.id, severity: f.severity, status: f.status, at: f.file ? `${f.file}${f.line ? `:${f.line}` : ''}` : null, issue: clip(f.issue, 120), slice: f.slice, source: f.source, commit: f.commit });
      out(opt.json ? (opt.full ? rows : rows.map(short)) : rows.length ? rows.map((f) => `${f.id} ${f.severity} ${f.status}${f.file ? ` ${f.file}${f.line ? `:${f.line}` : ''}` : ''}: ${opt.full ? f.issue : clip(f.issue, 120)}`).join('\n') : 'no findings');
      return 0;
    }
    case 'set': {
      if (!a || !b) throw usage('findings set: <id> <status> are required');
      // A dismissal by a decision names a live answer, steer or approval of the person.
      if (opt.decision) checkDismissDecision(dir, opt.decision);
      const e = updateLedger(dir, (now) => {
        // The commit of a fix is a commit of this repo.
        let commit = opt.commit ?? null;
        const repo = b === 'fixed' && commit ? stepCheckout(resolve(root)) : null;
        if (repo && gitRevParse(repo, 'HEAD')) {
          const full = gitRevParse(repo, `${commit}^{commit}`);
          if (!full) throw refuse(`findings set: ${commit} is not a commit of this repo`, agentFix('Run findings set again with --commit <the sha of the fix commit>, as git log shows it.'));
          commit = full;
        }
        const entry = setStatus(now, a, b, opt.reason ?? null, { commit, decision: opt.decision ?? null, refutedBy: opt['refuted-by'] ?? null });
        writeLedger(dir, now);
        return entry;
      });
      out(opt.json ? (opt.full ? e : compact({ id: e.id, status: e.status, commit: e.commit })) : `${e.id} ${e.status}`);
      return 0;
    }
    case 'place': {
      if (!a) throw usage('findings place: <id> is required, with --slice <slice>, --packet <later packet> --reason r, or --drop --reason r');
      if (opt.decision) checkDismissDecision(dir, opt.decision);
      const e = updateLedger(dir, (now) => {
        const entry = placeFinding(now, a, { slice: opt.slice ?? null, packet: opt.to ?? opt.packet ?? null, drop: Boolean(opt.drop), reason: opt.reason ?? null, decision: opt.decision ?? null });
        writeLedger(dir, now);
        return entry;
      });
      const left = unplacedFindings(readLedger(dir)).length;
      out(opt.json ? compact({ id: e.id, status: e.status, slice: e['placed-slice'], deferredTo: e['deferred-to'], left }) : `${e.id} ${e['placed-slice'] ? `on ${e['placed-slice']}` : e['deferred-to'] ? `deferred to ${e['deferred-to']}` : 'dropped'}; ${left} packet finding(s) left to place`);
      return 0;
    }
    case 'approve': {
      // The person approves packet findings in one call: each one keeps the person's weight, so only
      // the person moves it out of the packet. One approval entry of the person is the proof.
      const ids = opt.all ? 'all' : pos.slice(3).join(',').split(',').map((s) => s.trim()).filter(Boolean);
      if (ids !== 'all' && !ids.length) throw usage('findings approve: <id>[,<id>...] or --all is required');
      const d = addDecision(dir, { kind: 'approval', key: `packet-findings:${ids === 'all' ? 'all' : ids.join(',')}`, question: 'Approve these packet findings as work of this packet?', answer: ids === 'all' ? 'approved: every open packet finding' : `approved: ${ids.join(', ')}`, by: 'person', stage: opt.stage ?? 'slice' }, { root: resolve(root) });
      const marked = updateLedger(dir, (now) => { const m = approveFindings(now, ids, d.entry.id); writeLedger(dir, now); return m; });
      out(opt.json ? { approval: d.entry.id, marked } : `${d.entry.id}: ${marked.length} packet finding(s) carry the approval of the person`);
      return 0;
    }
    case 'table': {
      process.stdout.write(`Verdict: ${verdictOf(ledger, scope)}\n\n${findingsTable(ledger, scope)}\n`);
      return 0;
    }
    default:
      throw usage(`findings: unknown verb ${verb}`);
  }
}

// ---------------------------------------------------------------- record


/** `key=value` → [key, value], the value read as a YAML scalar or flow collection. */
export function fieldOf(arg) {
  const at = arg.indexOf('=');
  if (at < 1) throw usage(`record set: ${arg} is not key=value`);
  // Git Bash turns `key=/wf ...` into `key=C:/Program Files/Git/wf ...`; lib/msys.mjs undoes it.
  const { value: raw } = undoGitBashPath(arg.slice(at + 1));
  const warn = unrepairedWarning(arg.slice(0, at), raw);
  if (warn) process.stderr.write(warn);
  let value;
  try { value = raw === '' ? '' : parseYaml(raw); } catch { value = raw; }
  return [arg.slice(0, at), value];
}


const RECORD_VERBS = ['put', 'get', 'draft', 'set', 'edit', 'stage-done', 'list', 'where', 'migrate', 'evidence'];

// A plain `record get` of a record over this size prints its outline, not the whole record.
const BIG_RECORD = 8 * 1024;

function outlineText(name, o) {
  const size = (b) => (b >= 1024 ? `${(b / 1024).toFixed(1)} KB` : `${b} B`);
  return [
    `${name}: ${size(o.bytes)}`,
    'fields:',
    ...o.fields.map((f) => `  ${f.name}  ${size(f.bytes)}${f.items === undefined ? '' : ` (${f.items} item(s))`}`),
    'sections:',
    ...(o.top ? [`  (before the first ##)  ${size(o.top)}`] : []),
    ...o.sections.map((s) => `  ## ${s.heading}  ${size(s.bytes)}`),
  ].join('\n');
}


function runRecord(pos, opt) {
  const [verb, root, slug, ...rest] = pos;
  if (!RECORD_VERBS.includes(verb) || !root || !slug) {
    throw usage(`record: <${RECORD_VERBS.join('|')}> <root> <slug> are required`);
  }
  const dir = join(wfRoot(resolve(root)), slug);
  if (!existsSync(dir)) throw noFolder(`record: no workflow folder ${dir}`, root);
  switch (verb) {
    case 'put': {
      // The agents write the drafts in <wf-dir>/.draft/. A linked project of the old layout kept
      // them in the local .ai/workflows/<slug>/.draft/: put reads that folder second, for one release.
      const local = join(localWorkflowsRoot(resolve(root)), slug);
      const homes = local === dir ? [dir] : [dir, local];
      const named = (p) => basename(p);
      // A positional names a draft (04-plan-api.md) or the path of one, never the content itself.
      const notName = rest.find((p) => /[\r\n]/.test(p) || p.length > 240 || (/\s|^---/.test(basename(p)) && !existsSync(resolve(p))));
      if (notName !== undefined) {
        throw redo(`record put: ${JSON.stringify(notName.length > 60 ? `${notName.slice(0, 60)}…` : notName)} is no record name: put takes the names of drafts, not their content`,
          'Write the content to the draft with record draft (or the file-write tool, at the path that record draft prints), then run record put with the record name. A tool call takes the content inline: wf_run { "op": "record put", "records": { "<name>.md": "<the whole record>" } }.',
          `wf.mjs record draft ${word(root)} ${word(slug)} <name>`);
      }
      const drafts = rest.length
        // A named draft that was put already is in .draft/.put/ until the stage ends: put it again.
        ? rest.map((p) => (existsSync(resolve(p)) ? resolve(p) : homes.map((h) => draftPath(h, p)).find(existsSync) ?? homes.map((h) => keptPath(h, p)).find(existsSync) ?? draftPath(dir, p)))
        // A draft of the wf-dir wins over an old local draft of the same name.
        : homes.flatMap(draftsOf).filter((p, i, all) => all.findIndex((q) => named(q) === named(p)) === i);
      if (!drafts.length) throw redo(`record put: no draft in ${join(dir, DRAFT_DIR)}`, 'Write the draft with record draft first, then run record put again.', `wf.mjs record draft ${word(root)} ${word(slug)} <name>`);
      const results = drafts.map((p) => putChecked(dir, p, { root: resolve(root) }));
      // A put that refused one draft exits 1, and the drafts that it did put still get the
      // follow-up of a change (the INDEX.md row, the records commit): main reads this mark.
      opt.landed = results.some((r) => !r.errors.length);
      const ev = pruneEvidence(dir);
      out(opt.json ? { results, pruned: ev.pruned } : results.map((r) => (r.errors.length
        ? `refused ${r.name}: ${r.errors.join('; ')}`
        : [`put ${r.name} → ${r.file}${r.section ? `#${r.section}` : ''}`, ...(r.warnings ?? []).map((w) => `warning: ${w}`)].join('\n'))).concat(ev.pruned.map((p) => `pruned evidence ${p}`)).join('\n'));
      return results.some((r) => r.errors.length) ? 1 : 0;
    }
    case 'get': {
      if (!rest.length) throw usage('record get: <name> is required');
      // Several names read in one call; --fields a,b prints only those frontmatter fields.
      // --section, --field and --outline read one part; a record over 8 KB prints its outline
      // unless --full asks for all of it.
      const keys = opt.fields ? String(opt.fields).split(',').map((k) => k.trim()).filter(Boolean) : null;
      const docs = rest.map((name) => {
        const n = resolveRecord(dir, name, 'record get');
        return { name, n, doc: readDoc(dir, n) };
      });
      const missing = docs.filter((d) => !d.doc);
      for (const d of missing) process.stderr.write(`wf.mjs: ${noRecord(d.name, slug, dir)}\n`);
      if (missing.length) printFix(agentFix('Run record get again with a name of a record that the error lists.'));
      const found = docs.filter((d) => d.doc);
      const part = (d) => {
        if (opt.outline) return outlineOf(d.doc);
        // --section frontmatter: the fields of the record, which are no ## section.
        if (opt.section !== undefined && /^(front-?matter|fields|yaml)$/i.test(String(opt.section).trim())) return d.doc.frontmatter ?? {};
        if (opt.section !== undefined) return sectionText(d.doc.body, String(opt.section));
        if (opt.field !== undefined) return getPath(d.doc.frontmatter ?? {}, String(opt.field));
        return keys ? pick(d.doc.frontmatter ?? {}, keys) : d.doc;
      };
      const many = rest.length > 1;
      // A read of the intake or the shape names what binds the work beyond it (later steers, the
      // steers of the brainstorm aimed at the packet, held questions): on stderr, so the record
      // stays as it is for record put, and a tool result carries it as a warning.
      if (found.some((d) => SCOPE_RECORDS.test(d.n)) && opt.field === undefined && !keys) {
        const s = bindingScope(dir, { root: word(root) });
        if (s) process.stderr.write(`${s.text}\n`);
      }
      // A whole record over 8 KB comes back as its outline in JSON too, with the read of each part.
      const whole = (d) => !opt.outline && opt.section === undefined && opt.field === undefined && !keys;
      const jsonPart = (d) => (whole(d) && !opt.full && Buffer.byteLength(docText(d.doc), 'utf8') > BIG_RECORD
        ? { outline: outlineOf(d.doc), truncated: true, read: `record get ${word(root)} ${word(slug)} ${d.n} --section "<heading>" (or --field <path>, or --full)` }
        : part(d));
      // A record comes back as it is, its null and empty fields too: a reader writes it back with record put.
      if (opt.json) process.stdout.write(`${JSON.stringify(many ? Object.fromEntries(found.map((d) => [d.n, jsonPart(d)])) : found[0] ? jsonPart(found[0]) : null)}\n`);
      else {
        for (const d of found) {
          if (many) process.stdout.write(`==> ${d.n} <==\n`);
          const v = part(d);
          if (opt.outline) process.stdout.write(`${outlineText(d.n, v)}\n`);
          else if (opt.section !== undefined) process.stdout.write(typeof v === 'string' ? v : stringifyYaml(v).replace(/\n?$/, '\n'));
          else if (opt.field !== undefined) process.stdout.write(v !== null && typeof v === 'object' ? stringifyYaml(v).replace(/\n?$/, '\n') : `${v}\n`);
          else if (keys) process.stdout.write(stringifyYaml(v).replace(/\n?$/, '\n'));
          else {
            const text = docText(d.doc);
            if (opt.full || Buffer.byteLength(text, 'utf8') <= BIG_RECORD) process.stdout.write(text);
            else {
              process.stdout.write(`${outlineText(d.n, outlineOf(d.doc))}\n`);
              process.stdout.write(`${d.n} is over 8 KB, so this is its outline. Read one part with --section <heading> or --field <path>, or all of it with --full.\n`);
            }
          }
          if (many) process.stdout.write('\n');
        }
      }
      return missing.length ? 1 : 0;
    }
    case 'stage-done': {
      const [stage, slice] = rest;
      if (!stage) throw usage(`record stage-done: <stage> is required; the stages are: ${Object.keys(STAGE_FILES).join(', ')}`);
      // An implement ends only when each required slice check ran on the code that the slice ends with.
      let unmet = [];
      if (stage === 'implement' && slice && (opt.status ?? 'complete') === 'complete') {
        const st = sliceCheckState(dir, slice, { checkout: stepCheckout(resolve(root)), planBody: planDocOf(dir, slice)?.body ?? '' });
        if (st.blocking.length) {
          throw refuse(`record stage-done: the implement of ${slice} is not complete: ${st.blocking.join('; ')}`,
            agentFix('Run each check that is named on the code as it is now, and record its result with step check --sha HEAD. A check that cannot run here is recorded with --result not-run only when the plan marks it optional (--optional). Then run record stage-done again.', `wf.mjs step check ${word(root)} ${word(slug)} ${word(slice)}`));
        }
        unmet = st.unmet;
        // Implement leaves no red test behind: each one is removed, ignored or deferred, with its reason.
        const red = redTestGate(resolve(root), dir, slice, { suites: [...new Set([...STAGE_SUITES.implement, ...WHOLE_SUITES])] });
        if (red.blocking.length) {
          throw refuse(`record stage-done: the implement of ${slice} leaves red tests: ${red.blocking.join('; ')}`,
            agentFix('Fix each red test and run the suite again, or settle it in red-tests of the implement record: { test, outcome: removed|ignored, reason } or { test, outcome: deferred, fixed-by: <the slice or the event that fixes it> }. Then run record stage-done again.', `wf.mjs record set ${word(root)} ${word(slug)} ${stageFileOf(dir, '05-implement', slice, frontmatterOfDoc(dir, '00-index.md') ?? {})} "red-tests+={test: <name>, outcome: deferred, fixed-by: <slice>}"`));
        }
      }
      // A review ends only when each BLOCKER finding has an outcome in the ledger.
      if (stage === 'review' && (opt.status ?? 'complete') === 'complete') {
        const open = readLedger(dir).findings.filter((f) => f.source === 'review' && f.severity === 'BLOCKER' && f.status === 'open' && (!slice || (f.slice ?? null) === null || f.slice === slice));
        if (open.length) throw refuse(`record stage-done: the review has ${open.length} BLOCKER finding${open.length === 1 ? '' : 's'} with no outcome: ${open.map((f) => f.id).join(', ')}`, agentFix('Fix each one and record it with findings set <id> fixed --commit <sha>. When a fix cannot be made, record findings set <id> could-not-fix --reason "<why>" and return it in couldNotFixBlockers.'));
        // A deferred or could-not-fix BLOCKER keeps the verdict dont-ship: the review stops, and does not end complete.
        // The packet review ends with no owed pass: each one is met (a red keeps the gate of its slice).
        if (!slice) {
          const g = owedAtReviewGate(dir);
          if (g.blocking.length) throw refuse(`record stage-done: the review cannot end while ${g.blocking.length} pass(es) are owed: ${g.blocking.join('; ')}`, agentFix(g.fix));
        }
        if (verdictOf(readLedger(dir), { source: 'review', slice: slice ?? undefined }) === 'dont-ship') throw refuse('record stage-done: the review verdict of the findings ledger is dont-ship: a BLOCKER finding is still open (deferred or could-not-fix)', agentFix('Fix the BLOCKER and record it with findings set <id> fixed --commit <sha>. When it cannot be fixed, the review is a hard stop: end it with record stage-done review --status in-progress, and return the finding in couldNotFixBlockers.'));
      }
      // A verify passes only on the code that its checks ran on, and an accept names who accepted.
      if (stage === 'verify' && slice) {
        const g = verifyGate(dir, slice, { checkout: stepCheckout(resolve(root)), planBody: planDocOf(dir, slice)?.body ?? '', projectRoot: resolve(root) });
        if (g.blocking.length) throw refuse(`record stage-done: the verify of ${slice} cannot end as it is: ${g.blocking.join('; ')}`, agentFix(g.fix));
      }
      const changes = stageDone(dir, slug, stage, slice ?? null, { next: opt.next ?? null, status: opt.status ?? null, reason: opt.reason ?? null, decision: opt.decision ?? null });
      const heldAsks = holdUnheldAsks(dir);
      // The whole suite runs of the stage go into its record, and the count of the next stage starts at 0.
      const wholeRuns = closeWholeRuns(resolve(root), slug, stage, slice ?? null);
      const stageRecord = PREFIX_OF_STAGE[stage] ? (slice ? stageFileOf(dir, PREFIX_OF_STAGE[stage], slice, frontmatterOfDoc(dir, '00-index.md') ?? {}) : `${PREFIX_OF_STAGE[stage]}.md`) : null;
      if (stageRecord && frontmatterOfDoc(dir, stageRecord)) {
        const fm = frontmatterOfDoc(dir, stageRecord);
        // A stage with no whole run keeps its record as it is.
        if ((wholeRuns || Object.hasOwn(fm, 'whole-runs')) && fm['whole-runs'] !== wholeRuns) setFields(dir, stageRecord, { 'whole-runs': wholeRuns, ...(fm['updated-at'] ? { 'updated-at': fm['updated-at'] } : {}) });
      }
      // A slug-wide review names the commit it cleared, so a later run that built nothing does not review it again.
      if (stage === 'review' && !slice && (opt.status ?? 'complete') === 'complete' && frontmatterOfDoc(dir, '07-review.md')) {
        const head = gitRevParse(stepCheckout(resolve(root)), 'HEAD');
        const fm = frontmatterOfDoc(dir, '07-review.md');
        if (head && fm['reviewed-head'] !== head) setFields(dir, '07-review.md', { 'reviewed-head': head, ...(fm['updated-at'] ? { 'updated-at': fm['updated-at'] } : {}) });
      }
      // The drafts that were put in this stage are kept until here, for a second edit.
      for (const h of new Set([join(localWorkflowsRoot(resolve(root)), slug), dir])) clearKept(h, { slice: slice ?? null });
      // An implement stage of a project with no suite for implement gets the receipt that says so.
      const none = stage === 'implement' && slice ? noSuiteReceipt(resolve(root), dir, slice, { now: nowIso() }) : null;
      const receipt = none?.result === 'none' ? `; receipt: none (${NO_SUITE})` : '';
      const unmetText = unmet.length ? `; ${unmet.length} check(s) not met go to verify: ${unmet.map((c) => c.name).join(', ')}` : '';
      const heldText = heldAsks.length ? `; held for the person: ${heldAsks.join(', ')} (an issue that a placement left with the person)` : '';
      out(opt.json ? { ...changes, ...(receipt ? { receipt: `none (${NO_SUITE})` } : {}), ...(unmet.length ? { unmetChecks: unmet } : {}), ...(heldAsks.length ? { heldAsks } : {}) } : `${stage}${slice ? ` ${slice}` : ''} done: progress.${stage}=${changes[`progress.${stage}`]}; next ${changes['next-invocation']}${receipt}${unmetText}${heldText}`);
      return 0;
    }
    case 'draft': {
      // The record as a draft, ready for an edit and a put: the change of a body in three steps.
      const [name] = rest;
      if (!name) throw usage('record draft: <name> is required');
      const n = resolveRecord(dir, name, 'record draft');
      const doc = readDoc(dir, n);
      if (!doc) {
        // A record that does not exist yet: the frontmatter template of its type and the skeleton
        // of its sections (schemas/skeletons/).
        const found = skeletonFor(n);
        if (!found) { process.stderr.write(`wf.mjs: ${noRecord(name, slug, dir)}\n`); return 1; }
        const path = draftPath(dir, found.name);
        mkdirSync(dirname(path), { recursive: true });
        if (existsSync(path)) throw redo(`record draft: the draft ${path} exists`, 'Edit that draft and run record put, or delete it to start from the skeleton.');
        writeFileAtomic(path, `${stampOf(found.skeleton.type, { slug, slice: found.slice })}\n${skeletonBody(found.skeleton, { slice: found.slice })}`);
        out(opt.json ? { name: found.name, draft: path, skeleton: found.skeleton.type } : `draft ${found.name} → ${path} (the skeleton of ${found.skeleton.type}: each section with its purpose); write it, then run record put`);
        return 0;
      }
      const path = draftPath(dir, n);
      mkdirSync(dirname(path), { recursive: true });
      writeFileAtomic(path, `---\n${stringifyYaml(doc.frontmatter ?? {})}\n---\n${doc.body ?? ''}`);
      out(opt.json ? { name: n, draft: path } : `draft ${n} → ${path}; edit it, then run record put`);
      return 0;
    }
    case 'set': {
      const [name, ...fields] = rest;
      if (!name || !fields.length) throw usage(`record set: <name> <key=value>... are required. The forms are: ${PATH_FORMS}`);
      const n = resolveRecord(dir, name, 'record set');
      const r = setRecordPaths(dir, n, fields, { slug, root: resolve(root), reopen: opt.reopen ?? null });
      // The values of the paths it set, not the whole frontmatter (--full).
      const after = () => Object.fromEntries(r.keys.map((k) => { try { return [k, getPath(r.frontmatter, k) ?? null]; } catch { return [k, null]; } }));
      out(opt.json ? (opt.full ? r.frontmatter : { name: n, set: after() }) : `set ${r.keys.join(', ')} in ${n}`);
      return 0;
    }
    case 'edit': {
      // One section or one exact text of a body, changed in place with the checks of put.
      const [name] = rest;
      const bySection = opt.section !== undefined && opt.from !== undefined;
      const byReplace = opt.replace !== undefined && opt.with !== undefined;
      if (!name || bySection === byReplace) {
        throw usage('record edit: <name> and one of --section <heading> --from <file> or --replace <old> --with <new> are required');
      }
      const n = resolveRecord(dir, name, 'record edit');
      const change = bySection
        ? { section: String(opt.section), text: readFileSync(resolve(String(opt.from)), 'utf8') }
        : { replace: String(opt.replace), with: String(opt.with) };
      const r = editRecord(dir, n, change, { slug, root: resolve(root) });
      out(opt.json ? r : r.errors.length ? `refused ${r.name}: ${r.errors.join('; ')}` : `edit ${r.name} → ${r.file}${r.section ? `#${r.section}` : ''}`);
      return r.errors.length ? 1 : 0;
    }
    case 'list': {
      const names = listDocs(dir);
      out(opt.json ? names : names.join('\n'));
      return 0;
    }
    case 'where': {
      const [name] = rest;
      if (!name) throw usage('record where: <old path> is required');
      const to = redirectOf(name);
      out(to ?? `${name} keeps its place`);
      return 0;
    }
    case 'evidence': {
      const r = pruneEvidence(dir, { dryRun: Boolean(opt.check) });
      const mb = (b) => `${(b / 1048576).toFixed(1)} MB`;
      out(opt.json ? r : [`evidence ${mb(r.bytes)} of ${mb(r.cap)}, ${r.kept} run(s)`, ...r.pruned.map((p) => `${opt.check ? 'would prune' : 'pruned'} ${p}`)].join('\n'));
      return 0;
    }
    case 'migrate': {
      const r = migrateWorkflow(dir);
      // The fields that are worked out from the records are worked out again: a count kept by hand is corrected.
      const derived = deriveWorkflow(dir);
      const show = (v) => (v === null || v === undefined ? 'none' : typeof v === 'object' ? JSON.stringify(v) : String(v));
      const lines = derived.map((d) => (d.fields ? `derived ${d.record}: ${Object.entries(d.fields).map(([k, [a, b]]) => `${k} ${show(a)} → ${show(b)}`).join(', ')}` : `derived ${d.record}: in step with the roster`));
      out(opt.json ? { ...r, derived } : [...r.moved.map((m) => `moved ${m.from} → ${m.to}`), ...r.kept.map((k) => `kept ${k}`), ...lines].join('\n') || 'nothing to move');
      return 0;
    }
    default: return 2;
  }
}

// ---------------------------------------------------------------- consent

function runConsent(pos, opt) {
  const [verb, root, slug] = pos;
  if (!['check', 'grant', 'revoke'].includes(verb) || !root || !slug) throw usage('consent: <check|grant|revoke> <root> <slug> are required');
  const projectRoot = resolve(root);
  if (verb === 'check') {
    const r = checkConsent(projectRoot, slug);
    const ask = r.question ? [`ask: ${r.question}`, `then: wf.mjs consent grant <root> ${r.for}`] : [];
    out(opt.json ? r : r.ok ? `consent: ${slug} runs under the consent of ${r.via} (${r.consent.at})` : [`no consent for ${slug}`, ...ask].join('\n'));
    return r.ok ? 0 : 1;
  }
  const r = verb === 'grant' ? grantConsent(projectRoot, slug, { witness: opt.witness ?? null }) : revokeConsent(projectRoot, slug);
  if (opt.json) { out(r); return r.ok ? 0 : 1; }
  if (r.ok) { out(`${verb === 'grant' ? 'granted' : 'revoked'}: ${slug}`); return 0; }
  // The refusal names the exact question, and the commands that follow the person's answer.
  const how = r.question ? [
    `ask the person this exact question with the question tool, so that its answer event is written: ${r.question}`,
    `record the answer: wf.mjs decide add "${root}" ${slug} --key consent --question "${r.question}" --answer "<the answer>"`,
    `then run: wf.mjs consent grant "${root}" ${slug}`,
  ] : [];
  out([`not ${verb === 'grant' ? 'granted' : 'revoked'}: ${r.reason}`, ...how].join('\n'));
  return 1;
}

// ---------------------------------------------------------------- base, ship

function runBase(pos, opt) {
  const [verb, root] = pos;
  if (verb !== 'check' || !root) throw usage('base: check <root> is required');
  const projectRoot = resolve(root);
  const base = opt.base ?? (defaultRun('git', ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'], { cwd: projectRoot }).stdout.replace(/^origin\//, '') || 'main');
  const r = baseCheck(projectRoot, base, { remote: opt.remote ?? 'origin' });
  out(opt.json ? r : `${base}: ${r.state}${r.fastForwarded ? ` (fast-forwarded ${r.behind})` : ''}${r.reason ? ` — ${r.reason}` : ''}`);
  if (r.stop && !opt.json) printFix(r.fix ?? personFix(`Check the base branch ${base} with git status and git log, and bring it in line with its remote by hand, then run the command again.`));
  return r.stop ? 1 : 0;
}

function runWorktree(pos, opt) {
  const [verb, root, slug, name, commit] = pos;
  if (verb === 'add') {
    if (!root || !slug || !name || !commit) throw usage('worktree: add <root> <slug> <name> <commit> are required');
    const r = addScratchWorktree(resolve(root), slug, name, commit);
    out(opt.json ? r : r.ok ? r.path : r.error);
    if (!r.ok && !opt.json) printFix(r.fix);
    return r.ok ? 0 : 1;
  }
  if (verb === 'remove') {
    if (!root || !slug) throw usage('worktree: remove <root> <slug> are required');
    const r = removeScratchWorktrees(resolve(root), slug, name ?? null);
    const kept = [...r.refused, ...r.failed];
    if (opt.json) out(r);
    else {
      const lines = [...r.removed.map((p) => `removed ${p}`), ...kept.map((k) => `kept ${k.path}: ${k.reason}`)];
      out(lines.join('\n') || 'no scratch worktree');
      if (kept.length) printFix(personFix('Each kept worktree may hold work: check it with git status before it is removed by hand.'));
    }
    return kept.length ? 1 : 0;
  }
  if (verb === 'leftovers') {
    if (!root || !slug) throw usage('worktree: leftovers <root> <slug> are required');
    const branches = leftoverBranches(resolve(root), slug);
    out(opt.json ? { branches } : branches.length ? branches.map((b) => `${b.branch}: ${b.ahead} commit${b.ahead === 1 ? '' : 's'} that HEAD does not have`).join('\n') : 'no side branch holds work that HEAD does not have');
    return 0;
  }
  throw usage('worktree: <add|remove|leftovers> is required');
}

// A rule and, on the next line, the check that the review applies to each diff.
const ruleWithCheck = (r) => [ruleLine(r), ruleCheckLine(r)].filter(Boolean).join('\n  ');

/** The workflows of a project, each with its folder, whether it is open, and its roster. */
async function projectWorkflows(projectRoot) {
  const list = await scanWorkflowIndexes({ projectRoot });
  return list.map((w) => {
    let roster = [];
    try { roster = rosterOf(w.workflowDir); } catch { roster = []; }
    return { slug: w.directorySlug ?? w.slug, dir: w.workflowDir, open: !TERMINAL_WORKFLOW_STATUSES.has(String(w.frontmatter?.status ?? w.status ?? '')), roster };
  });
}

/**
 * Move the old carried list of a project (`.scratch/carried-reds.txt`) into wf: each line that
 * names one open slice is carried to it, with a note; every other line waits in the unplaced list
 * for the person. A line already in wf is skipped, so the import runs again safely. `check`: only
 * report. Returns the plan with what was written.
 */
/** How the reds of a project run: the carried-run template of its config, or nextest in a cargo project. */
function carriedRunner(projectRoot) {
  let template = null;
  try { template = JSON.parse(readFileSync(projectConfigPath(projectRoot), 'utf8'))['carried-run'] ?? null; } catch { template = null; }
  const cargo = existsSync(join(projectRoot, 'Cargo.toml'));
  return (name) => runOf(name, { template, cargo });
}

/** The note that a slice owes a carried red: what to fix, and the command that checks it. */
const owedNote = (name, why, command) => `The test "${name}" is red and this slice owes it: ${why}. Fix it here, then record it met with step check --name "${name}" --run "${command ?? '<the command that runs this test>'}": the verify of this slice does not pass while it is owed.`;

async function importCarried(projectRoot, { file = null, from = null, check = false } = {}) {
  const path = resolve(projectRoot, file ?? OLD_LIST);
  if (!existsSync(path)) return { file: path, missing: true, placed: [], unplaced: [], skipped: [] };
  const workflows = await projectWorkflows(projectRoot);
  let fromWf = null;
  if (from) {
    const w = workflows.find((x) => x.slug === from);
    if (!w) throw refuse(`carried import: no workflow ${from}`, agentFix('Give --from the workflow whose decision ids the lines name, or leave it out.'));
    fromWf = { slug: from, decisions: liveDecisions(decisionsOf(w.dir)) };
  }
  const known = knownNames(wfRoot(projectRoot), workflows.map((w) => w.dir));
  const run = carriedRunner(projectRoot);
  const plan = planImport(parseCarriedList(readFileSync(path, 'utf8')), workflows, { from: fromWf, known });
  for (const l of [...plan.placed, ...plan.unplaced]) l.command = run(l.name);
  if (check) return { file: path, check: true, ...plan };
  const source = relative(projectRoot, path).replace(/\\/g, '/');
  for (const p of plan.placed) {
    const dir = workflows.find((w) => w.slug === p.to.slug).dir;
    addCarried(dir, { name: p.name, command: p.command, from: { slug: p.source?.slug ?? from ?? 'project', slice: p.source?.slice ?? null, source, ...(p.decisions.length ? { decisions: p.decisions } : {}) }, to: p.to, reason: p.why || `imported from ${source}` });
    addDecision(dir, {
      kind: 'note', by: 'stage', scope: { slice: p.to.slice },
      key: `carried-red:import:${p.name}`.slice(0, 200),
      question: `A red carried to this slice (imported from ${source})`,
      answer: owedNote(p.name, p.why || 'no reason was written', p.command),
    }, { root: projectRoot });
  }
  for (const u of plan.unplaced) writeUnplaced(wfRoot(projectRoot), { name: u.name, why: u.why, source, decisions: u.decisions, guesses: u.guesses, ...(u.command ? { command: u.command } : {}), ...(u.source ? { foundIn: `${u.source.slug}:${u.source.slice}` } : {}), ...(u.note ? { note: u.note } : {}) });
  return { file: path, ...plan };
}

const importText = (r) => r.missing ? `no old carried list at ${r.file}` : [
  `${r.check ? 'would import' : 'imported'} from ${r.file}: ${r.placed.length} carried to a slice, ${r.unplaced.length} waiting for the person, ${r.skipped.length} already in wf`,
  ...r.placed.map((p) => `- ${p.name} → ${p.to.slug}:${p.to.slice} (${p.to.by})`),
  ...r.unplaced.map((u) => `- ${u.name} → unplaced${u.source ? `; found in ${u.source.slug}:${u.source.slice} (${u.source.by})` : ''}${u.guesses.length ? `; guesses: ${u.guesses.join(', ')}` : ''}${u.note ? `; ${u.note}` : ''} (${u.why || 'no why'})`),
  ...(r.check || !(r.placed.length || r.unplaced.length) ? [] : [`next: the person places or drops each unplaced red (carried place, carried drop). Then change the launcher of the project to read wf.mjs carried list --names, and delete ${r.file}.`]),
].join('\n');

async function runCarried(pos, opt) {
  const [verb, root, name] = pos;
  if (!['import', 'list', 'place', 'drop'].includes(verb) || !root) throw usage('carried: <import|list|place|drop> <root> are required');
  const projectRoot = resolve(root);
  if (verb === 'import') {
    const r = await importCarried(projectRoot, { file: opt.file ?? null, from: opt.from ?? null, check: Boolean(opt.check) });
    out(opt.json ? r : importText(r));
    return 0;
  }
  const workflows = await projectWorkflows(projectRoot);
  if (verb === 'list') {
    const owed = [];
    for (const w of workflows) {
      let rows = [];
      try { rows = readChecks(w.dir); } catch { rows = []; }
      for (const s of new Set(readCarried(w.dir).map((e) => e.to).filter(Boolean))) for (const e of carriedInto(w.dir, s, rows)) if (e.state === 'owed') owed.push({ ...e, slug: w.slug });
    }
    const unplaced = readUnplaced(wfRoot(projectRoot));
    // --names: one `<binary_id> <test>` a line, for a launcher that leaves the carried reds out of
    // full runs. A name that is no test (a check name) would break the launcher's filter: it is
    // left out, and named on stderr.
    if (opt.names) {
      const names = [...new Set([...owed.filter((e) => !isPass(e)).map((e) => e.name), ...unplaced.map((u) => u.name)])];
      const notTests = names.filter((x) => !testOf(x));
      out(names.filter((x) => testOf(x)).join('\n'));
      if (notTests.length) process.stderr.write(`carried list --names: left out ${notTests.length} name(s) that are no "<binary_id> <test>": ${notTests.map((x) => `"${x}"`).join(', ')}. The person drops or places each one again under its test name (carried drop, carried place).\n`);
      return 0;
    }
    out(opt.json ? { owed, unplaced } : [
      `${owed.length} owed by a slice, ${unplaced.length} waiting for the person`,
      ...owed.map((e) => `- ${isPass(e) ? 'owed pass ' : ''}${e.name} → ${e.slug}:${e.to} (${e.reason})`),
      ...unplaced.map((u) => `- ${u.name} → unplaced${(u.guesses ?? []).length ? `; guesses: ${u.guesses.join(', ')}` : ''} (${u.why || 'no why'})`),
    ].join('\n'));
    return 0;
  }
  if (!name) throw usage(`carried ${verb}: <name> is required: the name as carried list prints it`);
  if (!String(opt.reason ?? '').trim()) throw redo(`carried ${verb}: --reason is required`, `Run the command again with --reason "<the person's reason>".`);
  personOnly(verb === 'place' ? 'place a carried red' : 'drop a carried red');
  const waiting = readUnplaced(wfRoot(projectRoot)).find((u) => u.name === name);
  if (verb === 'place') {
    const to = carryTarget(opt.to, null);
    const w = workflows.find((x) => x.slug === to.slug);
    if (!to.slug || !w) throw refuse(`carried place: --to needs <slug>:<slice> of a workflow of this project`, agentFix('Run the command again with --to <slug>:<slice>.'));
    checkCarry({ from: { slug: 'project', slice: null }, to, roster: w.roster, reason: opt.reason, result: 'not-met' });
    const command = waiting?.command ?? carriedRunner(projectRoot)(name);
    addCarried(w.dir, { name, command, from: { slug: 'project', slice: null, ...(waiting?.source ? { source: waiting.source } : {}) }, to, reason: opt.reason });
    addDecision(w.dir, { kind: 'note', by: 'stage', scope: { slice: to.slice }, key: `carried-red:placed:${name}`.slice(0, 200), question: 'A red that the person placed on this slice', answer: owedNote(name, String(opt.reason).trim(), command) }, { root: projectRoot });
    if (waiting) writeUnplaced(wfRoot(projectRoot), { name, placed: `${to.slug}:${to.slice}`, reason: String(opt.reason).trim() });
    out(`placed ${name} on ${to.slug}:${to.slice}`);
    return 0;
  }
  // drop: from the unplaced list, or from every workflow that it was carried to (--to: only that one).
  const only = opt.to ? carryTarget(opt.to, null) : null;
  const dropped = [];
  if (waiting && !only) { writeUnplaced(wfRoot(projectRoot), { name, dropped: String(opt.reason).trim() }); dropped.push('the unplaced list'); }
  for (const w of workflows) {
    if (only && w.slug !== only.slug) continue;
    for (const to of new Set(readCarried(w.dir).filter((e) => e.name === name && !e.dropped && (!only || e.to === only.slice)).map((e) => e.to))) {
      dropCarried(w.dir, { name, to, reason: opt.reason });
      dropped.push(`${w.slug}:${to}`);
    }
  }
  if (!dropped.length) throw refuse(`carried drop: no carried red ${name}`, agentFix('Run carried list to see the names, then run the command again with one of them.'));
  out(`dropped ${name} from ${dropped.join(', ')}`);
  return 0;
}

function runRule(pos, opt) {
  const [verb, root, key] = pos;
  if (!['add', 'list', 'end', 'candidates', 'adopt', 'audit'].includes(verb) || !root) throw usage('rule: <add|list|end|candidates|adopt|audit> <root> are required');
  const projectRoot = resolve(root);
  if (verb === 'audit') {
    return projectWorkflows(projectRoot).then((workflows) => {
      // Each workflow with its list and packet: a rule or a list steer of one list is audited only
      // against the workflows of that list, and the audit of a packet reads its list steers.
      const placed = workflows.map((w) => {
        const p = packetOfWorkflow(w.dir);
        return { ...w, list: p?.source ?? (existsSync(join(w.dir, 'work', 'index.md')) ? w.slug : null), packet: p?.key ?? null };
      });
      // The live packets of a list as its board gives them (campaign scope-migrate judges a copy group by them).
      const liveCount = new Map();
      const livePackets = (list) => {
        if (!liveCount.has(list)) {
          const w = placed.find((x) => x.slug === list);
          let n = null;
          try { n = w ? listPackets(w.dir).filter((p) => !['done', 'dropped'].includes(p.state)).length : null; } catch { n = null; }
          liveCount.set(list, n);
        }
        return liveCount.get(list);
      };
      const whole = auditRules(readRules(projectRoot), placed, { all: Boolean(opt.all) || Boolean(opt.workflow), exists: existsIn(projectRoot), fold: (w) => foldState(w.dir), livePackets });
      if (opt.workflow && !whole.workflows.includes(opt.workflow)) throw refuse(`rule audit: no workflow ${opt.workflow}`, agentFix('Run rule audit with no --workflow, or give the slug of a workflow of this project.'));
      const a = opt.workflow ? auditOf(whole, opt.workflow) : whole;
      out(opt.json ? (opt.workflow ? a : { ...a, steers: a.steers.length }) : auditText(a, { steers: Boolean(opt.workflow) }));
      return 0;
    });
  }
  if (verb === 'list') {
    const rules = readRules(projectRoot).filter((r) => !opt.list || r.list === opt.list);
    out(opt.json ? rules : rules.length ? rules.map(ruleWithCheck).join('\n') : 'no rules');
    return 0;
  }
  if (verb === 'candidates') {
    const c = ruleCandidates(projectRoot);
    out(opt.json ? c : c.length ? c.map((g) => `in ${g.workflows} workflows: ${g.entries[0].slug}:${g.entries[0].id} [${g.key ?? 'no key'}] ${g.text.slice(0, 160)}`).join('\n') : 'no steer repeats in 3 or more workflows');
    return 0;
  }
  if (verb === 'adopt') {
    if (!opt.from) throw usage('rule adopt: --from <slug>:<id> is required');
    const r = adoptRule(projectRoot, { from: opt.from, key: opt.key ?? null, check: opt['check-text'] ?? null });
    out(opt.json ? r : `added ${ruleWithCheck(r.rule)}\nended ${r.ended.length} steer(s) that said the same in ${new Set(r.ended.map((e) => e.slug)).size} workflow(s)`);
    return 0;
  }
  if (verb === 'add') {
    // --list <brainstorm>: a rule of one list, read by the packets of that list only.
    const list = typeof opt.list === 'string' ? opt.list : null;
    if (opt.list && !list) throw usage('rule add --list: the slug of the brainstorm whose list the rule binds is required');
    const r = addRule(projectRoot, { key: opt.key ?? key ?? null, text: opt.text, check: opt['check-text'] ?? null, list });
    if (list && r.rule) tellBuilding(join(wfRoot(projectRoot), list), { text: `A new rule of the list binds this packet from its next stage: [${r.rule.key}] ${String(r.rule.text).slice(0, 300)}`, key: `list-rule-${r.rule.key}` });
    out(opt.json ? r : `${r.replaced ? 'replaced' : 'added'} ${ruleWithCheck(r.rule)}`);
    return 0;
  }
  const r = endRule(projectRoot, key, opt.reason);
  out(opt.json ? r : `ended ${ruleLine(r)}`);
  return 0;
}

/** `packet scope`: everything that binds a packet, in one read. `packet fold`: mark its steers folded into its shape. */
function runPacket(pos, opt) {
  const [verb, root, slug] = pos;
  if (!['scope', 'fold'].includes(verb) || !root || !slug) throw usage('packet: <scope|fold> <root> <slug> are required');
  const dir = join(wfRoot(resolve(root)), slug);
  if (!existsSync(dir)) throw noFolder(`packet: no workflow folder ${dir}`, root);
  if (verb === 'fold') {
    const r = foldPacket(dir);
    out(opt.json ? r : `fold r${r.revision}: ${r.folded.length} steer(s) folded into the shape${r.cleared.length ? `, ${r.cleared.length} stale mark(s) cleared` : ''}`);
    return 0;
  }
  const s = packetScope(resolve(root), dir);
  out(opt.json ? s : scopeText(s));
  return 0;
}

function runSliceFiles(pos, opt) {
  const [root, slug, a, b] = pos;
  if (!root || !slug || (a && !b)) throw usage('slice-files: <root> <slug> are required, with no slice or with two slices');
  const dir = join(wfRoot(resolve(root)), slug);
  if (!existsSync(dir)) throw noFolder(`slice-files: no workflow folder ${dir}`, root);
  if (opt.with != null) {
    // The workflows that can run at the same time, each in its own worktree.
    const slugs = [...new Set([slug, ...String(opt.with).split(',').map((s) => s.trim()).filter(Boolean)])];
    for (const s of slugs) if (!existsSync(join(wfRoot(resolve(root)), s))) throw noFolder(`slice-files: no workflow folder for ${s}`, root);
    const r = fleetReport(wfRoot(resolve(root)), slugs);
    out(opt.json ? r : fleetText(r));
    return 0;
  }
  if (a) {
    const p = pairOf(dir, a, b);
    out(opt.json ? p : !p.known ? `${a} or ${b} has no file list` : p.shared.length ? `${a} and ${b} share: ${p.shared.join(', ')}` : `${a} and ${b} share no file`);
    return 0;
  }
  const r = orderReport(dir);
  out(opt.json ? r : orderText(r));
  return 0;
}

const TASK_PREFIX = 'ship-ready:';

function runShip(pos, opt) {
  const [verb, root, slug] = pos;
  if (!['facts', 'ready', 'merge', 'finish'].includes(verb) || !root) throw usage('ship: <facts|ready|merge|finish> <root> are required');
  const projectRoot = resolve(root);
  const index = slug ? frontmatterOf(join(wfRoot(projectRoot), slug), INDEX_NAME) : null;
  if (slug && !index) throw noFolder(`ship: no workflow ${slug}`, root);
  const base = opt.base ?? index?.['base-branch'] ?? null;
  if (verb === 'facts') {
    const f = shipFacts(projectRoot, base);
    out(opt.json ? f : f.ok ? `${f.repo} ${f.base}: merge by ${f.method ?? 'nothing allowed'} (allowed ${f.allowed.join(', ') || 'none'}); reviews ${f.requiredReviews}; merge queue ${f.mergeQueue}; ${f.direct ? 'ship merges' : 'ship prints the command'}` : f.reason);
    if (!f.ok && !opt.json) printFix(f.fix ?? personFix('Check that gh is installed and signed in (gh auth status) and that the repo has a GitHub remote, then run the command again.'));
    return f.ok ? 0 : 1;
  }
  if (verb === 'ready') {
    const gaps = readyGaps(projectRoot, { base, allowNoPlan: Boolean(opt['allow-no-plan']) });
    if (slug) {
      // Each gap is a person task; a gap that closed leaves the list.
      const tasks = gaps.map((g) => ({ id: `${TASK_PREFIX}${g.code}`, task: g.task, needed: 'ship', at: nowIso() }));
      updateFields(join(wfRoot(projectRoot), slug), INDEX_NAME, (fm) => {
        const kept = (Array.isArray(fm['person-tasks']) ? fm['person-tasks'] : []).filter((t) => !String(t?.id ?? '').startsWith(TASK_PREFIX));
        fm['person-tasks'] = [...kept, ...tasks];
      });
    }
    const local = isLocalRepo(projectRoot);
    out(opt.json ? { ready: !gaps.length, gaps, ...(local ? { local: true } : {}) } : [...gaps.map((g) => `gap: ${g.task}`), ...(gaps.length ? [] : ['ready: no gap that a script sees']), ...(local ? ['local: no remote, so ship merge finishes on the local base'] : [])].join('\n'));
    return gaps.length ? 1 : 0;
  }
  if (!slug) throw usage(`ship ${verb}: <slug> is required`);
  const pr = opt.pr ?? index['pr-number'] ?? null;
  // A repo with no remote and no PR finishes on its local base: merge, delete the branch, mark shipped.
  if (!pr && isLocalRepo(projectRoot)) return shipLocal(projectRoot, slug, index, base, verb, opt);
  if (verb === 'merge') {
    if (!pr) throw redo('ship merge: the workflow has no pr-number; pass --pr N', 'Run ship merge again with --pr and the number of the pull request of the workflow.');
    const f = shipFacts(projectRoot, base);
    if (!f.ok) throw refuse(f.reason, f.fix ?? personFix('Check that gh is installed and signed in (gh auth status) and that the repo has a GitHub remote, then run the command again.'));
    const method = opt.method ? String(opt.method) : null;
    if (method && !f.allowed.includes(method)) throw redo(`ship merge: ${f.base} does not allow --method ${method}; allowed: ${f.allowed.join(', ') || 'none'}`, 'Run ship merge again with --method set to an allowed method, or with no --method.');
    // The merge checks the facts of the workflow in code: the stage does not certify them by its word.
    const wfDirOf = join(wfRoot(projectRoot), slug);
    const stops = shipStops(wfDirOf, slug, { override: opt.override ?? null });
    if (stops.length) throw refuse(`ship merge: ${slug} is not ready to merge: ${stops.join('; ')}`, agentFix(`Clear each one: fix the BLOCKER findings, run the handoff again, and clear each deferral with its probe (wf.mjs deferrals check). When the person decides to ship with an open deferral, the answer of the person has the key ship-override:${slug}: run ship merge again with --override <its id>.`));
    const cmd = mergeCommand(f, pr, { method });
    if (!cmd) throw ask(`ship merge: the repo allows no merge method for ${f.base}`, 'The repo allows no merge method for this base: allow one in the settings of the repo on GitHub, or merge the pull request by hand.');
    if (opt.print || !f.direct) {
      out(opt.json ? { merged: false, command: cmd, facts: f } : `run: ${cmd}${f.direct ? '' : ` (${f.mergeQueue ? 'the merge queue merges it' : `${f.requiredReviews} review(s) are required`})`}`);
      return 3;
    }
    const r = defaultRun('gh', cmd.split(' ').slice(1), { cwd: projectRoot });
    out(opt.json ? { merged: r.status === 0, command: cmd, stderr: r.stderr } : r.status === 0 ? `merged PR ${pr} by ${method ?? f.method}` : `the merge failed: ${r.stderr}\nrun: ${cmd}`);
    if (r.status !== 0 && !opt.json) printFix(personFix('The merge of the pull request failed: read the reason above (checks, reviews or a conflict), then merge it by hand or ask for what it waits on.'));
    return r.status === 0 ? 0 : 1;
  }
  // A finish marks the workflow shipped: it holds the same stops as the merge.
  const finishStops = shipStops(join(wfRoot(projectRoot), slug), slug, { override: opt.override ?? null });
  if (finishStops.length) throw refuse(`ship finish: ${slug} cannot be marked shipped: ${finishStops.join('; ')}`, agentFix(`Clear each one as for ship merge. When the person decides to ship with an open deferral, the answer of the person has the key ship-override:${slug}: run ship finish again with --override <its id>.`));
  const r = finishShip(projectRoot, { branch: index.branch, base: base ?? 'main', pr, keepBranch: Boolean(opt['keep-branch']) });
  if (r.ok) r.shipped = markShipped(projectRoot, slug, index);
  out(opt.json ? r : r.ok ? `on ${r.base}; ${r.steps.map(([k, v]) => `${k} ${v ? 'ok' : 'skipped'}`).join(', ')}${r.kept ? `; kept ${r.branch}` : ''}; ${slug} is shipped` : `not finished: ${r.reason}`);
  if (!r.ok && !opt.json) printFix(r.fix ?? personFix('Read the reason above, and settle the branch and its pull request by hand, then run ship finish again.'));
  return r.ok ? 0 : 1;
}

// Mark the workflow shipped, and every slug of the roster of its handoff that is on the same
// branch (a batch ship). `extra` adds fields, such as the merge-sha of a local finish.
function markShipped(projectRoot, slug, index, extra = {}) {
  const roster = frontmatterOf(join(wfRoot(projectRoot), slug), '08-handoff.md')?.['branch-slugs'];
  const followers = (Array.isArray(roster) ? roster : []).map(String)
    .filter((s) => s !== slug && frontmatterOf(join(wfRoot(projectRoot), s), INDEX_NAME)?.branch === index.branch);
  for (const s of [slug, ...followers]) {
    setFields(join(wfRoot(projectRoot), s), INDEX_NAME, {
      status: 'shipped', 'close-reason': 'shipped', 'closed-at': nowIso(), 'progress.ship': 'complete',
      'current-stage': 'ship', 'next-invocation': `/wf retro ${s}`, ...extra,
    });
  }
  return [slug, ...followers];
}

// `ship merge` and `ship finish` in a repo with no remote: the stops of the PR path, then the
// merge into the local base. A finish after that merge finds the workflow shipped.
function shipLocal(projectRoot, slug, index, base, verb, opt) {
  if (index.status === 'shipped' && index['merge-sha']) {
    out(opt.json ? { ok: true, local: true, shipped: [slug], mergeSha: index['merge-sha'] } : `${slug} is shipped on the local base (${String(index['merge-sha']).slice(0, 8)})`);
    return 0;
  }
  const slugDir = join(wfRoot(projectRoot), slug);
  // The local finish needs the proof that the work is ready: the handoff's verdict, or for the
  // small path the note that stands in for its verify. A missing record is not a pass.
  const handoff = frontmatterOf(slugDir, '08-handoff.md');
  const verdict = handoff?.['pr-readiness-verdict'] ?? handoff?.['readiness-verdict'] ?? null;
  const smallPass = index['workflow-type'] === 'small' && String(frontmatterOf(slugDir, '01-small.md')?.result ?? '') === 'pass';
  if (!['local-ready', 'ready'].includes(String(verdict ?? '')) && !smallPass) {
    throw refuse(`ship ${verb}: ${slug} has no handoff verdict local-ready (${verdict ? `it is ${verdict}` : 'no 08-handoff.md'}), so nothing proves it is ready to merge`, agentFix(`Run /wf handoff ${slug} first: with no remote it writes local-ready, then run ship ${verb} again.`));
  }
  const stops = shipStops(slugDir, slug, { override: opt.override ?? null });
  if (stops.length) throw refuse(`ship ${verb}: ${slug} is not ready to merge: ${stops.join('; ')}`, agentFix(`Clear each one: fix the BLOCKER findings, run the handoff again, and clear each deferral with its probe (wf.mjs deferrals check). When the person decides to ship with an open deferral, the answer of the person has the key ship-override:${slug}: run ship ${verb} again with --override <its id>.`));
  const r = localFinish(projectRoot, { branch: index.branch, base: base ?? 'main', method: opt.method ? String(opt.method) : 'merge', keepBranch: Boolean(opt['keep-branch']) });
  r.local = true;
  if (r.ok) r.shipped = markShipped(projectRoot, slug, index, { 'merge-sha': r.mergeSha });
  out(opt.json ? r : r.ok ? `merged ${r.branch} into ${r.base} (${String(r.mergeSha).slice(0, 8)})${r.kept ? `; kept ${r.branch}` : ''}; ${slug} is shipped` : `not merged: ${r.reason}`);
  if (!r.ok && !opt.json) printFix(r.fix ?? personFix('Read the reason above and settle the branch by hand, then run the command again.'));
  return r.ok ? 0 : 1;
}

// ---------------------------------------------------------------- main

// The workflow that a call acts on, or null. A read-only key acts on none; with `reads`, the
// workflow that a read-only key names counts too.
function slugAtDispatch(projectRoot, r, tokens, { reads = false } = {}) {
  if (!r.key || (r.key === 'status' && !reads) || r.reason) return null;
  const args = (r.tokens ?? tokens).slice(r.argsFrom);
  return r.nextOf ?? args.slice(0, 2).find((t) => existsSync(join(wfRoot(projectRoot), t, INDEX_NAME)) || existsSync(join(wfRoot(projectRoot), t, 'state.yaml'))) ?? null;
}

async function runRecords(pos, opt) {
  const [verb, root, arg] = pos;
  if (verb === 'join') {
    if (!root) throw usage('records join: <url> is required');
    const { checkStore, joinRecords } = await import('../lib/records-join.mjs');
    const { composeOn } = await import('../lib/records-compose.mjs');
    const { composeNow } = await import('../lib/records-sync.mjs');
    const j = joinRecords(root, { home: recordsHome(), cloud: Boolean(opt.cloud), project: opt.project ?? null });
    if (!j.ok) { if (opt.json) out(j); else out(`not joined: ${j.reason}`); return 1; }
    const store = await checkStore();
    const sync = composeOn() ? composeNow(j.home) : null;
    const r = { ...j, store, sync: sync ? { ok: sync.ok, pushed: sync.pushed, error: sync.error } : null };
    if (opt.json) { out(r); return store.ok && (!sync || sync.ok) ? 0 : 1; }
    out([
      `joined as ${j.machine} in ${j.home}${j.sparse ? ` (sparse: ${j.sparse.join(', ')})` : ''}`,
      store.store ? (store.ok ? `image store: ${store.store}` : `image store ${store.store} fails: ${store.why}`) : 'image store: none; images stay in git',
      ...(sync ? [sync.ok ? 'first sync: done' : `first sync failed: ${sync.error}`] : []),
      'Next: wf.mjs records link <root> in each product repo; the map finds its project.',
    ].join('\n'));
    return store.ok && (!sync || sync.ok) ? 0 : 1;
  }
  if (verb === 'images') {
    const projectRoot = resolve(root ?? '.');
    const project = linkedProject(projectRoot);
    if (!project) { out(opt.json ? {} : 'records: local; images stay in the project'); return 0; }
    const home = recordsHome();
    const { imagesConfig, imageFiles, readRef, fetchImagesSync } = await import('../lib/records-images.mjs');
    const cfg = imagesConfig();
    const files = imageFiles(home, project);
    const waiting = files.filter((f) => !readRef(join(home, ...f.split('/'))));
    const fetched = opt.fetch ? fetchImagesSync([join(home, project)], { machine: machineName() }) : null;
    const r = { store: cfg ? `${cfg.endpoint}/${cfg.bucket}` : null, images: files.length, waiting: waiting.length, ...(fetched ? { fetched: fetched.fetched?.length ?? 0, local: fetched.local ?? [], failed: fetched.failed ?? [], error: fetched.error } : {}) };
    if (opt.json) { out(r); return fetched?.failed?.length || fetched?.error ? 1 : 0; }
    out([
      r.store ? `store: ${r.store}` : 'store: none (records.images is not set): images stay in git',
      `${r.images} image(s) in ${project}; ${r.waiting} without a reference${cfg ? ' (they go at the next sync)' : ''}`,
      ...(fetched ? [`fetched ${r.fetched}`, ...r.local.map((l) => `on ${l.machine} only: ${l.file}`), ...r.failed.map((f) => `cannot fetch ${f.file}: ${f.why}`), ...(r.error ? [`the fetch stopped: ${r.error}`] : [])] : []),
    ].join('\n'));
    return fetched?.failed?.length || fetched?.error ? 1 : 0;
  }
  if (verb === 'rewrite') {
    const [, step, dir] = pos;
    const home = recordsHome();
    if (!existsSync(join(home, '.git'))) throw refuse(`no records clone at ${home}: a rewrite needs the clone of the records repo`, agentFix('Run it on the computer that holds the records clone (wf.mjs records status).'));
    const rw = await import('../lib/records-rewrite.mjs');
    const archives = [opt.archive ?? []].flat().map(String);
    if (step === 'list') {
      const l = rw.listHistory(home);
      if (opt.json) { out(l); return 0; }
      const mb = (b) => `${(b / 1048576).toFixed(1)} MB`;
      out([`images and video: ${l.images.count} file(s), ${mb(l.images.bytes)}`, `other files: ${l.other.count}, ${mb(l.other.bytes)}`, `archives: ${l.archives.length}`, ...l.archives.slice(0, 200).map((a) => `  ${mb(a.bytes)}  ${a.path}`)].join('\n'));
      return 0;
    }
    if (step === 'check') {
      const problems = rw.checkQuiet(home);
      out(opt.json ? problems : problems.length ? problems.join('\n') : 'the clone is quiet');
      return problems.length ? 1 : 0;
    }
    if (step === 'export') {
      const r = await rw.exportImages(home);
      out(opt.json ? r : `${r.uploaded.length} design image(s) sent, ${r.local.length} evidence image(s) kept on this computer (${r.keptLocal} copied into the cache), ${r.failed.length} failed`);
      return r.failed.length ? 1 : 0;
    }
    if (!dir) throw usage(`records rewrite ${step ?? '<step>'}: <dir> is required`);
    if (step === 'backup') {
      const r = rw.backupBundle(home, resolve(dir));
      out(opt.json ? r : `bundle: ${r.bundle}\nrestored and compared: HEAD tree ${r.tree}`);
      return 0;
    }
    if (step === 'mirror') {
      const r = await rw.rewriteMirror(home, resolve(dir), { archives });
      out(opt.json ? r : `mirror: ${r.mirror}\ncommit map: ${r.map}\n${r.dropped} path line(s) dropped`);
      return 0;
    }
    if (step === 'verify') {
      const problems = rw.verifyMirror(home, join(resolve(dir), 'mirror.git'), { archives });
      out(opt.json ? problems : problems.length ? problems.join('\n') : 'the mirror passes: fsck, the same files at HEAD, no removed path in a commit');
      return problems.length ? 1 : 0;
    }
    throw usage('records rewrite: the step is list, check, backup, export, mirror or verify');
  }
  if (verb === 'parked') {
    const [, sub, r0, branch, path] = pos;
    const known = ['show', 'take', 'drop'];
    const at = known.includes(sub) ? sub : null;
    const home = recordsHome();
    const where = at ? r0 : sub;
    if (where && !linkedProject(resolve(where))) { out(opt.json ? [] : 'records: local; no parked copy'); return 0; }
    if (!at) {
      const list = listParked(home);
      out(opt.json ? list : list.length ? list.map((p) => `${p.branch}${p.mine ? ' (this computer)' : ''}`).join('\n') : 'records: no parked copy');
      return 0;
    }
    if (!r0 || !branch) throw usage(`records parked ${at}: <root> <branch> are required`);
    if (at === 'show') {
      const files = showParked(branch, home);
      out(opt.json ? files : files.length ? files.map((f) => `${f.status} ${f.path}`).join('\n') : `${branch} holds nothing that the remote lacks`);
      return 0;
    }
    if (at === 'take') {
      if (!path) throw usage('records parked take: <root> <branch> <path> are required');
      takeParked(resolve(r0), branch, path, home);
      out(`took ${path} from ${branch}; the records sync sends it`);
      return 0;
    }
    dropParked(branch, home);
    out(`dropped ${branch}`);
    return 0;
  }
  if (['claim', 'take', 'release', 'decline'].includes(verb)) {
    if (!root || !arg) throw usage(`records ${verb}: <root> <slug> are required`);
    const projectRoot = resolve(root);
    // The answer no to a claim or take-over question of the dispatch: the key does not run here.
    if (verb === 'decline') { out(`${arg}: not run on this computer; another computer may write it`); return 1; }
    const r = verb === 'release' ? releaseWorkflow(projectRoot, arg, { to: opt.to ?? null }) : claimWorkflow(projectRoot, arg, { take: verb === 'take' });
    if (r.ok && verb !== 'release') await reconcileIndex(projectRoot);
    if (opt.json) { out(r); return r.ok ? 0 : 1; }
    if (r.linked === false) { out('records: local; no owner'); return 0; }
    if (r.ok) {
      if (r.warning) process.stderr.write(`wf.mjs: ${r.warning}\n`);
      out(verb === 'release' ? `${arg}: ${r.owner ? `handed to ${r.owner.machine}` : 'released'}` : `${arg}: owned by ${r.owner.machine}${r.already ? '' : ` (epoch ${r.owner.epoch})`}${r.took ? `, taken over from ${r.took.machine}` : ''}`);
      return 0;
    }
    if (r.owned) {
      out(`${arg}: owned by ${r.owned.machine}${r.facts?.lastPush ? `, last sent at ${r.facts.lastPush}` : ''}${r.facts?.stage ? `, at the stage ${r.facts.stage}` : ''}`);
      printFix(personFix(`Another computer owns ${arg}. Ask the person; after a yes, take it over with wf.mjs records take.`, `wf.mjs records take ${word(root)} ${word(arg)}`));
      return 1;
    }
    out(`not done: ${r.reason}`);
    if (r.fix) printFix(r.fix);
    return 1;
  }
  if (verb === 'migrate') {
    const r = migrateLive(recordsHome(), { dryRun: Boolean(opt['dry-run']) });
    if (opt.json) { out(r); return r.failed.length ? 1 : 0; }
    const row = (m) => `${m.ref}: ${m.action === 'commit' ? `the folder of ${m.tip.slice(0, 8)} goes on the main branch` : m.action === 'same' ? 'the main branch holds the same folder' : 'no folder on the branch'}${m.tip !== m.sha ? ' (the remote tip is newer)' : ''}${m.diverged ? ' (the remote tip diverged; it is kept in refs/archive/live-remote/)' : ''}`;
    out([
      ...(r.reason ? [r.reason] : []),
      ...(r.dryRun ? ['dry run: nothing changed'] : []),
      ...r.moved.map(row),
      ...r.moved.flatMap((m) => (m.kept ?? []).map((f) => `kept: ${f} has a change of this machine; the newer remote copy is in the commit`)),
      ...r.failed.map((m) => `failed: ${m.ref}: ${m.reason}`),
      ...(!r.dryRun && r.moved.length ? [`moved ${r.moved.length} live branch(es) to refs/archive/live/; records-state.json lists each one in migratedLive`] : []),
      ...(!r.moved.length && !r.failed.length ? ['no live branch'] : []),
    ].join('\n'));
    return r.failed.length ? 1 : 0;
  }
  if (!root) throw usage('records: <link|status|sync|push|close|retry|dismiss|migrate> <root> are required');
  const projectRoot = resolve(root);
  if (verb === 'link') {
    let name = arg;
    // A fresh checkout finds its project in the map: the remote of the product repo in the facts of the computers.
    if (!name) {
      const { productRemote, projectsForRemote } = await import('../lib/records-join.mjs');
      const found = projectsForRemote(recordsHome(), productRemote(projectRoot));
      if (found.length !== 1) throw usage(found.length ? `records link: the remote of this repo belongs to ${found.join(', ')}; give the project` : 'records link: <project> is required: no project of the records has the remote of this repo');
      name = found[0];
    }
    const r = linkProject(projectRoot, name);
    if (!r.ok && r.fix?.command) r.fix = { ...r.fix, command: r.fix.command.replace('<root>', word(root)) };
    // The last step of the link: each workflow of the project gets its issue when the GitHub layer is on.
    if (r.ok && layerOf(projectRoot)) r.queued = backfillProject(projectRoot);
    if (opt.json) { out(r); return r.ok && !r.conflicts.length ? 0 : 1; }
    if (!r.ok) { out(r.reason); printFix(r.fix); return 1; }
    out([
      `linked as ${r.project} in ${r.home}${r.moved.length ? `; moved ${r.moved.join(', ')}` : ''}`,
      ...r.separate.map((p) => `separate: ${p} has its own .ai/sdlc-config.json with no link, so its records stay in it`),
      ...r.conflicts.map((f) => `records-conflict: ${f}: the clone copy stays; the local copy is in .ai/workflows/.conflicts/${f}. Compare them, then delete the kept copy.`),
      ...(r.tracked.length ? [`tracked: ${r.tracked.slice(0, 10).join(', ')}${r.tracked.length > 10 ? ` and ${r.tracked.length - 10} more` : ''}`] : []),
      ...productRepoGapLines(r),
      ...(r.queued?.length ? [`github: queued ${r.queued.length} workflow(s) for their issues; the flush runs in the background`] : []),
    ].join('\n'));
    return r.conflicts.length ? 1 : 0;
  }
  if (verb === 'status' && opt.problems) {
    const p = recordsProblems(projectRoot);
    if (opt.json) { out(p); return 0; }
    out(!p.linked ? 'records: local in .ai/workflows/' : p.lines.length ? [...p.lines, ...(p.more ? [`and ${p.more} more line(s): wf.mjs records status "${projectRoot}"`] : [])].join('\n') : 'records: no problem');
    return 0;
  }
  if (verb === 'flush') {
    const project = linkedProject(projectRoot);
    if (!project) { out(opt.json ? { landed: true, linked: false } : 'records: local in .ai/workflows/, nothing to send'); return 0; }
    const f = flushRecords({ project, slug: arg ?? null });
    out(opt.json ? { landed: f.landed, reason: f.reason } : f.landed ? `records: sent${arg ? ` ${arg}` : ''}` : `records: not sent: ${f.reason}`);
    if (!f.landed && !opt.json) printFix(personFix('Read the reason above (no network, a refused push, or a workflow that another computer owns), then run wf.mjs records flush again.'));
    return f.landed ? 0 : 1;
  }
  if (verb === 'retry') {
    // The answer yes to a records question of the dispatch: the commit of the workflow again,
    // then the push and the flush in the background. The next /wf call shows their result.
    const linked = linkedProject(projectRoot);
    const done = [];
    if (linked && arg) {
      const c = commitWorkflow(projectRoot, arg, `${linked}/${arg}: the records commit again`);
      if (!c?.commit) { out(`the records commit of ${arg} failed again; wf.mjs records status "${projectRoot}" --problems`); return 1; }
      done.push(c.commit === SAVED ? `saved ${arg}; the records sync sends it` : `committed ${arg}; the push runs in the background`);
    } else if (linked) {
      inBackground(['records', 'push', projectRoot]);
      done.push('the push runs in the background');
    }
    if (layerOf(projectRoot) && readOutbox().length) { flushInBackground(); done.push('the flush of the GitHub layer runs in the background'); }
    out(done.length ? `${done.join('; ')}; the next /wf call shows the result` : 'nothing to retry');
    return 0;
  }
  if (verb === 'dismiss') {
    // The answer no: the dispatch asks again only about a newer failure.
    const at = dismissRecords();
    out(`records: the dispatch asks again only about a failure after ${at}`);
    return 0;
  }
  if (verb === 'status') {
    const s = recordsStatus(projectRoot);
    const lines = s.linked
      ? [`records: ${s.project} in ${s.home} (${s.remote ? 'with a remote' : 'no remote'}), machine ${s.machine}`,
        ...(s.ahead || s.behind ? [`branch: ${s.main}: ${s.ahead} ahead, ${s.behind} behind the remote`] : []),
        ...(s.pushConflict ? s.pushConflict.files.length ? s.pushConflict.files.map((f) => `conflict: ${f}: the push of ${s.pushConflict.at} stopped at this file`) : [`conflict: the push of ${s.pushConflict.at} stopped: ${s.pushConflict.reason}`] : []),
        ...s.live.map((l) => `live: ${l} is not moved yet; run wf.mjs records migrate`),
        ...s.workflows.flatMap((h) => [
          ...(h.uncommitted.length ? [`uncommitted: ${h.workflow}: ${h.uncommitted.join(', ')}`] : []),
          ...(h.ahead || h.behind ? [`branch: ${h.workflow}: ${h.ahead} ahead, ${h.behind} behind the remote`] : []),
          ...h.adoptConflicts.map((f) => `kept aside: ${h.workflow}: .ai/workflows/.conflicts/${h.workflow.split('/')[1]}/${f} (the clone copy won; compare, then delete the kept copy)`),
          ...(h.lastFailure ? [`failed: ${h.workflow}: ${h.lastFailure.step} at ${h.lastFailure.at}: ${h.lastFailure.error}`] : []),
        ]),
        ...s.migrated.slice(-10).map((m) => `moved: ${m.ref} was ${m.sha}; git -C "${s.home}" update-ref ${m.ref} ${m.sha} brings it back`)]
      : [`records: local in .ai/workflows/${s.clone ? `; a clone is at ${s.home}: wf.mjs records link <root> <project>` : ''}`];
    // The product repo of a linked project must not track or leave open the record folder.
    if (s.linked) lines.push(...productRepoGapLines(productRepoGaps(projectRoot)));
    if (layerOf(projectRoot)) {
      const g = layerStatus(projectRoot);
      s.github = { queued: g.queued, parked: g.parked.length };
      lines.push(`github: ${g.queued} queued, ${g.parked.length} parked (failed ${MAX_FAILS} flushes)${g.parked.length ? `; wf.mjs gh status "${projectRoot}"` : ''}`);
    }
    out(opt.json ? s : lines.join('\n'));
    return 0;
  }
  if (verb === 'sync') {
    const r = syncRecords(projectRoot);
    if (r?.pulled.length) await reconcileIndex(projectRoot);
    out(opt.json ? r : !r ? 'records: local; nothing to sync' : r.offline ? 'records: offline' : `pulled ${r.pulled.join(', ') || 'nothing'}; ${r.pushed ? 'pushed' : 'not pushed'}${r.conflicts.length ? `; conflicts: ${r.conflicts.join('; ')}` : ''}`);
    return r?.conflicts?.length ? 1 : 0;
  }
  if (verb === 'push') {
    // This step runs in the background with no output: pushRecords writes a failure into the records log.
    const r = pushRecords(recordsHome());
    out(opt.json ? r : r.pushed ? 'pushed' : `not pushed: ${r.reason ?? (r.offline ? 'offline' : 'unknown')}`);
    return r.pushed ? 0 : 1;
  }
  if (!arg) throw usage(`records ${verb}: <slug> is required`);
  if (verb === 'close') {
    const r = closeRecords(projectRoot, arg);
    // A close that is not sent stays owned by this computer: another one must not continue without this work.
    if (r?.ok && !r.sent) r.fix = agentFix('The workflow is closed on this computer and its push failed, so this computer still owns it. Send it when the remote can be reached.', `wf.mjs records flush ${word(root)} ${word(arg)}`);
    out(opt.json ? r : !r ? 'records: local' : !r.ok ? r.reason : r.sent ? `closed ${arg}${r.pushed ? '' : `; not pushed: ${r.reason ?? 'offline'}`}` : `closed ${arg}, not sent: ${r.reason ?? 'offline'}`);
    if (r?.fix && !opt.json) printFix(r.fix);
    return !r || (r.ok && r.sent) ? 0 : 1;
  }
  throw usage(`records: unknown verb ${verb}`);
}

function runPage(pos, opt) {
  const [verb, root, slug] = pos;
  if (!['brief', 'put', 'check'].includes(verb) || !root || !slug) throw usage('page: <brief|put|check> <root> <slug> are required');
  const projectRoot = resolve(root);
  if (verb === 'brief') {
    const b = pageBrief(projectRoot, slug);
    if (!b.ok) { out(opt.json ? b : b.reason); return 1; }
    const now = checkPage(projectRoot, slug);
    if (now.ok && !now.stale) { out(opt.json ? { ...b, needed: false } : 'no page needed: the page shows the newest board'); return 0; }
    if (opt.json) { out({ ...b, needed: true }); return 0; }
    const k = b.keys;
    out([`board: ${b.board}`, `decisions: ${b.decisions}`, `draft: ${b.draft}`, `page: ${b.page}`, `version: ${b.version}`,
      `keys: areas ${k.areas.join(' ') || '-'} | threads ${k.threads.join(' ') || '-'} | decisions ${k.decisions.join(' ') || '-'} | work ${k.work.join(' ') || '-'} | store ${k.ledger.join(' ') || '-'}`].join('\n'));
    return 0;
  }
  const r = verb === 'put' ? putPage(projectRoot, slug) : checkPage(projectRoot, slug);
  out(opt.json ? r : r.ok ? (r.page ? `put the page → ${r.page}` : 'the page is good and shows the newest board') : r.problems.map((p) => `problem: ${p}`).join('\n'));
  return r.ok ? 0 : 1;
}

/** Import the person's comments on the issue of a workflow into its inbox, and commit them at once. */
function importIssueComments(projectRoot, slug) {
  try {
    const comments = issueComments(projectRoot, slug);
    const added = comments ? importComments(projectRoot, slug, comments) : [];
    if (added.length) afterChange(projectRoot, slug, { label: `${slug}: ${added.length} comment(s) from GitHub` });
    return added;
  } catch { return []; }
}

function runMsg(pos, opt) {
  const [verb, root, slug, id] = pos;
  if (!['post', 'list', 'read'].includes(verb) || !root || !slug) throw usage('msg: <post|list|read> <root> <slug> are required');
  const projectRoot = resolve(root);
  const to = opt.to ?? null;
  if (verb === 'post') {
    const r = postMessage(projectRoot, slug, { kind: opt.kind, text: opt.text, to });
    if (!to) noteMessage(projectRoot, slug, { kind: opt.kind, from: machineName(), text: opt.text });
    out(opt.json ? r : `posted ${r.id}`);
    return 0;
  }
  if (verb === 'list') {
    // One of the three points of a pull: the messages of other computers come with it.
    if (!to && linkedProject(projectRoot)) pullRecords(recordsHome());
    if (!to) importIssueComments(projectRoot, slug);
    const all = listMessages(projectRoot, slug, { to });
    const rows = opt.unread ? all.filter((m) => !m.read) : all;
    out(opt.json ? rows : rows.length ? rows.map((m) => `${m.read ? ' ' : '*'} ${m.id} (${m.kind} from ${m.from})`).join('\n') : 'no messages');
    return 0;
  }
  if (!id) throw usage('msg read: <id> is required');
  const r = readMessage(projectRoot, slug, id, { to });
  out(opt.json ? r : r.text);
  return 0;
}

/** Start `gh flush` in the background; `[root, slug]` also imports the comments of that workflow's issue. */
/** Refresh the cached PR answers of the close check, detached: the dispatch reads only the cache. */
function closeCheckInBackground(root) {
  if (process.env.SDLC_CLOSE_CHECK === 'off') return;
  try {
    spawn(process.execPath, [fileURLToPath(import.meta.url), 'close-check', root], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch { /* the next call checks again */ }
}

function flushInBackground(target = []) {
  inBackground(['gh', 'flush', ...target, '--background']);
}

/** Queue one progress edit for each workflow of the project and start the flush: `gh backfill`, also the last step of a link. */
function backfillProject(projectRoot) {
  const slugs = existsSync(wfRoot(projectRoot)) ? readdirSync(wfRoot(projectRoot), { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_') && frontmatterOf(join(wfRoot(projectRoot), e.name), INDEX_NAME)).map((e) => e.name) : [];
  const queued = backfill(projectRoot, slugs) ?? [];
  if (queued.length) flushInBackground();
  return queued;
}

// The commands that change the state of a workflow: [root, slug] of each, for the GitHub layer.
const CHANGES = {
  record: ['put', 'set', 'edit', 'stage-done', 'migrate'], slice: ['drop', 'move', 'add', 'carry', 'split', 'merge'], issue: ['place'], board: ['add', 'move', 'regroup', 'remove', 'apply', 'set', 'prose', 'render', 'adopt'], page: ['put'], progress: ['set'], decide: ['add', 'hold'], findings: ['add', 'set'], ship: ['ready', 'finish'], step: ['start', 'done', 'complete', 'stop'], design: ['approve', 'migrate'],
};
function changed(cmd, pos, opt = {}) {
  if (cmd === 'close' || (cmd === 'modernize' && !opt.check)) return pos[0] && pos[1] ? [pos[0], pos[1]] : null;
  // A plan of a migration (--check) changes nothing.
  if (cmd === 'design' && opt.check) return null;
  return CHANGES[cmd]?.includes(pos[0]) && pos[1] && pos[2] ? [pos[1], pos[2]] : null;
}

function runGh(pos, opt) {
  const [verb, root] = pos;
  if (verb === 'backfill') {
    if (!root) throw usage('gh backfill: <root> is required');
    const projectRoot = resolve(root);
    if (!layerOf(projectRoot)) throw ask('gh backfill: the layer is off (records.repo in ~/.sdlc/config.json and records.project in .ai/sdlc-config.json)', 'The GitHub layer is off. To turn it on, set records.repo in ~/.sdlc/config.json and records.project in .ai/sdlc-config.json.');
    const queued = backfillProject(projectRoot);
    out(opt.json ? { queued } : queued.length ? `queued ${queued.length} workflow(s): ${queued.join(', ')}` : 'no workflow');
    return 0;
  }
  if (verb === 'flush') {
    const r = flushOutbox();
    // The result goes to the records log, so the dispatch sees a flush that failed.
    if (r.busy || r.sent || r.left || r.error || r.parked) logRecordsEvent({ step: 'flush', background: Boolean(opt.background), sent: r.sent, left: r.left, error: r.error, ...(r.busy ? { busy: true } : {}), ...(r.parked ? { parked: r.parked } : {}) });
    // The person's comments on the issue of the workflow that a call names reach its inbox here, off the dispatch.
    const [, , slug] = pos;
    const imported = root && slug && layerOf(resolve(root)) ? importIssueComments(resolve(root), slug) : [];
    out(opt.json ? { ...r, imported: imported.length } : `${r.busy ? 'another flush runs' : `sent ${r.sent}, left ${r.left}${r.parked ? `, parked ${r.parked}` : ''}${r.error ? `; stopped: ${r.error}` : ''}`}${imported.length ? `; ${imported.length} new comment(s) in the inbox of ${slug}` : ''}`);
    return r.error ? 1 : 0;
  }
  if (verb === 'status') {
    const s = layerStatus(root ? resolve(root) : null);
    const lines = [
      s.layer ? `layer: ${s.layer.repo} as ${s.layer.project}${s.layer.board ? `, board ${s.layer.board}` : ''}` : root ? 'layer: off (records.repo in ~/.sdlc/config.json and records.project in .ai/sdlc-config.json)' : null,
      `queued: ${s.queued}`,
      s.error ? `last error: ${s.error.message} (${s.error.at})` : null,
      ...s.issues.map((i) => `${i.workflow}: issue ${i.number}${i.closed ? ' (closed)' : ''}${i.needsMe ? ' needs-me' : ''}`),
      ...s.parked.map((p) => `parked: ${p.workflow} ${p.op} at ${p.at}: ${p.error}`),
    ].filter(Boolean);
    out(opt.json ? s : lines.join('\n'));
    return 0;
  }
  throw usage('gh: <flush|status|backfill> is required');
}

// Commands that run but have no help block: none today. A command must have a help block, so
// `describe` and the unknown-command rule see it.
const HIDDEN_COMMANDS = new Set(['close-check']);

/**
 * The first words (the forms) of a command whose blocks start with a form, such as `record put`
 * or `lease <claim|release|show>`, or null for a command whose first argument is the root.
 * The forms of `design` are the list DESIGN_FORMS of lib/design-cli.mjs: a test holds the two together.
 */
export function formsOf(cmd) {
  const src = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  const head = src.slice(src.indexOf('/**'), src.indexOf('*/'));
  const verbs = new Set();
  let blocks = 0;
  for (const m of head.matchAll(/^ \* {3}(\S+)\s+(\S+)/gm)) {
    if (m[1] !== cmd) continue;
    blocks += 1;
    const t = m[2];
    const list = /^<([a-z][a-z |-]*\|[a-z |-]*)>$/.exec(t)?.[1] ?? (/^[a-z][a-z|-]*$/.test(t) ? t : null);
    if (!list) return null;
    for (const v of list.split('|')) verbs.add(v.trim().split(' ')[0]);
  }
  return blocks ? verbs : null;
}

/** The blocks of the first comment of a file: `name` is the first word of a block, `lines` its text. */
function headerBlocks(file) {
  const src = readFileSync(file, 'utf8');
  const head = src.slice(src.indexOf('/**'), src.indexOf('*/'));
  const blocks = [];
  for (const line of head.split(/\r?\n/)) {
    const m = /^ \* {3}(\S+)(.*)$/.exec(line);
    if (m) blocks.push({ name: m[1], lines: [`${m[1]}${m[2]}`] });
    else if (blocks.length && /^ \* {4,}\S/.test(line)) blocks.at(-1).lines.push(line.replace(/^ \* {3}/, ''));
  }
  return blocks;
}


/** Every CLI form and every library function, each with its text and its example. */
export function describeAll() {
  const entry = (b) => ({
    name: b.name,
    form: b.lines[0],
    about: b.lines.slice(1).filter((l) => !/^\s*Example:/.test(l)).map((l) => l.trim()).join(' '),
    example: b.lines.find((l) => /^\s*Example:/.test(l))?.replace(/^\s*Example:\s*/, '') ?? null,
  });
  return { cli: headerBlocks(fileURLToPath(import.meta.url)).map(entry) };
}

/** The default describe: each command form as its words and a one-line about; help <command> gives the form. */
export function describeShort(d = describeAll()) {
  // The verbs of a form: the plain words after the command, up to the first argument.
  const verbsOf = (form) => {
    const out = [];
    for (const t of form.trim().split(/\s+/).slice(1)) {
      const m = /^<?([a-z][a-z-]*(\|[a-z][a-z-]*)*)>?$/.exec(t);
      if (!m || (t.startsWith('<') && !t.includes('|'))) break;
      out.push(...m[1].split('|'));
      break;
    }
    return out;
  };
  const rows = new Map();
  for (const e of d.cli) {
    const row = rows.get(e.name) ?? { command: e.name, verbs: [], about: clip(String(e.about).split(/(?<=[.;])\s/)[0], 70) };
    for (const v of verbsOf(e.form)) if (!row.verbs.includes(v)) row.verbs.push(v);
    rows.set(e.name, row);
  }
  return [...rows.values()];
}

function describeText(d) {
  const block = (e) => [e.form, `    ${e.about}`, ...(e.example ? [`    Example: ${e.example}`] : [])].join('\n');
  return [
    'CLI: wf.mjs <command> ... (one record or one decision)',
    ...d.cli.map(block),
  ].join('\n');
}

// The forms of each command, from the header of this file, so the help never drifts from it.
export function helpText(cmd) {
  const blocks = headerBlocks(fileURLToPath(import.meta.url));
  if (!cmd) {
    const names = [...new Set(blocks.map((b) => b.name))];
    return `Usage: wf.mjs <command> ...\nCommands: ${names.join(', ')}\nRun wf.mjs help <command> for its forms and flags.\nAny form takes --args-file <file.json>, or --args - with the JSON on stdin: its fields by name, for a text that the shell would change.`;
  }
  const hits = blocks.filter((b) => b.name === cmd);
  return hits.length ? hits.map((b) => b.lines.join('\n')).join('\n') : null;
}

// A reader that closes the pipe early (`record get ... | head`) is not an error of the command.
let pipeGuard = false;
// A report about wf itself: filed by an agent, triaged by the code, decided by the person.
async function reportCmd(pos, opt) {
  const [verb, a, b, c] = pos;
  const verbs = ['add', 'list', 'show', 'decide', 'built'];
  if (!verbs.includes(verb)) throw usage(`report: one of ${verbs.join(', ')}`);
  const findGroup = (id) => reportGroups(readReports()).find((g) => g.id === id || g.sightings.some((s) => s.id === id));
  if (verb === 'add') {
    if (!a) throw usage('report add: <root> is required (the project the report comes from)');
    const projectRoot = resolve(a);
    const { allOps } = await import('../lib/ops/forms.mjs');
    const areas = [...allOps().keys(), 'intake', 'design', 'slice', 'plan', 'implement', 'verify', 'review', 'ship', 'retro', 'yolo', 'campaign', 'orchestrate', 'probe', 'brainstorm'];
    const version = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'package.json'), 'utf8')).version;
    const context = { project: basename(projectRoot), root: projectRoot, ...(b ? { slug: b } : {}), ...(opt.stage ? { stage: String(opt.stage) } : {}), version, by: callerActor() ?? 'session' };
    let r;
    try {
      r = addReport({ kind: opt.kind, title: opt.title, body: opt.body, severity: opt.severity, area: opt.area, command: opt.command, error: opt.error, context }, { areas });
    } catch (e) { throw refuse(`report add: ${e.message}`, agentFix('Give --kind, a one-line --title and a --body that says what you did, what happened, what you expected, and the workaround you used.')); }
    const g = r.group;
    const seen = r.report.triage.duplicateOf ? `a sighting of ${g.id} (seen ${g.count} times)` : 'a new report';
    const told = g.built ? `; it was built in ${g.built.commit.slice(0, 8)}${g.built.release ? ` (${g.built.release})` : ''}: this wf may be older than that` : g.decision ? `; the person decided ${g.decision.decision}${g.decision.note ? `: ${g.decision.note}` : ''}` : '';
    out(opt.json ? { id: r.report.id, group: g.id, duplicateOf: r.report.triage.duplicateOf ?? null, triage: r.report.triage, state: g.state, decision: g.decision, built: g.built, next: 'Go on with your work: the person decides on the report later.' }
      : `${r.report.id}: ${seen}, ${r.report.triage.area}, ${r.report.triage.severity}${told}. Go on with your work.`);
    return 0;
  }
  if (verb === 'list') {
    const state = String(opt.state ?? 'new');
    const all = reportGroups(readReports());
    const list = state === 'all' ? all : all.filter((g) => g.state === state);
    out(opt.json ? { dir: reportsDir(), groups: list.map(({ report, sightings, ...g }) => ({ ...g, sightings: sightings.map((s) => s.id) })) } : list.length ? list.map(groupLine).join('\n') : `no ${state === 'all' ? '' : `${state} `}reports in ${reportsDir()}`);
    return 0;
  }
  if (!a) throw usage(`report ${verb}: <id> is required`);
  if (verb === 'show') {
    const g = findGroup(a);
    if (!g) throw refuse(`report show: no report ${a}`, agentFix('List the reports with report list --state all.'));
    out(opt.json ? g : [groupLine(g), '', g.report.body, ...(g.report.command ? ['', `command: ${g.report.command}`] : []), ...(g.report.error ? [`error: ${g.report.error}`] : []), ...g.sightings.map((s) => `\n${s.id} ${s.at} ${s.context?.project ?? ''}: ${s.title}\n${s.body}`), ...(g.decision ? ['', `decided ${g.decision.decision} ${g.decision.at}${g.decision.note ? `: ${g.decision.note}` : ''}`] : [])].join('\n'));
    return 0;
  }
  if (verb === 'decide') {
    personOnly('decide what to build');
    if (!REPORT_DECISIONS.includes(b)) throw usage(`report decide: <id> ${REPORT_DECISIONS.join('|')}`);
    let d;
    try { d = decideReport(a, b, { note: opt.note }); } catch (e) { throw refuse(`report decide: ${e.message}`, agentFix('List the reports with report list --state all.')); }
    out(opt.json ? d : `${d.id}: ${d.decision}${d.note ? ` (${d.note})` : ''}`);
    return 0;
  }
  let sha = opt.commit;
  if (sha === 'HEAD' || sha === true) sha = spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).stdout?.trim() || null;
  let d;
  try { d = builtReport(a, { commit: sha, release: opt.release, note: opt.note }); } catch (e) { throw refuse(`report built: ${e.message}`, agentFix('Name the commit that built it with --commit <sha>, a commit of this repo, for a report that the person decided to build.')); }
  out(opt.json ? d : `${d.id}: built in ${d.commit.slice(0, 8)}`);
  return 0;
}

function guardPipe() {
  if (pipeGuard) return;
  pipeGuard = true;
  process.stdout.on('error', (e) => {
    if (e.code !== 'EPIPE') throw e;
    process.exit(process.exitCode ?? 0);
  });
}

// `--args-file <file>` or `--args -` (stdin): the fields of the call as one JSON object, by the
// names of the form, so a free text with quotes, `$`, backticks or `!` needs no shell escape. A
// field on the line wins over the same field of the JSON.
const ARGS_JSON = 'Give the fields of the call as one JSON object by the names of its form (wf.mjs help <command>), in the file or on stdin.';
async function withArgsFile(argv) {
  const at = argv.findIndex((a) => a === '--args-file' || a === '--args');
  if (at === -1) return argv;
  const [flag, src] = [argv[at], argv[at + 1]];
  if (src === undefined || (flag === '--args' && src !== '-')) throw redo(`${flag} takes ${flag === '--args' ? '- (the JSON on stdin)' : 'a JSON file'}`, ARGS_JSON);
  let fields;
  try { fields = JSON.parse(readFileSync(src === '-' ? 0 : resolve(src), 'utf8')); } catch (e) { throw redo(`${flag}: ${e.message}`, ARGS_JSON); }
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw redo(`${flag}: give one JSON object of fields, as {"question": "..."}`, ARGS_JSON);
  const line = [...argv.slice(0, at), ...argv.slice(at + 2)];
  const { argvOf, callOf } = await import('../lib/ops/forms.mjs');
  const call = callOf(line);
  if (!call) throw redo(`${flag}: ${line.slice(0, 2).join(' ')} is no operation`, 'Name the operation on the line, before the flag.', 'wf.mjs help');
  return argvOf(call.op, { ...fields, ...call.fields });
}

export async function main(argv = process.argv.slice(2)) {
  guardPipe();
  try { argv = await withArgsFile(argv); } catch (e) { process.stderr.write(`wf.mjs: ${e.message}\n`); printFix(e.fix); return 2; }
  // A bare call, `help [cmd]`, `--help`, `<cmd> help` and `<cmd> --help` print the forms and exit 0.
  if (!argv.length) { out(helpText()); return 0; }
  if (argv[0] === 'help' || argv[0] === '--help' || argv[0] === '-h' || argv.includes('--help') || (argv[1] === 'help' && argv.length === 2)) {
    const want = argv[0] === 'help' ? argv[1] : argv[0]?.startsWith('-') ? undefined : argv[0];
    let text = helpText(want);
    // A sibling script (campaign, orchestrate, …): its forms, from its own header.
    if (text === null) {
      const { SIBLINGS, headerBlocks, scriptOf } = await import('../lib/ops/forms.mjs');
      const first = String(want ?? '').split(/\s+/)[0];
      // An op of two words (`help "design comments"`): the forms of the command that start with it.
      const sub0 = String(want ?? '').split(/\s+/)[1];
      if (!SIBLINGS.includes(first) && sub0) {
        const blocks = headerBlocks().filter((b) => b.name === first && b.form.replace(/\s+/g, ' ').startsWith(`${first} ${sub0}`));
        if (blocks.length) text = blocks.map((b) => [b.form.replace(/^(\S+)\s+/, '$1 ').trim(), ...(b.about ? [`    ${b.about}`] : [])].join('\n')).join('\n');
      }
      if (SIBLINGS.includes(first)) {
        const sub = String(want).split(/\s+/)[1];
        const blocks = headerBlocks(scriptOf(first), { prefix: first }).filter((b) => !sub || b.form.startsWith(`${first} ${sub}`));
        if (blocks.length) text = blocks.map((b) => [b.form.trim(), ...(b.about ? [`    ${b.about}`] : [])].join('\n')).join('\n');
      }
    }
    if (text === null) { process.stderr.write(`wf.mjs: no command ${want}\n${helpText()}\n`); return 2; }
    out(text);
    return 0;
  }
  // An unknown command or form exits 2 with the forms of the command, each with its example.
  // It names no near match: the forms are the answer.
  const [cmd, ...rest] = argv;
  const known = helpText(cmd);
  if (known === null && !HIDDEN_COMMANDS.has(cmd)) { process.stderr.write(`wf.mjs: no command ${cmd}\n${helpText()}\n`); return 2; }
  // A bare form (`wf.mjs record`, `wf.mjs decide add`) asks for the forms: the help, exit 0.
  const bare = bareHelp(cmd, rest);
  if (bare !== null) { out(bare); return 0; }
  const verbs = formsOf(cmd);
  if (verbs && rest.length && !rest[0].startsWith('-') && !verbs.has(rest[0])) {
    process.stderr.write(`wf.mjs: ${cmd} has no form ${rest[0]}. Its forms:\n${known}\n`);
    if (cmd === 'design') {
      process.stderr.write(`${fixLines(agentFix(ARGS_FIX)).join('\n')}\n`);
      // With --json the failure is also one object on stdout, as every other design failure.
      if (rest.includes('--json')) process.stdout.write(`${JSON.stringify({ ok: false, error: `design has no form ${rest[0]}`, fix: agentFix('Run the command again in one of the forms of wf.mjs design.', 'wf.mjs help design') }, null, 2)}\n`);
    }
    return 2;
  }
  const { pos, opt } = flags(rest);
  // A record or a decision of a prototype, with its worktree as the root, is in that worktree.
  if (cmd === 'record' || cmd === 'decide') Object.assign(process.env, prototypeEnv(pos[1] ? resolve(pos[1]) : null, pos[2]));
  const code = await runMain(cmd, pos, opt);
  const putSome = cmd === 'record' && pos[0] === 'put' && code === 1 && opt.landed === true;
  // Scripts keep INDEX.md: a change of the index of a workflow refreshes its row.
  if ((code === 0 || putSome) && indexChanged(cmd, pos)) {
    try { await refreshIndexRow(resolve(pos[1]), pos[2]); } catch (e) { process.stderr.write(`wf.mjs: INDEX.md not refreshed: ${e.message}\n`); }
  }
  // `ship ready` with a slug writes its gaps as person tasks and exits 1 when there is one.
  const wrote = code === 0 || putSome || (cmd === 'ship' && pos[0] === 'ready' && code === 1);
  const target = wrote ? changed(cmd, pos, opt) : null;
  if (target) {
    const [root, slug] = [resolve(target[0]), target[1]];
    afterChange(root, slug, {
      label: `${slug}: ${cmd} ${cmd === 'close' ? '' : pos[0]}`.trim(),
      answer: cmd === 'decide' && pos[0] === 'add' && opt.answer && ['answer', 'approval', 'try-out', 'delegate'].includes(opt.kind ?? 'answer') ? { question: opt.question ?? null, answer: opt.answer, by: opt.by ?? null } : null,
    });
  }
  return code;
}

async function runMain(cmd, pos, opt) {
  try {
    switch (cmd) {
      case 'dispatch': return await runDispatch(pos, opt);
      case 'close-check': {
        const root = resolve(pos[0] ?? '.');
        closeCandidates(root, await scanWorkflowIndexes({ projectRoot: root }));
        return 0;
      }
      case 'skill-dir': out(SKILL_DIR); return 0;
      case 'describe': {
        const d = describeAll();
        // The default is the commands and a line each; --full gives every form with its example.
        if (opt.full) out(opt.json ? d : describeText(d));
        else {
          const rows = describeShort(d);
          out(opt.json ? { commands: rows, help: 'wf.mjs help <command> gives the forms and flags of one command' } : ['wf.mjs <command> ...: help <command> gives the forms and flags of one; describe --full gives every form', ...rows.map((r) => `${r.command}${r.verbs.length ? ` <${r.verbs.join("|")}>` : ""}: ${r.about}`)].join('\n'));
        }
        return 0;
      }
      case 'gh': return runGh(pos, opt);
      case 'records': return await runRecords(pos, opt);
      case 'msg': return runMsg(pos, opt);
      case 'page': return runPage(pos, opt);
      case 'design': return await runDesign(pos, opt, out);
      case 'modernize': {
        const [root, slug] = pos;
        if (!root || !slug) throw usage('modernize: <root> <slug> are required');
        const dir = join(wfRoot(resolve(root)), slug);
        if (!existsSync(dir)) throw noFolder(`modernize: no workflow folder ${dir}`, root);
        const r = modernizeWorkflow(dir, { check: Boolean(opt.check) });
        if (!r.ok) r.fix = agentFix('The workflow folder has no index: list the workflows with status, then run modernize again with a slug that it names.', `wf.mjs status ${word(root)}`);
        if (opt.json) { out(r); return r.ok ? 0 : 1; }
        if (!r.ok) { out(r.reason); printFix(r.fix); return 1; }
        const verb = r.check ? 'would move' : 'moved';
        const lines = [
          ...r.moved.map((m) => `${verb} ${m.from} → ${m.to}`),
          ...r.kept.map((k) => `kept ${k}`),
          ...Object.entries(r.renamed).map(([k, v]) => `${r.check ? 'would set' : 'set'} ${k}=${v === null ? '(removed)' : v}`),
        ];
        out(lines.join('\n') || 'nothing to convert');
        return 0;
      }
      case 'doctor': {
        // The checks of a project. A pre-push command that no suite runs is first seen at the push.
        const [root] = pos;
        if (!root) throw usage('doctor: <root> is required');
        const projectRoot = resolve(root);
        const loose = hookSuites(projectRoot, readProfile(projectRoot)).filter((h) => h.hook === 'pre-push' && !h.suite);
        const warnings = loose.map((h) => `the pre-push command \`${h.command}\` of ${h.source} is in no suite of the test profile; add it to the heavy suite with profile set`);
        out(opt.json ? { ok: !warnings.length, warnings } : warnings.length ? warnings.map((w) => `warn: ${w}`).join('\n') : 'ok: every pre-push command is in a suite');
        return 0;
      }
      case 'setup': {
        const [root] = pos;
        if (!root) throw usage('setup: <root> is required');
        const r = setupProject(resolve(root), { about: opt.about ?? null, ignore: Boolean(opt.ignore) });
        const suiteNames = Object.keys(r.profile).filter((k) => r.profile[k]?.command);
        // The default is one line and the gaps to close next; --full gives every fact.
        const next = r.gaps.map((g) => g.task);
        const inGit = r.ignored === true ? `ignored${r.ignoreAdded ? ' (added to .gitignore)' : ''}` : r.ignored === false ? 'tracked' : 'not a git repo';
        if (opt.json) { out(opt.full ? r : { ok: true, created: Boolean(r.created), config: r.config, suites: suiteNames, budget: Boolean(budgetLine(r.profile)), merge: r.facts.method ?? null, ignored: r.ignored, gaps: next }); return 0; }
        if (!opt.full) {
          out([`${r.created ? 'created' : 'kept'} .ai/ and ${r.config}; test profile: ${suiteNames.join(', ') || 'none'}; budget: ${budgetLine(r.profile) ? 'chosen' : 'not chosen'}; merge: ${r.facts.method ?? 'none'}; .ai/ in git: ${inGit}`, ...next.map((t) => `gap: ${t}`)].join('\n'));
          return 0;
        }
        const lines = [`${r.created ? 'created' : 'kept'} .ai/ and ${r.config}`];
        lines.push(`about: ${r.project.about ?? '(no line yet)'}`);
        const suites = Object.keys(r.profile).filter((k) => r.profile[k]?.command);
        lines.push(`test profile: ${suites.length ? suites.join(', ') : 'none'}`);
        lines.push(budgetLine(r.profile) ?? 'budget: not chosen; ask the budget question of _check-budget.md');
        lines.push(`merge: ${r.facts.method ? `${r.facts.repo} ${r.facts.base} merges by ${r.facts.method}` : r.facts.reason ?? 'the repo allows no merge method'}`);
        lines.push(`.ai/ in git: ${r.ignored === true ? `ignored${r.ignoreAdded ? ' (added to .gitignore)' : ''}` : r.ignored === false ? 'tracked' : 'not a git repo'}`);
        for (const g of r.gaps) lines.push(`gap: ${g.task}`);
        out(lines.join('\n'));
        return 0;
      }
      case 'close': {
        const [root, slug] = pos;
        if (!root || !slug) throw usage('close: <root> <slug> are required');
        const r = closeWorkflow(resolve(root), slug, { reason: opt.reason ?? 'merged', note: opt.note ?? null, decline: Boolean(opt.decline) });
        if (!r.ok) r.fix = r.fix ?? agentFix('List the workflows with status, then run close again with a slug that it names.', `wf.mjs status ${word(root)}`);
        if (!r.ok && !opt.json) printFix(r.fix);
        out(opt.json ? r : !r.ok ? r.reason : r.declined ? `${slug} stays open; the close question is not asked again` : `${r.closed ? `${slug} is closed` : r.reason}${r.rounds ? `; its design rounds moved to ${r.rounds}` : ''}`);
        return r.ok ? 0 : 1;
      }
      case 'status': {
        const [root, slug] = pos;
        if (!root) throw usage('status: <root> is required');
        // --away now|<time>|off: the away window of the project on this computer (lib/presence.mjs).
        if (opt.away !== undefined) {
          const word = String(opt.away === true ? 'now' : opt.away).trim();
          const a = /^(off|back|end)$/i.test(word) ? endAway(resolve(root)) : setAway(resolve(root), { until: /^now$/i.test(word) ? null : word, by: process.env.WF_ACTOR ? String(process.env.WF_ACTOR) : 'person' });
          out(opt.json ? (a ?? { active: false }) : !a ? 'away mode: none was on' : a.active ? `away mode on since ${a.since}${a.until ? ` until ${a.until}` : ''}: only a question that needs the person is pushed; any interaction of the person ends it` : `away mode ended at ${a.endedAt ?? 'now'}`);
          return 0;
        }
        if (opt.brief) {
          if (!slug) throw usage('status --brief: <slug> is required');
          const b = await statusBrief(resolve(root), slug);
          out(opt.json ? b : briefText(b));
          return b.error ? 1 : 0;
        }
        if (opt.view) {
          // The read-only views: they write nothing, the registry included.
          if (opt.view === 'metrics') {
            const { metricsText, parsePeriod, projectMetrics } = await import('../lib/metrics.mjs');
            const period = parsePeriod(opt.period ?? '');
            if (period.error) throw usage(`status --view metrics: ${period.error}`);
            const m = projectMetrics(resolve(root), period);
            out(opt.json ? m : metricsText(m));
            return 0;
          }
          if (opt.view === 'trace') {
            if (!slug) throw usage('status --view trace: <slug> is required');
            if (!existsSync(join(wfRoot(resolve(root)), slug))) throw noFolder(`status --view trace: no workflow folder ${join(wfRoot(resolve(root)), slug)}`, root);
            const { traceOf, traceText } = await import('../lib/trace.mjs');
            const t = traceOf(resolve(root), slug);
            out(opt.json ? t : traceText(t));
            return 0;
          }
          throw usage('status --view: metrics or trace');
        }
        const s = await statusOf(resolve(root), slug ?? null);
        out(opt.json ? (opt.full ? s : statusSummary(s)) : statusText(s));
        return s.error ? 1 : 0;
      }
      case 'target': {
        const [root, arg] = pos;
        if (!root) throw usage('target: <root> is required');
        const t = await resolveTarget(resolve(root), arg ?? null);
        out(opt.json ? t : targetText(t));
        return t.error ? 1 : 0;
      }
      case 'index': {
        const [root] = pos;
        if (!root) throw usage('index: <root> is required');
        const r = await reconcileIndex(resolve(root), { write: !opt.check });
        out(opt.json ? r : indexText(r));
        return opt.check && r.changed ? 1 : 0;
      }
      case 'cost': {
        const [root, slug] = pos;
        if (!root || !slug) throw usage('cost: <root> <slug> are required');
        const agg = costSummary(join(wfRoot(resolve(root)), slug));
        out(opt.json ? agg : costText(agg));
        return 0;
      }
      case 'stamp': {
        const [type] = pos;
        if (!type) throw usage('stamp: <type> is required');
        out(stampOf(type, { slug: opt.slug, slice: opt.slice ?? null }));
        return 0;
      }
      case 'decide': return runDecide(pos, opt);
      case 'talk': return runTalk(pos, opt, { out, journal: talkJournal, command: pos.slice(3) });
      case 'step': return runStep(pos, opt);
      case 'control': {
        const [action, root, slug] = pos;
        if (!['stop', 'clear', 'show', 'redirect'].includes(action) || !root || !slug) throw usage('control: <stop|clear|show|redirect> <root> <slug> are required');
        const projectRoot = resolve(root);
        if (!existsSync(join(wfRoot(projectRoot), slug))) throw noFolder(`control: no workflow folder ${join(wfRoot(projectRoot), slug)}`, root);
        if (action === 'redirect') { out(controlRedirect(projectRoot, slug, opt)); return 0; }
        const after = opt.after ?? 'current';
        if (action === 'stop' && !STOP_AFTER.includes(after)) throw refuse(`control stop: --after must be one of ${STOP_AFTER.join(', ')}`, agentFix(`Run control stop again with --after one of ${STOP_AFTER.join(', ')}.`));
        const v = writeControl(projectRoot, slug, action, action === 'stop' ? [after] : opt.force ? ['force'] : []);
        const lands = action !== 'clear' && v?.action === 'stop' ? stopLands(v.after) : null;
        const keptWhy = 'it was made after the last run ended, so it is for the run that runs now or the next one';
        const keptFix = 'When the run has ended, wait for its run-end line and clear again; to take the request back now, clear with --force.';
        out(opt.json ? { request: v ?? null, ...(lands ? { lands } : {}), ...(action === 'clear' && v ? { kept: true, why: keptWhy, fix: keptFix } : {}) } : action === 'clear'
          ? (v ? `kept the stop request: ${keptWhy}: ${JSON.stringify(v)} (--force takes it back)` : 'no stop request')
          : v ? `${action === 'stop' ? 'stop requested' : 'stop request'}: after ${v.after} (${v.requestedAt})\n${lands}` : 'no stop request');
        return 0;
      }
      case 'profile': return runProfile(pos, opt);
      case 'findings': return runFindings(pos, opt);
      case 'record': return runRecord(pos, opt);
      case 'consent': return runConsent(pos, opt);
      case 'base': return runBase(pos, opt);
      case 'worktree': return runWorktree(pos, opt);
      case 'rule': return runRule(pos, opt);
      case 'packet': return runPacket(pos, opt);
      case 'carried': return await runCarried(pos, opt);
      case 'slice-files': return runSliceFiles(pos, opt);
      case 'ship': return runShip(pos, opt);
      case 'drive': return await runDrive(pos, opt);
      case 'watch': {
        const [verb, root, slug] = pos;
        if (verb !== 'start' || !root || !slug) throw usage('watch: start <root> <slug> are required');
        const projectRoot = resolve(root);
        if (!existsSync(join(wfRoot(projectRoot), slug))) throw noFolder(`watch: no workflow folder ${join(wfRoot(projectRoot), slug)}`, root);
        const { startWatchJob } = await import('../lib/watch-job.mjs');
        const j = startWatchJob(projectRoot, slug, { driverPid: opt['driver-pid'] ?? null, by: String(process.env.WF_ACTOR || 'session') });
        const view = { job: j.id ?? null, state: j.state ?? 'running', ...(j.existing ? { existing: true } : {}), ...(j.log ? { log: j.log } : {}) };
        out(opt.json ? view : j.existing ? `watch: the watch job ${j.id ?? '(starting)'} already runs` : `watch: started as job ${j.id}`);
        return 0;
      }
      case 'progress': {
        const [verb, root, slug] = pos;
        if (!['set', 'show', 'watch', 'evidence'].includes(verb) || !root || !slug) throw usage('progress: <set|show|watch|evidence> <root> <slug> are required');
        const dir = join(wfRoot(resolve(root)), slug);
        if (!existsSync(dir)) throw noFolder(`progress: no workflow folder ${dir}`, root);
        if (verb === 'set') {
          const change = Object.fromEntries(['stage', 'slice', 'status', 'run', 'driver', 'reason', 'resume', 'walk'].filter((k) => opt[k] != null).map((k) => [k, opt[k]]));
          if (change.walk !== undefined && !/^(all|slice:[a-z0-9][a-z0-9-]*)$/.test(String(change.walk))) throw redo(`progress set: --walk is all or slice:<slice>, not ${change.walk}`, 'Give --walk all for a run of every slice, or --walk slice:<slice> for one slice.');
          // A driver run names the agent host that runs it, so its life is asked of the process, not guessed from silence.
          if (change.driver && change.status === 'running') {
            // A driver that is its own process (the Codex launch) names itself; else the agent host is looked up.
            const own = Number(process.env.SDLC_DRIVER_PID);
            const driverProcess = Number.isInteger(own) && own > 0;
            const h = driverProcess ? { pid: own } : hostProcess();
            if (h) Object.assign(change, { hostPid: h.pid, host: hostname() });
            // The host kind and the session that owns the run; a Codex driver process has no session
            // variable, so the session that launched it is read from its run.
            const thread = driverProcess ? (process.env.SDLC_RUN_THREAD || runThreadOf(resolve(root), slug)) : null;
            Object.assign(change, runOwner(resolve(root), { hostPid: h?.pid ?? null, thread }));
          }
          writeProgress(dir, change);
          // The driver runs: the launch claim of its staging is done.
          if (change.driver && change.status === 'running') releaseLaunchClaim(resolve(root), slug);
        }
        if (verb === 'evidence') {
          const slice = pos[3];
          if (!slice) throw usage('progress evidence: <slice> is required');
          const { fidelityEvidence, fidelityText } = await import('../lib/fidelity.mjs');
          const e = fidelityEvidence(resolve(root), slug, slice, { checkout: stepCheckout(resolve(root)) });
          out(opt.json ? e : fidelityText(e));
          return 0;
        }
        if (verb === 'watch') {
          const frame = () => {
            const p = progressOf(dir, slug);
            const v = runView(resolve(root), slug, { commentaryFile: join(dir, 'commentary.md'), journalFile: journalPath(resolve(root), slug) });
            return { p, v, over: !p || p.state !== 'running' || v.ended || Boolean(v.driver && !v.driver.alive) };
          };
          // Each frame after the first prints only what changed since the frame before (--full: all
          // of it). A --once call compares with the last frame that a --once call of the run printed.
          let prev = null;
          let first = true;
          for (;;) {
            const { p, v, over } = frame();
            if (opt.json) out({ progress: p, ...v });
            else {
              const lines = runViewLines(v, progressLine(p));
              if (first && opt.once && !opt.full) prev = readLastFrame(v.runDir);
              const shown = opt.full ? lines : frameDelta(prev, lines);
              out(`${opt.once ? '' : `--- ${nowIso()}\n`}${shown.join('\n')}`);
              if (opt.once) writeLastFrame(v.runDir, lines);
              prev = lines;
            }
            first = false;
            if (opt.once || opt.json || over) return 0;
            await new Promise((r) => setTimeout(r, 5000));
          }
        }
        const p = progressOf(dir, slug);
        out(opt.json ? p : progressLine(p));
        return 0;
      }
      case 'defer': {
        const [verb, root, slug] = pos;
        if (verb !== 'check' || !root || !slug) throw usage('defer: check <root> <slug> is required');
        const r = checkDeferrals(resolve(root), slug, { next: opt.next ?? null });
        out(opt.json ? r : r.entries.length ? r.entries.map(deferralLine).join('\n') : 'no open deferrals');
        return r.stop.length ? 1 : 0;
      }
      case 'board': {
        const [verb, root, slug, ...keys] = pos;
        if (!['add', 'move', 'regroup', 'remove', 'apply', 'digest', 'set', 'prose', 'render', 'adopt'].includes(verb) || !root || !slug) throw usage('board: <add|move|regroup|remove|apply|digest|set|prose|render|adopt> <root> <slug> are required');
        const dir = join(wfRoot(resolve(root)), slug);
        if (!existsSync(dir)) throw noFolder(`board: no workflow folder ${dir}`, root);
        const file = opt.board ?? null;
        let r;
        if (verb === 'add') {
          const [kind] = keys;
          if (!kind) throw usage(`board add: <${BOARD_KINDS.join('|')}> is required`);
          // A file holds one entry or a list; flags hold one entry. A file avoids the quoting of a shell.
          const entries = opt.file
            ? JSON.parse(readFileSync(resolve(opt.file), 'utf8'))
            : Object.fromEntries(['key', 'kind', 'thread', 'text', 'why', 'source', 'name', 'area', 'side', 'state'].filter((k) => opt[k] != null).map((k) => [k, opt[k]]));
          r = boardAdd(dir, kind, entries, { file });
        } else if (verb === 'move') {
          if (!keys.length) throw usage('board move: <item>... are required');
          if (!opt.to && !opt.new) throw usage('board move: --to <thread>, or --new <thread> --name n [--area a], is required');
          r = boardMove(dir, keys, opt.to ?? null, { newThread: opt.new ? { key: opt.new, name: opt.name, area: opt.area } : null, file });
        } else if (verb === 'regroup') {
          if (!keys.length || !opt.to) throw usage('board regroup: <thread>... --to <area> are required');
          r = boardRegroup(dir, keys, opt.to, { file });
        } else if (verb === 'apply') {
          if (!opt.file) throw usage('board apply: --file <change.json> is required');
          r = boardApply(dir, JSON.parse(readFileSync(resolve(opt.file), 'utf8')), { file });
        } else if (verb === 'digest') {
          r = boardDigest(dir, { file, close: opt.file ? JSON.parse(readFileSync(resolve(opt.file), 'utf8')) : null, full: Boolean(opt.full), areas: opt.area ? String(opt.area).split(',').map((a) => a.trim()).filter(Boolean) : null });
        } else if (verb === 'set') {
          const key = keys[0] && !keys[0].includes('=') ? keys[0] : null;
          r = boardSet(dir, key, boardFieldArgs(key ? keys.slice(1) : keys), { file });
        } else if (verb === 'prose') {
          const [what] = keys;
          if (!what || (opt.file == null && opt.text == null)) throw usage(`board prose: <${PROSE_KINDS.join('|')}> and --file <text file> or --text x are required`);
          const text = opt.file != null ? readFileSync(resolve(opt.file), 'utf8') : String(opt.text);
          r = boardProse(dir, what, text, { file, session: opt.session ?? null, date: opt.date ?? null, area: opt.area ?? null, heading: opt.heading ?? null });
        } else if (verb === 'render') {
          r = boardRender(dir, { file, check: Boolean(opt.check) });
          if (opt.check) { out(opt.json ? r : `${r.document ?? 'no document'}: ${r.stale ? (r.adopt ? 'written by hand; run board adopt' : 'stale') : 'shows the board'}`); return r.stale ? 1 : 0; }
        } else if (verb === 'adopt') {
          r = boardAdopt(dir, { file });
        } else {
          if (!keys.length) throw usage('board remove: <item>... are required');
          r = boardRemove(dir, keys, { file });
        }
        out(opt.json ? r : `${verb}: ${JSON.stringify(r)}`);
        return 0;
      }
      case 'receipt': {
        // Run the suites of the slice at HEAD; a receipt is written only when every suite passed.
        const [root, slug, slice] = pos;
        if (!root || !slug || !slice) throw usage('receipt: <root> <slug> <slice> are required');
        const projectRoot = resolve(root);
        const dir = join(wfRoot(projectRoot), slug);
        if (!existsSync(dir)) throw noFolder(`receipt: no workflow folder ${dir}`, root);
        const file = join(dir, `.test-receipt-${slice}.json`);
        if (opt.check) {
          // A reader reuses the receipt only while the tree is the one that ran.
          if (!existsSync(file)) { out(opt.json ? { reusable: false, reason: 'no receipt' } : 'no receipt'); return 1; }
          const held = JSON.parse(readFileSync(file, 'utf8'));
          const state = receiptState(projectRoot, held);
          out(opt.json ? { ...state, receipt: held } : state.reusable ? `receipt reusable: ${held.commands.join(', ')} passed at ${String(held.sha).slice(0, 8)}` : held.result === 'none' ? `no receipt: ${state.reason}` : `receipt stale: ${state.reason}`);
          return state.reusable ? 0 : 1;
        }
        const g = (args) => spawnSync('git', ['-C', projectRoot, ...args], { encoding: 'utf8', windowsHide: true });
        const head = g(['rev-parse', 'HEAD']);
        if (head.status !== 0) throw ask(`receipt: ${projectRoot} has no commit`, 'The project has no commit yet: make its first commit, then run receipt again.');
        // A change outside .ai that HEAD lacks does not refuse the receipt: it is named, with the
        // hash of the file that the suites run with, so a reader can tell when it changes.
        const dirty = treeChanges(projectRoot);
        const profile = readProfile(projectRoot);
        const names = opt.suites ? String(opt.suites).split(',').map((s) => s.trim()).filter(Boolean) : implementSuites(profile);
        if (!names.length) {
          // No suite for implement: the receipt says so, and the stage goes on. Setup asks once.
          const none = noSuiteReceipt(projectRoot, dir, slice, { now: nowIso() });
          out(opt.json ? { pass: true, runs: [], receipt: file, result: none.result, reason: none.reason ?? null } : `receipt: ${none.result === 'none' ? `none (${NO_SUITE})` : `${file} (kept)`}`);
          return 0;
        }
        const missing = names.find((name) => !profile[name]?.command);
        if (missing) throw noCommand(missing, 'receipt: ');
        const runs = [];
        const env = suiteEnv(projectRoot, { slug, slice, dir });
        const stage = runningStage(projectRoot);
        for (const name of names) {
          const suite = profile[name];
          // A suite that a green run covers at this code is not run again: its receipt stands.
          const cov = coveredAt(projectRoot, name, null, { command: suite.command });
          if (cov.state === 'covered') { runs.push({ suite: name, command: suite.command, pass: true, seconds: 0, covered: cov.receipt.sha }); continue; }
          if (stage && WHOLE_SUITES.includes(name)) noteWholeRun(projectRoot, { suite: name, command: suite.command, via: 'receipt', stage });
          const t0 = Date.now();
          // The output of the suite goes to a log file, not to the terminal of the agent.
          markBusy(projectRoot, `the ${name} suite`);
          let r;
          try { r = runSuiteLogged(projectRoot, name, suiteCommand(suite), { env }); } finally { markBusy(projectRoot, null); }
          const seconds = Math.round((Date.now() - t0) / 100) / 10;
          const failed = r.status === 0 ? [] : failedTestsOfLog(r.log);
          if (!r.error) {
            try { recordRun(projectRoot, name, seconds); } catch (e) { process.stderr.write(`wf.mjs: the time of the ${name} suite was not recorded: ${e.message}\n`); }
            writeSuiteReceipt(projectRoot, { suite: name, command: suite.command, sha: head.stdout.trim(), result: r.status === 0 ? 'pass' : 'fail', exit: r.status, failed, dirty, seconds, log: r.log, shell: r.shell, ...(r.notFound ? { notFound: r.notFound } : {}), slug, slice, stage: 'implement' });
          }
          runs.push({ suite: name, command: suite.command, pass: r.status === 0, seconds, log: r.log, shell: r.shell, ...(r.notFound ? { notFound: r.notFound } : {}), ...(failed.length ? { failed } : {}), ...(r.tail ? { tail: r.tail } : {}) });
          if (r.status !== 0) break;
        }
        const pass = runs.length === names.length && runs.every((r) => r.pass);
        const receipt = { sha: head.stdout.trim(), commands: runs.map((r) => r.command), result: 'pass', at: nowIso(), dirty };
        if (pass) writeFileAtomic(file, `${JSON.stringify(receipt, null, 2)}\n`);
        // A change that HEAD lacks is in no commit of the slice: the receipt records it in dirty.
        const named = dirty.length ? `; recorded ${dirty.length} change(s) that are in no commit of the slice: ${dirty.map((d) => d.path).join(', ')}` : '';
        const failed = runs.find((r) => !r.pass);
        out(opt.json ? { pass, runs, receipt: pass ? file : null, dirty } : pass ? `receipt ${file}: ${runs.map((r) => r.suite).join(', ')} passed at ${receipt.sha.slice(0, 8)}${named}` : [`no receipt: ${failed?.suite} failed`, ...(failed?.failed ? [`failed: ${failed.failed.join('; ')}`] : []), ...(failed ? suiteLogLines(failed) : [])].join('\n'));
        return pass ? 0 : 1;
      }
      case 'report': return await reportCmd(pos, opt);
      case 'issue': {
        const [verb, root, slug, id] = pos;
        if (verb !== 'place' || !root || !slug || !id) throw usage('issue: place <root> <slug> <id> are required');
        const projectRoot = resolve(root);
        const dir = join(wfRoot(projectRoot), slug);
        if (!existsSync(dir)) throw noFolder(`issue: no workflow folder ${dir}`, root);
        let r;
        try {
          r = placeAndApply(dir, id, { projectRoot, apply: Boolean(opt.apply), running: opt.running ?? [], reviewOpen: Boolean(opt['review-open']), final: Boolean(opt.final), as: opt.as ?? 'driver' });
        } catch (e) { throw refuse(`issue place: ${e.message}`, agentFix('Read the issue with talk read --issues, write its investigation first when it has none, then run the command again.')); }
        out(opt.json ? r : r.already ? `${id}: placed before${r.waiting ? `, waiting for the answer ${r.waiting}` : ''} — ${r.placement ? placementLine(r.placement) : 'closed'}` : `${id}: ${placementLine(r.placement)}${r.applied ? ' (applied)' : ''}${(r.placement.lower ?? []).map((l) => `\n  rung ${l.rung}: ${l.failed}`).join('')}`);
        return 0;
      }
      case 'change': {
        const [verb, root, slug, arg] = pos;
        if (!['propose', 'approve', 'refuse', 'undo', 'show'].includes(verb) || !root || !slug) throw usage('change: <propose|approve|refuse|undo|show> <root> <slug> are required');
        const projectRoot = resolve(root);
        if (!existsSync(join(wfRoot(projectRoot), slug))) throw noFolder(`change: no workflow folder ${join(wfRoot(projectRoot), slug)}`, root);
        // The change set commits itself: one records commit for every workflow that it wrote.
        const r = changeCommand(workflowScope(projectRoot, slug), verb, { file: verb === 'propose' ? arg : null, n: ['undo', 'show'].includes(verb) ? arg ?? null : null, why: opt.why ?? null, words: opt.words ?? null, leave: opt.leave ?? null });
        if (verb === 'approve' || verb === 'undo') await reconcileIndex(projectRoot);
        out(JSON.stringify(r, null, 2));
        return 0;
      }
      case 'slice': {
        const [verb, root, slug, slice] = pos;
        if (!['drop', 'move', 'add', 'carry', 'split', 'merge'].includes(verb) || !root || !slug || !slice) throw usage('slice: <drop|move|add|carry|split|merge> <root> <slug> <slice> are required');
        const projectRoot = resolve(root);
        const dir = join(wfRoot(projectRoot), slug);
        if (!existsSync(dir)) throw noFolder(`slice: no workflow folder ${dir}`, root);
        if (verb === 'split' || verb === 'merge') {
          let r;
          try {
            if (verb === 'split') {
              const parts = String(opt.part ?? '').split(';').map((p) => p.trim()).filter(Boolean).map((p) => {
                const at = p.indexOf(':');
                return at < 1 ? { slice: p, acs: '' } : { slice: p.slice(0, at).trim(), acs: p.slice(at + 1) };
              });
              r = splitSlice(dir, slice, { parts, decision: opt.decision, reason: opt.reason, keep: opt.keep }, { decisions: decisionsOf(dir) });
            } else {
              r = mergeSlices(dir, slice, opt.from, { decision: opt.decision, reason: opt.reason, maxSteps: limitsOf(projectRoot).maxSteps }, { decisions: decisionsOf(dir) });
            }
          } catch (e) {
            throw refuse(`slice ${verb}: ${e.message}`, agentFix(verb === 'split'
              ? 'Record the cut as a decision first (decide add), then run the command again with --decision <its id> and --part "<slice>:<criteria>;<new slice>:<criteria>"; the part named after the slice keeps its slug.'
              : 'Record the merge as a decision first (decide add), then run the command again with --decision <its id> and --from <the slices to merge>.'));
          }
          await reconcileIndex(projectRoot);
          out(opt.json ? r : verb === 'split'
            ? `split ${slice} of ${slug} into ${r.parts.map((p) => `${p.slice} (${p.acs} criteria${p.estimatedSteps ? `, ${p.estimatedSteps} steps` : ''})`).join(', ')}${r.decisions.moved.length + r.decisions.copied.length ? `; decisions moved ${r.decisions.moved.length}, copied ${r.decisions.copied.length}` : ''}${(r.carried ?? []).map((c) => `; the carried red ${c.name} ${c.named ? `goes to ${c.to}` : `stays with ${c.to}: no criterion names it`}`).join('')}`
            : `merged ${r.merged.join(', ')} into ${slice} of ${slug}${r.estimatedSteps ? ` (${r.estimatedSteps} steps)` : ''}${r.decisions.moved.length ? `; decisions moved ${r.decisions.moved.length}` : ''}`);
          return 0;
        }
        if (verb === 'add' || verb === 'carry') {
          let r;
          try {
            r = verb === 'add'
              ? addSlice(dir, { slice, scope: opt.scope, ac: opt['ac-file'] ? JSON.parse(readFileSync(opt['ac-file'], 'utf8')) : opt.ac, title: opt.title, after: opt.after, before: opt.before, files: opt.files, complexity: opt.complexity, uxImpact: opt['ux-impact'], madeFor: opt['made-for'], affects: opt.affects, placement: opt.placement, by: opt.by, decision: opt.decision, limits: limitsOf(projectRoot) }, { decisions: decisionsOf(dir) })
              : carrySlice(dir, slice, { issue: opt.issue, text: opt.text, placement: opt.placement, by: opt.by, decision: opt.decision, maxSteps: limitsOf(projectRoot).maxSteps }, { decisions: decisionsOf(dir) });
          } catch (e) { throw refuse(`slice ${verb}: ${e.message}`, agentFix(`Place the issue with issue place first; slice ${verb} takes the record that it writes, as --placement.`)); }
          await reconcileIndex(projectRoot);
          // A slice that moves a shared measure may split a pair across the packets of its list: a warning with its ready fix.
          const pairs = verb === 'add' && r.added && r.affects?.length ? packetPairWarnings(dir) : [];
          if (pairs.length) r.warnings = pairs;
          out(opt.json ? r : [r.already ? `${slice}: done before by the same placement` : verb === 'add' ? `added ${slice} to ${slug}${r.after.length ? `, after ${r.after.join(', ')}` : ''}` : `carried ${opt.issue} into ${slice}`,
            ...pairs.map((w) => `warning: ${w.text}; the fix, for change propose: ${JSON.stringify(w.fix)}`)].join('\n'));
          return 0;
        }
        let r;
        if (verb === 'drop') r = dropSlice(dir, slice, { reason: opt.reason, decision: opt.decision ?? null, decisions: decisionsOf(dir) });
        else {
          try {
            r = moveSlice(dir, join(wfRoot(projectRoot), String(opt.to ?? '')), slice, { fromSlug: slug, toSlug: opt.to, reason: opt.reason, after: opt.after ?? null, before: opt.before ?? null });
          } catch (e) { throw refuse(e.message, agentFix('Nothing of the move was kept. Fix the cause that the error names (stop the run, move the slices it waits for too, or pick another place), then run slice move again.')); }
        }
        // The target of a move commits as its own change; main() commits the source.
        if (verb === 'move') afterChange(projectRoot, opt.to, { label: `${opt.to}: slice move ${slice} from ${slug}` });
        await reconcileIndex(projectRoot);
        out(opt.json ? r : verb === 'drop' ? `dropped ${slice} from ${slug}` : `moved ${slice} from ${slug} to ${r.to}${r.place ? ` (${Object.entries(r.place)[0].join(' ')})` : ''}: ${r.records.length} record(s), ${r.decisions.length} decision(s) moved, ${r.packetWide.length} copied${r.reds ? `, ${r.reds.length} red(s)` : ''}${r.findings ? `, ${r.findings.length} finding(s)` : ''}${r.talk ? `, ${r.talk.length} message(s)` : ''}${r.crossed ? `; dropped waits: ${r.crossed.join(', ')}` : ''}`);
        return 0;
      }
      case 'brief': {
        const [root, slug, stage, slice] = pos;
        if (!root || !slug || !stage) throw usage('brief: <root> <slug> <stage> are required');
        const b = buildBrief({ projectRoot: resolve(root), referenceRoot: REFERENCE_ROOT, slug, stage, slice: slice ?? null, wfCli: join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', 'wf.mjs') });
        // A brief past its bound is logged: a warning here, and a line of the driver journal while a run drives.
        if (b.over) {
          const said = `the brief of ${stage}${slice ? ` ${slice}` : ''} was ${b.over.size} characters, over its bound of ${b.over.bound}${b.over.cut.length ? `: cut ${b.over.cut.join(', ')}, each with the read of its whole` : ''}; it is ${b.over.after} characters`;
          process.stderr.write(`wf.mjs: ${said}\n`);
          const journal = journalPath(resolve(root), slug);
          // The journal is the local log of the run, not a record: a read of the MCP server logs it too.
          if (existsSync(journal)) {
            try { appendJournalLine(journal, null, { ...waitingAgent(journal, stage, slice ?? null), event: 'brief-over', fields: JSON.stringify({ size: b.over.size, bound: b.over.bound, after: b.over.after, cut: b.over.cut }) }); } catch { /* the log never stops a brief */ }
          }
        }
        // The JSON is the text and what is missing; --full adds each part on its own.
        if (opt.json) out(opt.full ? b : { text: b.text, missing: b.missing }); else process.stdout.write(b.text);
        return 0;
      }
      case 'inbox': {
        const [root] = pos;
        if (!root) throw usage('inbox: <root> is required');
        const r = await inboxOf(resolve(root));
        out(opt.json ? r : inboxText(r));
        return 0;
      }
      case 'requires': {
        // One JSON object always: the agent reads the content from it.
        const [root, slug, stage] = pos;
        if (!root || !slug || !stage) throw usage('requires: <root> <slug> <stage> are required');
        const modes = String(opt.mode ?? '').split(',').map((m) => m.trim()).filter(Boolean);
        const r = resolveRequires({ projectRoot: resolve(root), referenceDir: REFERENCE_ROOT, slug, stage, modes, slice: opt.slice ?? null, resume: Boolean(opt['on-resume']), maxBytes: opt['max-bytes'] ? Number(opt['max-bytes']) : REQUIRES_MAX_BYTES });
        if (!r.ok) throw refuse(`requires: ${r.error}`, r.fix);
        out(r);
        return r.stop ? 1 : 0;
      }
      case 'obligation':
      case 'flaky': {
        // The project's records (_project/ of the workflows root): lib/project-records.mjs.
        const { runFlaky, runObligation } = await import('../lib/project-records.mjs');
        const [verb, root, ...rest] = pos;
        const r = await (cmd === 'flaky' ? runFlaky : runObligation)([verb, root ? resolve(root) : root, ...rest], opt);
        out(opt.json ? r.value : r.text);
        return r.code;
      }
      case 'standing': {
        const r = runStanding(pos, opt);
        out(opt.json ? r.value : r.text);
        return r.code;
      }
      case 'docs-drift': {
        const [verb, root] = pos;
        if (verb !== 'check' || !root) throw usage('docs-drift: check <root> is required');
        const { docDrift, driftLine } = await import('../lib/doc-drift.mjs');
        const r = docDrift(resolve(root), { base: opt.base ?? 'origin/HEAD' });
        if (!r) throw usage(`docs-drift: git cannot read the diff of ${opt.base ?? 'origin/HEAD'}...HEAD`);
        out(opt.json ? r : [`definite (${r.definite.length}):`, ...r.definite.map(driftLine), `mentions (${r.mentions.length}):`, ...r.mentions.slice(0, 40).map(driftLine)].join('\n'));
        return 0;
      }
      case 'solutions': {
        const [verb, root] = pos;
        if (verb !== 'match' || !root) throw usage('solutions: match <root> is required');
        const { matchSolutions, solutionLine } = await import('../lib/solutions.mjs');
        const files = opt.files ? String(opt.files).split(',').map((s) => s.trim()).filter(Boolean) : [];
        const rows = matchSolutions(resolve(root), { words: opt.words ?? '', paths: files });
        out(opt.json ? rows.map(({ title, file, hook, tags, corpus, hits }) => ({ title, file, hook, tags, corpus, hits })) : rows.map(solutionLine).join('\n') || 'No applicable learnings found.');
        return 0;
      }
      default:
        process.stderr.write(`${USAGE}\n`);
        return 2;
    }
  } catch (e) {
    process.stderr.write(`wf.mjs: ${e.message}\n${hintOf(cmd, pos, e.message, e.fix, e)}`);
    return 1;
  }
}

// The hint after an error: a slug in the place of the root, or the forms of the command.
// The allowed values of the enum arguments of a form, listed with the forms of a usage error.
const ENUM_ARGS = {
  'decide add': { '--by': [...DECISION_BY, 'standing:<id>'], '--kind': DECISION_KINDS },
  'decide list': { '--by': [...DECISION_BY, 'standing'], '--kind': DECISION_KINDS },
  'step stop': { '--kind': STOP_KINDS },
  'step check': { '--result': CHECK_RESULTS },
  'findings add': { '--source': FINDING_SOURCES },
  'findings list': { '--source': FINDING_SOURCES },
  'findings table': { '--source': FINDING_SOURCES },
  'findings metrics': { '--source': FINDING_SOURCES },
  'findings set': { '<status>': FINDING_STATUSES },
  'profile set': { '<suite>': SUITES },
  'profile record': { '<suite>': SUITES },
  'profile run': { '<suite>': SUITES },
  'profile covered': { '<suite>': SUITES },
  'profile timebox': { '<stage>': Object.keys(STAGE_SUITES) },
  'profile budget': { '--preset': Object.keys(BUDGET_PRESETS) },
  'progress set': { '--status': PROGRESS_STATUSES },
  'record stage-done': { '<stage>': Object.keys(STAGE_FILES), '--status': PROGRESS_VALUES },
  'board add': { '<kind>': BOARD_KINDS },
  'board prose': { '<field>': PROSE_KINDS },
};

/** The verbs that the form line of a help block names (`record put` → [put]), or null. */
function verbsOfForm(line) {
  const t = line.trim().split(/\s+/)[1] ?? '';
  const list = /^<([a-z][a-z|-]*\|[a-z|-]*)>$/.exec(t)?.[1] ?? (/^[a-z][a-z|-]*$/.test(t) ? t : null);
  return list ? list.split('|') : null;
}

/** The help blocks of one verb of a command (every block of the command when `verb` is null). */
function blocksOf(cmd, verb = null) {
  const blocks = headerBlocks(fileURLToPath(import.meta.url)).filter((b) => b.name === cmd);
  return verb == null ? blocks : blocks.filter((b) => verbsOfForm(b.lines[0])?.includes(verb));
}

/**
 * The help of a call that stops before a required argument (`wf.mjs record`, `wf.mjs decide add`):
 * the call asks for the forms. Null when the call is a whole form, or names no form.
 */
export function bareHelp(cmd, rest) {
  if (rest.length > 1 || rest.some((a) => a.startsWith('-'))) return null;
  const verb = rest[0] ?? null;
  const verbs = formsOf(cmd);
  if (verb != null && !verbs?.has(verb)) return null;
  const blocks = blocksOf(cmd, verb);
  if (!blocks.length) return null;
  // With no verb, a command of forms needs one; else the next word of each form must be required.
  const at = verb == null ? 1 : 2;
  const needs = (verb == null && verbs) || blocks.every((b) => (b.lines[0].trim().split(/\s+/)[at] ?? '').startsWith('<'));
  if (!needs) return null;
  const values = verb != null && ENUM_ARGS[`${cmd} ${verb}`];
  return [...blocks.map((b) => b.lines.join('\n')), ...(values ? [valuesLine(values)] : [])].join('\n');
}

const valuesLine = (values) => `values: ${Object.entries(values).map(([k, v]) => `${k} ${v.join('|')}`).join('; ')}`;

// The lines after an error: a slug in the place of the root, the forms and the allowed values of
// a usage error, and last the fix lines (lib/fix.mjs): `fix.who:`, `fix.do:`, and `fix: <command>`
// when a command makes the repair. Every error ends with them: its own fix, the fix of its class,
// or the report of a defect.
function hintOf(cmd, pos, message, fix = null, err = null) {
  const verbs = formsOf(cmd);
  const at = verbs ? 1 : 0;
  const verb = verbs && verbs.has(pos[0]) ? pos[0] : null;
  const root = pos[at];
  const lines = [];
  let f = asFix(fix);
  const isUsage = /are required|is required|needs <|unknown verb|must be one of|is not key=value|is not a stage/.test(message);
  if (/no workflow folder/.test(message) && root && !existsSync(join(resolve(root), '.ai')) && existsSync(join(process.cwd(), '.ai'))) {
    lines.push(`wf.mjs: ${root} is not a project root. The project root comes first: wf.mjs ${cmd} ${at ? `${pos[0]} ` : ''}"<project root>" <slug> ...`);
    f = agentFix('Run the command again with the project root first, then the slug.');
  } else if (/no workflow folder/.test(message) && root) {
    f ??= agentFix('List the workflows with status, then run the command again with a slug that it names.', `wf.mjs status ${word(root)}`);
  }
  if (isUsage && cmd) {
    const blocks = blocksOf(cmd, verb);
    if (blocks.length) lines.push(`wf.mjs: the forms of ${cmd}${verb ? ` ${verb}` : ''}:`, ...blocks.map((b) => b.lines.join('\n')));
    const values = verb && ENUM_ARGS[`${cmd} ${verb}`];
    if (values) lines.push(valuesLine(values));
  }
  if (!f && isUsage) f = agentFix(ARGS_FIX);
  if (!f) f = defectFix('wf.mjs', err ?? new Error(message));
  const fill = (s) => (root && s ? s.replace(/<root>/g, word(root)) : s);
  lines.push(...fixLines({ ...f, ...(f.command ? { command: fill(f.command) } : {}), ...(f.then ? { then: fill(f.then) } : {}) }));
  return `${lines.join('\n')}\n`;
}

const isMain = isMainModule(import.meta.url);
if (isMain) process.exitCode = await main();
