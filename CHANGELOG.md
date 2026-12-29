# Changelog

## Unreleased

### Faster: opening a folder with many programs

- Opening a folder of 500 programs blocked the extension about 60% less (1.2 s down to 0.45 s here), and its index
  was ready in half the time. Hovers, colouring and typing stay quick while it runs. The index reads a TP program up
  to /POS and only counts its positions, works 16 programs at a time with a pause between, and works out the
  compare-with-snapshot hash only for programs under a robot marker, where it is used.

### Fixed: build.sh window closed before the result could be read

- `build.sh` now always waits for Enter at the end, pass or fail, when it runs in a terminal. It used to skip the
  wait when started from bash (Git Bash or a WSL tab), so the window closed at once. `--no-pause` skips it;
  `build.cmd` already waits in its own window.

### Fixed: the upload setting's description

- `robotCode.live.upload` no longer says it covers the one command that writes to a controller. It names every FANUC
  command it allows, and says that Live Edit asks once and then sends every save. The cell page's note says the same.

### Fixed: KAREL hovers and completions missing, %INCLUDE files not read

- **%INCLUDE files are read for hover, completion and Go To Definition.** A routine, variable, constant or type
  declared in an included file (looked up in the program's own folder first, then the KAREL support folders) now
  shows its hover with "from %INCLUDE helper.kl", is offered in completion, and Go To Definition jumps into that
  file. Go To Definition on the `%INCLUDE` line itself opens the file next to the program before searching the
  workspace, so a same-named file in another folder no longer wins.
- **Hovers and completions for the words that had none:** the teach pendant and CRT files (TPDISPLAY, TPERROR,
  TPPROMPT, TPFUNC, TPSTATUS ...), the constants (TRUE, FALSE, ON, OFF, CR, MAXINT, PI ...), every port array
  (SDI, SDO, LDI, PLCIN, WSIN, SOPIN, MRK ... were missing), the operators (AND, OR, NOT, DIV, MOD) and the block
  words (IF, FOR, WHILE, SELECT, BEGIN, CONST, VAR ...). Clause words from the reference (NOPAUSE, NOABORT, EVAL,
  EVENT, SEMAPHORE ...) are now offered in completion too. A test checks every word the KAREL grammar colours has a hover.
- **Notes checked against the KAREL reference (V9.40).** Corrected: READ and WRITE with no file named use TPDISPLAY
  (INPUT and OUTPUT only with `%CRTDEVICE`); RSWORLD, AESWORLD and WRISTJOINT are orientation types for
  `$ORIENT_TYPE`; CR in READ skips the rest of the line; MININT must be written by name. Added LAI, LAO, WDOUT,
  VIS_MONITOR, the motion types (JOINT, LINEAR, CIRCULAR) and termination types (FINE ... VARDECEL), COMMAND, NODE,
  and a `%CRTDEVICE` hover. Names the grammar colours but the reference does not describe (SDI, WSIN, PLCIN,
  TPLINE, EMPTY ...) now say so instead of guessing. Every built-in in the reference already had its hover.

### Fixed: Tab in KAREL jumped about 10 columns after BEGIN

- The KAREL snippets (Program skeleton, Routine, If, For, Select ...) and **New KAREL Program** wrote 2 spaces per
  level, while Tab and Enter put in a real tab drawn 7 wide (ROBOGUIDE's layout). On a line that began with those
  2 spaces, the next Tab or Enter added a tab on top and jumped out to column 7 or 14. Both now indent with the
  editor's own unit: a real tab by default, or spaces in a file that is indented with spaces.

### FANUC I/O racks and system variable notes

- **Hover a rack in IOCONFIG.DG** (`RACK: 36   SLOT: 1`): it says what the rack is (DCS) and, where the slot is a kind
  of data, what the slot is (SPI, Safe Peripheral Input). Racks 33 (PMC: K, R, D, T, C, F, G) and 36 (DCS: NSI ... SLO)
  name their slots; DeviceNet racks 81-84 say the slot is the device's MAC ID.
- **FANUC: I/O Rack Numbers** opens the whole list as a page (also linked from the hover, and in What Can I Do Here?).
- Signal assignments say the same: "Rack 36 (DCS), slot 1 (SPI, Safe Peripheral Input), port 3". Racks 1 (Model A) and
  101-106 have names now, and rack 35 slot 2 reads always off. The words match RUKUS.
- **Notes on common system variables:** the hover on `$IO_AUTO_CFG`, `$DMAURST`, `$PARAM_GROUP[1].$UPPERLIMS[1]` and
  18 more starts with a short note on what to know, in plain words ("Keep it off", "Changed only at Controlled Start").

## 26.129.8 - 2026-12-17 - Offset joint points, ABB in clusters, a faster start

### Offset joint-taught points (experimental, #21)

- **Offset Positions can move a joint-taught point by X/Y/Z/W/P/R** (**robotCode.experimental.kinematics**, on by default;
  turn it off to skip joint-taught points). The robot's model comes from the backup's SUMMARY.DG (or VERSION.DG) and the bundled arm file,
  else the backup's symotn.va. The point's joints go to XYZWPR in its own user frame and tool, the offset is applied,
  and the joints are worked out again in the same configuration. The preview shows how far the TCP moves and
  which model was used.
- A point is skipped, with the reason, when more than one joint set fits, the moved point is out of reach or needs a
  joint past its limit, a frame is missing from the backup, or no model is found. Only the program file changes.
  The model is the nominal one; check moved points on the pendant.
- Checked on three field robots (R-2000iB/210F and R-2000iC/210F): the TCP within 0.14 mm of the controller's.
  A point with J6 at exactly 180.00 now keeps the controller's turn instead of being skipped, and moves either way
  from there (R+5 and R-5), to the nearest joints.

### Shorter header

- **The Extensions list and the extension's page no longer cut the name and description off.** The name is now
  **RUKUS Robotics — FANUC & ABB** (the Preview badge already says beta) and the description is one line. The
  details page and every feature are unchanged.

### New icon

- **New icon.** The robot arm between code brackets, in RUKUS purple and orange on a light lavender tile, so it reads
  on dark and light backgrounds alike. It matches the new RUKUS Studio, Lite, Tools and Companion icons.

### Right-click menus grouped

- **Shorter right-click menus, nothing removed.** The FANUC TP menu (35 entries in one list) now has **Edit
  Motion...** and **Edit Point...** at the top, **Lines And Comments**, **Motion**, **Positions** and **Refactor**
  submenus, then **Show Program Call Graph** and **Show Program Flow**. **For This Line...** is unchanged.
- A robot's right-click in the Cell view (about 22 entries) now starts with **Read Everything From Robot Now**,
  **Open File From Robot...** and **Download Backup From Robot...**, then **Read From Robot**, **Logbook**, **Open In
  RUKUS** (when RUKUS is found) and **Robot Settings** submenus, and **Remove Robot** last.

### Faster start

- **Robot Code starts as soon as VS Code is ready.** It no longer waits for VS Code to search the whole folder for
  `.ls` / `.kl` / `.va` files first; in a big backup folder that search could hold the start for up to 7 seconds.
  It also starts when a robot file or a Robot Code view is opened, as before.
- **The brand check never stalls VS Code.** Deciding FANUC or ABB reads the folders without blocking (it used to
  block every extension while it read), reads them only when no setting decides, and stops after 3 seconds on a
  slow network or OneDrive folder.
- The Output channel now says how long the brand decision and the first index took, so a slow start can be traced.

### ABB in RUKUS clusters

- **A cell's controllers have a brand.** A controller in `cell.json` can say `"brand": "abb"` and keep its Robot Web
  Services details (`family` `irc5` or `omnicore`, `httpPort`, `https`, `rwsUser`, `mechUnit`); without a brand it is
  FANUC, so every existing `cell.json` works as before. An unknown brand or ABB family is refused with a message
  naming the controller. ABB controllers are never added to the FANUC Controllers view or tried over FTP/HTTP; the
  Cell page shows them with their RWS version, and Bind To Controller lists them with their brand.
- **Clicking or syncing a RUKUS cluster writes its ABB robots into `cell.json` too**, each with its brand and RUKUS's
  RWS details (never the password). A robot container's controller binding to an ABB robot no longer warns.
- **Send Cell To RUKUS writes ABB controllers as RUKUS ABB robots** (`"Make": "Abb"`, `Family`, `Port`, `UseHttps`,
  `RwsUser`, `MechUnit`), the way RUKUS saves them. An ABB robot RUKUS already has takes the new address and RWS
  details and keeps its password, identity, notes and write lock; a new one has no RWS password yet (enter it in RUKUS).
  A robot of the other brand with the same name is never touched.
- **ABB Back Up is filed in RUKUS's backup store** when the controller belongs to a RUKUS cluster: the download goes to
  `<cluster>\<robot>\<batch>` named by RUKUS's templates (never `Latest`), with RUKUS's `rukus-backup.json`
  (`BackupType` `ABB`), as FANUC backups are, so RUKUS lists it. A second backup in the same minute gets `_2`. An
  incomplete download gets no manifest and says so. A controller outside RUKUS still asks for a download folder.
### Transfers panel, heartbeat during FTP transfers (#77)

- **Transfers panel (experimental).** Tick **Experimental: Transfers Panel** (`robotCode.experimental.transfersPanel`,
  off by default) for a **Transfers** view in the bottom panel. It shows the same transfer queue as the status bar item:
  **Active**, **Queued** and **Recent** groups, each entry's robot, file, state, current step and elapsed time, and its
  technical log (`ftp(s3): RETR MD:MAIN.LS`) when expanded. **Cancel** on an entry removes a queued one and stops a
  running one where that is safe (the same rule as the queue picker); **Cancel All** and **Clear Recent** are on the
  view's title bar. Opening or closing the view never touches a transfer.
- **The heartbeat keeps checking FTP robots during a transfer.** An FTP robot's heartbeat is a bare TCP connect to the
  FTP port (no login, no second session), so it now runs while a transfer owns the robot; if it gets no answer then,
  the robot reads as "heartbeat paused", never red. The HTTP heartbeat still waits for the transfer to finish: it is a
  real request to the controller's web server, which serves one request at a time.
- Internal: `TransferQueue.clearRecent`; the panel's rows (`transfersTree.ts`) and the heartbeat's decisions
  (`heartbeatPlan.ts`) are VS Code-free and unit-tested.

### Release

- **Every release now comes with the tutorials download.** `robot-code-tutorials-<version>.zip` (the deep-dive
  lessons) is built and attached to each GitHub release, not only when it was made by hand.

## 26.129.7 - 2026-12-15 - Back on the VS Code Marketplace

- **Robot Code updates through VS Code again.** It has been on the VS Code Marketplace (publisher `rukus-team`)
  since October, but the December releases (26.129.1 to 26.129.6) only went to GitHub, so VS Code stayed on
  26.119.14. This release and the ones after it go to the Marketplace too; VS Code offers the update by itself.
  If you installed a `.vsix` by hand, install it once from the Extensions view (search "RUKUS Robotic Extensions").
- The README's header template line and 26.129.6's changelog no longer name the customers the two default templates
  were first made for.
- Internal: the source is back in its private repository (the December work moved over from the public one, which
  now holds only the README, this changelog, the license, the issue forms and the releases). Merging a release PR
  releases it: GitHub tests and packages the `.vsix`, tags it, publishes the GitHub release on the public repository
  and publishes to the Marketplace (Azure sign-in, no stored token). The test fixtures that came from a real
  controller (I/O configuration, V8.30 programs) are replaced by the synthetic ones. `build.sh --release` still
  releases from the PC; `--marketplace` also publishes with a token. RUKUS Studio's language workers (`studio/`)
  keep the rules they have not been cleaned up for as lint warnings.

## 26.129.6 - 2026-12-15 - Public releases repo, customer details removed

- Releases now come from a separate public repository,
  [Rukus-Team/RUKUS-Robotic-Extensions](https://github.com/Rukus-Team/RUKUS-Robotic-Extensions). It holds the
  README, this changelog, the license, the issue forms and the `.vsix` downloads; issues and ideas are welcome there.
  The source code is kept in a private repository. **Report an Issue** and the Marketplace links go to the public one.
- The two customer-named default header templates are renamed **OEM Style A** and **OEM Style B** (same lines
  as before). Templates you saved in `robotCode.tp.headerTemplates` keep their names; the status bar shows the new name
  the next time you insert a header.
- This changelog, the README and the bundled data no longer name customers, their standards or people: a customer
  TP standard, a delivered project and a teammate's preset are now described in general words, and the dispense
  instructions' option says "a customer standard's dispense interface".
- Internal: the documentation screenshots are gone (they showed a real backup); new ones from a virtual robot will
  follow. Serial numbers, host names, program and controller names from real robots are replaced with made-up ones
  in tests and docs. The tests that read a private reference backup now take its folder, F number and program name
  from `reference-facts.json` beside that backup, so the same checks run and the repository names none of them.
- Internal: `build.sh --release` tags the version in the source repository, refreshes the public repository's README,
  CHANGELOG, LICENSE and issue forms (pushing only when something changed), then publishes the release there. It
  prints the three steps first. The GitHub Actions release workflow is removed. Its git identity check now needs a
  real name and email (environment variables or git config); before, git's made-up `user@host` identity passed it.

## 26.129.5 - 2026-12-15 - TP extended comments, backup compare fix, code shape and type checks done

- FANUC TP: **Make Extended Comment** (Ctrl+Shift+/, Cmd+Shift+/ on a Mac; also in the RUKUS > FANUC TP menu and the
  command palette) turns the selected lines, or the cursor line, into one `--eg:` comment the way the controller writes
  it: the lines' text joined with one space, wrapped between words at 78 columns (or `robotCode.tp.extendedCommentWidth`),
  `:` continuation lines, ` ;` only on the last line. **Remove Extended Comment** turns one back into `!` comment lines
  that each fit 32 characters. Enter anywhere inside an extended comment now adds a `:` line straight away and keeps the
  ` ;` at the end, instead of auto-renumber turning the new line into a numbered instruction; Enter on the empty last `:`
  line leaves the comment.
- Internal: the tests no longer use `any` either (476 lint warnings gone): package.json, reports and other parsed JSON
  are read through small typed helpers (test/testJson.ts) or the shared guards, the mock RWS server has type
  declarations, and fakes of VS Code objects are typed. The six `any`-family lint rules now fail the build everywhere.
  The same 4297 checks run; nothing changes for the user.
- Internal: the last 20 long functions (all in packages/fanuc: Send To Robot's push, the TP commands, the register
  table, flowcharts, Extract Routine's plan, the status bar and the trees) are split into one-job functions, so the shape
  baseline is now empty: every function meets the size, nesting and parameter limits. The `any` types left in
  production code are gone, and the six `any`-family lint rules now fail the build for packages/ and src/ (tests keep
  them as warnings). On malformed input only: Download and Unload Module ask instead of stopping with an error.
- Internal: the longest functions in the ABB and core code and the extension's start-up are split into smaller ones
  (the RAPID parser, the RAPID editor features, the ABB and FANUC controller commands, the robot pages, the trees,
  the container and folder commands). Nothing changes for the user: the same commands, in the same order, with the
  same output.
- Internal: values from outside (settings, RUKUS files, cell.json, controller replies, caught errors) are now read as
  unknown and checked by small shared guards instead of through `any`; the `any`-family lint warnings in production
  code drop from 536 to 124 (the rest sit in functions being split in another change). An error with an empty message
  now shows its name instead of nothing.
- Fixed: ABB backup compare missed a data declaration whose only change was the letter "s" (for example a string
  "pas" becoming "pass") and could report spacing alone as a change. It now collapses whitespace, as intended.
- Fixed: a `.robotlint.json` with `"rules": null` stopped lint with an error; it is now reported as a problem with the
  file and the rest of the file still applies.
- Shape, deep nesting in packages/fanuc: the 35 functions there that nested 3 to 6 levels deep (the TP and KAREL
  parsers, TP checks, flowcharts, renumber, completion, rename, hover, the status bar and the editor decorations among
  them) now nest 2 levels or less. The big ones run as a small class or a coordinator with one function per line kind
  or section, called in the old order, so findings, edits and nodes come out in the same order. The KAREL indenter
  moved to a host-free file (karel/formatKarel.ts) so its depth rules are tested. Shape baseline: 122 before, 87 after.
  ESLint warnings: 1034 before, 1013 after. No behaviour change: the parsers, checks, renumber, extract, set-axes and
  compare outputs are byte-identical to main's over the sample corpora and 2100 generated files.
- Shape, deep nesting: the 47 functions in packages/core, packages/abb and src that nested deeper than 2 now nest
  at most 2, by guard clauses and small one-job helpers (RAPID lexer, parser, formatter and style checks, the
  backup diff, the RWS websocket and HAL reader, the HTTP listing, the robot manager's heartbeat and fetch, the
  snapshot fetch and push read-back, the live views). New pure helpers have checks. Shape baseline: 122 before,
  78 after. ESLint warnings: 1034 before, 1033 after. No behaviour change.
- Lint, batch 2: four more ESLint rules are cleared and now fail the build, with no rule options and no test
  exception: prefer-optional-chain (87), prefer-nullish-coalescing (41), require-await (73) and
  restrict-template-expressions (22). Async test fakes return Promise.resolve / Promise.reject (a throw is still a
  rejection). Where an empty string or false must keep the old `||` / `&&` meaning, the line says why in a described
  eslint-disable: 21 for `??` (two of them cover a four-line switch) and 1 for `?.`. ESLint warnings: 1257 before,
  1034 after. No bugs found; no behaviour change.
- Shape, parameters: the 53 functions that took 5 or more parameters now take 4 or fewer. Parameters that travel
  together are grouped into one typed object (a robot file, a snapshot and its robot, a send session, a teach job,
  a span, a caret...), and every call site and test is updated. Shape baseline: 166 before, 122 after. No behaviour change.
- Shape, batch 2b: the 64 functions in packages/fanuc that were over only on nesting now nest 2 levels or less
  (guard clauses, early returns, filter/some/flatMap, small helpers). Shape baseline: 273 before, 208 after. No behaviour change.
- Shape, batch 2a: the 42 functions in packages/abb that were over only on nesting now nest 2 levels or less
  (guard clauses, early returns, small helpers). Shape baseline: 273 before, 231 after. No behaviour change.
- Shape, batch 1: the 45 functions in packages/core that were over only on nesting now nest 2 levels or less
  (guard clauses, early returns, small helpers). Shape baseline: 318 before, 273 after. No behaviour change.
- The cell setup wizard (Set Up Cell) never said how many controllers were already added: it counted a map with
  `.length`. It now says "Added 2 controller(s) — add more?".
- Lint, batch 1: 22 ESLint rules are cleared (about 330 findings, most by ESLint's own safe fixes) and now fail the
  build, so they cannot come back. ESLint warnings: 1618 before, 1261 after.
- Source files: the 213 hand-written TypeScript and script files that had no compact header now have one (name,
  what the file is for, dates, Updates, Known issues). Generated files are left as they are. No code changes.
- `npm test` now fails on any TypeScript or ESLint error, and runs a function shape check (logic up to 60 lines,
  UI builders 80, nesting 2, 4 parameters). The 318 functions already over a limit are listed in
  `scripts/shape-baseline.json`; a new one or a worse one fails, and the list only shrinks.
- `build.sh --release` checks for a git name and email before it builds. Without one the release tag failed after the
  whole build; now it stops at the start and prints the line that sets them for that run only.
- The GitHub Release workflow no longer fails when `build.sh --release` has already published the release for that
  tag: it leaves that release as it is.

## 26.129.4 - 2026-12-14 - Format Document, MakeTP finds virtual robots, robot read tools

### Format Document
- Format Document did nothing when another formatter was set for all files (`editor.defaultFormatter`): the extension
  is now the default formatter for TP, KAREL and RAPID files.
- On a TP `.ls` it now does more than renumber: motion lines right after the line number's colon, other lines and
  comments two spaces in and `SELECT` cases lined up under the condition (as the controller writes them; checked
  against a real listing), two more spaces per `IF … THEN` / `FOR` level when `robotCode.tp.format.indentBlocks` is on
  (off by default, as the controller does not indent), one space between words (`100%FINE` becomes `100% FINE`), keywords upper case, and a ` ;` at the end of
  every line. `[...]` comments, strings, `//` lines and macro names are left as written, and a listing straight
  from the controller comes out unchanged.

### Robot backup tools
- **Send To Robots…** sends one TP program to several robots of the cell. You tick the robots, one confirmation
  names the file and every robot with its address (Cancel is selected first), then each robot gets the same Upload
  as Upload Program, one after another, each on record in the write audit log. A robot that refuses or fails does
  not stop the others, nothing is sent twice, and one summary at the end says sent, refused or failed per robot.
- **Load Programs From Backup…** (right-click a connected robot) loads TP programs (.TP, or a program listing .LS
  without one) and KAREL programs (.PC) from one of the robot's backups. Only programs that differ from the robot's
  or are missing are offered; one confirmation lists what goes where; the robot's current copy of each program is
  kept on this PC first and put back if the controller refuses the new one. Register, variable, I/O and system
  files are never sent.
- **Filter Programs…** (right-click a robot) ticks which programs its Files panel lists, remembered per robot.
  The list ends with "Filter: n of m programs"; the programs the robot runs can pass too; All Files still shows
  everything.
- **Zip Older Backups** and **Clean Up Folder…** (right-click a folder in the Explorer) tidy a robot's backup
  folder: backups past the newest 6 (`robotCode.backups.keepUnzipped`) are zipped into `archive`, checked, then
  removed; Clean Up also offers downloads left behind (deleted), the `replaced` folder and big loose files. You see
  the list and confirm first. Nothing on a robot changes.
### Robot read tools
- **Search On Robot…** (right-click a connected FANUC robot) finds a text in the robot's TP programs, KAREL source,
  registers (values and comments) and system variables. It reads them over one session with progress and Cancel, at
  most 300 files and 32 MB, and respects the robot's program filter. Match Case and Whole Word can be ticked. Pick a
  line to open the robot's file at that line (read only). Nothing is written to the robot.
- **Read Logbook** reads a FANUC robot's Operation Logbook, keeps every entry on this PC in the robot folder (kept
  out of git), and shows the whole record newest first by the kinds you tick and an optional text. Reading it again
  adds only what is new, so the history outlives the controller's own book.
- **Frame History** shows how a robot's tool frames, user frames and payloads changed over its backups: steady, or
  where they moved and how far, newest first. What was read is kept in the robot folder's `rukus.timeline`, the file
  RUKUS Studio keeps, so either program reads the other's and a backup is not read twice.
### Logbook Setup
- **Logbook Setup…** (right-click a FANUC robot) shows what the robot's Operation Logbook records now, topic by topic
  (on, off, partly on), and lets you choose Changes Only, Everything Except Every Key, Nothing, or the topics you
  tick. One confirmation lists every system variable with its value now and after, the robot and its address
  (Cancel is selected first). Each change is then sent once through the controller's web KCL (`SET VAR`), through
  the write gate and on record in the write audit log; the first one the controller refuses ends it, and the
  switches are read back so the report says what does not read as set. Needs uploads on (`robotCode.live.upload`)
  and KCL unlocked in the controller's HTTP setup. When the web server answers 404 to KCL, the message says the
  port you are connected through may need to be set to KCL/CRT on the controller (Setup > Port Init).
### FANUC KAREL
- **Compile with ktrans** compiles each robot's KAREL for that robot's version. The version is read from the robot's
  snapshot or backup (`SUMMARY.DG` / `VERSION.DG`); the matching WinOLPC core version is used, and when it is not
  installed exactly you are asked once per robot (the nearest one first) and the choice is remembered. A `robot.ini` is
  written in `.ktrans\<version>` of the robot's folder, which keeps itself out of git. Option environments the program
  names (`%ENVIRONMENT HTTPDEF` ...) are added from ROBOGUIDE's media when the basic support lacks them, and Output says
  which. **Compile KAREL For Robot Version…** asks the version again. A `robotCode.karel.ktransConfig` you set still
  wins.
- The KAREL name-length check (12 or 36 characters) follows the robot's version too, as the compile does: the robot's
  snapshot or backup, else the version chosen for the robot when compiling. A `robotCode.karel.ktransConfig` or a
  `robotCode.karel.coreVersion` you set still wins. The warning says which version it used and where it came from.

### ABB RAPID
- **ABB: Edit Point…** (right-click in a RAPID module) edits the robtarget or jointtarget under the cursor, or the one
  the line's Move names, in one box: X Y Z and Rx Ry Rz in degrees (the FlexPendant's angles), worked into the
  quaternion for you, or q1 q2 q3 q4 typed directly (made unit length). Only the values you change are written, where
  they stand; the configuration and external axes stay. One undo step; nothing is sent to a controller.

### FANUC TP
- **Edit Point…** works with the cursor on any `P[n]` of a TP program, not only on motion lines: `PR[1]=P[2]`, a
  `P[3]` in an offset or a condition, or inside the point's `/POS` entry. The point's values open in one box; only the
  values you change are written to the file, as one undo step. `PR[n]` stays read-only.
### Duplicate and rename
- **Duplicate Program...** on a FANUC TP (.ls) or KAREL (.kl) program or an ABB RAPID module (.mod, .modx, .sys,
  .sysx), from the Explorer or editor right-click menu or the Command Palette. It offers the next free name
  (PG21 becomes PG22), checks the name as you type, and writes the copy beside the original with its header
  renamed: the TP /PROG name and comment, the KAREL PROGRAM name, its END and %COMMENT, the ABB MODULE name and the
  module's global routines and data, so the two modules can load into one task. The copy opens; a file of that
  name is replaced only after a question.
- After Duplicate Program on a TP program, the connected robots can be ticked to send the copy to (with uploads on;
  a file in a robot's container goes to that robot only). Each robot gets the normal Upload, with its own
  confirmation naming the program, the robot and its address.
- **Rename Program On Robot...** on a FANUC TP program (right-click it under Files in the Controllers view, or in an
  open robot program). It offers the next free name and asks once, naming both names, the robot and its address,
  with Cancel selected first. The robot's copy of the old program is kept on this PC, the program is sent under
  the new name, and the old one is deleted only after the robot lists the new one. If the send fails or the
  controller refuses it, nothing is deleted. Nothing is retried, and the send and the delete are each in the write
  audit log.
- When the controller refuses the program Rename Program On Robot sends, the controller's -TMPASC- leftovers on MD:
  are deleted, as Upload deletes them; the message says what was deleted or is still there.
- After Duplicate Program on an ABB module, the connected controllers can be ticked to send the copy to. Each gets the
  module as a file in $HOME (it is not loaded into a task), after a question naming the file, the controller and its
  address, with Cancel selected first. A file of that name already there is kept on this PC first and replaced.
- **ABB: Rename Module On Controller…** (right-click a connected controller or a module) renames a module file in
  $HOME. One question names both names, the controller and its address, with Cancel selected first. The controller's
  old file is kept on this PC, the renamed module is uploaded, and the old file is deleted only after the controller
  lists the new one. If the upload fails, nothing is deleted. Nothing is retried; both writes are in the write audit log.

### Writes
- When a FANUC controller refuses a program because it is in use (Upload, Send To Robots, Load Programs From Backup,
  Restore, Rename Program On Robot), the message now says who holds it and how to free it: running or paused in task
  n, on the call stack of a running program, kept by an aborted task, in the macro table (named), or called by a
  program that is running. The extension reads the task table and the macro table once after the refusal and uses the
  workspace's call tree; it never stops a task or changes the macro table itself. It also asks the web server which
  program is selected on the pendant (one read-only KCL `SHOW VAR $TP_DEFPROG`) and names it when that is the one.
  When KCL is locked or nothing it can read holds the program, it says it is most likely selected on the pendant or
  open in its editor.
- Every write to a robot is on record: Upload, Restore from the pre-push copy, Start Live Edit, Put Back From .LS,
  and every ABB Action and Backup. Each one is written to the extension's own `WriteAuditLog.jsonl` (in its storage
  folder, so writes are on record without RUKUS) and, when RUKUS is found, to RUKUS's `WriteAuditLog.jsonl` too,
  in RUKUS's format: Ok, Failed, Refused or Cancelled, with the reason. Passwords and tokens are masked.
- A Live Edit save is sent without a question of its own, and now says so: the Output line and the audit record read
  "not asked (Live Edit session confirmed at start)".
- ABB **Stop RAPID** is sent without a question, by design (a stop is never held back), and now says so: the Output
  line and the audit record read "not asked (a stop is never held back)". **Motors Off** still asks first.
- The sent / controller diff after an upload is written to a private folder of this window's own in the extension's
  storage, removed when VS Code closes (left-overs older than a day are removed at start), not the shared temp folder.

### Confirmations
- Questions before a destructive local action now have **Cancel** first and selected, so Enter or Escape changes
  nothing (a VS Code modal always made the action the default): Remove a robot or controller (and forget its
  password), Forget which controller a robot is, Turn On Auto-Refresh, Overwrite `cell.json` / `robot.json`, Snapshot
  It Anyway, Remove the robot container or a controller from the cell, Pull, Revert and Restore from the snapshot,
  Update Snapshot From Robot after a refused push, Overwrite .TP Files and Compile Into Backup (MakeTP), Link a cell
  to a RUKUS cluster (Apply All, Review Each), Send Cell to RUKUS, and Trust New Certificate (ABB).
- The WiFi question of Find Robots has **Skip WiFi** as its default.
- Buttons, pick-list and panel titles and page headings are in Title Case: **Open Folder**, **Use As Controller
  Data**, **Not Now**, **Show Output**, **Go To First Error**, **Fix Connection…**, **Read It Now**, **Turn On ABB**,
  the **Register & I/O Cross-Reference** and **Backup Diff** panels, **Call Graph**, the Knowledge view's headings, and
  the command **Compile With ktrans**. Messages, tooltips and descriptions stay sentences.

### RUKUS
- **Send Cell to RUKUS** checks the cluster file again right before it is replaced. When RUKUS saved it meanwhile,
  nothing is written over it and the message says to send the cell again. The buttons read **Update Cluster** and
  **Create Cluster**; Cancel stays the default.
### Snapshots and backups
- A FANUC backup whose system-variable files (`.VA`) came back blank (only empty lines, as a password-protected
  controller can serve them to a Guest login) now says so: each blank file is a warning in Problems, the backup's Data
  rows in the Backups view show a ⚠ row naming them, and Output says once per backup what it likely means and what to
  try (set a controller user and password, then back up again).
- **Snapshot From Robot** replaces the container's snapshot only when every listed file arrived. After Cancel, a
  dropped connection or a failed file the old snapshot is kept, and the message says so ("cancelled after 4 of
  10 files", "2 of 10 files failed"). Its temporary folder is removed on every way out.
- **Backup** says how many of the listed files it saved ("4 of 10 files"). After Cancel or a dropped connection it
  says the backup is incomplete; the files saved so far stay in the folder, but RUKUS's manifest is not written, so
  an incomplete backup is not filed in RUKUS's store as a complete one.
- An incomplete FANUC backup (Cancel or a dropped connection) keeps its files, but its folder is renamed with
  " (incomplete)" added (" (incomplete 2)" and so on when that name is taken), so it cannot be taken for a good
  backup. The message names the new folder; **Open Folder** and **Use As Controller Data** use it.

### ABB
- **ABB: Program Pointer to Routine…** and **ABB: Program Pointer to Cursor…** on the open RAPID module (right-click,
  RUKUS menu, or the Command Palette) move a task's program pointer to the routine the cursor is in (or one you pick)
  or to the cursor's line, as the FlexPendant's PP to Routine and PP to Cursor. They need the module loaded and RAPID
  stopped, and say so when not; PP to Cursor also checks the controller runs the same text as the file. The question
  names the routine and line, the task, the controller and its address, with Cancel the default; the move is on
  record and the pointer is read back.
- **Back Up** has limits: a backup on the controller deeper than 32 folders, with more than 20000 files and folders or
  over 2 GB is refused before anything is downloaded, with a message that says which limit and to copy it with the
  FlexPendant or RobotStudio. The 2 GB limit is also checked while downloading, for listings without sizes.
- When a backup download stops part-way (Cancel, an error, the size limit) the message says "after N of M files" and
  that the backup on this PC is incomplete; the files downloaded so far stay, as before. Cancel after the last file
  only skips removing the backup from the controller.

### Cells and robot containers
- A `cell.json` or `robot.json` that does not parse (for example a git merge conflict) is no longer replaced when you
  add or remove a controller, link or sync a cell with RUKUS, or initialize a container. The change is refused, the
  message names the damaged file and says to fix it, and the file is left exactly as it was.
- Good `cell.json` and `robot.json` files are written to a temporary file beside them and then renamed into place,
  so a crash mid-write cannot leave a half-written file.
### FANUC transfers
- What a controller may send is bounded: one file or listing over FTP, and one answer from its web server, at
  most 64 MB; one FTP control reply at most 1 MB. More is stopped, the connection closed, and the error names the
  file and the limit. A real program, variable file or backup file is far below this.
- Cancel stops an FTP transfer at once: Backup and Snapshot From Robot (and every read that already had a Cancel)
  now close the connection mid-file, and during the login, instead of waiting for the file in progress to finish.
  The file cut off is not counted as failed. A write to a robot is never retried after a cancel.

### RUKUS clusters
- A robot password RUKUS saved encrypted is never taken as a plain password: any value starting `dpapi:` in any
  letter case counts as encrypted. One this Windows account cannot read (another account's, or a newer format) is
  not stored or sent to the robot; the sync summary names the robot and says to re-enter the password.
### MakeTP
- MakeTP no longer needs a `robot.ini` from FANUC `setrobot.exe`. When `robotCode.tp.makeTpConfig` and
  `robotCode.karel.ktransConfig` are both empty, it makes its own on Windows, the way RUKUS Studio does: maketp
  starts a ROBOGUIDE virtual robot to make the `.tp`, so MakeTP picks the virtual robot of your robot's version
  from `Documents\My Workcells` (new setting `robotCode.tp.roboguideWorkcells` for another folder), asks when
  there are several (the ones of the robot's version first) and remembers the choice for that version. When the
  robot's version is not known (a backup without `SUMMARY.DG` or `VERSION.DG`), it asks which version the robot is,
  from the versions WinOLPC has (newest first; kept for that folder until VS Code closes), then finds the virtual
  robot for it as usual; **I Don't Know: Pick A Virtual Robot** still lists the robots with their versions.
- MakeTP looks for virtual robots across the PC, not only in one folder: the workcells setting, `C:\FANUC\My Workcells`,
  `My Workcells` (Documents, OneDrive, Public) and the Documents folders, up to 5 folders deep (with progress and Cancel). When
  none is your robot's version, it uses the closest older one of the same series (V9.30 for a V9.40 robot) and
  says so. When none is close, it says which versions it found and that the robot needs to be built in ROBOGUIDE,
  where ROBOGUIDE saves it, with **Choose Robot Folder…** (point at the robot or its workcell), **Open Workcells
  Folder**, **Use A Found Robot…** and **Create Virtual Robot From Backup…**.
- The `robot.ini` is written to `.maketp\<version>\robot.ini` in the robot's folder (or beside the `.ls`). The
  copies maketp leaves in the virtual robot's `output` folder are removed after each file.
- The `.maketp` folder is kept out of git (it carries its own `.gitignore`; a robot container's existing one gets it
  the next time its `.gitignore` is checked) and never shows as a program folder: Compile Folder, the program index,
  the working-file lists and the backup-folder checks skip it.
- No virtual robot found: the message says which folder was searched and that one with the robot's version is
  needed, with **Set Workcells Folder…** and **Create Virtual Robot From Backup…** (opens FANUC's `frcreatevirtualrobot.exe` from `Shared\Off Line\FRVRC`, or `FRAddRobot.exe` on older installs, copies the backup path to the clipboard, says what to try when the tool crashes with a memory access violation,
  names the backup folder to pick and the folder to save in, and looks again when it closes).
- "Virtual Location folder is currently in use" is explained (ROBOGUIDE has that robot open) and the remembered
  choice is forgotten, so the next run asks again.
- maketp is now run as RUKUS Studio runs it (proven on Windows): the `.ls` and `.tp` by name in the `.ls` folder,
  then `/config` with the full `robot.ini` path. The hints for maketp's setup messages say what that tested setup needs.

### ABB controllers
- HTTPS connections to ABB controllers (OmniCore, and IRC5 set to HTTPS) now trust a controller's certificate on
  first use and remember it per address and port. Later connections accept only that certificate; it is checked
  before the user name and password are sent. RobotStudio virtual controllers on 127.0.0.1 follow the same rule.
- A changed certificate refuses the connection with a message naming the controller and its address.
  **Trust New Certificate…** shows the old and new fingerprints and asks again (Cancel is the default) before
  the new one is kept and the connection is tried again. The event connection and Find Virtual Controllers use
  the same remembered certificate.

## 26.129.3 - 2026-12-14 - MakeTP, one-step build

### MakeTP (issue #3)
- **Compile TP With MakeTP** compiles the open `.ls` (or the `.ls` files picked in the Explorer) to `.tp` with
  FANUC's own `maketp.exe` from ROBOGUIDE / WinOLPC; **Compile All TP In Folder With MakeTP** does every `.ls`
  in a folder, one after another, with "n of N" progress, Cancel between files and one summary at the end.
  Both are in the right-click menus for `.ls` files and folders, and in the Command Palette.
- Settings: `robotCode.tp.makeTpPath` (empty = PATH, then the usual WinOLPC / ROBOGUIDE folders),
  `robotCode.tp.makeTpConfig` (the robot's `robot.ini`, or the folder holding it; empty = `karel.ktransConfig`),
  `robotCode.tp.makeTpArgs`, `robotCode.tp.makeTpOutput` (beside the `.ls`, or `robotCode.tp.makeTpOutputFolder`)
  and `robotCode.tp.makeTpTimeoutSeconds` (60 s per file).
- maketp errors show in the Problems panel on the `.ls`, on the line when maketp names one; the full maketp text
  is always in the Output panel. A failed run with nothing readable still shows one error at line 1.
- Only when you ask, never on save, only in a trusted folder. The `.tp` goes beside the `.ls` you right-clicked.
  When that folder is a controller backup or a RUKUS snapshot, it asks once per run, naming the folder:
  **Compile Into Backup**, **Choose Output Folder…** (sets a working folder and compiles again) or Cancel (the
  default). Replacing existing `.tp` files is asked once per run, with Cancel as the default. Nothing is sent to a robot.
- ktrans and MakeTP share one tool lookup and one trust message.
- Not yet: compiling from macOS through a Windows PC.

### Writes
- **Put Back From .LS** is written to RUKUS's write audit log like an upload (Ok, Failed, or Refused by the write
  gate, with the reason), origin `RobotCode/PutBackFromLs`.

### Build (repo only, not in the .vsix)
- `build.sh` (Linux, WSL, Git Bash) and `build.cmd` (Windows, through WSL) check the tools, build the `.vsix`,
  print where it is with its SHA-256 and open the folder; `--release` also publishes it.

## 26.129.2 - 2026-12-14 - Audit fixes: write gate enforced, safer terminal and webviews

### Writes
- After a refused upload took the program off the robot, its kept copy is put back with ONE write (the compiled .TP,
  else the .LS). When that does not bring the program back, nothing more is sent: the warning offers
  **Put Back From .LS**, which asks first (naming the file, robot and address) and writes once.
- Every write or delete on a FANUC controller needs the write gate's go-ahead for that robot: code that reads
  (fetch, sync, listings) gets a session that cannot write.
- ABB **Motors Off** is a stop, like **Stop RAPID**: it is no longer refused when writes are off or RUKUS has the
  robot write-locked. It still asks first and is logged.
- A program, file or robot name with `$(` in a write confirmation shows as typed, not as an icon.

### Open In Terminal
- Only a plain host name or IP address is typed after `ftp`; an address with shell characters (`;`, `|`, `$`, a
  space) is named in the message and not typed. An untrusted folder's `cell.json` does not choose the address.

### Webviews
- Edit Motion refuses a line break or other control character in its fields, so an edit cannot add lines to the
  program.
- The backup diff, software options, Program Flow, Knowledge view and both call graphs check what their page sends:
  the backup diff opens only files of that diff, copied text is bounded, a line or entry must be one the page shows.
- The RAPID call graph opens a routine once per click (it opened it again for every redraw of the graph).

### Snapshots
- A file name from a controller listing that cannot be a snapshot file is not read and counts as failed; the other
  files of the fetch are still written and its record is kept (it used to stop the whole fetch).

### Other
- Finding ktrans on PATH no longer blocks VS Code: it is looked up once in the background.
- `npm test` passes on a fresh checkout: the corpus coverage checks run only when a corpus is present.

## 26.129.1 - 2026-12-12 - Audit fixes: one write gate, faster FTP

Also brings 26.119.15 (below), which was never released on its own: **Edit Motion** and **Change Speed** on TP
lines, and **Open In Terminal** on folders.

### FANUC FTP
- A file transfer ends when the controller says it is done (226), when the whole file has arrived, or when the
  controller closes the connection. It no longer waits about a minute for the controller to close a connection it
  keeps open, and a file that arrives short is reported as incomplete instead of opened short.
- One login per Get: the list and every file of a Get, an auto-refresh tick or a fetch of matching files go
  through one FTP session.
- Fetch and Pull on a folder list and read on one FTP session too. A Pull asks before it connects
  ("Pull up to N file(s)"), counting the working files it may replace, so no login is held open while the
  question waits.
- The Files panel no longer shows the controller's background-edit copies (`-BCKEDT-.LS`, `-BCKED8-.TP`), the
  same as the robot's folders.
- Program sizes come from `LIST *.TP` (a whole-folder listing reports 0 for programs), so "unchanged on the robot"
  is decided on real sizes; a size of 0 never counts as unchanged. Background-edit copies (`-BCKEDT-`) are left out
  of the listing. The Files view uses the listing it already has.
- A device or file name a controller cannot have (a path, a line break) is refused before it reaches an FTP
  command, an HTTP request or a file on this PC.

### Writes
- No write is sent twice on its own: a failed put-back is not retried on a new connection, and an ABB write that
  meets a reset connection is not resent. Reads still are.
- Every FANUC and ABB write goes through one write gate: it is refused when writes are off or the robot is
  write-locked in RUKUS, asked first, and logged.
- Write confirmations list Cancel first, so Enter cancels. ABB confirmations show the controller's address.
- The typed confirmation before the first run or motion on a robot is asked on virtual controllers too, once per
  robot and address.

### RUKUS
- A RUKUS robot address with `;ftp=2121` uses that FTP port; an ABB address with `;rws2` connects as an OmniCore
  controller.
- The `archive`, `filtered` and `3d-values` folders RUKUS writes are not taken for backups.
- A 404 for the robot's home page says to check the Web port.

### Webviews
- Only a page's own scripts can run: a `<script>` that comes in with a program, controller or file name stays
  blocked.
- What a page sends back is checked before anything acts on it: known messages only, names and numbers bounded.
  The Cell page can change only the settings it shows.
- **Test** in Robot Connections uses the password in the form without saving it; only **Save** stores it.

### Other
- ktrans runs only in a trusted folder, in the background with Cancel, and is stopped after 2 minutes.
- Hiding the `.robocode` folder on Windows no longer runs a command string and no longer blocks VS Code.
- Auto-refresh is never faster than every 2 s (settings, the form and robot.json / cell.json).
- Typing in a TP program redraws its decorations once you pause, for that program only; the flowchart redraws
  after 300 ms. A changed `.va` file is the only one read again.
- Development tools updated (vsce 4.1, esbuild 0.28, typescript-eslint 8.75); the code is checked against the
  VS Code 1.90 API it says it needs. Packaging now needs Node 22 or newer.
- Tests run on a fresh checkout: the I/O configuration and V8.30 test files are synthetic.

## 26.119.15 - 2026-12-08 - TP: Edit Motion, Change Speed; folders: Open In Terminal

### Edit Motion (as RUKUS's Edit Motion)
- Right-click a TP motion line, **RUKUS > For This Line... > Edit Motion...**: a form opens beside the program with
  the line as it will be written at the top, then the motion type (J, L, C, A), P or PR and its number, the comment,
  the speed and its unit (only the units that fit the motion type), FINE / CNT / CR, and the options as switches
  (ACC, Offset, Tool_Offset, Wjnt, INC, PTH, Skip) and as text. **Apply To Line** writes it in the controller's
  layout as one undo step; a problem (a % on an L move, CNT 150) is said in the form and nothing is changed.
- A P[n]'s values (group 1 of the program's `/POS`) can be changed in the same form; only the values you change
  are written.
- A PR[n]'s values are read from the controller data (`posreg.va`) and are **greyed out** with a note: this
  extension does not write position registers. Change them on the pendant, or in RUKUS with its companion
  installed.

### Change Speed on Selected Lines
- Pick lines, right-click, **RUKUS > For This Line... > Change Speed on Selected Lines...** (or **RUKUS >
  FANUC TP**): type one speed. A number keeps each line's unit (40 on a J line is 40%, on an L line 40mm/sec);
  type a unit to change it (500mm/sec, 50%, 0.5sec), or R[5] to take the speed from a register. A line the speed
  does not fit is left as it is and counted in a warning.
- **Scale Speeds** stays in **RUKUS > FANUC TP** (it left the For This Line list to keep it to ten entries).
- Edit Motion holds J <-> L and the termination, so **For This Line...** on a motion line no longer lists **Convert
  Motion** or **Set Termination**; both are still in **RUKUS > FANUC TP**. The teach entries stay.

### Open In Terminal With FTP
- Right-click a folder in the Explorer, **Open In Terminal With FTP**: a terminal in that folder, named after the
  folder's robot, with `ftp <address>` typed for you and not sent (press Enter to connect). A folder with no
  robot opens a plain terminal.

## 26.119.14 - 2026-11-30 - TP right-click: the line's commands first

### "For This Line..." is the first entry of the RUKUS menu
- Right-click in a TP program, **RUKUS > For This Line...**: one level less than before (it was inside FANUC TP).
- The list now shows only what fits the line you clicked. Its last entry, **All other FANUC TP commands**, adds
  the rest of the menu under it (the ones already shown are not repeated); it stays in view while you type.
- **RUKUS > FANUC TP** still holds every command, as before.

## 26.119.13 - 2026-11-30 - TP right-click: For This Line...

### TP right-click menu: "For This Line..."
- **RUKUS > FANUC TP** in a TP program's right-click shows the same thirty commands wherever the cursor is. Its new
  first entry, **For This Line...**, opens a list that starts with what fits the line you clicked, then everything
  else (type to filter):
  - on a motion line (J, L ...): teach or record its position, teach from a PR, J <-> L, scale speeds, FINE / CNT,
    offset positions;
  - inside `/POS`: the position tools (offset, axis values, another frame, mirror, relabel frames, clean up, compare);
  - on a register or a signal: Renumber Register / I-O, Sync Inline Comments, Remove Listing States;
  - on a CALL or RUN: Inline Called Program Here, the call graph; on a label or a jump: Renumber Labels, the flowchart;
  - at the top of the listing: Insert Program Header, Renumber Lines, Copy Program Without Position Data;
  - with lines picked: Extract Selection to New Program, Renumber to 1:.
  The menu itself is unchanged below that entry. (The menu cannot reorder itself: VS Code builds it in the same
  step that moves the cursor to the click, so it would show the entries of the line you were on before.)

## 26.119.12 - 2026-11-30 - Flowchart: files to share, loops that can be read

### Flowchart: files to share
- The Program Flow view (TP and KAREL) has three **Save** buttons beside **Copy as Mermaid**, for showing a
  flowchart to someone who does not have the extension. Each saves the chart as it is drawn here, not as another
  tool lays it out:
  - **Save web page**: one `.html` file that opens in any browser, with the same pan, zoom and **Fit**, and a
    **Print** button.
  - **Save PDF**: the chart at a size that can be read, on as many pages as that takes. A page break falls between
    rows of blocks, never through one; a wide chart takes wider paper (Letter on its side, then Tabloid) before it
    is cut into columns; each page says which part it is.
  - **Save draw.io**: a diagram for diagrams.net (free, in a browser) with a real box per block and an arrow per
    jump, placed as here, that the other person can move and edit.
- **Loops can be read.** The label of a loop back (`TRUE: DI[25]=ON -> LBL[10]`) hangs under the block the loop
  leaves, every line of it, with that block's other labels; it lay along the line at the right, where the labels of
  several loops covered each other. Loops whose ways up overlap run in lanes of their own.
- Mermaid lays a chart out its own way and shrinks a big one until it cannot be read; **Copy as Mermaid** stays for
  where Mermaid is wanted.

## 26.119.11 - 2026-11-30 - New icon

### Changed
- **New icon.** The extension's icon is the R in brackets.

## 26.119.10 - 2026-11-30 - Wrapped IF, hover help for a listing's header, mget / mput scripts, RUKUS under its new names

- **TP: hover help for the top of a listing.** Hovering `/PROG`, `/ATTR`, `/MN`, `/POS`, `/END` or a header attribute (`OWNER`, `COMMENT`, `PROTECT`, the `TCD:` task settings `STACK_SIZE`, `TASK_PRIORITY`, `TIME_SLICE`, `BUSY_LAMP_OFF`, `ABORT_REQUEST`, `PAUSE_REQUEST`, `DEFAULT_GROUP`, `CONTROL_CODE` ...) says what it is, and what this program's value means where that adds something (write-protected, which groups it moves, Ignore pause on, a priority above or below the default).

### TP: a long IF wrapped onto a `:` line
- A long `IF ( ... ) THEN` that the controller wrapped onto a `:` line (the `THEN` on the second line) is
  read as one instruction. Its `ENDIF` was reported as "ENDIF without a matching IF ... THEN", folding did
  not see the block, and the flow chart had no branch for it. An operator at the end of the first line of a
  wrapped instruction (`... AND`) is no longer reported as a missing value.

### Copy mget / mput scripts
- **Copy mget Script / Copy mput Script** (Explorer > right-click, beside Copy Path; any files or folders, no robot
  connection needed). Pick 12 programs, right-click > **Copy mput Script**, paste at the `ftp>` prompt and send them
  off. The script is `binary`, `prompt` (no question per file), `lcd "<the files' folder>"`, then `mput` (or `mget`)
  with every name, alphabetical, each once. A folder gives its own files (not its subfolders); files from two folders
  give an `lcd` each. Long lists are split into lines Windows' `ftp` does not cut. A TP program is always its
  readable `.LS`, never the compiled `.TP`: mget asks for `PICK.LS`, mput sends `PICK.LS` (a picked `.TP` with no `.LS`
  beside it is left out, and the message names it). The script goes to the
  clipboard; with a terminal open, its one `mget` / `mput` line is also typed there without Enter, to check and send
  by hand. Nothing is sent to a robot by the extension. `test/ftpScript.test.ts`.

### Changed
- **RUKUS is found under its new names.** The desktop program is called RUKUS again (it was "RUKUS Studio" while
  it was being written): `Programs\RUKUS\Rukus.exe`, its data in `%LOCALAPPDATA%\RUKUS`, the default workspace
  `Documents\RUKUS\Workspace`, `RUKUS_HOME`. The clusters view finds these, and still finds a PC that has the
  older "RUKUS Studio" names. The view is headed *RUKUS Clusters*; with only the older program's files on the
  PC it is headed *RUKUS Classic Clusters*, and its messages say RUKUS Classic.

## 26.119.9 - 2026-11-20 - TP listing states, references and pull feedback

### TP listing states
- **RUKUS: Remove Listing States** (`robotCode.tp.removeListingStates`) cleans the open `.ls`:
  `F[537:OFF:vision_init]` becomes `F[537:vision_init]`, `DO[23:ON :at_cam_snap]` becomes
  `DO[23:at_cam_snap]`, and an uncommented `DO[33:OFF]` becomes `DO[33]`. It removes only the
  exported state; comments and unknown middle segments stay, and the edit is undoable.
- `robotCode.tp.stripListingStatesOnPull` (default off) does the same whenever a pull writes a
  working copy - pull, folder pull, post-push pull, pull-to-working and revert. Snapshots stay
  byte-for-byte as downloaded.
- `robotCode.tp.stripListingStatesOnDownload` (default off) strips a `.ls` saved by live Download;
  backup exports and snapshots stay raw.
- Post-push verification, working-vs-snapshot and compare-all ignore the state, so a stripped
  working copy does not read as modified.
- Live value hints are unchanged; the hover still explains the listing state.

### Find All References
- Hovering a register/I-O shows a **Find all references** link; Shift+F12 and right-click still work.
  `robotCode.tp.references.includeSnapshot` (default off) adds every `.ls` in the linked robot's
  snapshot to the result. The default keeps the existing folder-wide working search; CodeLens stays
  on labels only.

### Folder pull
- **Folder Pull always reads the controller's current copies.** It no longer reuses the
  size/mtime "unchanged" skip used by Fetch and then writes the older snapshot back over the
  working file. This fixes program/register comments that changed on the controller but stayed
  the same size, where an individual Pull updated the file and a folder Pull did not.

### Feedback for long-running actions
- Folder Pull/Fetch, Fetch…, Compare All, Snapshot from Robot/Backup, Download Backup, live
  Download, Open/Compare Robot File, Restore Pre-Push and ABB connect/refresh/readouts now show a
  progress notification and a completion toast. Listings show progress before reading.
- Single-file reads and quick local edits keep the quieter status-bar feedback.

### KAREL cross-file references
- `%INCLUDE` now contributes routine declarations and references from the resolved include files.
- A variable declared `FROM` another program expands into that program's source when the `.kl` is in
  the workspace. Missing includes, compiled files and snapshot-only providers are skipped.
- Rename and document highlights remain file-local.

`test/run.ts`, `test/betaIssues.test.ts`: state spans and exact strip output, state-insensitive
normalization/round trip, included-program walking and settings defaults.

## 26.119.8 - 2026-11-14 - RAPID: a missing ";" before an assignment

### Fixed
- **RAPID: a statement with no `;` that runs into an assignment.** `TPWrite "hello"` followed on the next line by
  `reg1 := 5;` was read as one statement, so nothing was reported. The first statement now ends where the
  assignment starts, with *Missing ";"*. A value or an argument list carried over to the next line is still one
  statement. `test/rapid.test.ts`.
- **RAPID: a `GOTO` to a missing label was reported twice** when two routines of the module had the same name.

## 26.119.7 - 2026-11-14 - Flags listed two to a line

### Fixed
- **Flags in `IOSTATE.DG`.** A V9.40 controller lists its flags two to a line (`FLG[   1] OFF      FLG[ 513] OFF`).
  Only the first of each line was read, with the second as its comment, so F[513] and up were missing from the live
  I/O and the first 512 carried a false comment. Each is now a flag of its own. `test/run.ts`.

## 26.119.6 - 2026-11-14 - Analog signals show where they are assigned

### Fixed
- **Analog signals in `ioconfig.dg`.** A V9.40 controller lists each analog signal on a line of its own
  (`AIN 1 RACK: 0 SLOT: 1 CHANNEL: 1`), which was not read, so the hover on `AI[...]` / `AO[...]` showed no
  assignment. It now reads *Rack 0 (...), slot 1, channel 1*. `test/ioConfig.test.ts`.

## 26.119.5 - 2026-11-13 - Where a signal is assigned

### Added
- **Where a signal is assigned.** The hover on a signal in a TP program (`DI[20]`, `GO[6]` ...) adds its rack
  by name, slot and port when the robot's backup folder has `ioconfig.dg`. A group adds its number of bits;
  rack 35 reads *always on* / *always off*. The Data view lists the file as *I/O assignments*.

## 26.119.4 - 2026-11-13 - Editing: snippets, comments, rename, Knowledge view, compare

### Added
- **A program's file and its name stay together.** Renaming a `.ls` or `.kl` file also renames the program inside it
  (`/PROG`, or `PROGRAM` and its `END`) when the two matched before (`robotCode.renameProgramWithFile`). **F2** on the
  name in `/PROG` renames the program: `/PROG`, the file, and the `CALL` / `RUN` lines of the other programs in the
  robot folder. A `/PROG` that names something else than its file is flagged (`tp.programName`) - a V9.40 virtual
  controller refuses such a file (ASBN-002); a source library that names its files otherwise on purpose can switch the
  rule off in `.robotlint.json` - with a quick fix
  each way: *Rename the file to ...* or *Change /PROG to ...*. `test/programName.test.ts`.
- **Knowledge view** (side bar, under the robot views). *This program is a* TP program / Macro / Condition program /
  Background logic: the rules of that kind, each with the manual page it was checked against (R-30iB Basic Function manual
  B-83284EN/10, sections 9.1, 9.9 and 9.12); the one left that is common practice rather than a quoted rule is marked
  **to confirm**. The open program is checked
  against its kind - a marker assigned or a jump back in background logic, a line that is not a `WHEN` in a Cond
  program - with the line to click. Macro and Cond are read from the `/PROG` line; background logic is not in the
  file, so it is picked (*FANUC TP: Check This Program As...*) and remembered for that file.
- **Building blocks.** In the same view: pick a group (IF, Motion, WAIT, Registers, I/O ...) and click a block to put it
  in at the caret - into an empty line, else on a new line under it. Blocks that do not belong in the kind of program
  being written are greyed out. From the keyboard: *FANUC TP: Insert a Building Block...*. `test/knowledge.test.ts`.
- **Compare Ignoring Line Numbers.** Two programs side by side with the line numbers, the ` ;` terminators, spacing,
  line endings and the header's bookkeeping (CREATE, MODIFIED, sizes, LINE_COUNT ...) taken out of both, so a line
  added near the top is one difference instead of every line under it. Select two `.ls` / `.kl` files in the Explorer,
  or run it on the open program and pick the other copy (the same program elsewhere in the workspace, another open
  program, or browse). *Choose What to Ignore...* adds register and I/O names (`R[5:count]` = `R[5]`), comment lines,
  position data and case (`robotCode.compare.ignore`). Both panes are read-only views that follow the files as they
  are edited; nothing is written. `test/cleanCompare.test.ts`.

### Fixed
- **A statement that is already half written is finished, not written again.** Typing the `THEN` of
  `IF (R[1]=1) TH` offered the `ifthen` snippet, and taking it put a second, whole `IF ... ENDIF` into the line (the
  same for `ELSE`, `ENDIF`, `DO` and the other words a snippet prefix happens to contain). The snippets are now
  offered only where their statement can start - TP: after the line number, the program skeleton only in a file
  without one, position records only under `/POS`; KAREL and RAPID: at the start of a statement.
- **`THEN … ENDIF` from where you are.** With the `IF` and its condition already there, the list offers the rest of
  the block (`THEN … ENDIF`, `THEN … ELSE … ENDIF`; KAREL and RAPID also `DO … ENDFOR`, `DO … ENDWHILE`, KAREL
  `OF … ENDSELECT`), and the keyword alone when the block's closing line is already in the file. TP offers `THEN` only
  after a parenthesised condition, the form that takes it.
- **An extended comment stays one comment while you edit it.** A line under an `--eg:` line that has no ` ;` yet is
  the comment's next line, so it gets the `:` head and never a number: Enter in the middle of a comment used to put
  a terminated `    :   ;` there, which ended the comment and numbered every line under it; text typed under an open
  `--eg:` line was numbered as an instruction of its own. A blank line in the middle of a comment keeps no ` ;`.
  (With terminators off - the custom style's default - nothing marks a comment's end, so only `:` lines are taken.)
- **No line length limit.** An `--eg:` comment line is no longer re-wrapped at 78 columns or flagged for its width:
  `robotCode.tp.extendedCommentWidth` now defaults to `0` (no limit; set `78` for the pendant's wrapping, CLI
  `--eg-width 78`). Only a `!` comment's text has a limit (`robotCode.tp.diagnostics.commentLength`, 32).
- `test/extendedCommentLines.test.ts` covers both.
- **No bracket one too many.** A `]` or `)` typed into an instruction that has nothing left to close is not added;
  the caret steps over one that is already there (counted over the whole instruction, wrapped lines included).
  Picking a register from the list writes its `]`, and typing the
  `]` out of habit left `R[35:index]]`; an indirect register ended as `R[R[35]]]`. Comments, remarks and strings
  take any text. `robotCode.tp.guardBrackets` switches it off.- **A long instruction the controller wrapped is one instruction.** A controller writes a long line over several:
  `28:L P[3] 1000mm/sec FINE` then `:  SPOT[S=1 ] ;`, or an `IF ((... OR` carried on over two `:` lines, with the one
  ` ;` at the end. The renumber used to finish the first line with a ` ;` and give the `:` lines numbers of their own -
  two or three instructions where there was one (116 such lines in 62 programs of a 1,152-program V9.40 backup). A
  `:` line under an unterminated numbered line is now the rest of that line, in a program that ends its lines with
  ` ;` and has no numberless lines of its own (the scaffold and custom styles are unchanged). No missing-terminator
  or line-number finding on them either.
- **A comment in several languages.** `--eg:` is the English text of a comment; `--kn:`, `--jp:`, `--ch:`, `--dn:` are
  the others, and a comment can start with any of them and carry the rest on its `:` lines. Only `--eg` was known,
  so a comment starting `--kn:` was split into numbered lines. Any two-letter tag opens one now (also remarked out,
  `//--kn:`), in the parser, the renumber, the highlighting and the compare; re-wrapping keeps the comment's own tag.
- **Checked against a controller.** The same things were loaded as `.LS` into a ROBOGUIDE V9.40 virtual controller.
  It takes a wrapped instruction, a multi-language comment and a 165-character `--eg:` line; it refuses the split form
  the old renumber wrote, a file whose name differs from `/PROG`, a `]` too many, a line with no number, and - in a
  Cond program - an assignment, AND mixed with OR, and a sixth condition; a macro with IF and a backward jump loads; a
  `!comment` over 32 characters is cut off silently. The Knowledge view marks those rules **tested**.
- **From an independent review.** The compare could call two different programs equal (comment text on a `:` line
  against the instruction it looks like; a wrapped or circular instruction against its two halves as separate lines):
  a continuation line now keeps a mark (`…`) where its number field was, and spacing inside a quoted string counts.
  One stranded `:` line no longer switches wrapped-line handling off for the whole file. A building block asked for
  on a wrapped line, a circular move or an extended comment goes under the whole of it. A compare pane is not
  renumbered, bracket-guarded or taken for the program being written. Moving a folder of programs no longer opens
  each one. An apostrophe in a bracket name (`R[1:a's]`) is not a string to the bracket guard. F2 on `/PROG` writes
  the header itself and refuses a name that is already a file. `r=`, `r++`, `pr=`, `sr=` can be typed in full again.
- **A second ` ;` at the end of a line is taken out.** `R[1]=1 ; ;` - a terminator typed where the line already had one - was
  flagged (the controller refuses it, ASBN-031) but left for the quick fix; the renumber now makes it one when the caret
  leaves the line. Comments, remarks and strings keep their text; nothing changes with auto-semicolon off.
- `npm run smoke:editing` (test/runEditing.mjs, test/integrationEditing.js): 63 checks of all of the above in a real
  VS Code, on a workspace the script writes itself - no backup, corpus or robot needed.
- `test/snippets.test.ts` covers where each is offered. The snippets moved from `contributes.snippets` into the
  completion providers, so *Insert Snippet* no longer lists them.
## 26.119.3 - 2026-11-07

- First Marketplace release of 26.119.1's changes; Studio's non-backup folders (replaced, snapshots, ...) are recognised the same way on a Linux build machine.

## 26.119.2 - 2026-11-07

- First Marketplace release of 26.119.1's changes; the RUKUS Studio workspace paths now read the same on a Linux build machine (the 26.119.1 publish stopped at its unit tests).

## 26.119.1 - 2026-11-07 - Active alarms from ERRACT.LS

### Fixed
- **Controller errors are the controller's active alarm list.** *Get Controller Errors* and a refused push now read
  `ERRACT.LS`, the controller's own list of active alarms. `ERRCURR.LS` is no longer read: on an R-30iB Plus (V9.40) it
  is a version/feature dump, not alarms. When `ERRACT.LS` answers with only its header, nothing is active and the
  alarm history is not shown as if it were; `ERRALL.LS` since the last RESET is used only where `ERRACT.LS` is missing.
- `test/activeAlarms.test.ts` covers the `ERRACT.LS` rows (the same ones RUKUS Studio's tests use), the header-only
  file, a web-server home page in its place, and the fallback.
- **RUKUS Studio is found.** The clusters view no longer says "RUKUS was not found" when RUKUS Studio is installed: it
  reads Studio's workspace (`rukus-workspace.json`, the one Studio had open last, else
  `DocumentsRUKUS StudioWorkspace`), lists its clusters and robots, and is headed *RUKUS Studio*. Studio wins when
  both are on the PC; `robotCode.rukus.dataFolder` may point at a Studio workspace folder too. Studio's workspace file is
  only read, never written (Studio imports cell folders itself). `robotCode.rukusAvailable` is now true for either.
- **Studio's safety copies are not backups.** Programs, PC programs, Macros, Data and RAPID no longer list RUKUS
  Studio's `replaced<time>` folders (nor its `snapshots`, `alarms`, `checks`, `dcs-out`, `reports`, `watch`
  folders inside a Studio workspace, a download still in `.incoming`, or `edit-on-robot` copies).

### Changed
- **A robot-first side bar of four views instead of nine.** *Cell* holds every robot: the ABB controllers now sit
  beside the FANUC robots, with a FANUC / ABB badge when the cell mixes brands (the separate ABB Controllers view, which
  sat off the bottom of the side bar, is gone; its menus and commands work on the Cell rows). *Backups* has Programs,
  PC programs, Macros, Data and RAPID as rows, each hidden while it has nothing to show and remembering whether it
  is open. *RUKUS Clusters* and *Snapshot* start collapsed. Welcome texts are short enough not to be cut. The old view
  ids' *Focus* commands still work and land on the view their rows moved to.
- `test/sideBar.test.ts` covers the Studio detection and workspace reading, the folder filter, the merged trees and
  the manifest (four views, no menu on a retired view, short welcome lines).

### Button test 2026-11-07: forms, menus and wording
- **Send File to Robot.** A clear command (Command Palette, a title-bar button on TP editors outside a robot
  container, and the Explorer right-click of a `.ls`) sends the open program once to a robot you pick. It is Push
  underneath: the same `robotCode.live.upload` switch and its explanation, confirmation, gates and read-back. A
  `.tp`, `.kl`, `.pc` or RAPID module says why it cannot be sent from here.
- **Robot connections form:** from *Ports* down every label sits beside its own field again (the connection choice
  and its help line had taken two grid cells). The ABB form has a **Find virtual controllers** button that fills in
  a RobotStudio controller's address and port, and *Test connection* with an empty password tries the factory one
  (`robotics`) instead of refusing without trying.
- **Download (editable local copy)** names the robot as its profile does (R1, not r1) and opens the copy right away.
- **Get Controller Errors** with nothing active says *No active alarms on R1*; the RUKUS Error Watcher button and the
  robot menu's *Live Monitor / Alarm History / Backups and Schedules in RUKUS* show only when RUKUS is found.
- **Hover on a file opened from a robot** says which robot it came from and when it was read, instead of "not
  inside any robot backup folder".
- **ABB:** a virtual controller's row shows its system name and RobotWare version, not the PC's name; *Event log*,
  *I/O signals* and *RAPID data* say when they were last read; a RAPID value the controller will not give over RWS
  (a clock) shows *(not readable over RWS)* with the controller's answer on hover and under the table; the
  controller's right-click menu puts the reads first and the writes in *Motors and RAPID* and *Write to Controller*
  submenus, so it fits on screen.
- **Walkthrough "Set Up a Robot":** a shorter intro that is not cut off, the first step ticks once robot
  connections are on (also when they already were), and the steps name the **Cell** view.
- `test/uiFixes.test.ts` covers each of these.
- **A refused program no longer leaves the robot without it.** A FANUC controller takes the old program away when it
  starts loading a `.LS`, and kept nothing when it then refused the file (ROBOGUIDE V9.40: a live-edit save deleted
  RKEDIT and left `-TMPASC-.LS`/`.TP`). Upload Program, Live Edit and Restore Pre-Push Copy now keep the robot's
  current copy first (its `.TP` when the controller hands it out, and its `.LS`, saved on this PC); a program whose copy
  cannot be read is not replaced. After a refusal, if the robot no longer lists the program, the kept copy is sent back
  (`.TP` first, else `.LS`) and confirmed by a listing, and the `-TMPASC-` leftovers this send created are deleted
  (FTP `DELE`). If the put-back fails, a modal error says the robot NO LONGER HAS the program and where the saved copy
  is. Same fix as RUKUS Studio #285.
- **A refusal says the controller's own reason.** The reason is read from `ERRALL.LS` right after the refusal
  (e.g. "ASBN-092 Undefined instruction - line 23, column 28"), the editor jumps to that line and column, and the
  message says whether the old program was put back or is unchanged. The generic hints (program selected,
  write-protected, R507/R796) appear only when the controller gave no reason. Alarm rows now keep their second column
  (the loader's cause).
- **TP checker: an operator with nothing after it** (`R[1:Edit test]=    ;`, `R[1]=R[2]+ ;`, `IF R[1]> ,JMP ...`) is
  an error (`tp.missingOperand`): the controller refuses the program (ASBN-092). No finding in 546 real programs.
- `test/pushSafety.test.ts`: a fake FANUC MD: device (refuses the bad `.LS` the way ROBOGUIDE did) for the put-back,
  the leftovers and the words; the ERRALL.LS reason; the TP check (set `TP_CORPUS` to run it over real backups); FTP
  `DELE` against the mock controller.

## 26.111.2076 - 2026-11-06 - Cell view, tutorials, faster transfers, and minor changes

At a glance: the Cell view and page become the home for controllers, robots and setup;
onboarding is now a hands-on tutorial path; transfers use one FTP session, a visible queue
and a safer gate; the remaining paper cuts are fixed.

### Cell view

**What**
- **The Cell view** replaces the Controllers view and deepens it: one rung per `.robocode-cell`
  (multi-cell workspaces included), that cell's robots under it, and an **Open Cell Page** icon.
  Robots without a cell fall under *Unassigned*; user-settings profiles under *User settings*.
- **The Cell page** (`Robot Code: Open Cell Page`, the cell rung, the `.robocode-cell` folder, or
  the robot page's **Cell…** button): controllers, robots (initialize, reinitialize/edit, remove),
  the RUKUS link, and the settings that enable sync and writes - including **Allow Push to Robot**
  - each with its safety note and the scope it writes.
- **Brand in the container**: `robot.json` gains `brand` (`fanuc`/`abb`); `cell.json` aggregates it
  (`fanuc`/`abb`/`mixed`), inferred and confirmed when the container is initialized. The loader
  and the side bar read the markers instead of guessing from files; the side bar now shows exactly
  what loaded, so FANUC cannot load while its views hide.
- **Cell ↔ RUKUS cluster linking**: a cell is linked at initialization (prompted only when
  `robotCode.rukus.enabled` and RUKUS is available) or from the Cell page. Linking makes the
  cluster's robots the cell's controllers and reconciles each robot container to the cluster's
  IP/device/name/brand - with a merge confirmation for containers that already exist. The RUKUS
  Clusters view then shows only the linked cluster(s).

**Why**
- The cell is the real unit of work; controllers, robots, linking and safety settings now live in
  one place instead of being inferred from files.
- The loader and side bar show exactly what loaded, so a brand cannot load while its views hide.

**Where**
- Activity Bar -> **RUKUS Robotic Extensions** -> **Cell**.
- The cell rung, the `.robocode-cell` folder, or **Robot Code: Open Cell Page**.
- The robot page's **Cell…** button; the RUKUS Clusters view for the linked cluster.

### Tutorials and onboarding

**What**
- **Three walkthroughs** on the Get Started page, linked from the empty sidebar views:
  **Edit Robot Programs** (offline), **Set Up a Robot** (robot-first, including a step that turns
  on the experimental robot-connections switch) and **Robot Code + RUKUS** (optional; needs the
  separate RUKUS app). Every step has a **verb action** and a **completion event**, and each says
  **what you should see**. The old single walkthrough's two broken completion events - an
  unsupported `onLanguage:` and a step gated by the very switch it was meant to introduce - are gone.
- **Theme-aware illustrations** in the walkthroughs (sidebar, the snapshot/index/remote model, the
  push gate, a flow chart), drawn as SVG with VS Code theme colours so they match any theme.
- **A bundled tutorial cell** (`Robot Code: Open the Tutorial Cell`): two test robots
  (`S002R01` on 127.0.0.2 and `S002R05` on 127.0.0.3) in a cell with a snapshot each - one program
  differs from its snapshot, one matches, and one (`BAD.LS`) has a mistake to find - plus a KAREL
  file and register comments to hover. It is copied to a writable place under your user profile
  (no administrator rights) and opened in its own window; an existing copy offers Open / Reset.
- **Robot Code: Enable Experimental Robot Connections** turns the switch on without opening
  Settings, then reveals the Cell view.
- A meta step, **Read Tutorials as Previews**, teaches reading the tutorial cell's `README.md`
  as a rendered Markdown preview (`Ctrl+Shift+V`) instead of source, and **Robot Code: Read the
  Tutorial (Markdown Preview)** opens it that way for you.
- **How-to guides** (`docs/how-to/`): move/offset positions, frames, refactoring, analysis,
  pendant changes, and cell containers.
- **A downloadable deep-tutorial bundle** (`robot-code-tutorials-<version>.zip`, built by
  `npm run tutorial:bundle`, attached to each GitHub release) with five in-depth lessons.
- A documentation map, `docs/README.md` (tutorial / how-to / reference / explanation).

**Why**
- The walkthroughs replace guesswork and the old broken completion events with a guided path that
  works; the tutorial cell gives new users a safe place to try compare, sync and diagnostics before
  touching a real controller.

**Where**
- Get Started page; the empty sidebar views.
- **Robot Code: Open the Tutorial Cell**, **Read the Tutorial (Markdown Preview)**, and
  **Enable Experimental Robot Connections**.
- `docs/how-to/`; `robot-code-tutorials-<version>.zip`; `samples/tutorial-cell`.
- The walkthroughs are consolidated from four to three: the **Cell Containers** preview is
  removed until RUKUS cluster integration makes it worth teaching (the feature and its commands
  stay, documented in `docs/how-to/cell-containers.md`). The empty sidebar views are shorter, the
  stale "Fetch All" wording is corrected, and the feature picker's **More** section lists the
  three walkthroughs.

### File transfer optimization

**What**
- **A visible transfer queue**: the status bar shows the running operation and its real step
  (`Push MAIN.LS — ftp(s3): STOR MD:MAIN.LS`), with queued/background counts. Click it for
  `robotCode.transfers.show`: Active/Queued/Recent, per-item remove/cancel, **Cancel all**, and
  the technical log. Queued cancels remove the command; a running one applies the operation's
  safe rule. Long background work (index/data refresh, snapshot from backup, container init) shows
  when nothing foreground is active; quick reads are in the QuickPick only.
- **Heartbeat paused, not disconnected**: while a transfer owns a robot, the status shows
  `$(sync~spin)`/`$(clock)` ("heartbeat paused") instead of the red slash.
- **Restore Pre-Push Copy on Robot** (`robotCode.sync.restorePrePush`): the controller copy read
  immediately before the last push is kept (one file, overwritten) and can be written back when
  the final sync fails or is cancelled.
- **Transfer log** (`robotCode.live._transferStats`, hidden): bytes, protocol, session, login and
  transfer time per request. `robotCode.transfers.recentSeconds` controls how long a finished
  queue entry stays in the QuickPick.
- **A push is one FTP login.** The modal comes first; then one session does the identity, task
  and option checks, the gate read, the write, the read-back and (by default) the compiled
  partner. Each step used to open its own session.
- **The push gate compares normalized**, so line numbers, `DATE`/`MODIFIED` and controller stamps
  are not a conflict; a real text change still holds the push.
- **The gate read is the pre-push backup**: the last copy is kept under
  `.robocode-robot/push-backup/` (`containers.prePushBackup`, default on); snapshot history remains
  the versioning reflog.
- **A differing read-back is a warning, not a failed push.** A compile normally rewrites the
  source (and a source with no point data can read back with a different line layout); the push
  succeeds, the difference is reported, and `pullAfterPush` still runs (`always` overwrites the
  controller's copy). Only a controller error (STOR refused) fails the push and reads
  `ERRCURR`/`ERRALL`.
- **The gate no longer issues `LIST MD:`** to decide whether a program is new: FTP `550` and
  HTTP `404` already say it is not on the controller.
- **A conflict update indexes one file**, not the workspace: the old full data+index refresh was
  the ~10 s silence after "Update Snapshot from Robot". The push entry stays visible through the
  decision and the update, and a second push is queued visibly behind it.
- **Cancel is honoured before the write** (nothing is sent). The write is never aborted; a cancel
  or a failed final sync prompts a revert.
- **Reads size-scale their timeout** (HTTP included, 30 s floor) and can fall back between HTTP and
  FTP when the preferred transport does not answer (`robotCode.live.protocolFallback`). Writes are
  always FTP; status banners name the transport.
- **A fetch skips files whose size/mtime match** the last fetch
  (`robotCode.containers.unchangedCheck`), and snapshot provenance is written once per batch.
- **Bulk transfers prefer FTP** (`transfers.preferFtp`, default true): single-file fetch/pull,
  folder fetch/pull (and its listing), backup, snapshot-from-robot and compare-all try FTP first,
  even when the profile uses HTTP for single reads. If FTP is unavailable or its login is refused,
  reads fall back to HTTP (`live.protocolFallback: auto`); writes stay FTP. The profile protocol is
  now the single-read/connection preference, and the sticky fallback resets on reconnect.
- **The FTP heartbeat is a bare TCP check**, not a login every 10 seconds.
- **Session ids come from the set of open sessions** (s1 when none is open) instead of climbing
  forever.
- `containers.pullPartnerAfterPush` (`always` default) controls the partner representation read;
  `containers.pullCompiledAfterSourcePush` (default on) controls the compiled `.TP`/`.PC` read
  after a source `.LS`/`.KL` push, **fetch or pull**. Turn it off to skip that extra (often slow)
  transfer when you only want the source; the compiled copy is refreshed on the next full fetch.
  It is also on the Cell page.
- **Fetch, Pull and Push are one group**, shown for any container file whose controller has an
  address, whether or not it is connected. Push is no longer hidden when the file matches the
  snapshot; with `robotCode.live.upload` off it stays visible and explains how to turn it on.

**Why**
- Cuts push latency and repeated logins, protects the last controller copy, and avoids false
  conflicts after a compile.
- Long transfers become visible and cancellable; large or slow controllers stop timing out at a
  fixed 30 s.
- FTP-first bulk transfers are much faster where HTTP is only the single-read preference.

**Where**
- Status bar transfer item -> **Show Transfer Queue**; **Cancel All Transfers**.
- Sync/Fetch/Pull/Push menus.
- Settings under `robotCode.containers.*`, `robotCode.live.protocolFallback`,
  `robotCode.transfers.*`; the compiled-partner toggle is also on the Cell page.

### Minor changes

**What**
- **TP terminator warning**: a `.ls` line without its trailing `;` is reported even when
  auto-renumber is on (the default); the quick fix renumbers and adds it.
- **Folder fetch/pull over FTP no longer crashes** on a Unix-style `LIST` line
  (`Cannot read properties of undefined (reading 'toUpperCase')`); the name is read from the right
  capture group and `parseFtpListing` is covered by tests.
- `fanuc://` `stat` no longer downloads the whole file; it uses the recent listing.
- A large `RETR` over FTP no longer dies at the 30 s floor; it scales with the file size like `STOR`.
- **`push-backup/` is appended to an existing `.robocode-robot/.gitignore`** on the first push, so
  the pre-push copy never reaches git.
- The status item shows waiting/cancelling before the last FTP verb.
- **A `zero` line-number mode**: `robotCode.tp.autoRenumber` gains `zero`, the scaffold with a
  real `0` in the number field (`   0:`) for tools that want a number on every line. Existing
  lines are left alone, and `LINE_COUNT` still updates.
- The `robotCode.robots` **view id** is now `robotCode.cell` (the legacy `robotCode.robots`
  setting is unchanged). Personal menu/keybinding `when` clauses that named the view need updating.

**Why**
- Removes paper cuts and surprising failures without changing the main workflows; keeps local
  recovery data out of git and gives tools a true zero-numbered scaffold.

**Where**
- TP editor diagnostics and quick fix.
- Folder fetch/pull; `fanuc://` file stats; `.robocode-robot/.gitignore`.
- `robotCode.tp.autoRenumber`; personal menu/keybinding `when` clauses for the old view id.

### Verification
- `test/clusterLink.test.ts`: the link/merge planner, brand aggregation, and the `brand`/`rukus`
  schema round-trip.
- `test/walkthrough.test.ts` holds every walkthrough against the manifest: media files exist,
  every `command:` link and completion event resolves, every step has an action and a completion,
  SVGs use only theme variables, and the how-to links resolve.
- `test/transferQueue.test.ts`, `test/protocol.test.ts`, and the snapshot/sync tests cover the
  queue, protocol order, normalized gate, pre-push copy, compiled partner and read-back behavior.

## 26.109.15 - 2026-10-30 - Find Robots finds more, and says what it saw

### Fixed
- **Find robots looks harder.** Addresses that did not answer get a second, slower try, FANUC web pages get 8 s and
  ABB's /rw 3 s, so a busy controller is not missed. FANUC web requests no longer go through VS Code's proxy setting.
- **A FANUC controller with its web server locked or stuck is still found**, by its FTP greeting on port 21, and
  ROBOGUIDE is tried on port 3080 as well.
- **The result always opens and stays open.** It no longer closes on a click elsewhere, and it opens even when nothing
  was found.

### Added
- **Add several at once:** tick the robots to add, instead of searching once per robot.
- **Answered, but not recognised:** a device with the port open is listed with what it said (`HTTP 401`, a timeout, a
  printer's page) instead of being dropped. A FANUC one can be added anyway.
- **Search a range:** an address, a range (`10.1.2.50-60`) or a subnet up to a /22, for robots outside the PC's own /24.
- **The "Robot Code: Find Robots" output** logs each search: every adapter and what it covered or why it was skipped,
  what was found, and what answered but was not recognised.

## 26.109.14 - 2026-10-20 - RAPID hovers without section titles

### Fixed
- **RAPID hovers no longer show section titles.** An ABB-style `!!!! ROBOT POINTS !!!!` or `!!!! ROUTINES !!!!`
  line above the first robtarget or PROC was shown as its description. `!!!!` lines now count as rule lines, and a
  section title is never a declaration's note; a routine's own note under the title still shows.
- A comment above a group of declarations of the same type (`! Pick positions` over several robtargets) is a label
  for the group, not the first one's description.
- A stray `)` or `]` while typing (`PROC MOV_Drop(num a], num b)`) no longer merges a routine's parameters or an
  array's dimensions into one.

### Changed
- A RAPID data hover shows a same-line comment as its note (`PERS num nCount:=0; ! parts picked`), and always
  shows what its data type is, under its own note.

## 26.109.13 - 2026-10-19 - Hovers without the file header

### Fixed
- **ABB RAPID and FANUC KAREL hovers no longer show the file's header comment.** A module header (copyright,
  project info, change history, routine list, the "use MS Word" note) sitting right above the first declaration
  was shown as that robtarget's, variable's or routine's description. Header blocks are skipped now; a note of the
  declaration's own under the header's last rule line still shows.

### Changed
- A RAPID data hover with no note of its own says what its data type is (for a robtarget: the position of the
  robot and additional axes) above the X/Y/Z, quaternion and configuration table; for a record declared in the
  task it lists the record's fields.

## 26.109.12 - 2026-10-15 - EGM, SoftMove and Force Control

### Added
- **ABB RAPID: EGM (Externally Guided Motion), SoftMove and Force Control are complete**, from their application
  manuals for RobotWare 6 (IRC5) and OmniCore (and GoFa for Force Control): 94 instructions, functions and data types
  with argument hints, typed completion (for example the EGM stop modes and the Force Control planes) and hover help.
- Hover marks what exists only on RobotWare 6 or only on OmniCore (for example `IsCSSAct`, `FCCondCombine`).

### Fixed
- Names that were missing from these options are known now (`EGMWaitCond`, `IsCSSAct`, `FCCondCombine`,
  `FCResetMaxForceChangeTune` and their data types).

## 26.109.11 - 2026-10-15 - All of RAPID for RobotWare 6 and 8

### Added
- **ABB RAPID: every instruction, function and data type in ABB's RobotWare 6 (IRC5) and RobotWare 8 (OmniCore)
  RAPID reference manuals is known.** Hover, argument hints, typed completion and colouring cover all of them, and
  none is flagged as an unknown routine any more (before: about 450 of 672 RW6 names were coloured and a third of the
  instructions were flagged).
- **Hover says when something is RobotWare 8 (OmniCore) only or RobotWare 6 (IRC5) only**, and lists the arguments
  that only RobotWare 8 has (for example `\KeepStartPath`, `\ISOLatin1Encoding`).
- The names of EGM, SoftMove and Force Control are known (no warning, coloured) but have no argument hints yet:
  their application manuals were not part of this import.

### Changed
- The RAPID colouring and the Notepad++ RAPID files are regenerated from the full name list. StrFormat and
  GetTorqueMargin are listed as functions.

## 26.109.10 - 2026-10-14 - TP keyword colours

### Fixed
- **TP: WAIT, ENDIF, ELSE, ENDFOR, TIMEOUT and the other control words have the keyword colour again.** They had
  picked up the option-instruction colour.

## 26.109.9 - 2026-10-12 - Robot safety, reliability and accessibility

Robot safety: every write to a controller is confirmed, a real controller is read-only until you allow
writes, and a virtual controller never looks like a plant robot. Also: failures that used to pass silently
now say why, the robot pages work from the keyboard, and hints and pills are readable in every theme.
Checked against ROBOGUIDE (127.0.0.2) and a mock RobotStudio controller.

### Changed
- **ABB: a real controller is read-only until `robotCode.abb.allowWrites` is on** (a setting of this PC only).
  RobotStudio virtual controllers work as before. Stop RAPID is never held back. A real OmniCore still needs
  `robotCode.abb.allowRealOmniCoreWrites` as well.
- **ABB: Motors On and Start RAPID on a real controller are confirmed by typing its name.**
- **FANUC: Push to Robot is off until `robotCode.live.upload` is on.** It used to come on with robot connections.
- **Connected robots read Virtual or Live** in the status bar (`Virtual R01`, `Live R01`), in a neutral colour;
  colour is kept for faults. A virtual controller is one at a loopback address (ROBOGUIDE, RobotStudio on this PC).
- **The upload dialog names what happens and where:** "Replace PROG on R01" or "Upload PROG to R01", and whether
  the controller is virtual or live.
- **Live edit sends only the saves you make** (Ctrl+S). An auto-save after a pause in typing stays on this PC.
  The LIVE status item stays visible whichever editor is in front, and a disconnect that ends live edit says so.

### Removed
- **The header template for a customer TP standard no longer ships as a default.** OEM Style A, OEM Style B and Generic
  remain; a template already in your settings stays there.

### Fixed
- **Controller errors show what is current.** The error list reads the alarm times instead of the file
  order (some controllers write newest first), lists the alarms since the latest RESET, at most 8, and
  shows each one's priority (high, medium, low or info).
- **Auto-refresh keeps going after a failed read.** One refresh that failed used to stop the robot's auto-refresh
  without a word, so the page kept showing old values as current. The failure is now logged and the next refresh
  runs on time. The background re-index of programs and `.va` files logs its failures the same way.
- **ABB: a controller that answers slowly no longer holds a request forever.** Each request now has an overall
  time limit as well as the 5 s silence limit, and an answer larger than 64 MB is dropped.
- **ABB: Back Up and Download can be cancelled.** The download stops where it is; the controller keeps its copy
  in `$BACKUP` and the files already downloaded stay on this PC.
- **A command that fails says why and logs it.** Instead of VS Code's "command resulted in an error", you get
  the reason and a **Show Logs** button; the full details are in the RUKUS Robotic Extensions output.
- **Robot pages and Robot Connections work from the keyboard.** Tab reaches the tasks, I/O points, registers and
  options on the FANUC page, the modules and options on the ABB page, and the controllers and suggested names in
  Robot Connections; Enter or Space opens them as a click does. Focus stays put when the page refreshes.
- **In-line hints are readable in Dark+ and Light+.** Comment, I/O off, value, string, simulated, stale and frame
  hints now reach 4.5:1 contrast on the default editor background; a stale value is shown in italics rather than
  dimmer. Struck-through commented-out continuation lines follow the theme instead of a fixed grey.
- **State pills on the robot pages are readable in every theme.** RUNNING, motors, mode and write-access pills show
  the theme's text on a tint of the state colour with a coloured outline, instead of white or dark text on a
  solid colour; the Auto refresh button's on state does the same.

### Security
- **ABB write commands always ask.** Arguments that skipped the confirmation now work only under the extension's
  own test runner, so another extension, a `command:` link or a keybinding cannot start RAPID or turn on motors
  without the dialog.
- **Every page with scripts runs under a Content-Security-Policy.** The robot pages, Robot Connections, Registers &
  I/O, Options, call graphs, flowcharts, backup diff and cross-reference load nothing from outside and run only
  their own script. A robot name with HTML in it is shown as text on the robot page.
- **Hover links run only the hover's own read-only commands**, and comments, alarm messages and names from
  programs and controllers are shown as plain text in hovers.
- **An untrusted folder cannot choose controllers:** its controller settings and `cell.json` are ignored until the
  folder is trusted, and robot connections, uploads, controller lists, ktrans, RUKUS data and reference file
  paths are restricted settings.
- **Saved passwords and PINs are tied to the controller's address.** A profile of the same name at another
  address gets none and asks again. Several profiles at one address (every ABB service port is 192.168.125.1)
  keep their own.
- **FANUC robots are told apart by F number, not address.** The first read from a robot remembers its F number;
  every read after and every upload checks it, and a different controller at the same address ends the session
  and is refused, naming both F numbers. **FANUC: Forget Controller Identity** (on the robot's context menu)
  resets it when a profile really is another controller now. ABB already did this by system id.

## 26.109.8 - 2026-10-09 - RUKUS Robotic Extensions: controller search, RAPID data, user alarms, KAREL flowcharts

Beta list 7. Checked against ROBOGUIDE (two robots on 127.0.0.2 / .3) and RobotStudio virtual controllers
(IRC5 RobotWare 6.16, OmniCore RobotWare 8.2.1).

### Changed
- **The extension is now RUKUS Robotic Extensions** (it was Robot Code), since it covers FANUC and ABB. Commands
  are under **RUKUS:** in the Command Palette. The extension id `rukus-team.robot-code`, every `robotCode.*`
  setting and a theme already picked stay as they were.
- **ABB controller options are sorted** into Options (bought, with an ABB order number), Robot (the robot type,
  e.g. IRB 7600-150/3.5), Hardware (drive system, drive units, calibration, process hardware), System (RobotWare /
  RobotControl base, language) and Other. The controller page shows the robot type on its own line and counts
  only real options.

### Added
- **ABB: Search for Controllers…** searches this PC (RobotStudio virtual controllers), the service port address
  192.168.125.1 and every wired network of this PC for Robot Web Services, and adds the one picked (or points
  its profile at the address it has now). WiFi networks are searched only when you say yes.
- **FANUC: Search for Controllers…** does the same for FANUC: ROBOGUIDE robots on this PC (127.0.0.x) and wired
  networks (WiFi on a yes), found by the controller's web server and listed with host name and F number.
- **ABB RAPID data from the controller:** a **Data** branch under each task in ABB Controllers and
  **ABB: Show RAPID Data** list every VAR, PERS and CONST (bool, num, dnum, string, robtarget, tooldata...) with its
  value. Read when opened, read-only.
- **FANUC register values in Controllers:** R, PR and SR expand to each register with its comment and value, the
  set and commented ones first.
- **FANUC user alarms (UALM):** a **User alarms** section (Get reads SYSTEM.VA), a **UALM** tab in the register
  table from a backup's system.va, and the message and severity in the hover over `UALM[n]`.
- **KAREL: Show Routine Flow (flowchart)** (Ctrl+Alt+F in a .kl file): the flowchart of the routine under the
  cursor, or the main body - IF / SELECT / FOR / WHILE / REPEAT, labels and GO TO, RETURN - with Copy as
  Mermaid, as TP programs have.

## 26.109.7 - 2026-10-08 - ABB: write access on OmniCore, live status, virtual controller discovery, feature profiles

Beta list 6. Checked against RobotStudio virtual controllers: IRC5 RobotWare 6.16 (every Action) and OmniCore
RobotWare 8.2.1 (write access, speed, program pointer, module load and unload, RAPID data).

### Added
- **Feature profiles.** `robotCode.featureProfile` (Auto, All, FANUC only, ABB only, Custom) and **Robot Code:
  Choose Feature Profile…** turn FANUC, ABB, robot connections, the RUKUS buttons and the file icons on or off
  together. A profile writes the ordinary settings, so the per-setting view always shows what is on.
- **ABB: Find Virtual Controllers** finds the RobotStudio virtual controllers running on this PC, on whatever
  ports RobotStudio gave them, and adds them.
- **ABB: Look Up Event Code…** shows an event's title, cause, consequence and remedy, from the event logs read.
- **ABB: Set Output Signal…** and **ABB: Write RAPID Data…**.
- **Option explanations** in the robot windows, FANUC and ABB: hover an option for a short one, click it for the whole one.
- **RAPID completion offers I/O signals** (from a backup's EIO.cfg and the connected controller) after IF and
  for signal arguments.
- **KAREL: Ctrl+click on a GOTO / GO TO label** jumps to its `label::` line.
- The ABB controller page says whether the controller can be reached without the service port, and at which IP.

### Changed
- **OmniCore write access** works as checked by hand on RobotWare 8.2.1: the PC registers as a remote
  control station, requests write access and gives it back. Writes to a real OmniCore stay off until
  `robotCode.abb.allowRealOmniCoreWrites` is turned on; virtual controllers always accept them. RobotWare 7
  takes mastership over RWS 2.0.
- **ABB status follows the controller's events** (RWS subscriptions) instead of polling, and falls back to
  polling when the controller refuses them or the socket drops.
- **A failed connection turns the robot's status red**, for every brand.
- **ABB names as on the FlexPendant:** Single Cycle / Continuous, Auto / Manual / Manual Full Speed, Motors On,
  Normal / Semistatic / Static tasks.
- **ABB controllers are told apart by their own name and system id**, not the address: a second controller at
  192.168.125.1 is refused. **ABB: Forget Controller Identity** clears the one remembered.
- The ABB controller page's State card is laid out like the FANUC robot page.
- RAPID is coloured in every generated theme.
- README: the Building section is gone for the public beta.
- Notepad++ files regenerated for this version.

## 26.109.6 - 2026-10-07 - ABB support (RAPID, IRC5 and OmniCore controllers, analysis) and a linter for TP, KAREL and RAPID

Issues #16 and #17 (RUKUS #28). ABB RAPID in the editor
(language, navigation, formatting, linting), ABB controllers over Robot Web Services (IRC5 / RWS 1.0 and OmniCore /
RWS 2.0: reads, backup, controller page, event log, I/O), ABB analysis reports, RUKUS clusters with mixed brands,
a linter for every language with a command line, and a side bar and start-up that load only the brands a
workspace holds. Checked against RobotStudio virtual controllers: IRC5 RobotWare 6.16 and OmniCore RobotWare 8.2.1.

### Added
- **Robot Code: Lint Folder…** (Explorer right-click → Robot Code, or the Command Palette) lints every
  TP, KAREL and RAPID program under a folder or backup. Findings go to Problems (files open in an
  editor keep their live diagnostics), and a summary goes to Output → *Robot Code Lint*.
- **robot-lint**, the same linter on plain Node (`dist/robot-lint.js`, in the .vsix): text, JSON or SARIF
  output, exit code 1 on errors, `--max-warnings`, `--rules`, `--init`. For CI and for checking a backup.
- **.robotlint.json** turns rules off, changes their severity and sets their options. It takes `prefix.*` keys
  and `ignore` globs, and VS Code completes the rule names from `schemas/robotlint.schema.json`. The nearest
  one above a file applies, in the editor and the command line alike. **Robot Code: Create Lint Config** writes a starter.
- **Style rules** (`tp.style.*`, `karel.style.*`, `rapid.style.*`). On as hints: a WAIT / WaitDI / WaitUntil with no
  timeout, a missing program COMMENT / %COMMENT, TODO-FIXME left in, unused LOCAL RAPID data, and BREAK left in (info).
  Off until turned on: program/routine length, line length, keyword case, program naming pattern, RAPID data
  prefixes, fixed-time waits, uncommented I/O, moves before UFRAME_NUM/UTOOL_NUM, plant speed limits, and inline targets.
  None is an error by default. Over a FANUC reference backup and a plant's IRC5 backups (5,655 modules), no
  style rule reports an error and RAPID reports no warning.

- **Getting around RAPID like TP** (`rapid/symbols.ts` resolves a name as the controller does: routine,
  LOCAL, task, shared modules; labels apart):
  - **Find All References** (Shift+F12) across every module of the task and the shared modules,
    late-bound `%"Name"%` calls included.
  - **Rename** (F2) in every module that sees the symbol. It refuses instructions and predefined names, and a
    new name that is already declared where the symbol is used.
  - Every use of the name under the cursor is **highlighted** (writes apart from reads), and **Ctrl+T** finds
    routines, records and module data in every RAPID file of the workspace.
  - **"N references" above each routine**; click it to list them. Unused routines say "no references".
  - **Quick fixes**: remove an unused LOCAL routine (with its comment block) or an unused LOCAL declaration,
    or add `\MaxTime` to a wait.
  - **ABB RAPID: Go to Label…** (Ctrl+Alt+L) and **Show Routine Call Graph** (Ctrl+Alt+G, or right-click).
    The graph shows the routine's callers, and what it calls through the task, as clickable boxes.
- Checked live against the RobotStudio IRC5 VC (RobotWare 6.16): system, tasks, modules, module text,
  the program pointer (now seen live for the first time), joints, and Back Up and Download (21 files, 0.8 s).
- **OmniCore controllers connect** (RobotWare 7/8 over Robot Web Services 2.0). Everything the ABB Controllers
  view does for an IRC5 now works on an OmniCore too: state, identity, tasks, modules, opening a module from
  the controller, pointers, joints and TCP, **ABB: Convert Target on Controller**, and **Back Up and Download**.
  The client follows the controller family. An OmniCore gets HTTPS with Basic login, HAL+JSON answers
  (`rws/hal.ts` reads them into the same pages as RWS 1.0's XHTML), and the resources RobotWare 8 moved
  (`/rw/panel/ctrl-state`, `/rw/rapid/tasks/{task}/modules`, `/ctrl/backup/create`,
  `/rw/motionsystem/mechunits/{unit}/pose-from-joints`, ...). Test connection in Robot Connections works for it.
  Checked live against a RobotStudio OmniCore VC (RobotWare 8.2.1): Back Up and Download took 23 files in 1.4 s.
  `ROBOT_CODE_ABB_LIVE="NAME=host:port:omnicore,..." npm run smoke:abb` runs the live checks against real or
  virtual controllers.
- **Event log and I/O signals** under each connected ABB controller (also **ABB: Show Event Log** / **ABB: Show
  I/O Signals**, and on the controller's right-click menu). Each is a read-only page read from the controller
  when opened:
  - the event log shows the newest 100 messages, each with its code, type, title, description, causes and
    actions. RobotWare 8 lists oldest first, refuses the newest-first order and counts `start` in pages, so the
    client starts at the page that holds the oldest message wanted and turns the list round;
  - the signals show every signal with its type, value and network/device path.
- **FANUC loads only where it is needed too.** An ABB-only workspace leaves FANUC out entirely: no TP/KAREL
  language features, FANUC views, tools, live extras or controller-data scan. A folder with FANUC files, an
  empty folder, or `robotCode.fanuc.enabled` true loads it. The side bar's brand choice (`robotCode.views.brands`)
  also decides which brands load on the next start. A brand that is off still answers its commands ("FANUC
  support is off in this workspace - turn it on?") instead of "command not found", and opening one of its files
  offers the same once. Output → Robot Code says which brands loaded and why.
- **ABB support loads by itself in a workspace with ABB files.** It needs no setting and no reload when the
  folder (or a backup folder) holds an ABB backup (BACKINFO with RAPID/SYSPAR) or .mod / .prg modules; a
  FANUC-only workspace does not load it. An explicit `robotCode.abb.enabled` true or false still decides. The
  check is a bounded folder scan at start-up, and views and menus follow the result (context key
  `robotCode.abbActive`), not the setting.
- **The side bar follows the workspace's brands.** A FANUC-only workspace shows the FANUC views, an ABB-only one
  the ABB views (RAPID, ABB Controllers), and a mixed one both. In an empty folder, the first time the Robot Code
  side bar opens, it asks which robots you work with and keeps the answer for that workspace.
  `robotCode.views.brands` (auto / fanuc / abb / both) overrides it. If the workspace has ABB files while ABB
  support is off, it offers to turn ABB on, once.
- **Who holds write access**, on the ABB controller row and the controller page's State card: free, or who has it.
  On OmniCore that is the control station holding write access (name and id); on IRC5, RAPID / configuration /
  motion mastership held by the FlexPendant or a remote client. It is read with the controller state (a read only).
  On OmniCore it also says when the pendant's **Remote Access** is off (then no PC may even ask for write access),
  and how to turn it on: Write Access on the FlexPendant, long-press the hard button with the speech-bubble icon (or
  the E-Device button). The "no write access" error says the same, and who holds write access when someone does.
- **ABB controller page** (click a controller in ABB Controllers, or **ABB: Open Controller Page**). It looks
  like the FANUC robot page but holds what an ABB controller has: state (motors, mode, speed, RAPID execution),
  the controller and its options (searchable), RAPID tasks with program and motion pointers (click to open),
  position (TCP with quaternion and configuration, joints), the loaded modules (click to read one), I/O signals
  (the ones set, or search any by name or network/device), and the event log, newest first. Nothing is read
  until a card's Get is pressed, and each card shows how old its reading is.
- **ABB analysis reports** (Markdown, from the editor; no controller needed):
  - **ABB: Compare Two Backups…** (also used by Compare Two Backups when both folders are ABB backups). Per task
    it lists modules added, removed and changed. Inside a changed module it shows the routines that changed,
    the data declarations that changed, and the robtargets that moved (with mm and re-orientation), then the
    SYSPAR files that changed. Re-indenting is not a change. Encrypted modules get one line per task.
  - **ABB RAPID: Unused Routines** for the open module's task (or a task picked from the backups). Calls from
    the shared modules and from the backup's HOME libraries count; `main`, connected TRAPs and late-bound
    string names count as used.
  - **ABB RAPID: Data & Signal Cross-Reference**: who writes and who reads every PERS/VAR and every I/O signal
    (found from the I/O instructions and functions). Findings: a PERS written from several modules, a VAR
    read but never written, a VAR never used, and a signal set from several modules.
- **ABB Actions**: an Actions card on the controller page and the same commands on a connected controller's
  right-click: **speed override** (5/10/25/50/75/100% or any), **motors on / off**, **RAPID start** (once or
  continuous), **stop**, **PP to Main**, **load a module** from the open editor or a file (uploaded to $HOME, then
  loaded), **unload a module** (also on a module's right-click), **set an output**, **write a RAPID variable**, and
  **Request / Release write access** beside the write access tag. Each asks first and says what will change;
  Stop does not ask. IRC5: write access is mastership of RAPID, configuration and motion, held until released.
  **OmniCore write access is in progress:** this PC registers as a remote control station with the id and PIN
  the controller allows (asked the first time, the PIN kept in secret storage), then asks for write access. That
  path is built and unit-tested but not yet checked on a controller with an allowed id and PIN, so on an OmniCore
  the Actions are refused (with the reason) until write access is granted. The RWS client keeps one connection
  open per controller and goes straight to it (not through VS Code's proxy): an IRC5 drops mastership when the
  connection that took it closes. Checked live on the RobotStudio IRC5 VC (every action, settings put back);
  `ROBOT_CODE_ABB_LIVE_ACTIONS=1` adds these checks to the live smoke test.

- **The open RUKUS cluster's ABB robots appear in ABB Controllers**, with their address, port,
  IRC5 / OmniCore and RWS user as RUKUS keeps them (`packages/abb/src/live/rukusCluster.ts`). They
  follow the cluster - opened, synced, or edited in RUKUS - and nothing is written to settings. A
  controller from RUKUS is edited and removed in RUKUS; the connection form and Remove say so.
  Their RWS password is copied into secret storage the first time, as FANUC FTP passwords are.
- **Encrypted RUKUS passwords are read.** A cluster with RUKUS's "Encrypt robot passwords" on keeps
  them as `dpapi:v1:...` (Windows DPAPI for the account that saved the file). `core/rukus/dpapi.ts`
  decrypts them through Windows PowerShell, for ABB RWS and FANUC FTP passwords alike. One another
  account encrypted cannot be read here and is left for the user to enter. Checked against a value
  RUKUS's own C# code encrypted, non-ASCII password included.
- The RUKUS Clusters view shows an ABB robot as ABB IRC5 / OmniCore with its port and identity.

- **Modules under each task** in ABB Controllers, program modules first. Click one to read its
  source from the controller into a read-only RAPID editor. It is one GET
  (`?resource=module-text`), nothing is saved on the controller, and the line numbers are the
  pointers' line numbers. If the workspace has no copy of the module a pointer names, clicking
  the pointer opens the controller's text.
- **ABB: Convert Target on Controller** (RAPID editor context menu, while a controller is
  connected). It turns the jointtarget under the cursor into a robtarget, or a robtarget into its
  joint solutions, using the controller's own kinematics (tool0, base frame). The solution in the
  robtarget's configuration is listed first. The result can be copied or inserted as a
  declaration under the line. These are calculations only: nothing moves and nothing is stored.

- **ABB: Back Up and Download** (right-click a connected controller). This takes the
  FlexPendant's backup into `$BACKUP/<name>` on the controller (RAPID keeps running), then
  downloads every file of it to a folder you pick. The copy on the controller can be kept, as
  the pendant would, or removed after the download. It is confirmed every time. The default name is `<system>_Backup_<date>_<time>`. An
  existing name on the controller or on the PC is refused before anything is written. The
  download is a normal IRC5 backup folder, so the RAPID view lists it. On the RobotStudio VC
  it took 1.1 s: 18 files, 36 requests. RW 6.16 only accepts the destination as a
  `/fileservice/$BACKUP/...` path.

- **A FANUC / ABB selector in Robot Connections.** ABB controllers are now added, edited, tested
  and connected in the same form as FANUC robots, not through three input boxes. The list shows
  both brands, each tagged, and **New controller** makes one of the brand that is selected. A new
  ABB controller starts at `192.168.125.1`, the service (programming) port on every IRC5 and
  OmniCore, as Default User. Test connection logs in, reads the system name and RobotWare, and
  logs out. The form has a Controller choice of IRC5 (RWS 1.0) or OmniCore (RWS 2.0). An
  OmniCore can be saved and its port checked, but it is not read yet. **ABB: Add Controller…**
  opens the form on the ABB tab, and **ABB: Edit Connection…** is in the controller's
  right-click menu. Core stays brand-free: a brand registers its tab through
  `core/live/connectionKinds.ts`.

- **ABB RAPID, behind `robotCode.abb.enabled` (off by default; reload after turning it on).**
  `.mod`, `.prg` and the `.sys` modules inside a RAPID backup layout open as ABB RAPID with
  highlighting and snippets always; with the setting on they also get an outline, go to
  definition across the task (a backup's `RAPID/TASKn` SYSMOD + PROGMOD, with `TASK0` as the
  shared modules), hover for RobotWare instructions, routines and robtargets (X/Y/Z, quaternion,
  configuration), completion, folding and diagnostics. RAPID modules and IRC5 backups join the
  workspace index. Files are opened as Latin-1, the way the controller writes them.
  Checked against a plant's IRC5 backups: 1045 plain modules parse, 27080
  robtargets decode, no error diagnostics; `npm run smoke:abb` runs the providers in VS Code.
- **A RAPID section in the sidebar** (with the setting on). One row per IRC5 backup, named by
  robot, with its robot type and date (`ROBOT01 - IRB 6700-235/2.65 - 26-01-15`, read
  from BACKINFO and SYSPAR). Under it the tasks by their controller name, the motion task first
  and open, TASK0 as "Shared", and the backup's HOME disk last, by subfolder. Under a task its
  modules - program modules, then system modules, then the encrypted ones, locked - each with
  its routine and point counts; under a module its routines, one click to the routine.
  Modules outside a backup group by folder.
- **Typing RAPID: argument hints and completion from ABB's manual.** Every RobotWare 6
  instruction, function and data type (from 3HAC050917, the RAPID Instructions, Functions and
  Data Types manual, by `scripts/import-rapid-manual.mjs`) with its syntax and arguments. While a
  call is being written the syntax shows with the current argument highlighted and described
  (the task's own PROCs and FUNCs too). Completion fits the spot: at the start of a statement
  the instructions, inserting their required arguments as placeholders (`MoveL ${1:ToPoint},
  ${2:Speed}, ${3:Zone}, ${4:Tool};`) and the task's routines; in an argument, the task's data
  of that argument's type first, then RobotWare's predefined ones (`v5` ... `vmax`, `fine`,
  `z0` ... `z200`, `tool0`, `wobj0`), then functions returning that type; after a `\` the
  instruction's optional arguments. Hover shows the manual's entry.
- **Enter in RAPID.** On a comment line, Enter starts the next line with `!` at the same indent;
  on an empty `!` line it does not, so two Enters leave comment mode. After PROC, IF ... THEN,
  FOR, WHILE, TEST and CASE the next line is one step in; END... lines step back out.
- **Format Document for RAPID, Visual Basic style, from the customer's base.** MODULE in column
  0, everything inside at `robotCode.rapid.format.baseIndent`, one `robotCode.rapid.format.indentSize`
  step per block (TEST/CASE and ERROR handlers laid out as the controller does), wrapped
  statements keep their continuation offset, only leading whitespace ever changes. Both settings
  are "auto" by default (what the file already uses) and can be set per workspace folder, so a
  customer's cell carries its own; the editor's tab size follows the step. Over the 924 plain
  modules of the IRC5 corpus it never changes code, is idempotent, and leaves 666 files untouched.
- **ABB controllers over Robot Web Services** (with the setting on). Add a controller
  (address, user; the password goes to VS Code's secret storage, never settings), Connect, and the
  section shows the controller's state (motors, AUTO/MANUAL, speed override, RAPID running or
  stopped), who it is (system name, RobotWare), each RAPID task with its program pointer and
  motion pointer (module, routine, line - click to open the module at that line when it is in
  the workspace), and the robot's joints and TCP. Open RAPID modules mark the pointer lines, with
  how old the reading is. Reads happen only when asked: Connect and Get read, nothing reads on
  a timer or a hover.
  The session is given back on Disconnect. Tested against a mock IRC5 that replays a real
  controller's RWS answers (RobotWare 6.16): 11 requests to connect, 9 per Get, 0 while idle.
- **Notepad++: ABB RAPID** next to FANUC TP and KAREL (`notepad++/`, regenerated for this version): colouring,
  folding (MODULE, PROC, FUNC, TRAP, RECORD, FOR, WHILE, TEST), Ctrl+Space completion with call tips for the
  RAPID functions, and the routines in the Function List. `install.ps1` / `uninstall.ps1` cover it too.

### Changed
- **RAPID indentation is yours to set.** `robotCode.rapid.format.indentSize` and `.baseIndent` take any number
  (1-16 / 0-16) or auto. The new `robotCode.rapid.format.insertSpaces` (auto / true / false) indents with tabs:
  one tab per indent size, leftover columns in spaces. A tab size or tabs/spaces picked in the status bar now
  sticks for that file, and Format follows it; the extension no longer resets it when you switch editors.
  **ABB RAPID: Set Indentation…** picks the size, base and tabs/spaces for one file or saves them for the workspace folder.
- The TP and KAREL editor checks moved out of the VS Code code into `tp/checks.ts` and `karel/checks.ts`, so
  the editor, Lint Folder and robot-lint share them. What they report in the editor is unchanged.

- **Core no longer imports FANUC code.** Program indexing, backup detection and usage findings go
  through a brand registry (`packages/core/src/brand.ts`); FANUC's sidebar sections, tools, live
  editor commands and status bar moved to `packages/fanuc`. No behaviour change for FANUC: the
  same 1663 checks and 161-check smoke pass before and after.

### Fixed
- **An ABB robot in a cluster was made a FANUC controller** (FTP, MD:) by the cell sync. The cell's
  controllers are the cluster's FANUC robots only; a file without `Make` is still all FANUC.
- **Send Cell to RUKUS could overwrite an ABB robot** with FTP settings when a cell controller had the
  same name. Only a FANUC robot of that name is updated now; an ABB one is left exactly as it was.

- RWS errors now show the controller's reason ("Position outside of reach", "Unresolved url"),
  not just the return code.
- A World-frame TCP read now works on RW 6.16, which spells the world frame `Word`.

## 26.109.5 - 2026-10-06 - KAREL reference in the editor; alarm codes

### Added
- **What each parameter is for** in the hover over a KAREL built-in (230 of 301 built-ins), with
  notes and related entries. The parameter hints while typing a call describe the current argument.
  `robotCode.karel.hoverDetail`: `verbose` (default) or `simple` (signature and one-line
  description, as before).
- **Hovers for the rest of the KAREL language**: translator directives (`%NOABORT`,
  `%STACKSIZE` ...), statements (`OPEN FILE`, `WAIT FOR`, `CONNECT TIMER` ...), data types,
  conditions, actions and clauses.
- **FANUC KAREL: KAREL Reference…** - any built-in, statement, directive or data type on its own
  page, searchable by name or purpose; every hover links to it.
- **`%ENVIRONMENT` check**: a built-in from iRVision (`CVIS`), robot-to-robot data transfer
  (`RPCC`) or data monitoring (`DAQ`) used without the directive is flagged - ktrans stops at
  "Id must be defined" without it (and without the option's .ev file in its support folder) - with a
  quick fix that adds it to the header. Picking such a built-in from completion adds it too.
  `robotCode.karel.diagnostics.environment`: `needed` (default), `all` (also a note for the groups
  ktrans loads by itself - REGOPE, SYSTEM, UIF ... - checked against KTRANS V9.40-1) or `off`.
- **Alarm codes** (10,524): hover over `SRVO-002` / `FILE-014` in a TP or KAREL program for the
  cause and remedy, and over the number a KAREL program uses for one (`POST_ERR(2014, ...)`,
  `IF status = 2014`). **FANUC: Look Up Alarm Code…** finds one by code or by words from its
  message. The alarm text ships beside the extension and is read on the first lookup.

### Changed
- 89 KAREL built-in signatures corrected: parameter names, and order where ours was wrong -
  `GET_REG(register_no, ...)`, `MODIFY_QUEUE(value, sequence_no, ...)`,
  `XML_ADDTAG(xml_file, tag_name, numchar, caseflag, tag_ident, status)`. Optional parameters are
  written `[group_no : INTEGER]` throughout.
- Hovers no longer cite where their text came from, and TP instruction hovers no longer show an
  example line.
- **Snapshot from Robot** is a Controllers action: right-click a connected robot in the
  Controllers view, or **Snapshot…** on the robot page. It offers **Initialize Robot Container…**
  when the controller has none.
- **Fetch** is one multi-select on the Snapshot view (TP/KAREL source, compiled programs,
  register & position data, I/O), replacing Fetch All / Fetch Programs / Fetch Data & I/O. The
  working copy is never touched.
- **Compare All with Robot** (was Fetch & Compare All) reads and compares, and writes nothing.
- **Get Controller Errors** is on the robot row of the Controllers view.

### Fixed
- Parameter names `file__var`, `attr__mask` and `term__char` in three KAREL signatures.
- Completion of a built-in with an optional parameter put a stray `[` in the inserted name.


## 26.109.4 - 2026-10-05 - Color themes, RUKUS skin themes; CALL list by installed options

### Added
- **26 color themes** next to Robot Code Dark / Light / High Contrast / Light High Contrast:
  - **Purple, Red, Blue and Green**, each as Dark and Light.
  - One Dark and one Light per **RUKUS skin** - RUKUS, Phanook Flakes, All-Berry Bites, Kooka
    Puffs, Ciao Crunch, Kowabunga Krispies, Halloween, Christmas and Pixel - in the skin's own
    backgrounds, text, accent and error / warning / success colors.
  The syntax colors are the same in every theme.
- `robotCode.tp.completion.fanucPrograms`: `installed` (default) or `all` - which FANUC-supplied
  programs the `CALL` / `RUN` name list offers.

### Changed
- The `CALL` / `RUN` name list offers a FANUC-supplied program only when the robot has the
  option that installs it, instead of all ~490 from every option. The robot's options are read
  from the robot when its file comes to the front (a program open from it, or in a container
  bound to it; again when you switch to another robot's file, at most once a minute per robot),
  else from the `orderfil.dat` of the backup folder the program is in. With neither, only the
  programs every controller has are offered. Your own programs are listed as before.

### Fixed
- The `CALL` / `RUN` name list showed a program once per backup holding it when the workspace
  had several backups. Each program is listed once now, from the copy nearest the file you edit.

## 26.109.3 - 2026-10-04 - Report an Issue; public repository; beta badge

### Added
- **Robot Code: Report an Issue** (command palette, and the Robots view's `...` menu) opens the
  bug report form on GitHub with the Robot Code, VS Code and OS versions already filled in.
- **Bug report and feature request forms** on the public repository, with a reminder to keep
  customer programs, plant names and IP addresses out of a public report.

### Changed
- The extension's home is now the public **Rukus-Team/RUKUS-Robotic-Extensions** repository: the
  Marketplace page links its issues and README, and every release there carries the `.vsix`.
- The Marketplace listing shows the **Preview** badge and "(Beta)" while Robot Code is in beta.
- README: install steps (Marketplace or `.vsix`) and a "Feedback & issues" section.

## 26.109.2 - 2026-10-03 - Long lists capped; UX leftovers (#3); Robot Code with Vim (#19)

### Added
- **The empty Registers view offers backups to load** with one click: ones taken out of the panel
  earlier, then the newest RUKUS backup of each robot.
- **Dashboard cards fold away and open again from their title** (chevron; Enter/Space from the
  keyboard); the choice is remembered.
- **Recoverable errors offer Retry and Open Output** - snapshot, download, listing, RUKUS sync,
  pull, restore and reading the position.
- **Long lists are capped and scroll.** The dashboard's Registers, Tasks and I/O cards and the
  Controller Options page show the first 10 / 50 / 100 / 250 / All (a **Show** picker under each list,
  remembered per list) inside a box that scrolls, with "Showing X of Y". In the Registers view a long
  group shows `robotCode.views.listLimit` entries (default 100) and a **Show more…** row.
- **`npm run smoke:vim`** runs Robot Code next to the Vim extension: a shortcut clash report and
  auto-renumber under real Vim keystrokes.

### Changed
- Shorter welcome texts in the Robots, RUKUS and Snapshot views.

### Fixed
- **With Vim, the line the cursor rests on is renumbered too.** After `o … Esc`, `dd` or `p` it was
  left unnumbered (or numbered twice) until the cursor moved; in Vim's Normal mode nobody is typing
  there.
- **Undo goes past a renumber.** An editor that ends its undo step after its own edit (Vim does) left
  the renumber as a step of its own: Undo took back only the renumber, which came straight back.
  Undo/Redo are no longer renumbered on top of, and an Undo of only the renumber continues to the
  edit that caused it. With Vim, map `u` / `Ctrl+R` to VS Code's undo (docs/KEYBOARD-AND-VIM.md).

## 26.109.1 - 2026-10-03 - Option syntax checked on real controllers; KAREL like ROBOGUIDE

FANUC only.

### Added
- **The option syntax was checked on two real controllers.** Every catalog line was loaded as its own
  one-line program on two V9.40 R-30iB Plus controllers in ROBOGUIDE (HandlingTool with iRCalibration,
  Palletizing, Line Tracking, iRPickTool, iRVision; SpotTool+ with Servo Gun, Force Control, Path
  Switching). The hover now says what the controller made of it:
  *✓ Verified on a FANUC controller (HandlingTool, V9.40 …): loaded as written*, or *… the controller
  stores it as `…`* where it writes the line differently, or *◐ Recognised … without the option
  installed*. 532 of 772 items carry a mark; an instruction a controller rejected carries none.
- **149 more option instructions and FANUC programs**, from manuals new to the catalog (Optional
  Function B-83284EN-2/12, Force Sensor B-83934EN/03, Arc Welding Function B-83284EN-3/05, PalletTool):
  TCP Photo Sensor Calibration (`UTool_Start[n]`, `Detect_Point[n] UFrame[-X]`, `UTool_End[..]`,
  `Update_Tool`), the Force Sensor programs (`FSSETHAND`, `FSSETCLB`, `FS_MOV_15DEG`, …), the PalletTool
  Data ID API (`PMCREATEUL`, `PMUPDATEULPATTERN`, …) and fieldbus/process utilities (`DV_ONLN`,
  `PR_ONLN`, `MI_EQ_PL`, `CLSKP`, `TWKSTCHK`, …).
- **CALL / RUN + Tab opens the program list** straight away (no `PROGRAM` placeholder to type over):
  the workspace's programs first, then the programs options install on the controller, searchable by
  name or by what they do.
- **"macro" + Tab** offers **Macro…**, which lists the macros alone: this robot's macro table
  (searchable by macro and by the program it runs), then the macros options install.
- **KAREL files use ROBOGUIDE's layout.** ROBOGUIDE puts real tab characters in a `.kl` and draws them
  7 spaces wide; VS Code drew them 4 wide and Tab typed 4 spaces, so ROBOGUIDE files looked shifted.
  Tab now inserts a tab and tabs are 7 wide; a file that mixes tabs and spaces is shown at the width it
  was written with (most other editors: 4). `robotCode.karel.detectTabWidth` turns that off.

### Changed
- **Pendant abbreviations are no longer offered as program syntax.** The controller rejects them and
  takes the full or underscore spelling: `UTool Start` → `UTool_Start`, `Calib Start` → `Calib_Start`,
  `Detect Point/Circle/Joint` → `Detect_Point/Circle/Joint`, `Update Frame` → `Update_Frame`,
  `END COND` → `END CONDITION`, `TRQ ERROR` → `TORQUE ERROR`, `GET DIAG DATA` → `GET DIAGNOSIS DATA`,
  `Soft Float[n]` → `SOFTFLOAT[n]`. Also corrected from the controllers: `IF PL[i]` compares with
  `[row,col,layer]`, a mixed-logic `IF` needs `,JMP`, `FORCE CTRL[n]` needs `ErrorLBL[n]`, servo-gun
  `SPOT[S=n]` / `TIPDRESS[TD=n]`, `BACKUP[B=OPEN]` (not `BACKUP=OPEN`). The corrections live in
  `data/tp-syntax-overrides.json`, each with what the controller did.
- **KAREL name length follows the controller version** (`robotCode.karel.coreVersion`, auto from the
  ktrans `robot.ini`): V6.40 allows 12 characters for every name, V7.x/V8.x 36 but 12 for the
  `PROGRAM` name, V9.x 36 for all. The fixed 12 flagged long names that compile clean on V9.40.

### Fixed
- **A double `;` at the end of a TP line is an error**, with a *Keep one ;* quick fix: the controller
  refuses to load such a program (ASBN-031).
- **KAREL `name FROM prog : type`** declares `name` - the `FROM` clause was read as part of the name
  (a false length warning on every such variable). `TYPE t FROM p = STRUCTURE` and a `TYPE`/`CONST`
  keyword with its first declaration on the same line are read too.
- **KAREL "used but never declared" works with `%INCLUDE`.** The include files are read from disk
  (relative to the source, then the ktrans support folder), as are the names ktrans predefines (its
  `.ev` environment files: `TSK_STATUS`, `ATR_IA`, `KY_PREV`, …). Before, any program with an include
  was skipped. A compiled `.pc` saved under a `.kl` name gets one note instead of block errors.
- **`!` in a TP condition is the logical NOT operator, not a remark.**
  `IF (!F[103:RecoveryEnabled]),JMP LBL[900]` coloured everything after the `!` as a comment. A
  line-level rule now treats `!` as a remark only when it opens the instruction body; inside an
  expression it is the `!` operator, and the rest of the line (`F[103:…]`, `JMP LBL[900]`) tokenises
  as before. Numbered and numberless bodies are both handled.
- **The robot's `Compare Program with Robot Copy` command is declared again.**
  `robotCode.live.compareWithRobot` was dropped from `contributes.commands` when the snapshot work
  and beta list 4 were merged, while a command-palette entry still referenced it - VS Code logged
  *"Menu item references a command … not defined in the 'commands' section"*. Declared it, and added
  it to the feature groups.

## 26.99.3 - 2026-10-01 - Push completes the sync; Notepad++ fixes

FANUC only.

### Added
- **A push finishes the sync: working copy = snapshot = robot.** The last step of an explicit
  **Upload Program** now pulls the controller's read-back into the working file, so all three match
  without a separate Compare. `robotCode.containers.pullAfterPush` chooses: `always` (default) overwrites the
  working file even when the controller's copy differs from what was sent - it usually will
  (DATE/MODIFIED, line numbers, variable labels), and the difference is reported with a **Show
  Diff** of sent ⟷ read-back; `when-identical` keeps your file on a difference; `never` leaves it
  alone. Live-edit saves never touch the working file. The push is now one phased progress
  (Uploading → Verifying → Syncing) with a completion message.

### Added
- **Syntax for the instructions that come with software options**, taken from the FANUC manuals
  (Basic and Optional Function operator's manuals, Line Tracking, iRPickTool, Coordinated Motion,
  iRVision 2D/3D, HandlingTool, SpotTool+, Servo Gun, ArcTool and the R-30iB Plus arc weld manuals,
  force sensor / 3DL / visual tracking / weld tip inspection, interference check and the option
  description pages): 629 instructions, motion options, operands, functions, option macros and
  FANUC-supplied programs. They are coloured, have a hover that names the option they need
  (e.g. *Requires option J512 Line Tracking*) and the manual it comes from, and are offered in
  completion. Examples: `LINE[1] ON`, `SETTRIG LNSCH[1] R[1]`, `STOP_TRACKING`, `Search Start[1] PR[2]`,
  `Touch Offset End`, `Weld Start[1,1]`, `Weave Sine[1]`, `MP Offset PR[1] RPM[1]`, `TIPDRESS[...]`,
  `SOFTFLOAT[1]`, `TORQ_LIMIT 20%`, `PALLETIZING-B_1`, `VISION GET_READING`, `FORCE CTRL[1]`, `MROT`,
  `CTV100`, `VIA(...)`, `Prompt Box Msg(...)`.
- **No more false "not found" notes for option syntax.** A bare option instruction (`Search End`,
  `STOP_TRACKING`, `STOP ALL ISDT` ...) is no longer taken for a macro call, an option's macro
  (`Prompt Box Msg`, `Status Menu` ...) is not reported as missing from sysmacro.va, and a CALL to
  one of 346 programs an option installs on the controller (`RGETNREG`, `GESNDDAT`, `BINPICK_SEARCH`,
  `VSTKGETQ`, `TW_UPDAT` ...) is not reported as missing from the workspace.
- **KAREL: the V9.40 built-ins.** 89 built-ins added (43 iRVision `V_*`/`VT_*`, 21 Data Transfer
  Between Robots `RGET_*`/`RSET_*`, DAQ and others) and 46 signatures corrected to the KAREL
  Reference Manual V9.40 (e.g. `CREATE_VAR`, `MOVE_FILE`, `VAR_INFO`; `APPROACH`/`ORIENT` return VECTOR).
- **Notepad++**: the option syntax is coloured there too (its own keyword group), and the KAREL
  call tips grow from 228 to 317 built-ins.
- **What options does this robot have?** Like RUKUS's Installed Options. The robot page has an
  **Options** card (press Get): the application and robot model, then whether the controller can
  load a .LS (Ascii Upload R507 / Ascii Program Loader R796), runs KAREL (R632), has PC Interface
  (R641) and Socket Messaging (R648). **Show Controller Options…** (robot right-click, the card's
  All options…, or the Command Palette) lists every option with a filter, Copy and Refresh. It
  reads `MD:ORDERFIL.DAT` from a connected robot, or works offline from the `orderfil.dat` in a
  backup folder.

### Changed
- **One look for every Robot Code page** (issue #3, 3a). The dashboard, robot form, register
  table, call graph, flow view and the tools reports share one stylesheet: the same buttons,
  inputs, tables, links and a visible keyboard focus outline.
- **One empty state** (3d): "Not connected" on the dashboard and "No controller data loaded" on
  the register table use the same centred title, explanation and action.
- **The register table works from the keyboard** (3b). ↓ from the filter goes into the list;
  ↑ ↓ Home End PgUp PgDn move; Enter copies the row's reference, Shift+Enter finds its uses;
  Esc goes back to the filter. The kind tabs are a proper tab list (← → between them), and
  screen readers are now told which tab is selected (it always said the first).

- **Notepad++: the installer sets up the Run menu, and `uninstall.ps1` takes everything out.**
  `install.ps1` now also copies `robotcode.js` and adds five **Robot Code: …** Run menu commands
  (Renumber lines, Renumber labels, Format /POS, Copy without positions, Check program;
  Ctrl+Alt+Shift+R / L / F / S / K) instead of leaving them to set up by hand. Notepad++ 8.9+
  asks once to confirm them (Run > Validate shortcuts.xml). Both scripts refuse to run while
  Notepad++ is open, since it rewrites its settings when it closes. Running the installer again
  updates in place.

### Fixed
- **A `!` in mixed logic is NOT, not a comment.** `DO[1]=(DI[1] AND !DI[2])` was coloured as a
  comment from the `!` on; a `!` starts a comment only where an instruction starts.
- **Multi-group position registers colour fully**: `PR[GP2:5,3]`.
- **Hover corrections**: `Track TAST[i]` / `Track AVC[i]` are arc seam tracking (they said line
  tracking); `VISION OVERRIDE` (the manual's token, not `OVERRIDE_PARAMS`); `TIPDRESS` and
  `Pressure[n]` as current software writes them; `RESUME_PROG[n:comment]=` / `MAINT_PROG[n]=`.
- **Running and paused programs are seen on V9.40 controllers.** Their task list writes an active
  task as `14 TOOL1MNT PAUSED @ 37 in TOOL1MNT of TOOL1MNT` (no `status =`), which was skipped: the
  robot page's Running card, the running-line marker and the push guard never saw a running or
  paused program. Both forms are read now.
- **A push checks the program is not running, paused or write-protected before sending.** It reads
  the task states itself (it used to rely on Get having been pressed on the robot page) and the
  program's protection from the copy it reads anyway, and stops with what to do on the pendant.
  When the controller still refuses, "program is in use" and "protection error" get their own
  hints, and the controller's newest alarm is shown as possibly unrelated (it often is).
- **A robot that cannot be reached says why.** Connect, the push's read of the robot's copy and a
  failed push now add the likely cause to the error, the same hints the robot form's Test button
  gives: no answer (check the IP / network / ping), port refused (is FTP or HTTP enabled on the
  controller), host name not found, the connection dropped mid-transfer, the web server refused
  the file, FTP login failed, the controller refused the upload (program selected or running,
  write-protected, or no Ascii Upload), or no such file on a read. When the controller reports
  its own alarm for a failed push, that is shown instead of a guess.
- **A push to a controller that cannot load a .LS says why.** A `.LS` only loads on a controller
  with Ascii Upload (R507) or Ascii Program Loader (R796); without either, the upload failed with
  nothing that said why. The push now reads the controller's option list (`MD:ORDERFIL.DAT`, once
  per session) and, when both are missing, stops before sending with a message naming them.
- **A brand-new program can be pushed.** The push gate reads the robot's copy first; a program
  the robot did not have yet came back as an error, so the push was held and a new program could
  never be uploaded. When the robot's file listing shows the program is not there, the push goes
  ahead, and the confirmation says it arrives as a NEW program instead of replacing one.
- **A clean push no longer reports "the controller's copy differs".** A V9.40 controller adds
  `LOCAL_REGISTERS = 0,0,0;` to a program sent without it; the round-trip compare now treats
  that line as the controller's default, so `pullAfterPush` `always` stays quiet and
  `when-identical` updates the working copy.
- **Notepad++: KAREL folding no longer drifts.** `END` was tried before `ENDIF`/`ENDFOR`/...,
  so every block closed and then reopened; a file ended several levels deep.
- **Notepad++: Ctrl+Space completion works in an installed Notepad++.** Notepad++ reads
  completion files only from its own program folder; `install.ps1` now copies them there
  (Windows asks for admin once; a portable Notepad++ needs none).
- **Notepad++: TP completion finds every word.** Two-word entries (`TIME AFTER`, `ARC START`)
  broke the sorted list and hid `UTOOL`, `UF`, `LBL` and others.

## 26.99.2 - 2026-09-30 - Snapshot sync (issue #12) on top of 26.99.1

The snapshot sync work (issue #12, PR #13) joins beta list 4. Its two entries below never
shipped on their own; both are part of this version. FANUC only.

### Changed
- **Fetch, pull and push are behind the experimental switch too.** Like every other command that
  talks to a controller since 26.99.1, the sync commands (and their editor, Explorer and view
  menus, and the fetch-on-open prompt) need `Robot Code › Experimental: Robot Connections`.
  Compare, revert, history and pull-to-working work on local files and stay on.
- **Remove from Backup Panel is on the Registers view's backup rows.** The Backup inventory it
  lived on became the Snapshot view; Show Removed Backups Again… is on the Registers title bar.

### Fixed
- **The smoke test cleans up its mock robot container.** Left behind in the reference backup, it
  made the next run's data views come up empty.

## (in 26.99.2) Snapshot sync: correctness, status bar, Explorer (2026-09-25)

Follow-ups on 26.91.24012 (issue #12), same branch.

### Fixed
- **A wedged controller web server no longer dead-ends the connection.** A FANUC controller's HTTP
  server can stop answering after a transfer is cut mid-flight: the TCP port still accepts (a port
  check says "open") but no HTTP byte ever arrives, while FTP on the same controller works. HTTP
  requests now have an absolute deadline (covering connect and a stalled response), so a probe
  fails in bounded time instead of hanging. When an HTTP robot cannot be reached but FTP answers,
  connecting offers **Switch to FTP & Connect**, and the status bar's "not answering" click offers
  the same - so the robot can be read over FTP without rebooting the controller.
- **Bulk reads keep one connection and close it cleanly.** A folder/snapshot fetch or a full
  compare now runs as the robot's only in-flight transfer, so the connection heartbeat and
  auto-refresh cannot open a second session on top of it (the overlap that helps wedge a
  single-session web server). Cancelling the progress bar aborts the request in flight (an
  `AbortSignal` threaded down to the socket) rather than leaving it hanging, and a request that
  never gets an answer fails on an absolute deadline.
- **No comment hint on a label-index register.** `JMP LBL[R[168]]` (an indirect label) is not a
  data reference to comment on, but the register hint ran on it. A `{comment}` hint is now skipped
  when the register is the argument of `LBL[` (`isIndirectLabelIndex`).
- **`robotCode.containers.gitAware` now does what it says.** It was documented in the setting,
  the walkthrough and the README, but no code read it. A confirmed push now checks the file with
  `git status --porcelain -- <file>` and adds a line plus an **Open Source Control** button to
  the confirmation. The check never blocks a push on its own.
- **`↓ robot changed` in the status bar can appear again.** The verbatim robot compare was stored
  under the robot root but read under the working file, so the lookup always missed.
- **"On robot, not in working folders" is no longer a dead node** - it lists its programs, and
  each can be pulled into a working folder.
- **Snapshot programs are always recognized.** The index now walks each container's `snapshot/`
  directory explicitly, instead of trusting `workspace.findFiles` to reach inside
  `.robocode-robot` (a `files.exclude`/`search.exclude`, an ignore file, or the file cap could
  hide it), and the status bar / tree read the snapshot copy from disk when the reference copy is
  not indexed. Before this, a fetched snapshot could sit on disk while the program still read
  "never fetched" / "not in snapshot" - the Snapshot view was a disk listing, the programs were
  not.
- **Snapshot view file rows match their working copy by program name or file name**, so a file
  whose stem is not its `/PROG` name is not mislabelled "on robot only" / "not in snapshot".
- **Controller files served in an `<XMP>` wrapper are unwrapped.** Some controller versions serve
  a text file as a bare `<XMP> … </XMP>`, and R-30iB firmware serves the program as `<PRE>` with
  an `<XMP> … </XMP>` inside it; the unwrap only peeled one container, so Pull, Fetch,
  snapshot-from-robot and the push read-back kept the two `<XMP>` lines. It now peels nested
  containers, finds the opening tag wherever it sits and runs on every text read (not only bodies
  that look like an HTML page), so the push gate no longer reads a clean program as changed.
  The `<XMP>` wrapper's own trailing newline is dropped too, so a fetch no longer gains a blank
  line after `/END`. Snapshots already fetched need one re-fetch.
- **The modified-vs-snapshot marker updates the moment a file is saved.** A save only queued a
  400 ms debounced re-read, so the status bar (and the tree and lens) could still read "✓ synced"
  after a saved edit until the next fetch. The saved buffer is indexed immediately now.
- **A snapshot marker no longer reads `✓` while the working copy was edited.** The compare picked
  the first reference copy of the program, and a container's `snapshot/` can hold a compiled
  `.tp`/`.pc` beside the `.ls`. The binary indexes with no text hash, so the guard treated it as
  identical and *every* edit - including a scaffolded blank line (`   :  ;`) - read "synced". The
  reference is now the same-kind source (falling back to disk when the index has only the binary),
  and a marker reads `✓` only when both hashes are known and equal.
- **Pushing a large program no longer times out.** A `STOR` used the flat 10 s control timeout for
  both the data socket and the completion reply, but a FANUC controller compiles the `.LS` into
  `.TP` as it receives it and can leave both sockets quiet far longer than that - a ~150 KB push
  (`dose_pg21_r1.ls`) failed every time. A data transfer, and the compile after a write, now wait
  `transferTimeout(size)` - never less than 30 s, plus 250 ms/KiB, capped at 5 min - while command
  replies keep the 10 s control timeout. Reads use the 30 s floor as well.
- **A scaffolded new line lines up with the other lines.** The blank prefix was as wide as the
  largest line number's digit count, so in a short program inserting after `  25:` produced `  :`
  - three columns left of the `  25:` it belonged under. The prefix is now the number field: the
  configured `tp.lineNumberWidth` (default 4) or the widest number, whichever is wider. So the
  same insert now gives `    :`, and `    :   ;` for a blank line with terminators on.
- **A line with no number is a normal instruction line.** The scaffold, and the `spaces`/`none`
  numberless styles, write `    :  R[1]=1 ;`; the parser filed those under a separate
  `'unnumbered'` kind, so hover, IF/FOR/ENDIF block matching, folding, macro detection and
  scaffolded `LBL[...]` definitions silently skipped them until a renumber. A `:`-prefixed line
  with no number now parses as the instruction it is (`num` stays undefined, the count uses
  `seq`), so those work while you type as well as after a renumber.
- **"Compare with Snapshot" no longer diffs a program against its compiled bytecode.** A container
  snapshot holds both the editable `.ls` and the controller's compiled `.tp`; the compare could
  pick the `.tp` as the snapshot side and render its bytes (`þï…`). Comparisons are now
  representation-matched - source vs source (normalized) or compiled vs compiled (a byte boolean,
  on demand) - a compiled copy is never read or normalized as text, and a program with no editable
  source shows an honest `compiled only` state instead. A fetch of either representation also
  pulls its partner (`.ls ↔ .tp`, `.kl ↔ .pc`) into the snapshot so the pair stays together, and a
  pull still writes back only the targeted representation.
- **The scaffold's leading `:` is coloured like a numbered line's.** The numberless/scaffold line
  carries `punctuation.separator.continuation.tp`, a different scope from a numbered line's
  `punctuation.separator.line-number.tp`, and no bundled theme painted it - so the `:` read as
  plain text beside the dim `   1:`. The four colour themes now give it the line-number colour, so
  the scaffold, numberless and circular-continuation `:` all match the numbered lines.
### Changed
- **One "Robot Code" entry in the Explorer and editor right-click menus.** The robot actions
  (download, the Snapshot & Robot file actions, folder fetch/pull, snapshot from backup/robot,
  Diff Backups, FANUC TP) used to sit as separate top-level items scattered among VS Code's own
  menu groups. They now live under a single **Robot Code** submenu, still grouped by separators
  inside, and shown only when relevant to the clicked resource.
- **In-line hints are wrapped in `{ }` and muted, so they never read as code.** The controller
  comment, the live value and the frame label are all editor-drawn, so each is now `R[15]{Speed}`,
  `R[151]{2}`, `P[1]{JNT}{UF1}{UT2}` - braces, flush against the token, in a muted colour
  (new `robotCode.hintComment`, `hintStateOn/Off`, `hintValue`, `hintString`, `hintSim`,
  `hintStale` and `hintFrameJoint/Cart/Other` theme tokens; `workbench.colorCustomizations` can
  retune them). They are **decorations, not inlay hints**, so no theme's inlay-hint background can
  tint them and the controller comment follows the hover's **Insert it** link instead of a
  backgrounded click target. A name written in code (`R[15:Speed]`) is part of the variable now -
  upright, the index colour - not a comment. New `robotCode.tp.inlineHints` (on by default) turns
  all line hints off at once.
- **The sync item names the file's type, and its tooltip speaks plainly.** The status bar's open-file
  item is now `[LS] NAME (✓) age` (the extension in brackets), and its tooltip spells the state out
  in words instead of a `✓ ↑ ↓ ↕ ?` legend and an amber/red note - it lists what the file is (TP
  program / KAREL source / data, with lines, labels, positions and the program comment), the
  snapshot (date and last fetch), the robot the file belongs to (and its controller), and the
  controller's compare result.
- **The connected glyph now means "answering now".** While a robot is connected the extension
  re-probes it every `robotCode.live.heartbeatSeconds` (default 10, `0` = off) with the same
  cheapest request connecting uses - a static web page over HTTP, or a bare FTP login, never a
  generated `.DG` file. If the heartbeat gets no answer the status bar shows a red slashed circle
  with the last-check age instead of a green one, so a dropped link is visible without waiting for
  a read to fail. Off (0) restores the strict "never contacts the controller on its own" behaviour.
- **The editor tab uses git icons and one Compare command.** Fetch / Pull / Push are now
  `repo-fetch` / `repo-pull` / `repo-push`, Compare is `git-compare`, and a History button joins
  them; Show Program Flow is `list-tree` instead of a merge glyph. The tab's Push button appears
  only when there is something to send (`robotCode.syncPushable`: a local difference or a program
  the snapshot has never seen) - the right-click menus still show every action. Our buttons are
  ordered (Revert) Fetch Pull (Push) Compare History Flowchart and packed tight, so the Git
  extension's own **Open Changes** button sits to their right instead of interleaving with them.
  The tab, status-bar click and tree inline action all run `robotCode.sync.compareFile` now;
  `sync.diffOpen` and `containers.diffWithSnapshot` are its internals and are hidden from the
  palette. The snapshot CodeLens was removed and Compare always opens the diff, identical or not.
- **Sync operations on one robot no longer interleave.** A Fetch pressed a moment before a Pull
  ran two reads and two progress UIs at once. Single-file fetches now coalesce (a second fetch of
  the same file reuses the one in flight), and the fetch/pull/push/revert/compare operations are
  serialised per container, so the second waits for the first.
- **A push now ends with workspace = snapshot = robot.** The read-back is verified with a
  metadata-insensitive compare - the controller always re-stamps `CREATE`/`MODIFIED` and recomputes
  `PROG_SIZE`/`MEMORY_SIZE`, so a clean upload used to be reported as "read back differs (2 lines)"
  and left a `DATE`-only diff against the snapshot. On an explicit push the controller's read-back
  is written back into the working file (the same undoable pull as `Pull`), so the marker reads
  `(✓)` and "Compare with Snapshot" shows nothing. A real controller-side difference is still
  reported, and then the working copy is left untouched so the diff can be seen. Live edit does not
  pull: there the editor is the source.
- **The robot status follows the focused file's container** as one cell: a connection glyph
  (`$(circle-filled)` green / `$(circle-outline)` grey / `$(error)` red / running) with the robot
  name beside it. The separate left-hand running-program item is gone. Click connects when offline
  (retries after a failure), opens the Controllers view when connected, and reveals the line when
  running; the tooltip has host, device, active UF/UT and payload.
- **The sync item uses git-shaped symbols**, bracketed and tinted by context: `NAME · (✓) age`
  when the working copy matches the snapshot (plain); `(↑n)` amber for local changes to push;
  `(↓n)` amber when the robot changed since the snapshot; `(↕)` red when both diverged; `(?)`
  plain when the file is not in the snapshot. A middot separates the name from the status; the
  counts, words and legend are in the tooltip.
- **Tree rows use git-shaped markers too, and amber only for a snapshot diff**: the kind colours
  (amber TP / blue PC / teal macro) are gone from the tree icons, which are neutral; a program
  whose working copy differs from its snapshot gets the amber marker, like a modified file in git.
- The per-robot **Sync** view (`robotCode.syncStatus`) was **folded into Programs and retired**:
  program rows carry the git-shaped marker and the robot-compare state, robot rows carry the
  `n/n synced` summary, and **Fetch & Compare All** moved to the Programs toolbar and the
  robot-folder context menu. The robot side is only known after that deliberate read, so a row
  says "robot not compared" until then.
- **`Fetch All` is in the Snapshot robot row's context menu** (it was only an inline icon).
- **File Explorer actions**: right-click a `.ls/.kl/.tp/.pc/.va/.sv/.dg/.dt/.io` file (or a
  folder) for the **Snapshot & Robot** submenu and the scope fetches, in a container workspace.
- **The editor tab is trimmed to the robot actions that belong to the open file**: Fetch, Pull,
  Push, Compare, a conditional Revert, Show Program Flow, the Karel Check/Compile pair, and
  Download on a `fanuc://` file. Renumber, Show Call Graph and Live Edit leave the tab (the first
  two are already in the FANUC TP right-click submenu; live edit keeps its shortcut, palette
  entry and status-bar toggle). Renumber/call-graph/live-edit are unchanged everywhere else.
- **Compare with Snapshot** (was "Compare with Robot"): it diffs the working copy against the
  snapshot - normalized for programs, verbatim for data - and, when the file's own robot is
  connected, offers **Update & Compare** first so the diff is against what the controller holds
  now. With no robot it compares against the snapshot on disk.
- **Files bind to the robot of their own container.** Fetch, Pull, Push, Compare, Revert, Teach
  Position, Record Position and Live Edit read the file's robot from its container's `controller`
  (or the `fanuc://` authority) and connect it as needed, so a container file no longer asks
  which robot. A container bound to a controller with no matching profile is refused rather than
  silently aimed at another robot; only a file in no container falls back to the picker. Fetch
  and Pull stay container-only (they need a snapshot); Push outside a container still prompts.

### Added
- **Choose which position badges show** (`robotCode.tp.decorations.positionFields`, default all
  three): after `P[n]` the hint draws one `{ }` per selected piece - `{JNT}`/`{XYZ}` (the
  representation), `{UFn}` (user frame) and `{UTn}` (user tool) - in that order. Narrow it to just
  the type, just the frames, or leave it empty for none.
- **A conditional Revert (discard) button on the editor tab**: `$(discard)` appears only when the
  open container file's saved copy differs from its snapshot, and restores it (modal-confirmed,
  one Ctrl+Z) - the git-shaped "discard changes" version of the row action that was already there.
- **Pull into Working Folder…** (`robotCode.sync.pullToWorking`): copy a snapshot-only program
  into a declared working folder - the snapshot itself is never edited.
- **`robotCode.sync.diffOpen`**, the status bar's click, which diffs indexed programs normalized
  and data files verbatim.
- **A snapshot-history browser**: `Snapshot History…` lists a file's kept versions (newest first)
  and offers **Diff against the working copy**, **Open this version**, and **Restore into the
  working copy…** (one Ctrl+Z).
- **Position and register diffs against the snapshot**: `Compare Positions with Snapshot…`
  reuses the position-diff engine (moved/added/removed/reframed per point), and
  `Compare Registers with Snapshot…` reports changed/added/removed numeric registers in a
  `numreg.va`. Both open a Markdown report beside the editor.
- **Keybindings for the position tools** that had none: `Ctrl+Alt+Shift+O` offset,
  `Ctrl+Alt+Shift+H` mirror, `Ctrl+Alt+Shift+C` convert frame, `Ctrl+Alt+Shift+P` clean up unused
  positions, `Ctrl+Alt+Shift+S` compare positions with the snapshot.
- **`aria-label`s on the webview controls** (dashboard, robot form, register table, flow view),
  so a screen reader hears "read registers" rather than a bare "Get". The RUKUS-not-found welcome
  message is shorter, and `docs/KEYBOARD-AND-VIM.md` lists the new keys.
- **Fetch / pull a whole folder from the robot** (`robotCode.sync.fetchFolder`,
  `robotCode.sync.pullFolder`): right-click a folder in the Explorer (or a robot folder / snapshot
  scope / snapshot sub-folder in the Robot Code views) to read everything at or under it off the
  controller. **Fetch** updates the snapshot only; **Pull** updates the snapshot, then overwrites
  the matching working files (open files undo with Ctrl+Z). Only files the controller actually has
  and that are under the chosen folder are touched, and a compiled `.tp`/`.pc` is never written
  back as text. A cancellable progress bar names each file as it lands, and the final counts go to
  the status bar and the Robot Code output.
- **Fetch on open** (`robotCode.sync.promptOnOpen`, default on): opening a program that belongs to
  a robot container connects that program's robot and offers to fetch the newest copy into the
  snapshot (the working copy is never touched). Asking is once per file per session and is muted
  for 5 minutes after the container's snapshot was last fetched, so a burst of opens is not a
  burst of prompts; the prompt offers **Don't Ask Again**. Off by default in the test harnesses.

## (in 26.99.2) 26.91.24012 - 2026-09-24 - Snapshot UX: git-shaped sync

The snapshot becomes the robot's **index**: the last known state every working copy is compared
against, in a mental model borrowed from git - working folders are the working tree, the snapshot
is the index, backups are remote history, and the controller is the remote. The north star is
keeping the offline working copy synced with the robot so a pendant edit is never silently
overwritten. Design: `docs/design-snapshot-ux.md`; issue #12.

### Added
- **Fetch / Pull / Push / Compare / Revert**, under `robotCode.sync.*` and the editor tab,
  context menu ("Snapshot & Robot") and command palette. Fetch reads the open file from the
  robot into the snapshot; Pull then overwrites the working copy (one Ctrl+Z); Push is the one
  write; Revert restores from the snapshot. The old `Get Fresh Copy`, `Download and Replace`,
  `Upload Program` and `Compare with Robot` are replaced by these.
- **The push gate is verbatim.** Before a push the robot's copy is compared to the snapshot
  with nothing stripped - line numbers, terminators and metadata all count. Any difference
  means the program changed on the pendant and was never fetched, so the push is **refused**
  until you `Update Snapshot from Robot` (or look at the diff) and push again. Metadata-only
  differences still block but are labelled. `robotCode.containers.guardUpload` (default on).
- **Post-push verification.** After a successful push the program is read back, the snapshot is
  set to exactly what the controller now holds, and the message says whether the sent text
  survived the round trip - catching a controller-side mistranslation.
- **Snapshot history** (`.robocode-robot/snapshot-history/<stamp>/`): the copy a fetch replaced
  is kept, so a captured pendant edit stays recoverable after the next push.
  `robotCode.containers.snapshotHistory` (default 50 stamps, 0 = keep everything).
- **A per-file age map** in `snapshot.json` (`files`, plus `updatedAt`), written for every file
  when a snapshot is taken and updated on each fetch, so the tree and status bar can show a
  file's real age.
- **The Snapshot view** replaces the read-only **Backup** view (`robotCode.snapshot`): one row
  per robot container with its date, modified count and "on robot only" count; scope groups
  (Programs, Data & I/O) above and a raw mirror of `snapshot/` below; every file with its age
  and `=`/`≠` state; row actions Fetch, Pull, Compare, Revert, History. A workspace with no
  container sees a welcome offering **Initialize Robot Container…**.
- **A sync status bar item** for the open working file: its name, snapshot age, and state
  (`✓ synced` / `modified +N` / `not in snapshot`, with `↓ robot changed` once compared). The
  connection and snapshot now share one item; the TP lines/labels/positions item is gone.
- **Push failure reporting**: over HTTP the controller's current errors (`ERRCURR.LS`, falling
  back to `ERRALL.LS`) are read automatically; with RUKUS installed the Error Watcher is
  offered. `robotCode.sync.errors` reads them on demand.
- **`robotCode.containers.gitAware`** (default off): on a push, mention uncommitted changes in
  your own git repository and offer Source Control. Taught in a new walkthrough step.

### Changed
- The sidebar's **Backup** section is **Snapshot**; it lists robot containers (the previous
  dataset inventory is superseded). **Add Backup Folder** and **Compare Two Backups** remain
  for a workspace without containers.

### Notes
- Container-scoped: the sync commands bind a robot to its `.robocode-robot` marker, never to
  `robotCode.robots` settings. The move of cells and clusters fully onto containers is a
  follow-up (see `docs/ux-audit.md`).
## 26.99.1 - 2026-09-28 - Robot connections become experimental; beta list 4

FANUC only. Numbers refer to the items in Sam's beta list 4.

### Changed
- **Talking to a robot is an experimental feature, off by default.** Tick
  `Robot Code › Experimental: Robot Connections` to get the Controllers view, connect/read over
  FTP or HTTP, teach and record from the current position, snapshot from robot, download a backup,
  upload and live edit. Off, those commands are hidden and nothing is sent to a controller - every
  request path refuses at one gate, auto-connect is skipped, and unticking it ends open sessions.
  Backups, the editors, diagnostics, reports and RUKUS clusters need no setting.
- **(2, 4) A new window starts with no backup folders.** Backup folders are read from the
  workspace's settings only, so opening a folder shows that folder's backups and nothing else. A
  list in user settings (which every window used to inherit) is ignored and said once in Output.
  In a window with no folder, Add Controller Backup Folder keeps its list while the window is open.

### Added
- **(1) Remove from Backup Panel** on a backup row (the × or right-click): an added folder comes
  off the list, a backup inside the workspace is hidden with its programs. Nothing on disk is
  touched; Show Removed Backups Again… on the panel's title bar puts it back.
- **(3) A cell set up without RUKUS goes to RUKUS later.** Initialize Cell Container… offers to
  create the cluster in RUKUS when RUKUS is installed, and otherwise remembers the cell; when RUKUS
  turns up, the next window offers to send the remembered cells as clusters.
- **(8) Set / Add Axis Values on Positions…** - e.g. `E1=0` on P[1-9]: axes a position has are
  overwritten, a missing E1-E3 is added in the controller's layout (asks mm or deg once). The
  position pickers (this and Offset Positions) take numbers and ranges: `1-9, 12`.

- **(9) Notepad++ support** (not in the vsix; `notepad++/`, zipped as
  `robot-code-notepadpp-<version>.zip` by `npm run notepadpp`): FANUC TP and KAREL colouring and
  folding, word completion with KAREL call tips, Function List (TP labels, KAREL routines), an
  install script, and `robotcode.js` - renumber, label renumber, `/POS` format, strip positions and
  a check - from the same code as the extension, for Notepad++'s Run menu (needs Node.js).

### Fixed
- **(10) Find All References on `DO[12]`** (any register or I/O) lists every program in the
  robot's folder, not only the open one - including a folder opened from outside the workspace.

## 26.92.25015 - 2026-09-25 - Position values and offsets written in the controller's layout

Issue #15. Numbers refer to the items in "RUKUS VS Code Extension - Beta Issues (List 3)".

### Fixed
- **(1) Position values are written the controller's way.** Every value the extension writes into
  `/POS` is a float with three decimals, right-aligned in the controller's ten-character field:
  `J1=     0.000 deg`, `X =   261.855  mm`, zero as `0.000`, `-.098` without the leading zero.
  New blocks (Record Position, rewrite as joint/XYZWPR) no longer copy the style of the file's
  first block, which passed a hand-typed `J1= 0 deg` on to every block added after it; teaching,
  offsetting or converting into a slot typed as an integer writes the controller's layout too.
  Format Document now also lays out `/POS`: integers become floats, values with fewer than three
  decimals are filled out (never rounded), and every row is aligned. A file the controller wrote
  is left byte-for-byte alone (checked over 58 controller files). An axis value written as a bare
  integer gets a warning, `tp.integerAxisValue`, whose quick fix formats the section.

### Notes
- **(2) Shifting positions is already there:** Offset Positions… in the TP editor's right-click
  menu shifts selected points by X/Y/Z/W/P/R, J or E amounts in each point's own user frame.
- **(3) Kinematics:** researched, not built. Where each brand keeps its model, and the suggested
  order to build it, are in `docs/KINEMATICS.md`.

## Unreleased - Sam's beta list 2 (started 2026-09-22)

Local only. Numbers refer to the items in "RUKUS VS Code Extension - Beta Issues (List 2)".

### Changed
- **(4) Version ids, second form - one shape for RUKUS and the extension.** A working build is
  `YY.MT.DDIII`: `26.91.21010` is September, type 1 (feature), started the 21st, issue #10. A
  release is `YY.M9.N`: `26.99.1` is September's first release. The type digit moved from RUKUS's
  fourth number into the second, so both products carry it in three numbers that all fit
  Windows' 65535 cap; type 9 puts a release above every working build of its month and below
  next month's. `npm run version:id` takes `--type` (or reads the branch prefix) and `--release`;
  `--decode` reads the new, the first (`26.9.21010`, `26.9.13026.1`) and the older forms. The
  release guard knows a release blocks the rest of its month. Walkthrough: `docs/VERSIONING.md`.
  This build is re-stamped `26.91.21010` (was `26.9.21010`).

### Added
- **RUKUS's write lock holds here, and every upload is in RUKUS's audit log.** A robot marked
  write-locked in RUKUS takes nothing from Upload Program or Live Edit, and the refusal is
  recorded. Every upload, sent or failed, appends a line to RUKUS's `WriteAuditLog.jsonl` in
  RUKUS's own record shape, so writes to a controller from either program are one record.
- **A link into the editor.** RUKUS's Cluster menu gains "Open Cluster in Robot Code", a
  `vscode://rukus-team.robot-code/cluster?name=<cluster>` link that makes the cluster the
  workspace, the same as clicking it in the RUKUS Clusters view; `/sync` re-reads the open cell.
  The extension wakes on a link (`onUri`) and only ever opens or re-reads from one.
- **Snapshot from Latest by default.** In a cluster workspace, Snapshot from Backup offers the
  robot's Latest backup outright; the list of other backups is one click further.
- **A fresh backup says so.** When RUKUS or its scheduler finishes a backup into the open
  cluster's Latest, the status bar says which robot landed and how many files, and the cell is
  re-read.
- **(3) Live edit on the robot** - the nearest thing to ABB's hot edit a FANUC controller
  allows from outside. **Ctrl+Alt+Shift+E** pairs the open program with a connected robot
  (one question, once); from then on **every save is sent** to the robot and replaces the
  program there, read back, and reported in the status bar. A `LIVE → S002R01` status bar item
  shows the pairing and stops it on click; disconnecting stops it too. What it cannot do, and
  says so: change a line of a program while the controller runs it - the controller refuses an
  upload of a selected or running program, so a save then is reported and not applied. Needs
  `robotCode.live.upload` on.
- **(8) Combine Programs…** (Ctrl+Alt+Shift+M, also on the Programs view): pick programs one
  at a time - the order picked is the order in the result - then a name. The parts follow each
  other under `!--- NAME ---` banners in one new program written next to the first, with
  labels renumbered in tens and positions carried on so nothing collides, every reference
  following, `/POS` blocks copied byte-for-byte. `END` inside a part is warned about;
  different DEFAULT_GROUP masks are refused. The originals are untouched.
- **(10) KAREL lint and Check Before Compile.** The Problems view now shows, before ktrans
  runs, what it will refuse and what it lets through: C-isms (`==`, `!=`, `&&`, `||`, `:=`,
  `++`, `//`, `ELSE IF`/`ELSEIF`), CONST/TYPE/VAR/ROUTINE after BEGIN, a directive after the
  declarations or inside a body, strings over 254 and `STRING[n]` outside 1..254, integers past
  32 bits, reserved words as names, a name declared twice in one scope, assignment to a
  constant, a call to a routine declared here with the wrong number of arguments, `RETURN`
  without a value in a function or with one in a procedure, a function that never returns a
  value, `MOVE` under `%NOLOCKGROUP`, and - as a hint - a program with no motion that could say
  `%NOLOCKGROUP`. `%COMMENT` past 16 characters is a warning (ktrans takes it; the pendant shows
  16). **Check Before Compile** (Ctrl+Alt+Shift+K) runs it with the one check that needs the
  disk - every `%INCLUDE` must exist - and gives a verdict, offering ktrans when clean. Rules
  are switched off by code in `robotCode.karel.diagnostics.lintIgnore`; the whole lint by
  `robotCode.karel.diagnostics.lint`. Measured against the 623 KAREL sources in the corpus:
  no rule reports an error on a program a controller ran. Two rules deliberately stand down
  on a `ROUTINE` line without its parameter list on that line, or declared `FROM` another
  program - the corpus has both spelled in ways the truth is elsewhere.
- **(11) KAREL hovers** for built-ins are laid out like the TP ones: a title saying statement
  or built-in (WRITE is a statement, not a routine), the signature as code with one parameter
  per line when there are several, the description as its own paragraph, the return type
  named. The old one ran the signature and the text together on one line.
- **(1, 5) RUKUS's clusters are the cells.** A new **RUKUS Clusters** view, first in the sidebar,
  lists the clusters straight out of RUKUS's data folder (`Documents\RUKUS\Clusters\*.json`, or a
  portable RUKUS's folder from its `RUKUS.portable` marker, or `robotCode.rukus.dataFolder`).
  **Click a cluster and it becomes the workspace**: its backup folder in RUKUS's store
  (`<backups root>\<cluster>`) is opened as the one workspace folder, and the cluster's robots
  are written into that folder's `.robocode-cell\cell.json` (name, address, FTP user, device),
  so the Controllers view has them and the Programs view shows the backups Latest first. Click
  another cluster and the workspace switches to it. RUKUS's files are watched: a robot added or
  changed in RUKUS reaches the open cell without a step; **Sync from RUKUS** does it on demand.
  FTP passwords, which RUKUS keeps in clear in the cluster file, are copied once into VS Code's
  secret storage when none is stored - never into cell.json. **Send Cell to RUKUS** goes the
  other way: the open cell's controllers into the cluster file, keeping every RUKUS-only field
  (KCL, passwords, notes, write lock) and never deleting a robot; RUKUS's own safety copy is made
  first. RUKUS is the store of record; the Initialize Cell Container wizard stays for a PC
  without RUKUS, and the view says so when RUKUS is not there.
  **Naming follows RUKUS (5):** the robot-folder template RUKUS is set to
  (`BackupRobotFolderTemplate` in its AppSettings) is what the wizard, the Backup view and the
  robot-name lookup read folder names with - any template, not just the two built-in presets -
  and **Download Backup from Robot** files its backup where RUKUS would: the robot's own archive
  `<cluster>\<robot>\<batch>\` named by RUKUS's batch template, with RUKUS's `rukus-backup.json`
  manifest inside, so RUKUS lists it as one of its own. Never into `Latest`, which is RUKUS's to
  rotate. The template resolver is checked against the cases in RUKUS's own
  `BackupNamingHelperTests`, so both sides produce the same names.
- **(2) Latest backup first.** The Programs, PC programs and Backup views list robot folders
  in backup-store order: RUKUS's `Latest` copies first, then the dated backups newest first
  (the date read from the robot folder's name in either preset, or from the batch folder above
  it), then anything undated by name. Each robot row says `· Latest` or its date. The new filter
  button on those views (`robotCode.views.latestBackupsOnly`) hides the dated copies and shows
  only Latest - and shows everything again in a workspace that has no Latest folder, so it can
  never empty the view.
- **(6) Fast download / upload of the open program, PG21-style.** In a local `.ls` with a robot
  connected: **Ctrl+Alt+Shift+D** downloads the robot's copy and replaces the local file in one
  go (the old text is kept in the history folder, and Ctrl+Z brings it back); **Ctrl+Alt+Shift+C**
  is "download and compare" - the existing Get Fresh Copy, which reads to a dated file and opens
  the diff before anything is replaced; **Ctrl+Alt+Shift+U** uploads. Upload is the first and
  only command that writes to a controller: the file goes over FTP (`STOR`) to the robot's
  device, the controller compiles it as it lands. It is guarded: the modal names robot, host,
  device and program and says what is replaced; a program the robot reports as running or paused
  is refused before anything is sent; every upload is logged in the Robots output; the program is
  read back once and the message says whether it came back identical. `robotCode.live.upload`
  (on) hides it. The mock robot in `npm run mock` takes `STOR` too, and refuses the running
  program with a 550, the way a controller does.
- **(9) Enter keeps you in the comment.** Enter at the end of a `!comment` line gives the next
  line as `  N:  ! ;` with the caret after the `!`; Enter at the end of an `--eg:` extended
  comment (or one of its `:` lines) gives a fresh `    :   ;` continuation and moves the ` ;` down
  onto it. Enter on a comment with nothing in it ends the run, so two Enters get you out. It
  reacts to the document changing, so Vim's `o` does the same as Enter. Off with
  `robotCode.tp.continueComments`.
- **(7) Extended comments at the pendant's width.** The renumber (and so auto-renumber, once
  the caret leaves the comment) re-wraps an `--eg:` comment with a line wider than **78
  columns** between words, the way the pendant's comment editor does: 65 characters after
  `--eg: ` on the first line, 71 after `:  ` on every continuation, the ` ;` on the last. A
  comment that grows takes more `:` lines, one that shrinks gives its spare lines back. A line
  over the width is underlined until then. `robotCode.tp.extendedCommentWidth` (0 = off).
  The number is measured, not from the manual: a ROBOGUIDE controller's own EXITZONE.LS, whose
  widest pendant-written line is exactly 78 and wraps wherever one more word would pass it. The
  list said 68; nothing on that controller wraps at 68, so it was not used. A comment the
  pendant wrote is never rewritten, and the controller loads wider lines without complaint
  (`test/fixtures-extended-comment.ls` has a 163-character one) - this is about what the
  pendant will show, not what the controller accepts.

## 26.91.21010 - 2026-09-21 - Sam's beta list (issue #10, 15 items)

Stamped `26.9.21010` on the 21st under the first form of the version id; re-stamped
`26.91.21010` on the 22nd when the type digit moved into the second number (see docs/VERSIONING.md).
Same work, same issue, same start day.

Issue #10, started 21 September. Local only so far: built and installed, not pushed or released.
It sits on the combined branch, so it also carries the containers work that was 26.9.2.

### Fixed
- **"Cartesian · UF2/UT2" written all over `/POS`** when a program was read from a controller
  (after `P[n]{`, after `GP1:`, inside `X = 914.9 … 96`). The parse cache was keyed by uri and
  document version, and a document that is closed and opened again starts over at version 1 -
  so a program re-read from the robot (or pulled over a closed file) was decorated at the line
  numbers of the text it USED to have. The entry is now dropped when the document closes, the
  line count and length are checked as well, and the label refuses to draw unless the text under
  it is the `P[` it was parsed from.
- **`PR[5:home:home]`**: a `J PR[5]` target is a motion target and a data reference, and two
  passes of the inlay-hint provider each drew its comment. One pass now.
- **Completing inside a bracket left `PR[1:home]]`** (the `]` the editor auto-closes was kept)
  and, when the index of an existing reference was retyped, `PR[2:pounce]:home]`. What is right
  of the caret up to the first `]` is replaced along with the rest.
- **Typing `PR` and taking the first suggestion wrote `PR[1,1]=0`.** The list was sorted by
  label, and a comma sorts before a bracket. It is now in table order, plainest first: `PR[]`,
  `PR[]=`, `PR[]=LPOS`, `PR[,]=`. Same for `R`.
- **A PR that no program assigns was reported as "read here but never written".** A position
  register is normally taught on the pendant, like a `P[n]`; the note (and the cross-reference
  report's finding) no longer applies to PR.
- **"12 s ago" never moved** - in the Controllers tree, on the robot page and on the status bar.
  The words are redrawn every 5 s from what is already cached. Nothing is read from the robot;
  the smoke test's zero-requests-while-idle check runs with it on.
- `tp.language-configuration.json` had `lineComment` as an array; VS Code takes one string and
  silently ignores anything else, so Add Line Comment did nothing. Back to `//` (the `!`
  highlighting from #3 is in the grammar and is not affected).

### Added
- **Read-only files look and act read-only.** In a file on a controller the TP menu keeps only
  what works without editing (flow, call graph, compare positions, copy without positions);
  everything that edits is hidden, and the editing shortcuts are off. The tab, the Files row and
  the Explorer entry carry a colour and an `RO` badge (`robotCode.live.markReadOnlyFiles`,
  colour `robotCode.readOnlyFile`).
- **Download** (Ctrl+Alt+W): right-click a file under Files, a tab, the editor or the Explorer,
  or use the icon on the row - one read of that one file, saved where you say, offered to open.
- **New TP Program asks what the pendant's DETAIL screen asks**: type (TP program / Macro /
  Cond), group mask, write protect. A **+** on the Programs section starts it (Ctrl+Alt+N).
  A Cond program gets `*,*,*,*,*` without being asked.
- **A comment line longer than 32 characters is underlined** from the 33rd character
  (`robotCode.tp.diagnostics.commentLength`, 0 = off). 32 is measured, not assumed: the longest
  of 26,157 `!` comments in the real backup store is exactly 32. `--eg:` comments and `//`
  remarks are not measured.
- **Completion past the start of a line**: `R[1]=PR`, `IF DI`, `WAIT (F` offer the data kinds
  (the bracket opens with the register list already up), and the tail of a motion line offers
  `FINE`, `CNT`, `ACC`, `Offset,PR[]`, `Tool_Offset,PR[]`, `Skip,LBL[]`. Never inside a
  comment, a remark, a string or a bracket's `:comment`.
- **What Can I Do Here?** (Ctrl+Alt+H, and a **?** on the Programs and Controllers sections):
  one picker with every feature grouped by what you are trying to do, each with its shortcut.
  A test holds the grouping against `package.json`, so a new command cannot go unlisted.
- **15 more keyboard shortcuts** - `docs/KEYBOARD-AND-VIM.md` has the table and a ready-made
  block of leader mappings for the Vim extension.
- **File icons on by default, `.ls` and `.txt` included.** A language icon is beaten by the
  active theme's own extension table - Seti and vscode-icons both map `.ls` to LiveScript - and
  no language may claim `.txt`. So the extension now ships the **Robot Code** file icon theme:
  Seti (vendored under `media/seti`, MIT) with every FANUC type written over it, so no other file
  loses its icon. The first time the extension runs it switches `workbench.iconTheme` to it.
  `robotCode.fileIcons.enabled` (default on) turns that off and puts the previous theme back;
  a theme you pick yourself afterwards is left alone. `TXT` is grey, theme only, no language.

### Changed
- The sidebar section **TP programs** is **Programs**.

### The linter question
There is one: `src/fanuc/tp/diagnostics.ts`, 22 rules with this one (labels, positions, line
numbers, terminators, IF/FOR blocks, speeds, CNT before an operation, cross-program register
use, missing programs and macros, payload schedules, comment mismatches, comment length), plus
`findUndeclared` for KAREL. Each rule has a `tp.*` code and most have a setting.

### Tests
- `test/betaIssues.test.ts`, 48 checks, all synthetic. Unit total 1512.

## 26.9.19007 - 2026-09-19 - version ids (issue #7)

**A version is a version id from here on: `YY.M.DDIII`.** The year and month the work started,
then the start day and the issue number run together (`day * 1000 + issue`). This one,
`26.9.19007`, is issue #7, started on 19 September 2026. It replaces the build counter
(`YY.M.N`, 26.9.1), and every id reads as newer than 26.9.1 and 0.12.16. **`docs/VERSIONING.md`
is the walkthrough**: reading an id, making one, the rules, and what to do when the release
script says the number is not higher.

Sam asked for a version that says what the work was - year, month, change type, issue, start
day, run together as `26.9.0102614`. That exact shape cannot be used: a leading zero is not
valid semver, RUKUS cannot compile a version part past 65535, and with the type in front every
bug fix would outrank every feature. He picked the reordered form. RUKUS carries a fourth number
for the change type (`26.9.13026.1`); this extension cannot, because semver has three.

### Changed
- **`npm run version:id`** replaces `npm run version:date`. It takes the issue from the `#7` in
  the branch name and the start date from the branch's first commit that `main` does not have,
  and changes the one `"version"` line in `package.json`. `-- --show` only looks; `--issue` and
  `--start` override; `--decode` reads an id back in words, RUKUS's four-number ones included.
- **`npm run release` refuses a version that is not higher than every released tag.** RUKUS only
  installs a bundled extension that is newer, and an id is ordered by the day the work
  *started*, not the day it ships - so work that starts early and ships late comes out lower.
  The message carries the fix: re-stamp with today's date.

### Tests
- `test/versionId.test.ts`: making, reading and ordering ids; that every id is valid semver and
  `26.9.0102614` is not; that 26.9.1 is recognised as the old form, not misread; and the one
  thing the scheme does not promise, start-day order, written down as a test.

The open branches pick up their own ids when they are next touched: the containers work (#1)
would be `26.9.18001`, the smoke fixes (#5) `26.9.19005`.

## Unreleased - file icons, second pass: letters only, and every file type

Sam, on the first set: *"the icons for the file types are incomplete ... and can we just have
the name - if it's say .VA it just shows a purple VA, not a box or anything, just a big VA."*

### Changed
- **The icon is the extension in big coloured letters, and nothing else.** No tile, no outline,
  no folded corner: at 16 px the tile took the room the letters needed. The colour is still the
  family. **A compiled or binary file is underlined**; that replaces the outlined tile. Two
  letters and three are fitted to the same width and height, so a column of them lines up.
  Every icon has its own darker light-theme drawing.
- **Controller data is purple** (`.va` `.dt` `.vr` `.sv` `.df`), so diagnostics moved to red.

### Added
- **Eight more file types**, from a count of a real backup store where six of them had no
  icon: `.cam` (277 files), `.df` (246), `.stm` (127), `.vd` and `.vda` (94 each), `.pmc` (42),
  plus the KAREL dictionary sources `.utx` and `.ftx`. iRVision files are orange. Twenty types
  in all. Generic files (`.xml` `.txt` `.zip` `.gif` `.dat`) are left to your icon theme.
- **One table drives everything**: `FILE_ICONS` in `scripts/make-file-icons.mjs` now also
  yields the `package.json` languages, grammars and activation events
  (`scripts/sync-file-icon-manifest.mjs`), and the tests fail if any of the three drifts.

If an old icon still shows after updating, run *Developer: Reload Window*.

## Unreleased - containers meet RUKUS's backup layout

RUKUS keeps a backup store - `<cluster>\Latest\<robot folder>` for each robot's newest backup,
`<cluster>\<robot name>\<batch>` for its older ones, `.incoming` while one downloads - and a
container lives in a working tree. The two never collide, but nothing connected them either.

### Fixed
- **Initialize Robot Container no longer ticks RUKUS backups as working program folders.** The
  wizard left a folder out only when it was called `backups`, `archive` or `1_MD`, so RUKUS's
  own names - `Latest`, `2026-09-12_14-30`, `S002R01_(MD)_260912` - all came up ticked, and a
  container made inside a RUKUS tree indexed the backups as editable programs: the one thing
  the feature exists to prevent. A folder is left out now when its name says backup (those,
  any date stamp, a robot backup folder in either RUKUS naming preset) **or when it holds
  one**, whatever it is called - including a robot's archive folder that contains nothing but
  batches. Each says `looks like a backup - left out`, and one click puts it back.
- **Ticking a folder by hand in that wizard now works.** The list returned the folders the
  user ended up with, and the code filtered them by their *initial* tick again, so a folder
  ticked by hand was silently dropped.
- **Backups named with a teammate's RUKUS preset are read.** `S002R01_MD_2026-09-12` came
  back whole as the robot's name, so those datasets were labelled with the folder name and
  matched no robot. Both presets read as `S002R01` now; a batch folder (`2026-09-12_14-30`)
  and a robot really called `LINE_2026` keep their names.

### Added
- **Snapshot from Backup Folder finds this robot's backups itself.** RUKUS puts a robot's
  *current* backup in `<cluster>\Latest`, beside the robot's archive folder rather than in it,
  so a container could not find it and you had to browse. The command now lists what it finds
  under the workspace, under `robotCode.data.backupFolders` and in the robot folder's own dated
  archives - **Latest first, then newest by date** - matched on `robot.json`'s name and the
  folder's. Browse is still there. A half-written `.incoming` download is never offered, nor
  the container's own snapshot, nor another robot's backup (`R1` never matches `R10`).
  Archived `.zip` batches are not opened.

## Unreleased - file icons; containers hardening

### Added
- **An icon for every FANUC file type**, in the Explorer, on editor tabs and in Quick Open:
  `.ls` `.tp` `.kl` `.pc` `.cm` `.cf` `.va` `.dt` `.vr` `.sv` `.dg` `.io`. They use
  `contributes.languages[].icon`, not a file icon theme, so they work with whatever theme is
  active and no other file loses its icon. One rule for the set: the letters are the extension,
  the colour is the family (the sidebar's own amber / blue / teal / grey, plus violet for
  diagnostics and green for I/O), a solid tile is readable ASCII and an outlined tile with a
  folded corner is compiled or binary. Outlined icons have their own light-theme stroke.
  Generated by `scripts/make-file-icons.mjs`; the test fails if a committed icon differs.
- To carry an icon each, every file type is its own language id: `fanuc-va` was split into
  `fanuc-va` / `fanuc-dt` / `fanuc-dg` / `fanuc-io`, `fanuc-cm` into `fanuc-cm` / `fanuc-cf`, and
  the binaries got `fanuc-tp-binary` / `fanuc-pc` / `fanuc-vr` / `fanuc-sv`. Same grammar, same
  hovers and completion. `.sv` is matched by file name, so SystemVerilog is left alone. A
  binary language never activates the extension. *A `"[fanuc-va]"` settings block no longer
  reaches `.dt` / `.dg` / `.io` files.*

### Changed (containers hardening)
- **The working-vs-snapshot line count no longer melts on a big program.** It filled a
  table of (lines x lines): 60 ms and 18 MB at 3000 lines, 380 ms and 128 MB at 8000, for every
  modified program on every tree refresh. It now works from the shortest edit distance, in time
  proportional to the size of the *change*; same numbers, checked against the old table on 460
  cases. Two copies with more than 4000 differing lines read `4000+`. Counts are cached.
- The index kept a normalized copy of **every** program's text. Only a program under a robot
  marker has a snapshot to be compared with; it is dropped everywhere else.
- **A failed snapshot swap can no longer cost you the snapshot.** The old one was deleted
  before the new one was renamed into place. It is moved aside first and put back on failure.
- **Snapshot from Backup Folder no longer freezes VS Code.** The copy was synchronous under a
  progress notification that could not move; it is asynchronous and reports as it goes.
- The container `.gitignore` also keeps out `snapshot.json` - it names a local path or the
  robot's address, and describes a snapshot a colleague who clones does not have - and the
  temp / moved-aside folders. An existing file gains the missing lines; yours are kept.
- `test/fixtures-cell` register files are in the controller's real format (they had no
  `$NUMREG` header, so the parser read nothing from them). A launch configuration for the
  fixture cell that works on any machine.

### Fixed
- `npm run package` stopped on a relative link in the README; `npm run install-local` broke on
  a repo path with a space in it.

## Unreleased - containers fixes from the first smoke test of the feature

Found by `npm run smoke:containers` (new): the standard smoke suite had no containers checks,
so this one drives the feature in a real VS Code host against a copy of `test/fixtures-cell`.
27 checks; these three failed and are fixed.

### Fixed
- **Go to Symbol in Workspace no longer offers the snapshot copy of a program.** A snapshot
  copy is indexed so CALLs to it resolve, but it is reference-only; it was listed next to the
  working program of the same name, indistinguishable from it and one Enter from being edited.
- **Diff Working Copy with Snapshot was back to front.** The working copy was on the left and
  the snapshot on the right, so a line added in the working copy read as a deletion. The
  snapshot is the original now, the working copy the modified side.
- **Editing `robot.json` or `cell.json` takes effect without a manual Refresh.** A change was
  only noticed when the *set of marker folders* changed, so a different `programs` list, a new
  `exclude`, another `controller`, or a controller's host changed nothing until Refresh.

### Tests
- `npm run smoke:containers` (`test/integrationContainers.js`, `test/runContainersSmoke.mjs`):
  the partition (working / snapshot / excluded / unmanaged), the differs lens and its line
  count, the data source (register comments come from the snapshot, never the backup beside
  it), the diff, re-partitioning on a `robot.json` edit, and that opening a file does not
  smuggle its folder past the partition. It writes register files in the controller's real
  format: `test/fixtures-cell/**/numreg.va` has no `$NUMREG` header, so the parser reads
  nothing from it.

## Unreleased - fixes from the 26.9.1 smoke pass (issue #5)

No version number yet: 26.9.2 is taken by the containers branch, so this gets its number
when it is merged.

### Fixed
- **Compare Positions: W, P and R are compared the short way round.** The controller reports
  orientation in (-180, 180], so a tool pointing near straight back reads `179.990` one day
  and `-179.990` the next. That is a 0.02 degree touch-up and the report now says so; it used
  to say **-359.980, moved**. Only the orientation of a cartesian point wraps - a joint value
  or an extended axis is real travel and is still subtracted plainly.
- Compare Positions: `CONFIG` that differs only in spacing (`'N U T, 0, 0, 0'` /
  `'N U T,0,0,0'`) is no longer flagged as a configuration change.
- Compare Positions: a `|` in a position comment no longer breaks the report's table.
- **Programs Never Called: a program's call to itself is not a caller.** A loop that
  re-enters itself and that nothing else starts is now listed; a recursive program that
  something else calls is still counted as used.
- New TP Program: a double quote in the program comment is refused at the prompt (and
  replaced if it arrives any other way). It used to write `COMMENT = "say "hi"";`, which
  the controller will not load.

### Tests
- `test/issue5.test.ts`: all of the above, synthetic, so none of it depends on
  reference-backup being on the machine.
- **The frame convention is pinned.** The `Rz(R) . Ry(P) . Rx(W)` measurement needs real
  non-identity CURPOS readings, and the reference backup's one reading sits in an identity
  frame, so a default run measured it against nothing and still passed. There is now a
  longhand composition and its numbers that fail if the ordering is ever changed, a check
  that the pin can tell orderings apart (the alternative lands over 10 mm away), and a NOTE
  line in the run whenever zero real readings were available.
- **And measured, permanently.** Two real readings taken over HTTP from ROBOGUIDE virtual
  controllers on 2026-09-19 (S002R07 in UF2, S002R03 in UF11) are recorded in the test:
  user frame to world lands within 0.022 mm and 0.01 degrees of what the controller itself
  reports, and the same readings reject the Rx.Ry.Rz ordering. Three more robots in that
  cell sat in an identity frame and are left out, because an identity frame proves nothing.
## 26.9.2 - 2026-09-19 - per-robot containers (.robocode)

Structured multi-robot workspaces: working programs in one place, dated backup archives in
another. See `docs/design-robocode-containers.md` for the design discussion and
`docs/ROADMAP.md` Phase 4.

### Added
- **Per-robot containers** (`.robocode-robot/`): a `robot.json` declaration makes a folder
  one robot's area. Working program folders (declared, or every subfolder by default) are
  the editable set; a `snapshot/` holding a complete verbatim robot backup is the robot's
  single data source; everything else under the robot folder — dated backups,
  `.robot-history/` — is invisible to the extension. Workspaces without markers behave
  exactly as before. An optional `.robocode-cell/cell.json` names the cell and is the
  future home for workspace conventions.
- **Snapshot commands**: *Snapshot from Backup Folder…* (wholesale atomic copy of one of
  your dated archives) and *Snapshot from Robot…* (everything listed on a connected
  controller, over the existing FTP/HTTP machinery). Both replace the snapshot wholesale
  and record provenance in `snapshot.json` — date, source, file count, and the
  controller's name, version and F number when it can be read.
- **Initialize Robot Container…** wizard: folder → robot name → working program folders
  (backup-looking subfolders unchecked by default) → git hygiene (writes
  `.robocode-robot/.gitignore` with `snapshot/`, remembered via
  `robotCode.containers.gitignoreSnapshot`) → offers the first snapshot.
- **Which version is where**: every working program carries its status against the
  snapshot — `= snapshot 2026-09-15` / `≠ snapshot · 3 lines` / `not in snapshot` — in the
  TP and PC program trees, plus a `differs from snapshot` CodeLens on the file
  (`robotCode.containers.snapshotCodeLens`). The diff is normalized: line numbers,
  terminators and LINE_COUNT are ignored, so a renumber-only change reads as identical
  and one inserted line shows as one line, not a cascade of renumbered lines.
- **Snapshot programs are reference-indexed**: CALLs to programs that exist only on the
  controller resolve, cross-references see the whole robot, but snapshot copies never
  appear as editable rows and lose to working copies of the same name everywhere
  (resolution, callers, comment tallies, findings — a working copy and its snapshot copy
  are one program, never two).
- The Backup view shows one row per robot — snapshot date and source, TP/PC counts, a
  re-snapshot button, and "N only on robot" for programs that exist in the snapshot but
  not in any working folder. The status bar shows the snapshot's provenance date.

## 26.9.1 - 2026-09-16 - date-based versions; position diff, frames, comment pull, dead programs, templates

**Versions are dates from here on** (Sam: "do date way"): `YY.M.N` - two-digit year, month,
and the build number within that month. 26.9.1 is the first build of September 2026; the next
is 26.9.2; October starts at 26.10.1. `npm run version:date` works out the next number from the
tags and the .vsix files already made. It replaces 0.12.16 (and the never-released local
0.13.0); RUKUS compares the numbers numerically, so it reads as newer.

Sam picked everything on the day's list except sending programs to the robot and the
real-cell verification. Built and installed locally; not released yet.

### Added
- **Compare Positions With…** (FANUC TP menu): the open program against another copy - every
  other backup's copy of the same name is offered first, then any file. One row per P[n]
  with the delta per axis (X Y Z W P R, or J1..J9, plus extended axes), the cartesian
  distance where both points are cartesian in the same UF, and flags for moved / added /
  removed / frame changed / config changed / joint-vs-cartesian. Changed rows first.
- **Frames**: hover on `UFRAME_NUM=3`, `UTOOL_NUM=2`, `UFRAME[3]`, `UTOOL[2]` and on a
  /POS block's `UF : 3, UT : 2` shows that frame's X Y Z W P R from sysframe.va, says
  which frame was selected when the backup was taken, and warns on an all-zeros frame. The
  Data section gains **User frames** and **Tool frames** groups (set or selected frames
  only); the register table gains UF and UT tabs.
- **Sync Inline Comments from Controller…** (FANUC TP menu): every register / I/O / PR
  reference whose inline comment differs from the controller's - the same rule as the
  `tp.commentMismatch` diagnostic - in this file or in every program of the backup, shown
  first (counts per kind, examples), applied as one undo per file. The push direction
  (writing comments TO the controller) is not built: it needs KCL syntax nobody has verified
  on a real cell; the module header says what is needed.
- **Report: Programs Never Called** (TP programs view title, and the palette): programs no
  program calls, minus the entry points a controller starts on its own (macro-table targets,
  `PNSnnnn` / `RSRnnnn` / `STYLEnn`, `MAIN*`), each with what it calls in turn so a dead
  cluster is visible. The caveats come first: condition handlers, KAREL CALL_PROG strings,
  PLC-selected programs and the RSR/PNS tables in sysvars.va are not checked.
- **Program templates** (`robotCode.tp.programTemplates`): New TP Program… offers a body
  template after the header; **Insert Program Template at Cursor…** drops one into an open
  program. Two ship: *Empty* and *Main loop* (banner, `UFRAME_NUM` / `UTOOL_NUM` asked once,
  `LBL[10:MAIN LOOP]`, a comment where the cycle goes, `JMP LBL[10]`). Same `${FIELD}`
  placeholders as header templates.

### Fixed
- Numberless lines (`     :  R[1]=1`) are coloured like any instruction: comments, remarks
  and motion keywords included.
- Every counted line now carries its position in the controller's count whether or not
  the number is written on it, so a program in a numberless style still has every line in
  the flow graph, in extract / inline, in the backup diff and in folding, numbered by count.

## 0.12.16 - 2026-09-16 - `none` keeps the colon too

- `number: none` writes `    :  R[1]=1` - the indent, the colon, and the body with its own
  spacing; only the digits are gone. A blank line keeps its `    :` so it still counts.

## 0.12.15 - 2026-09-16 - the numberless style keeps its colon; licence

- **`number: spaces` keeps the colon**: `     :  R[1]=1` - the digits become spaces, the `:`
  stays, the instruction column does not move. That line is what the controller writes for the
  second half of a circular move, so the parser now decides by context: a `:` line continues
  the line above only when that line left something to continue (a `C` / `A` move or an
  extended comment without its terminator); any other `:` line is an instruction without its
  number - counted, parsed, numbered back by *Apply Controller Numbering*. Checked against
  every program on this PC: no real continuation is classified differently.
- LICENSE is now held by RUKUS Team.

## 0.12.14 - 2026-09-16 - custom touches only what you type; one-shot restyles; published by RUKUS Team

- **Custom mode no longer rewrites the program.** Switching `robotCode.tp.autoRenumber` to
  `custom` used to restyle every line on the next keystroke. Now only the lines you type or
  paste get the custom style; numbered lines and continuations are left exactly as they are.
- **Three one-shot commands** on the FANUC TP menu, each on the whole program or on the
  selected lines when there is a selection: **Renumber Lines to 1:**, **Apply Custom Line
  Style** and **Apply Controller Numbering**. These are the only things that rewrite existing
  numbering on purpose. *Renumber Lines* (Ctrl+Alt+R) is the controller format regardless
  of mode.
- **Publisher is now `rukus-team`** (was `sam-martinez`), author *RUKUS Team*. The extension id
  RUKUS detects by is therefore `rukus-team.robot-code`; RUKUS's `VsCodeService` and its tests
  were changed with it. **On a PC that has the old id installed, uninstall it first**
  (`code --uninstall-extension sam-martinez.robot-code`) or VS Code runs both.

## 0.12.13 - 2026-09-16 - Enter inside brackets, suggestions everywhere on a TP line, 1: on every line

- **Enter pressed inside `DI[|]` no longer strands `]) ;` on its own line.** VS Code's bracket
  rule turns that Enter into three lines; the instruction is put back together on its own
  line and the caret goes to a fresh scaffolded line below, as if Enter had been pressed at
  the end. (Sam's screenshot, 0.12.12.)
- **Suggestions pop up as you type anywhere on a TP line.** VS Code keeps quick suggestions off
  inside anything the grammar calls a comment or a string, and the register comment inside
  `R[1:Speed]` is one, so typing there gave nothing until `[` or `:`. The extension now
  turns quick suggestions on for TP in every scope, and snippets no longer block them.
  Word-based suggestions (random words from the file) are off for TP.
- `robotCode.tp.customRenumber.number` gained **`ones`**: `1:` on every line, the number as a
  marker rather than a count. `LINE_COUNT` still counts the lines.

## 0.12.12 - 2026-09-16 - custom style can leave the number out; IF snippets under `if`

- The four IF snippets (IF…THEN…ENDIF, IF…THEN…ELSE…ENDIF, IF…JMP, IF…CALL) now also answer to
  the prefix `if`, so typing `IF` lists all of them; the old `ifthen` / `ifelse` / `ifjmp` /
  `ifcall` prefixes still work. FOR and SELECT gained `for endfor` and `select case`.
- **`robotCode.tp.customRenumber.number`**: `show` (default), `spaces` or `none`. `spaces` writes
  spaces where the number and colon would have been, so the instruction column does not move:
  `        R[1]=1`. `none` writes only the indent: `    R[1]=1`. Numbered lines lose their
  numbers on the next renumber; a blank line stays blank; `LINE_COUNT` still counts every
  line. Set the mode back to `on` and run *Renumber TP Lines* to put the numbers back. The
  program flow graph and the "line 23" captions use the number written on the line, so
  without numbers they fall back to the document line.

## 0.12.11 - 2026-09-16 - auto-renumber: on, off, or your own style

- **`robotCode.tp.autoRenumber` is now `on`, `off` or `custom`** (`true` / `false` in an older
  settings file still read as on / off). *Toggle Auto-Renumber* cycles through the three and
  the status-bar tooltip says which is active. `on` writes the controller's format as before.
  `custom` writes the style in **`robotCode.tp.customRenumber`** - by default four spaces, the
  number as it is, a colon and no ` ;` added: `    12:  R[1]=1`. A terminator already on the
  line is kept in every mode, and a blank line gets no `   ;` scaffold in custom. *Renumber TP
  Lines* and *Format Document* follow the same setting, so switching back to `on` and
  renumbering restores the controller's four-wide field and terminators.

## 0.12.10 - 2026-09-16 - Dark defines its chart colours too

- *Robot Code Dark* now sets the same nine `charts.*` / `terminal.ansiCyan` colours from its
  own palette (amber, blue, red, purple, green, teal) instead of VS Code's defaults, so the
  call-target tints and sidebar icons match the theme the way the other three do.

## 0.12.9 - 2026-09-16 - call targets are not washed out on a light background

- The editor tints a `CALL` / `RUN` / macro name by what it resolves to, and the sidebar
  icons use the same colours - all through VS Code's `charts.*` theme colours, whose defaults
  are one orange and one blue for every background. On *Robot Code Light* that amber read as
  washed out (Sam, after 0.12.8). The three new themes now define those colours for their own
  background: a deeper amber, blue, red, purple, green and teal on Light; brighter ones on High
  Contrast; darker ones on Light High Contrast. Dark keeps VS Code's defaults, which it was
  designed around.

## 0.12.8 - 2026-09-16 - the grammar works again; themes; the Files panel shows programs

A review of everything since 0.10.1 (three reviewers over the 0.11.0-0.12.7 diff, then the
suites), and the two things asked for on the day.

### Fixed
- **Syntax colouring was broken in every release since 0.11.0.** Eight rules in the TP grammar
  had lost their backslashes on the way into the file (`\\s*` became `s*`, `\\b` became a
  backspace byte). Three of them did not compile at all, so VS Code threw on every `R[…]` /
  `DI[…]` bracket and every `/POS` block; the other five could never match, so `--eg`
  comments, continuation lines and `UF : F` were never coloured. Sam found and
  fixed the same eight rules by hand on GitHub the same afternoon (one `\s*` in the I/O
  rule was still missing its backslash; merged, that one restored too). Nothing tested the
  grammar - `parseTp` never reads it. Now `npm test` compiles every regex of every grammar under the
  same Oniguruma VS Code uses and tokenises the fixtures, checking the scopes each changelog
  entry named (`vscode-oniguruma` and `vscode-textmate` as dev dependencies; the `.vsix` is
  unchanged).
- **Download Backup: one slow file ended the whole run.** The control socket's timeout is an
  idle timer, and the control channel is idle by design for the length of a data transfer -
  a big `.va` over a slow plant link tripped it and every remaining file was abandoned. The
  timer now runs only while a reply is owed.
- **Download Backup: a dropped data connection put the session out of step.** The server's
  `426` for the failed transfer was left in the stream and answered the next `PASV`, whose
  `227` answered the next `RETR`, and so on down the list. The completion reply is consumed
  whether the data side succeeded or not; the file is reported and the run goes on. A data
  socket that times out now fails the file instead of handing over the half it had. The mock
  robot serves a slow file and a reset file so both stay tested.
- **Teach from Robot with a file from S002R05 open and only S002R01 connected read S002R01**
  without saying so. The one connected robot is now the answer only when the file does not
  name a different one; otherwise the pick shows every robot, the file's own first, and says
  which are connected.
- **Ctrl+click in a robot file could open another robot's backup copy** before that robot's
  device had been listed. Navigation now holds back on the same condition the diagnostics
  already did.
- **Opening one program out of a 5,000-file network dump indexed the whole dump** - the
  folder-on-open index now honours `robotCode.data.maxFiles` like the full scan.
- **`$X[2].$F` hovered with older text than `$X[1].$F`.** The manual importers describe the
  variable on its element-1 spelling; the lookup now prefers that spelling. The bundled
  reference keeps one row per variable instead of one per array element: 9,158 rows instead
  of 55,967, 1.3 MB instead of 5.9 MB, and the `.vsix` drops from 661 KB to 477 KB.
- **Extract Program cut a circular move at the selection edge** - stopping just short of the
  continuation line, or starting on it, produced a one-point circular move and an orphan `:`
  line. Both are refused with a message that says which line to include.
- Flow graph: a program whose first block is a `FOR` lost its banner. Terminator check: two
  adjacent one-line `--eg` comments, the first unterminated, were not reported. Status bar:
  two payload schedules at the same mass are listed as "PAYLOAD 1 or 3" instead of naming the
  first. PC programs header counted one `MOV_HOME.pc` across two backups while the rows showed
  two. A robot device group no longer gets a `file:///fanuc:/…` resource URI.

### Added
- **Three more themes**: *Robot Code Light*, *Robot Code High Contrast* and *Robot Code Light
  High Contrast* - the same forty-four scopes as Dark, each colour re-tuned for its
  background. All four now colour untaught position fields and V8.30 I/O state segments.
- **The Files panel under a robot shows programs only**: every `.ls`, and a `.tp` only where no
  `.ls` of that name is on the device. The filter icon on the panel header flips to every file
  (`robotCode.live.filesShow`). Display only - the full listing still resolves CALLs and feeds
  Download Backup. The **TP programs** section does the same on disk: one row per program
  name per robot, the `.tp` only where the `.ls` is missing.
- **`npm run release`** (`scripts/release.mjs`): tags the version, pushes, creates the GitHub
  release with the `.vsix` attached, and bundles the same file into the RUKUS checkout as
  `Assets/VSCode/robot-code.vsix` with a commit staged by name - the two places the `.vsix` is
  kept, since it is not in this repo's history.

## 0.12.7 - 2026-09-15 - programs resolve from where the file is

- **A CALL is resolved from where the file you are in actually lives.** A program opened
  off a controller (`fanuc://robot/MD/X.LS`) looks for its CALL / RUN / macro targets on
  that controller's device - the listing the Files panel already made - so
  `APERA_BIN_OFFSET1` is found on the robot instead of being reported missing because no
  folder on disk has it. Ctrl+click opens the target from the robot; the hover says which
  robot and device it is on. When the robot has a copy AND a backup on disk has one, the
  robot's copy wins for a robot file. "Not found" is only said once the device has been
  listed; before that the honest answer is nothing.
- Programs opened off a robot are indexed from their own text (no extra read), so their
  callers and calls are known and they group under the robot in the Programs sections.
- **A local file outside the workspace and the backup folders indexes its own folder** on
  open, so its neighbours resolve too.
- **Cross-Reference Report** takes the robot of the file you are in instead of asking, and
  never offers a robot's opened files as a "folder" unless you are in one of them.
- **Teach Position from Current Position… is always on the menu**, first, ahead of *Teach
  Position from PR[n]…* It used to be hidden until VS Code had a robot connected, so the
  PR[n] variant was all most people saw. With nothing connected it now offers to connect
  (a file opened off a robot picks that robot), then asks cartesian/joint and which UF/UT.
- **Updating in place no longer throws three "No view is registered" errors**: sections the
  running manifest does not know yet are skipped and one message offers Reload Window.

## 0.12.6 - 2026-09-15 - read against a V8.30 controller

A full pull off a V8.30 SpotTool+ virtual controller (379 files, one FTP session, 45 s) run
through every parser. Everything read - registers, I/O comments, macros, frames, payloads,
CURPOS/PRGSTATE/IOSTATE/VERSION, 89 programs with zero renumber changes - and three things
V8.30 writes differently were found and handled:

- **`DI[45:OFF:BIN 1 TRIG]` is the format, not an oddity.** V8.30 exports every I/O reference
  with its state at export time as a middle segment (`ON`, `OFF`, a number, or `*` for not
  connected) - 468 of them in one backup. That is now a field on the reference: the hover
  says "Listing state: OFF - what the point was when this .ls was exported, not what it is
  now", the grammar colours it, and nothing warns about it. A middle segment that is NOT one
  of those still goes through the general fallback.
- **Untaught positions are recognised.** V8.30 writes `UF : F, UT : F` and `X = ********`
  for a block that was never taught. The hover and outline say "untaught", every motion to
  one gets a warning ("the controller faults when this line runs"), and *Teach Position from
  Robot* rebuilds the block from the reading instead of refusing for want of numbers.
- **Hover docs** for `R[R[n]]=` (indirect assignment), `PR[i,j]=` (element assignment) and
  `TOOL_OFFSET CONDITION`.
- Three of the 8.30 programs are permanent test fixtures (`test/fixtures-v830`), and the
  corpus test's exact `sysframe.va` values are checked only on the S002R01 backup they
  belong to.

## 0.12.5 - 2026-09-15 - flow labels stop piling up; a comment titles one block

- **Edge labels no longer overlap.** The TRUE and FALSE labels of a branch were drawn at the
  same point of two edges leaving the same node, one on top of the other and over the box
  below. Labels of the edges leaving a node now stack under it, each on its own curve, and
  the layout leaves that much room before the next row. Box width cap raised so a long IF
  line is not cut off.
- **A comment titles the block after it, not every block after it.** `!Set Robot
  UFRAME/UTOOL` stayed armed until the next comment, so every later block wore that title.
- **Enter before the ` ;` of a blank numbered line** (`  21:   ;`) is healed like any other:
  the terminator goes back, the new line is scaffolded. It was skipped because the line
  above had nothing after its colon.

## 0.12.4 - 2026-09-15 - every system variable says something, and says what kind of something

- **Two more FANUC manuals merged into the reference**, in order of authority: the R-30iA
  *Software Reference Manual* (MARACSSRF03061E Rev F, V7.20+) - 2,797 paths with FANUC's
  Name and Description, the modern successor of the R-J3 listing - and, on top of it,
  Appendix C of the R-30iB Plus *Operator's Manual* (B-83284EN/09), the newest text for the
  283 everyday variables it covers. Importers: `scripts/import-sysvar-swref.mjs` and
  `scripts/import-sysvar-handling-tool.mjs`.
- The system variables no manual describes now get a description **guessed from the
  name** - the parent structure's documented name, then the field's words with FANUC's
  abbreviations expanded (`$SCR_GRP[1].$M_POS_ENB` → "Group System Configuration Record —
  machine position enable"). Every one is marked `inferred`: the hover adds "_Inferred from
  the name — no manual describes this one yet_", completion says "(inferred from the name)",
  and manual entries sort ahead of guesses. RUKUS carries the same rows with `source:
  "inferred"`, its existing convention. The whole reference is now bundled, so a PC without
  RUKUS gets the guesses too.

## 0.12.3 - 2026-09-15 - the customer header follows its guide

- The header template for **a customer TP standard** now matches that standard's programming
  guide instead of a guess: a 32-star banner, what the program does, an empty
  comment line, `NOTE: This program has <groups> motion`, and the banner again. No
  author/date/rev lines - the customer standard's programs do not carry them. OEM Style A and OEM Style B remain
  starting points to edit until their guides are to hand.

## 0.12.2 - 2026-09-15 - FANUC's own words on 1,300 more system variables

- The system-variable reference now carries the descriptions from FANUC's *System Variable
  Listing* (the R-J3 Software Reference Manual, MARS35GEN09801E): every entry's Name and
  Description, with type and access. `scripts/import-sysvar-manual.mjs` reads the listing's
  text and merges it into RUKUS's `SysVarsReference.json` - filling empty descriptions,
  replacing inferred ones, keeping hand-written ones - and **adds the 1,212 paths the
  controller capture never had**, `$DMR_GRP`, `$MNUFRAME`, the `$SCR_GRP` fields among them.
  Bundled subset: 5,378 entries, 5,153 described (was 3,874). Hover `$MOR_GRP[1].$CURRENTLINE`
  and read "Current Line Number — The line number in the source program that generated the
  current or last motion…".

## 0.12.1 - 2026-09-15 - extract keeps the whole move; the banner reaches the graph

- **Extract / Inline carry continuation lines.** The second half of a circular move (and the
  later lines of a `--eg` comment) went missing from an extracted program, leaving `C P[1]`
  arriving nowhere. They travel with their line now, unnumbered as the controller writes them,
  with the terminator on the last line of the group.
- **Position renumbering no longer swaps points back.** Extract applied its index map one
  entry at a time, so when the map swapped two indices a reference was renumbered twice and
  landed on its original number - an extracted circular move had the same point at both ends.
  One pass now; inline's label and position maps got the same fix.
- **The flow graph shows the program's banner.** Comments ahead of the first block used to be
  dropped (the entry node was just "Start"); they ride on the entry title - or on the opening
  label when the program starts with one.
- **Smoke test covers the sidebar**: all six sections exist, their header summaries count
  what they should, the rows name the right things (the zone program, the backup with its date and
  counts, `GO TO HOME POS → MOV_HOME`, register and I/O groups), no raw-token warning on the
  clean reference backup, and "1 of 1 live" with the IP once the mock robot connects.

## 0.12.0 - 2026-09-15 - the sidebar, the editor tints, and where every arrow lands

The implementation brief of 2026-09-15, audited against 0.11.0 first: most of its parser,
navigation, editor and refactor items had shipped there and were left alone. What was new:

### Sidebar (F1-F3)
- **Six labelled sections** instead of four: *Controllers*, *Backup*, *TP programs*,
  *PC programs*, *Macros*, *Data*. Each header carries a right-hand summary - "1 of 2 live",
  "64", "9 · ⚠ 1 missing", "200 R · 397 I/O" - and a count goes amber (with ⚠) when it is a
  problem. Sections are VS Code views, so each is collapsible with a rule between them.
- **Controllers** rows are cards: a status dot coloured by state (green live, dim not
  connected, red failed, yellow connecting), then model (once read), IP, and either what the
  robot is running or the failure reason - readable without opening anything. The
  controller's own files do not report T1/T2/AUTO, so the mode is not shown.
- **Backup** is new: one row per backup folder with its date, TP/PC counts, the data files
  read out of it, and - the backup-level warning A1 asked for - how many bracket arguments
  the parser read on its fallback rule, in which programs.
- **PC programs** lists KAREL sources and compiled `.pc` (one row per name, "source + .pc"),
  **Macros** lists the macro table with whether each target program exists and who uses it.
- **One colour, one icon per kind**, shared with the editor and the status bar: TP amber,
  PC blue, macro teal, data grey; missing red. Never colour alone.

### Editor (F4)
- `CALL` / `RUN` / macro names are **tinted by what they resolve to**, so a Ctrl+click target
  reads as one span of one colour; unresolved ones are red-dotted.
- The frame label after `P[n]` reads **"Joint · UF1/UT2"** / **"Cartesian · UF1/UT2"** and is
  tinted by representation (a decoration now, not an inlay hint).
- `--eg` extended comments carry a faint band across every line; registers and I/O points
  that are **read** - parentheses included - get a dotted underline. Each has a setting under
  `robotCode.tp.decorations`.

### Program flow (F5)
- **Every arrow names where it lands**: `TRUE: R[1]=1 → LBL[10] (line 23)`,
  `FALSE: R[1]=1 → line 12`, `JMP → LBL[30] (line 41)`, and `falls through → line 7` - the
  branch nobody drew is captioned like the ones they did.

### Status bar (F6)
- A connection dot and a context strip: robot, active UF/UT (from the last CURPOS read, with
  its age in the tooltip), active payload (`$GROUP[1].$PAYLOAD` matched to its schedule),
  backup name and date, and the customer spec (header template) last used.

### Teaching (E1)
- Every choice in *Teach Position from Robot* shows the live reading it would write - the
  cartesian and joint values on the representation pick, the converted XYZWPR on each frame
  choice - since there is no confirmation step after it.

### Parser (A)
- `--eg` opens an extended comment with or without the colon. Tests pin DI/DO/PR/AR reads
  inside parentheses, and the per-program count of fallback-read bracket arguments feeds the
  Backup section and the output channel after every scan.

## 0.11.0 - 2026-09-15 - the first field backlog

Eighteen items came back from using 0.10 on real backups, plus one about the backup pull. The
extension now lives in its own private repository (`Scyllasis/robot-code-vscode`); RUKUS keeps
carrying the `.vsix`, nothing else crosses over.

### Teaching and positions

- **Teach Position from Robot asks two things first.** Cartesian or joint - the controller reports
  both readings of the one pose, so either is a straight copy and no kinematics is involved. Then
  which frames to record against: keep the point's own UF/UT (the reading is converted into them
  from the robot's active frames through `sysframe.va`), take the robot's active frames (the point
  is relabelled), or pick any UF and UT the backup states. Choosing the other representation
  rewrites the block, with the whole new block shown before it happens; a block with two motion
  groups is refused rather than silently halved.
- **Clean Up Unused Positions…** lists every position no live line uses - never mentioned, or
  mentioned only on `//` and `!` lines - for review, then removes the checked ones from `/POS`.
  The second kind is the one a text search never finds.
- **Rename (`F2`) works on a position's name** - `P[1:"Home"]` on the block and `P[1:Home]` on
  every reference. Not PR names: those come from the controller.
- **Inlay hints say what they mean.** `Joint UF2/UT6` and `Cartesian UF1/UT1` in place of `JUF2/UT6`,
  and the same wording in every position picker.

- **Teaching no longer asks "are you sure".** Everything that could make a teach wrong is
  refused or asked about beforehand; what is left is a text edit one Ctrl+Z reverses, and a
  modal for that was a click on every point. The toast names the axes that moved and offers
  Undo; the full before/after goes to the output channel. (Rewriting a block in the other
  representation still shows the new block first - the old numbers are gone afterwards.)

### Editing

- **Customer header templates.** `robotCode.tp.headerTemplates` holds named blocks of `!`
  comment lines - a customer standard's, OEM Style A, OEM Style B and Generic ship as starting points to edit. **Insert
  Program Header…** drops one in at the cursor, and **New TP Program…** offers one at
  creation. `${PROGRAM}`, `${COMMENT}`, `${DATE}`, `${TIME}`, `${USER}`, `${ROBOT}` and `${RULE}`
  fill themselves; any other `${FIELD}` is asked for once.
- **Enter before the ` ;` no longer carries the terminator down.** The natural place to press
  Enter is at the end of the instruction, which is before the ` ;`; the editor moved the `;` to
  the new line, the renumber then treated that stray `;` as your typing and left it alone, and
  the caret sat in front of a semicolon with no scaffold. The terminator now goes back where it
  belongs and the new line is scaffolded and numbered, in the same undo step as the keystroke.
- **Ctrl+click on a macro underlines the whole name.** `GO TO HOME POS` was four words that each
  lit up on their own; the definition provider now hands the editor the span the parser already had.
- **Renumber Register / I-O defaults to the entire backup** - the whole tree, subfolders included,
  not the one folder the file sits in - and **renaming a register comment (`F2`) rewrites it in
  every program of the backup that touches that register.** A register is one thing on one
  controller, and a comment that says two different things in two files is exactly the mismatch
  the diagnostics flag.

### Navigation and parsing

- **`CALL` / `RUN` / macro targets that only exist as a compiled `.pc` or `.tp` now resolve.** A
  backup carries the binaries whether or not the source was exported; they are indexed by name, so
  "not found" is only said when the program really is not there. Source wins over a binary of the
  same name; hover, the Programs view and the call graph all say "compiled only".
- **`--eg:` extended comments are understood.** The controller's multi-line comment - `--eg:`
  on a numbered line, the text carried on over `:` continuation lines, one ` ;` on the last -
  was read as an instruction with a missing terminator, and the auto-renumber then put a ` ;`
  on line 1 and cut the comment in two. Every line of it is a comment now: highlighted as one,
  folded to its first line, hover-documented, left alone by the renumber and the terminator
  check. Continuation lines in general (the second half of a circular move) are highlighted too.
- **Unusual bracket arguments degrade instead of failing.** `GO[10:curr value:name]` (seen in a
  V8.3 backup) reads as `GO[10]` with comment `name`; the extra segment is kept and an information
  diagnostic says what was skipped. One general rule, so the next undocumented shape behaves the
  same way. Registers inside parentheses - `(R[90] >=0)` - were already counted as reads; a test
  now pins that.

### Program flow

- **Conditions are never truncated.** Every edge out of an IF carries the whole condition, labelled
  `TRUE: …` on the branch taken and `FALSE: …` on the other, so either arrow alone tells you the
  decision. Boxes are as wide as their longest line; long labels wrap; the full text is the tooltip
  everywhere; the Mermaid export carries it all.

### Controller data

- **`$` system variables explained, from RUKUS's reference.** Hover any `$MNUFRAME[1,5].$X`
  in a TP program, a KAREL source or a `.va` dump and get the description, type, access and
  storage from `SysVarsReference.json` - the full 53,000-entry file from the RUKUS install on
  the PC (found through the `rukus://` registration, or `robotCode.sysvars.referenceFile`),
  with every described variable bundled in the extension for a PC without RUKUS. Indices are
  normalised, so element 5 is answered by the reference's element 1, and a field with no
  description falls back to its parent's. Completion after `$` lists the variables and after
  `$X[1].` its fields.
- **Payload schedules from `symotn.va`.** Hover on `PAYLOAD[n]` shows the schedule's comment, mass,
  centre of gravity and inertia; an inlay puts the comment after the number; completion lists the
  schedules; a `PAYLOAD[n]` that does not exist, or has never been set up, gets a diagnostic. The
  Registers view and the register table gained a Payloads group.

### Sidebar

- **Reworked for reading at a glance.** A robot row is coloured by state (green connected, dim
  disconnected, red failed, yellow connecting) and says so in words; a disconnected robot shows a
  single *Connect* row instead of five empty panels. Under a connected one, separators group
  *Controller* (Info, Position, Tasks, Registers, I/O), *Device* (Files) and *RUKUS*. A panel is dim
  until read, dated once read, orange once older than `live.staleAfterSeconds`. Programs, Registers
  and I/O use shorter labels with the counts as descriptions, the register table's colours, and a
  red warning on a call target that is not there.

### Backup pull

- **Download Backup is one FTP session, not one per file.** It was logging in, setting binary
  mode, changing device and quitting for every file - a few hundred sessions, on a controller that
  is slower to accept a login than to send a file. It now does what a person does at the prompt:
  `bin`, then `mget` over one session. That needed a real fix underneath: the client was answering
  a transfer's `226 Transfer complete` with the *next* command, which is why a second transfer on
  one session used to fail. Patterns are offered the same way - `*.ls`, `*.ls *.pc *.kl *.va *.dg`,
  `*.*`, or typed.

## 0.10.1 - 2026-09-14 - says it is beta

No behaviour change. The extension now states its own state where people will actually meet it:
`preview: true` so VS Code paints its own badge in the Extensions list, "(Beta)" in the display
name, a banner at the top of the README, a line on the TP status bar tooltip, and a note on the
RUKUS Settings card - which is the screen where somebody decides to put this on a plant PC.

What "beta" means here, specifically: the file-based half is tested hard (every parser runs
against real controller backups on each build, 21502 checks on the full tree), but **teaching a
position has never been done on real hardware** - only against ROBOGUIDE virtual controllers and
a mock. Nothing in it writes to a controller; every edit lands in the file and undo puts it back.

## 0.10.0 - 2026-09-14 - mirror, and relabel

Both are frame maths on the machinery 0.9.0 built, and they are opposites worth keeping
straight: **mirror changes the numbers so the point lands somewhere new; relabel keeps the
numbers so the point moves because its frame changed.**

- **Mirror Positions Across a Plane.** The left-hand/right-hand cell job. Position is the easy
  half - the coordinate normal to the plane changes sign - but orientation is not: a reflection
  has determinant -1, so applying it to a rotation gives something that is not a rotation and
  cannot be written as W/P/R at all. Conjugating instead (`R' = M . R . M`) lands back on a
  proper rotation, which is the mirrored tool orientation; a 90 deg turn about Z mirrors to
  -90 deg, and the tests assert both that and that the result is still a proper rotation.
  **CONFIG is never touched** - a mirrored pose often needs a different arm configuration and
  working out which one needs kinematics, so it warns rather than inventing an answer.
  Which frame's plane is asked, not assumed: mirroring across a cell's own centreline is a
  different operation from mirroring across the robot's world plane.
- **Relabel Position Frames.** Changes the `UF`/`UT` a position claims while leaving every
  coordinate alone - so the point now refers to a different place in the cell, by however far
  apart the two frames are. That is occasionally exactly right (a point taught against the
  wrong frame, whose numbers are correct) and is otherwise a good way to send a robot
  somewhere unexpected, so the confirmation opens with THIS MOVES THE POINTS and offers
  "Convert Positions to Another Frame" as the thing you probably meant.

Mirroring twice through the planner returns the original bytes.

## 0.9.0 - 2026-09-14 - frames are arithmetic, not kinematics

Sam: *"we can do a utool/uframe to a different one since we can read all of that data from the
back up and it's just math - no kinematics needed."* Correct, and the distinction had been
blurred here: turning joint angles into a position needs the robot's link geometry, which a
backup does not contain, but re-expressing a CARTESIAN point in another frame needs only the two
frames - and `sysframe.va` states both exactly.

- **Convert Positions to Another Frame.** Re-express taught points against a different `UF` or
  `UT`. The robot does not move and the points do not move in the cell; only the reference they
  are written against changes, which the confirmation says in as many words because the numbers
  can jump by metres. `UF`/`UT` on the block are relabelled to match, since numbers carrying the
  wrong frame label is the same silent wrongness the teach guards exist to prevent.
- **The rotation convention was measured, not assumed.** `CURPOS.DG` reports one physical pose
  twice - in the active user frame and in world - and `sysframe.va` gives that frame, so world
  must equal `UF o P`. Only `Rz(R) . Ry(P) . Rx(W)` reproduces it, on **9/9 real non-identity
  readings, worst 0.010 mm**. The two plausible alternative orderings miss by up to 5.5 metres on
  that same data. The corpus test keeps that honest.
- **1523 real positions convert to world and back**, worst 0.0010 - one unit of the three decimals
  a `.ls` stores, i.e. quantisation in the file rather than error in the maths.
- **Gimbal lock is left alone rather than re-spelled.** `W/P/R` is not a unique encoding: at
  P = +/-90 the X and Z rotations act on the same axis, and a real program (`aaa_tc_pounce_test`,
  a "HOME TEST" point at P = 90.000) round-tripped to `W 0, P 90, R 90` from `W -90, P 90, R 0` -
  the identical orientation, differently written. Orientation is now compared **as a rotation**,
  and left untouched when it has not actually turned, so a conversion cannot show up in a backup
  diff as a moved point that never moved.
- **Renumber Register / I-O now offers the whole robot folder**, not just the open file - a
  register is shared across every program on the controller, so doing one file was usually the
  wrong half of the job. Counts per file up front, names the programs where the destination number
  is ALREADY used (renumbering merges them), and says plainly that the controller's own copy and
  any KAREL or PLC are not updated.
- **Fixed: mixed line endings were being normalised.** Real backups mix them - one program in a
  backup has 79 CRLF and two lone LF - and the whole-file rewrite behind Extract and Inline turned every line
  into CRLF, which would have shown as a diff on every line of a file where two lines changed.
- **Fixed: a value could be rewritten to a different spelling of the same number.** FANUC writes
  zero as `.000`, `0.000` and `-.000`; an edit that changes no value must change no bytes.

## 0.8.1 - 2026-09-14 - ktrans could never have used the version setting

- **Fixed: `karel.ktransVersion` broke every compile it was set for.** The wrapper passed
  `ktrans file.kl /ver V9.40`, and ktrans answers that with `Too many arguments: V9.40` and
  translates nothing. `/ver` is a **query** - `ktrans /ver` prints the version banner and
  exits - not a modifier, so there was never an argument order that would have worked. It went
  unnoticed because the setting defaults to empty, and an empty setting skips the flag.
- **Replaced it with `karel.ktransConfig`**, a path to a `robot.ini`, which is how the core
  version is actually selected (`/config`, and the value follows the input file). With no
  config ktrans says *"Unable to find 'robot.ini', using basic KAREL support files"* and
  compiles anyway - fine for syntax checking, which is what the compile button is mostly for.

Found while mapping the WinOLPC translators for a possible `.tp` converter; see FEATURES.md
for what that investigation established about `robot.ini`.

## 0.8.0 - 2026-09-14 - the offset, the checks, and a bug the corpus could not see

A correctness fix first, then the editing tools that ride on the teach engine from 0.7.0.

- **Fixed: the flow builder dropped every `ELSE` and `ENDIF`.** They did their edge
  bookkeeping and then never got added to a block, so Program Flow silently omitted them.
  It went unnoticed because **the reference backup contains no `IF ... THEN` blocks at all** -
  the check only fires on real plant code. On the big tree that was **84 of 150 corpus
  failures**; they now land in the block control flow merges into. (A trailing `ENDIF` after
  an `ABORT` had nowhere to go at all, which is where it showed up worst.)
- **Fixed: `LINE_COUNT` disagreed with `renumber()`.** Real backups contain lines written
  WITHOUT their number - `vmdata*.ls` has a bare `" ;"` sitting where line 4 should be, and
  the controller still counts it. The parser counted only numbered lines, so it reported a
  bogus `LINE_COUNT` mismatch on files that were fine. **150 corpus failures on the real
  tree are now 0**, and the robot-specific value assertions are scoped to the robot they
  were written for so that tree can be used as a test target at all.
- **Offset Positions** - "the fixture moved 3 mm", without re-jogging twenty points. Select
  points (or the motion lines that use them), type `X=3 Y=-1.5` or `3 0 -1.5`, get the same
  preview and the same byte-exact surgery as teaching. **The offset is applied in each
  point's own user frame**; a mixed-frame selection says so rather than pretending otherwise,
  and a cartesian offset onto a joint-taught point is refused, not converted.
- **Cross-reference findings now appear where you edit.** `xrefFindings` has known about
  outputs driven from two programs and registers read but never written since 0.3.0 - it just
  lived in a report nobody has open. The workspace index now records read/write access while
  it is already parsing each file, so this costs one pass over cached data, not a second walk
  of the tree. Reported once per register, at its first use.
- **KAREL: used but never declared.** ktrans does **not** check this, so a mistyped name
  translates cleanly and misbehaves on the robot. Calibrated against the 623-file corpus:
  977 raw hits down to 37 after three real parser fixes and a table of predefined names,
  and the survivors were checked by hand. Programs with `%INCLUDE` are not judged at all.
- **Three KAREL parser fixes found by that calibration**, which also fix hover, rename and
  go-to-definition for the same symbols: `VAR q:XYZWPR` on one line used to register a symbol
  literally called `"VAR q"`; a name list running over several lines (`task_status,` then
  `retries : INTEGER`) declared nothing at all; and binary `.pc` files saved under a `.kl`
  name are no longer read as a page of undeclared identifiers. **+232 symbols recovered
  across the corpus.**
- **Near-duplicate positions** - `P[12] is 0.3 mm from P[19]`, the leftovers that accumulate
  after years of touch-ups. Same user frame only; tolerance is a setting, `0` switches it off.
- **CNT into an operation that needs FINE.** A `CNT` move rounds the corner instead of
  stopping, so if the next line fires a gun or closes a gripper the robot is somewhere else
  when it happens. The rule table is configurable, because what counts as work is per-plant.
- **Extract to Program / Inline Program / Renumber Register.** Extract refuses anything that
  is not self-contained control flow - a jump leaving the selection, a jump into the middle
  of it, an unbalanced `IF` - because TP has no scope to protect the cut. Positions used only
  by the moved lines go with them and are renumbered from `P[1]`; ones used on both sides are
  copied, and it says so. Inline renumbers the callee's labels and positions past the host's.
- Cycle-time estimation was **removed from the backlog** and will not be built.

## 0.7.0 — 2026-09-14 — teach, and ask the robot what it has

Two things the editor could not do: record where the robot actually is, and find out whether
somebody has changed the program since you opened it. Both are one request, on a button, and
**neither writes to a robot** — the file changes, the controller does not.

- **Teach Position from Robot** (right-click a `P[n]`, or the cursor inside its block). Reads
  `CURPOS.DG` once, shows what moves — every axis, from → to, the delta, and how far the tool
  centre point travels — and rewrites only the numbers that changed, as one undo step. There is
  no re-emitting of the `/POS` block: each axis token is replaced in place, keeping the column,
  the decimals and even FANUC's inconsistent leading zero (the same backup writes `Z = 0.000`
  and `P =  .000` in one block). **2363 taught positions across 22 robot folders re-teach to
  byte-identical text**, which is the corpus test that guards it.
- **Teaching refuses more than it accepts.** `CURPOS.DG` reports the *active* user and tool
  frame, and the point in the program carries its own `UF`/`UT`; when they differ the numbers are
  in different spaces and the file looks perfectly valid afterwards. That case is blocked, with
  the choice to teach anyway or to retarget the point's frames explicitly. A joint-taught point
  fed a cartesian reading is refused outright — converting needs kinematics a backup does not
  contain. So is a reading with no value for an extended axis the point stores, because leaving
  the rail where it was while everything else moves is a point the robot has never been to.
- **Record New Position from Robot** — the pendant's SHIFT+RECORD, in the editor. Takes the next
  free `P[n]`, writes a block in the file's own style and in the file's own representation, and
  optionally drops a `J`/`L` motion line at the cursor, then renumbers.
- **Teach Position from PR[n]** — the same surgery with no robot on the network, using the
  position registers already read from `posreg.va`.
- **Get Fresh Copy from Robot** (editor title bar, TP files). Reads the open program off the
  controller once and says what differs: *only taught positions differ (3)* is the answer to
  "has someone touched this up on the pendant?". The robot's copy is saved to
  `.robot-history/<robot>/` (only when it differs — `robotCode.live.historyFolder` to move it),
  the diff opens, and *Replace local with robot copy* is offered behind a confirmation.
  This is deliberately the button that **watch mode** was never allowed to become: a watch is a
  poll wearing a different hat.

## 0.6.2 — 2026-09-13 — the robot page comes back

Corrections from Sam testing 0.6.x, plus the first checks against real ROBOGUIDE controllers.

- **The robot page is back** (`robotCode.live.dashboard`, click a robot in the Robots view).
  Removing it in 0.6.0 went further than asked — the page was fine, it was the *polling* that
  wasn't. So it returns with no timer of any kind: every card is a Get button, each carries the
  age of its own reading, and an unread card says so instead of showing an empty table that
  looks like the robot has nothing. The old version drove a 1 s webview tick on top of a 2 s
  controller poll, so simply leaving it open kept a robot generating `.DG` files.
- **Connect now pulls registers, I/O and the file listing — once each.** Those are what the
  *editor* runs on: hovers, inlay values, completion, the device tree. Position, program state
  and controller info stay on their buttons, because they describe what the robot is doing right
  now and go stale immediately. Configurable via `robotCode.live.fetchOnConnect`; set it to `[]`
  to read nothing on connect. Nothing here repeats — that is still `autoRefresh`, off by default.
- **Fix: pressing Enter now scaffolds the new line** with its number and terminator
  (`  12:   ;`) instead of leaving it bare until you clicked elsewhere. Auto-renumber skips the
  line the cursor is on so it doesn't fight you mid-edit, but a *blank* line has nothing to
  protect. The caret lands inside the line body, not in front of the number. Both behaviours are
  now regression-tested.

Checked against five ROBOGUIDE virtual controllers, which settled two open questions:

- `VERSION.DG` **does** exist and carries F number, `$VERSION`, application and date — plus the
  robot model (R-2000iC/210L). The PRGSTATE fallback is belt-and-braces.
- `HEAD` requests are **broken** on the FANUC web server — it returns a body anyway and the
  response fails to parse. So the connect probe stays a `GET`; the obvious optimisation is a trap.

## 0.6.1 — 2026-09-13 — the claim, measured

Finishing 0.6.0. Same day; 0.6.0 never left this machine.

- **The Files panel was still reading the robot on its own.** Expanding it listed the device —
  four index pages on an R-30iB — with no Get pressed. It is now gated like every other panel
  ("Not listed yet · click to get"), keeps its listing until you ask again, and Refresh re-lists
  only if it had already been listed. It was the last silent read.
- **The no-polling guarantee is now measured, not reviewed.** The mock controller keeps a request
  log the smoke test reads back over HTTP, so the assertions are about what reached the wire
  rather than what the extension believes it did:
  - connect asks for `/` and nothing else, and generates no `.DG`/`.VA`;
  - **zero requests arrive during a 20 s idle window** while connected;
  - Get Position is exactly one request, for `CURPOS.DG`.

  A reintroduced poll now fails the build. 76 checks, all passing.
- **Traffic meter** on each robot in the Robots view: requests and bytes since VS Code started,
  what the last one was and when. Counted at the transport, so anything the extension reads shows
  up — "is this bogging the robot down?" is now a question you can answer by looking.
- **Compare Two Backups offers RUKUS** afterwards (`rukus://diff`), which also wires up the one
  route that was in the contract with nothing firing it. Silent when RUKUS is not installed.
- `ROADMAP.md` no longer describes the 2–5 s refresh timer this release removed.

## 0.6.0 — 2026-09-13 — nothing is read until you ask

Pulling the live tier back. The extension was polling every connected controller every
two seconds, forever, for panels nobody had open — and a FANUC controller *generates*
each `.DG` diagnostic file at the moment it is requested, so that was continuous work
for the robot. Everything is now on demand, and the cell-management screens hand off to
RUKUS instead of being rebuilt here.

**Nothing is read from a controller unless you asked for it.**

- **No background polling.** The poll loop is gone. Each panel — Controller, Position,
  Tasks, Registers, I/O — is its own **Get** button reading exactly one file.
- **Connect reads nothing.** It fetches a static web-server page to prove the controller
  answers, then stops. No position, no version, no register dump. Panels start empty.
- **Auto-refresh is off, per robot,** and switching it on warns you what it costs first.
  When on, it re-reads only the panels you have already opened — never something you
  never asked for. The default interval moved from 2 s to 5 s.
- **Every reading carries its age.** Section headers say "4 min ago"; values in the
  editor grey out past `robotCode.live.staleAfterSeconds` (60 s); hovers say
  "Read from S002R01 12 s ago" instead of "Live on". The status bar says **"not read"**
  rather than "idle" when program state was never fetched — "idle" is a claim about the
  robot, and we had not earned it.
- New commands: Get Controller Info / Current Position / Program State / Register Values
  / I/O State, **Read Everything from Robot Now**, and Toggle Auto-Refresh.

**Handing off to RUKUS.** New `rukus://` buttons on every robot (needs RUKUS with deep
links — the extension offers the download when the protocol is not registered):

- **Live monitor** → RUKUS Production Dashboard. The robot dashboard webview is **gone**
  from the extension; a live view belongs in the app that can hold the connection.
- **Alarm history** → RUKUS Error Watcher. The extension no longer pulls `ERRALL.LS`.
- **Scheduled backups** → RUKUS Backup Scheduler, also offered after a backup pull.

Kept here, unchanged: download backup, browse the controller over `fanuc://`, compare a
program with the robot's copy, the register/I-O table and the cross-reference report
(those read backup files, and cost the robot nothing).

Also: fixed the integration harness writing its results file to a path that resolved
inside VS Code's own install folder, and replaced a live-value assertion that had been
testing inlay hints since the rendering moved to decorations.

## 0.5.4 — 2026-09-12

- **Live values in the editor are coloured**: rendered as decorations instead of inlay hints so each carries its own colour — green bold for ON, dim for OFF, orange for numbers, green for string registers, yellow bold when the point is simulated.
- Register hover shows a coloured dot for the live value.
- **Registers & I/O table** colour-codes item names by kind (R orange, PR blue, SR green, inputs blue, outputs purple, flags green, macros yellow) and values by type (numbers orange, zero dim, strings green, uninitialised italic, macro targets yellow).
- Fix: theme icons in hovers rendered as literal text such as `$(pulse)` because supportThemeIcons was never enabled.

## 0.5.3 — 2026-09-12 — verified against real controller software

- **ktrans output parsing rewritten** from real KTRANS V9.40-1 output: file(line) header, echoed source, caret column, message on the next line; duplicate blocks collapsed; success summary shown in the status bar; error popup offers "Go to first error".
- **Controller web server**: responses are HTML-wrapped (payload inside <PRE>) — now unwrapped for every text file, so live values, program state, alarms and fanuc:// files work on R-30iB Plus. Directory listing uses the INDEX_TP/VR/OT/ER.HTM pages since /MD/ itself returns 404.
- Verified against five ROBOGUIDE virtual controllers (127.0.0.2–6, V9.40): every parser, FTP LIST/RETR (anonymous) and HTTP listing.

## 0.5.2 — 2026-09-12

- Dashboard colour scheme: accent bar and icon per card (green running, blue position, red alarms, purple tasks, green I/O, orange registers), blue X/Y/Z, purple W/P/R, orange joints, green extended axes, coloured task pills, program names in yellow.
- Position is now a full-width section: Cartesian, World (when it differs) and Joints as separate labelled rows of axis tiles that size to the numbers, so values no longer get cut off.

## 0.5.1 — 2026-09-12

- **Robot Dashboard**: click a robot in the Robots view (or the dashboard icon) for a live page: status header with Connect/Refresh/Edit/Registers/Backup/Open file, the running task front and centre with its call stack, position and joints as axis tiles, tasks table with status pills (click a row to open the line), colour-coded alarm log with filter, searchable live I/O chips (ON points glow; click to find uses), register table with search. Updates every second from the poll.
- Robots tree rows now show the running program and line (or idle) and open the dashboard on click.

## 0.5.0 — 2026-09-12 — Program Flow

- **Show Program Flow** (editor title icon, FANUC TP submenu, Ctrl+Alt+F): a flowchart of one program. Blocks are cut at labels, jumps, IF/SELECT branches, IF…THEN/ELSE/ENDIF, FOR/ENDFOR and END/ABORT. Arrows carry the condition ("DI[25:ZONE 1 CLR]=OFF", "= 3", "else", "timeout", "skip"); labels with several arrows in are marked as merge points; loops are drawn back up the right side. Click a block to jump to its first line; pan by dragging, zoom with the wheel, **Copy as Mermaid** puts a Mermaid "flowchart TD" on the clipboard. Re-renders as you edit.

## 0.4.1 — 2026-09-12

- **Robot Connections form** replaces the chain of input boxes: all fields on one page, **Test connection** shows version, F-number and the controller's robot name (auto-fills the name), troubleshooting hints on failure, robot-name suggestions from the backup folders in the workspace, edit/connect/disconnect/remove for existing robots. Opens from the Robots view (+ and gear), the pencil on a robot row, or "Fix connection…" on a failed connect.

## 0.4.0 — 2026-09-12 — multi-robot backup trees

Fixes the false "comment does not match the controller" reports (and wrong CALL targets) in workspaces that hold several robots or several dated backups, e.g. Backups/Latest/S002R01_(MD)_260912 next to S002R02…, plus 2026-08-29_09-15/… copies.

- Controller data is now **scoped per robot folder**: each folder with .va files is its own dataset and a program only ever uses the data from the folder it sits in. No more "newest numreg.va wins".
- Program lookup (CALL/RUN navigation, hover, callers, CodeLens, call graph, missing-program diagnostics) prefers the program in the same robot folder; a CALL that only exists in another robot is reported as such.
- Programs, Registers and I/O views group by robot (label = robot name, plus the parent folder when the same robot appears in several backups). Register table gets a robot selector and defaults to the active file's robot. "Find uses" searches only that robot's programs.
- Cross-reference report asks which robot folder to analyse when there are several.
- Hovers name the robot the controller comment came from, and say so when a file is outside any backup folder.

## 0.3.1 — 2026-09-12

- **Renumber Labels…** (FANUC TP submenu): renumbers every LBL in order of appearance (default 10, 20, 30…) and updates all JMP/TIMEOUT/Skip references; keeps label comments; warns when indirect jumps (JMP LBL[R[n]]) exist.
- Scope decision recorded in FEATURES.md: the extension is the editor; backups, diffs, cross-reference and live-robot belong to RUKUS and will not be extended here.

## 0.3.0 — 2026-09-12 — analysis tools

- **Compare Two Backups…** (`robotCode.tools.diffBackups`, also on a folder's Explorer context menu and the Programs view): compares two backup folders and reports changed/added/removed programs with instruction-line +/− counts, **moved positions with ΔX/ΔY/ΔZ/ΔW/ΔP/ΔR and distance**, UF/UT re-frames, changed numeric/position/string registers (value vs comment), renamed I/O points, macro table changes and other changed files. Header timestamps and sizes are ignored so only real changes show. Click a program to open the A ⟷ B diff; save the report as Markdown.
- **Register & I/O Cross-Reference Report** (`robotCode.tools.xrefReport`, Registers view toolbar): every register and I/O point across all indexed programs with writer/reader programs, each use classified as write / read / wait / condition / motion / call-arg and linked to the line. Findings: inconsistent inline comments, read-but-never-written, written-but-never-read, outputs written from several programs, inline vs controller comment mismatch. Filter by kind, findings-only, export CSV or Markdown.

## 0.2.0 — 2026-09-12 — live controller, read-only tier

Connects to R-30iA/iB controllers (or ROBOGUIDE virtual robots) over the built-in web server or FTP. Nothing is written to the robot.

- **Robots view**: profiles (`robotCode.robots`), connect/disconnect, controller version and F-number, current position (user frame, world, joints), tasks with status/program/line, alarm log, device file listing.
- **Live values**: register and I/O hovers show the current value with age; inlay hints show `(value)` after every reference while connected (`robotCode.live.inlayValues`).
- **Running-line marker**: the TP line a RUNNING/PAUSED task is executing is highlighted in any open editor of that program; status bar shows robot/program/line; "Reveal Running Line" command.
- **Live I/O**: the I/O tree shows ● ON / ○ OFF per point.
- **fanuc:// file system**: open any file on the controller read-only, add a device as a workspace folder, "Compare Program with Robot Copy" opens a diff.
- **Download Backup from Robot**: pulls `*.LS`/`*.VA`/`*.DG` (or everything) into a dated folder and can register it as controller data.
- FTP passwords live in the OS credential store via VS Code SecretStorage.
- Untrusted-workspace support declared; `ktransPath`, `backupFolders`, `compileOnSave` are trusted-only settings.
- Test bench: `test/mockRobot.mjs` serves any backup folder as a fake controller (HTTP + FTP) with a running task and a ticking register; `npm run mock` starts it, `npm run smoke` runs 60 integration checks against it.

## 0.1.0 — 2026-09-12

First build.

- FANUC TP: grammar, hover docs, navigation, references, rename, outline, completion, inlay hints, diagnostics with quick fixes, CodeLens, folding, auto-renumber, editing commands, call graph.
- FANUC KAREL: grammar, built-in docs, navigation, references, rename, outline, completion, signature help, folding, formatter, diagnostics, ktrans compile.
- Controller data: `numreg.va`, `posreg.va`, `strreg.va`, `diocfgsv.va`, `sysmacro.va` read from the workspace or configured backup folders; Registers / I/O / Programs views and a filterable table.
- Grammars for `.va`/`.dt`/`.dg`/`.io` and `.cm`/`.cf`.
- "Robot Code Dark" theme.
