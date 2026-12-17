# Backtest Vault

**Keep the evidence behind every backtest.**

A local Chrome extension and research workspace for Definedge momentum and portfolio backtests. Start in Vault: choose your setup, run one test or several variations, and compare the saved evidence.

[![Local checks](https://github.com/mamamiya7/backtest-vault/actions/workflows/checks.yml/badge.svg)](https://github.com/mamamiya7/backtest-vault/actions/workflows/checks.yml)
**v0.21.0 account edition candidate** · Chrome · Local research archive · Email login · ₹899/month Pro

This account candidate provides 50 successful automatic Community runs and ₹899/month Pro with continued automation, saved-settings reuse, research plans, sensitivity maps and research reports. Public checkout and a Chrome Web Store listing are not live. [Edition details](docs/EDITIONS.md) · [Distribution and launch steps](docs/DISTRIBUTION.md). The public download below remains the previous published release until this candidate passes release acceptance.

New test now has clear Test setup, Portfolio, Strategy details, Entry conditions and Exit conditions sections. Radar, Relative Strength and its Builder sit together; Market Trend opens in its own settings window. Every eligible setting keeps its Test values.

**[Download for Windows and Linux](https://github.com/mamamiya7/backtest-vault/releases/latest)** — one complete ZIP, no Python, Node.js, Git, or server required. Extract it, run **Setup.cmd** (Windows) or **bash setup.sh** (Linux), then add the extension in Chrome. [Already installed? Update in the same folder.](docs/INSTALL.md#update-an-existing-installation)

![Visual strategy leaderboard with a leading run, ranking table and return-versus-drawdown plot; all data is fictional](docs/images/08-leaderboard.png)

**All screenshots and demo records are fictional.** They illustrate the product, not investment performance.

[Install](#install-the-extension) · [Manage studies](#manage-your-studies) · [Compare strategies](#how-the-ranking-works) · [Understand the numbers](#cagr-or-annualized-return) · [Backups](#where-your-data-lives) · [Develop](#development)

## From an RZone report back to setup

Click **Open vault** on a completed Portfolio Backtesting Report. Vault saves the report if needed and opens that exact result. Click **Use these settings** to copy its captured inputs into **New test**, edit values or add alternatives, then review and run a new study. The original result stays unchanged.

```mermaid
flowchart LR
    R[Portfolio report in RZone] --> O[Open vault]
    O --> S[Save if needed]
    S --> V[That exact saved report]
    V --> U[Use these settings]
    U --> N[New test with copied inputs]
    N --> E[Edit values and review]
    E --> T[Run a new study]
```

Opening the extension from Chrome still shows **My studies**. An incomplete capture remains in RZone with a retry message instead of opening an unrelated result.

## Start in Vault

**Start with New test. One study carries your setup, tests and results together.** The journey at the top shows **Set up → Run tests → Review results**, with your current stage highlighted. RZone calculates the results; Vault applies your setup and saves each completed report. You do not need a saved backtest to begin.

```mermaid
flowchart LR
    A[Set up your strategy] --> B[Choose a complete date range]
    B --> C{More test values?}
    C -->|Add values or ranges| B
    C -->|Ready| D[Review the test count]
    D --> E[Run and save every result]
```

```mermaid
flowchart LR
    N["New test"] --> A
    subgraph Study["One study"]
      A["1 · Set up<br/>Strategy, dates, portfolio<br/>and optional Test values"]
      B["2 · Run tests<br/>Review the count → Run<br/>Each verified report is saved"]
      C["3 · Review results<br/>Inspect reports and compare<br/>matching test conditions"]
      A -->|"Review N tests"| B
      B -->|"Tests finish"| C
    end
    C --> M["My studies<br/>Return to this work later"]
    C --> R["Compare results<br/>Compare across saved runs"]
    style A fill:#b2f7dc,stroke:#247456,color:#122b22
```

1. **Open New test:** keep RZone signed in. With one available RZone tab, Vault loads its choices automatically. If several tabs are available, select one and click **Connect RZone**. Loading choices does not run a backtest.
2. **Set up on one page:** choose universe and dates in **Test setup**, then sizing and ranking in **Portfolio**. **Strategy details** contains periods, weights, indicators and the entry chart. **Entry conditions** shows Strategy 1–3. **Exit conditions** has its own chart and exit rules. Search and select the universe from RZone choices. Arrow keys and Enter also work.
3. **Add variations beside a setting:** Period 1 = `252,500` means two tests. A numeric range also needs a step. Check a period or filter to use it; clear it to skip it. **Test on & off** (or **Test both** in compact controls) adds separate On and Off trials. Eligible rule menus can test selected choices from the loaded source catalogue. Cancel restores an unfinished edit.
4. **Review, then run:** choose **Review … tests** to check the compact summary, test count and comparison rules, then choose **Run … tests**. Reviewing does not start calculations; the stage indicator only shows progress. Leave the variation controls unused to run the current setup once.
5. **Review results:** Vault saves each report automatically and marks the results stage when the tests finish. **View results** takes you to the saved evidence; it never starts another test. Open a saved report or inspect the study's **Results**. Exporting is an optional backup, not a step required to finish.

**Universe and Timeframe can vary too.** Select their Test values to test every combination. Three universes × two timeframes create six tests. Results with different universes or timeframes are compared in separate matching groups.

**Radar, Relative Strength and Market Trend Filter:** each has its own checkbox and test alternatives. Turning a filter on loads its own choices when needed. Type a symbol name in the benchmark field and press Enter or **Search RZone**. Choose a returned match; the field keeps earlier choices for Test values. The Market Trend window includes its independent chart, Index/RS mode, benchmarks, method, action, exits and Test values. A result is saved only after the planned settings match the source capture.

```mermaid
flowchart LR
    U["3 Universes"] --> C["Every selected combination"]
    T["2 Timeframes"] --> C
    F["Filter settings and Test values"] --> C
    C --> R["Review test count → Run"]
    R --> S["Save result + exact settings"]
    S --> G["Compare matching conditions"]
```

**Example:** Period 1 values `252,500` create **one study with two tests**, not two separate studies. The study keeps the plan and both saved results together.

| Where to go | When to use it |
| --- | --- |
| **New test** | Set up a new study, with one test or several variations. |
| **My studies** | Return to a study, follow its progress, resume eligible paused work, review it or delete its plan. |
| **Compare results** | Compare saved runs across studies; use matching conditions for a fair ranking. |

The installed Vault opens **My studies**. An unfinished setup stays available through **Continue setup** while you move around the same open Vault tab; refreshing or closing that tab clears this unsaved draft. Saved studies remain in your archive. The library is still available for individual runs, imports and **Back up all**.

If RZone is refreshed during a study, Vault recognizes the replacement page and lets you reconnect. Saved reports stay in the archive. An unfinished trial remains available for review in **My studies**; it is never automatically rerun. A report with complete verified evidence is recovered automatically.

All source settings stay on one page. The journey shows progress through the work; it does not split the form into a mandatory questionnaire. Only an explicit run or resume action can start source calculations. After reviewing a completed study, **Test on another period** lets you prepare a separate validation test without changing the original results.

**Candle, P&F and Renko have separate settings and choices.** Select the main and execution charts independently. P&F exposes box size and reversal; Renko exposes brick size and Absolute, Percent, ATR or ATR % construction. Each chart keeps its own rule selections and Test values. Version 0.19.0 enables automatic P&F and Renko tests with the same submission and save checks as Candle. Three-trial batches for each chart family passed installed live verification.

```mermaid
flowchart LR
    A[Choose entry chart\nCandle / P&F / Renko] --> B[Choose independent exit chart]
    B --> C[Add Test values\nBox / brick size, periods and other inputs]
    C --> D[Review the planned tests]
    D --> E[Apply and read back exact settings]
    E --> F[Wait for a fresh backtest result]
    F --> G[Capture and save the portfolio report]
    G --> H[Next test]
```

For example, select P&F and give box-size Test values of `0.25, 0.5, 1` to run three tests. Renko ATR and ATR % use an integer period; Percent uses a percentage and Absolute uses a price amount. Chart types, rule sources and Renko construction mode remain fixed within one study. Start a separate study to compare another construction mode. Results preserve each run's recorded chart settings.

**Dropdown choices are saved for the local calendar day, including after RZone refreshes or opening another RZone tab.** This includes Group, Radar, strategy categories and already-read filter choices and symbol searches. The first connection checks all three charts; later connections read current settings without walking those menus again. A newly used filter context or search needs its first lookup. **Recheck all choices** refreshes the menus immediately, for example after changing rules or switching RZone accounts. A new day or adapter update starts a fresh check. No backtest starts during a choice check.

Symbol searches use the same field for Relative Strength and Market Trend Filter. Results for the same market and search text are reused today, including between the two filters. These are **search matches**, not a downloaded list of every instrument; use a more specific name when a broad search does not show the symbol you need.

```mermaid
flowchart LR
    A["Type a symbol name"] --> B{"Searched today?"}
    B -->|Yes| C["Show saved matches"]
    B -->|No| D["Search RZone"]
    D --> E["Keep every returned match"]
    C --> F["Select a symbol or add Test values"]
    E --> F
```


Radar currently offers native **Pre / My** menus. Strategy and exit **Pre / Popular** are dropdowns; **My / Public** are keyword searches. Choose the category, enter a name and click **Search**, then select a returned rule. RZone does not expose an all-rules list for an empty keyword. An untouched search is not an empty account; no matches refers only to the entered query. Identical names are unavailable for automatic selection because their identity would be ambiguous. Fresh connected setups support NSE; other markets require a separate form adapter.

```mermaid
flowchart LR
    A[Open New test] --> B{Choices checked today?}
    B -->|Yes| C[Reuse chart-specific menus]
    B -->|No| D[Check Candle · P&F · Renko]
    R[Recheck all choices] --> D
    D --> E[Restore source settings]
    C --> F[Read current settings]
    E --> F
    F --> G[Edit setup in Vault]
```

**Example:** two complete date ranges × two allocation methods × two capital amounts = **8 tests**. Each date range stays paired. The review checks the complete plan before any test starts.

**Test period** shows the date range itself. Click it to edit in the calendar or type dates there. **Test values** adds another complete range to the same control. Every displayed range will be tested; remove an unwanted range with ×. Apply saves an edit, while Cancel leaves the plan unchanged. Month/year jumps and 1/3/5-year presets remain available inside the calendar.

```mermaid
flowchart LR
    A[Click the displayed date range] --> B[Select or type a range]
    B --> C[Apply]
    C --> V{Test another period?}
    V -->|Test values| B
    V -->|Ready| D[Review and run]
    D --> E[Saved results update progress]
    E --> F[Open report or compare]
```

The study page shows a circular saved-trial count and the latest saved reports. Brief transitions and subtle card feedback respect reduced-motion preferences; financial numbers stay steady.

![Date range selection with typed dates and calendar highlights](docs/images/12-date-range.png)

![Completed fictional study with saved-result progress and report links](docs/images/13-study-progress.png)

Keep RZone open during execution and leave its settings alone until the batch finishes. To change an earlier test, open **My studies → your study → Use these settings** beside the desired trial. The same action appears on its saved report. It returns to **Set up your test** with that trial's recorded strategy, dates, exits and portfolio inputs. Edit any supported setting, optionally add **Test values**, then review and run. This creates a new study; the original evidence stays intact. My studies also offers **Use a saved run** to choose from the library. Every study card shows its own **Created** date and time.

```mermaid
flowchart LR
    A[Saved trial or report] -->|Use these settings| B[1 · Set up · copied inputs]
    B --> C[Edit settings or add Test values]
    C --> D[Review → Run]
    D --> E[RZone applies settings and calculates]
    E --> F[New study with saved results]
    A -. remains unchanged .-> G[Original evidence]
```

Dropdown choices are saved for the local calendar day, including across Vault and RZone reloads. Connecting reads the current inputs; it does not walk the same saved menus again. An interrupted background check stays paused after reopening. **Recheck all choices** is the manual override when you know a rule or group changed. A new day permits a fresh check.

```mermaid
flowchart LR
    A[Open New test] --> B{Choices saved today?}
    B -->|Yes| C[Reuse menus · read current inputs]
    B -->|No| D[Read available choices once]
    D --> E[Save choices for today]
    D -->|Interrupted| F[Keep available choices · pause retries]
    G[Manual Recheck or new day] --> D
```

Current RZone menus validate the copied choices. A removed rule or an unsearched My/Public rule stays visible for review instead of silently becoming a default. Unsupported saved layouts give a clear error; the existing chart execution limits still apply.

```mermaid
flowchart LR
    A["Period 1: 252, 500<br/>2 values"] --> C["2 × 2 = 4 tests"]
    B["Stop loss: 8, 10<br/>2 values"] --> C
    C --> D["Save every result"]
    D --> E["Rank by Return, Drawdown or Calmar"]
```

Use **Test values** for complete date ranges and rank criteria too. Portfolio allocation, initial capital, maximum open trades and daily limits have their own variation controls. Different dates or portfolio assumptions form separate comparison groups; a highlighted setting leads only within its matched group. Universe and Timeframe can vary too. Market, chart construction and rule-source categories stay fixed within a batch.

```mermaid
flowchart LR
    A["Signed-in RZone<br/>Group + native Radar / STR / exit dropdowns"] -->|"Daily check / Recheck all choices"| B["Choose in Vault<br/>Radar · STR1 · STR2 · STR3 · Exit<br/>Each chart and category keeps its own choices"]
    B -->|"My / Public: keyword + Search"| Q["RZone matched choices<br/>Select an exact unique rule"]
    Q --> B
    B -->|"Refresh after source changes"| A
    B -->|"Review"| C["Settings-only plan<br/>No result yet"]
    C -->|"Run"| D["RZone calculates<br/>Momentum and portfolio"]
    D --> E["Verified saved results<br/>Settings, trades and charts"]
```

[Open the fictional study preview](http://127.0.0.1:8767/?demo=1&view=experiments) or read the [full workflow and recovery guide](docs/EXPERIMENTS.md).

| Current capabilities | Acceptance boundary |
| --- | --- |
| Vault-first Candle/Price setup, source dropdown refresh and single or multiple tests | Normal Candle tests reported working by the user; this does not establish every setting combination |
| Finite plans, reproducible samples, bounded adaptive neighborhood search | Local planner and isolated simulation tested |
| Persistent queue, one source tab, save acknowledgement, pause/recovery | The preceding v0.7.3 saved-baseline flow completed three real Candle trials; this does not validate every new setup option |
| Frozen decision rules, neighboring-setting checks, baseline/index context, validation and holdout stages | Descriptive research evidence; no predictive or pooled portfolio score |
| P&F and Renko setup, independent execution chart and daily menus | Three-trial P&F and Renko batches verified live; broader combinations covered by fixtures |

![Earlier study layout with synthetic trial rankings and queue progress](docs/images/10-experiments.png)

No LLM setup is required. Current automatic setup uses **NSE** and **Price selection**, with independent **Candle, P&F or Renko** main and exit charts. Relative Strength and Market Trend Filter have their own settings, choices and Test values, with complete settings captured for each run. An older connected RZone runner must be refreshed before it advertises the new chart support; valid daily menus remain reusable. A [consolidated source-control audit](docs/EXPERIMENTS.md#chart-and-dependent-control-coverage) records form dependencies and the live acceptance limits.

### Sample results or a real backtest?

| Workspace | What happens when you run a plan |
| --- | --- |
| Demo (`?demo=1`) | **Generate … sample results** creates fictional examples in seconds. RZone receives no submissions. |
| Standalone viewer (`localhost`) | Inspect imported archives or prepare plans from saved runs. Open the installed extension for a new connected setup or real execution. |
| Installed Chrome extension | **Run … tests** applies your reviewed setup or continues an eligible saved plan in the selected signed-in RZone tab. Each completed report is saved automatically. |

```mermaid
flowchart LR
    A[Study plan] --> B{Workspace}
    B -->|Demo| C[Fictional sample results]
    B -->|Installed extension| D[Submit to RZone]
    D --> E[Observe fresh start and completion]
    E --> F[Capture a new portfolio report]
    F --> G[Verify saved run and submission evidence]
    G --> H[Next trial]
```

For a real trial, expand **Execution evidence** to inspect submission, running, completion, report and capture times. The receipt links the exact source submissions and document session to the saved trial. Elapsed time alone does not prove correctness: a missing or ambiguous source lifecycle stops the queue for review.

## Save a manually run backtest too

The **Sound** menu in Vault defaults to **Every run**. A short chime marks a saved trial, and a longer chime replaces it on the last trial. For manual runs, the short sound marks strategy completion and the longer one confirms report verification. Choose **Final only** or **Off** for fewer alerts. Chrome must stay running and your computer must stay awake.

Prefer working directly in RZone? The original capture workflow remains available:

```mermaid
flowchart LR
    A["1 · Run strategy<br/>Settings recorded at submission"]
    B["2 · Run portfolio<br/>Capital and limits recorded"]
    C["3 · Save backtest<br/>Complete report checked"]
    D["4 · Compare runs<br/>Matching assumptions first"]
    E["5 · Back up all<br/>Keep an independent JSON copy"]
    A --> B --> C --> D --> E
    style C fill:#b2f7dc,stroke:#247456,color:#122b22
```

Definedge calculates the backtest. Vault records the completed report and the settings submitted before it. Editing a form afterwards does not rewrite an earlier run's settings.

Keep Vault active in the same RZone tab from setup through the portfolio report. The recording message appears as you edit. Drafts stay in memory in that tab and disappear on reload. Vault reads the final values again at each submission.

If the Market Trend Filter is enabled and Vault has no confirmed copy, clicking **BackTest** opens the filter first. Check the settings and click **Save** to continue to the BackTest dialog. Changing the stock group alone does not require another filter save. When the portfolio report is ready, click **Save backtest** or **Open vault**. Vault cannot reconstruct a missed submission from later edits.

| Inside a saved run | What you can inspect |
| --- | --- |
| Strategy and portfolio settings | Periods, weights, EMA/TMA, Relative Strength, rules, chart settings, capital and position limits |
| Original statistics | Report labels and source values, including missing metrics |
| Every trade page | All captured rows, including zero-quantity trades |
| Chart snapshots | Sanitized SVG graphics; underlying price series and hover data are not included |
| Research context | Capture warnings, submission linkage, editable run name and notes |

## Manage your studies

Open **My studies** to see your studies. Choose **Delete** on a study card, or **Delete study** inside it, then confirm the named study.

```mermaid
flowchart LR
    A[My studies] --> B[Delete study]
    B --> C{Confirm}
    C -->|Cancel| A
    C -->|Delete| D[Study and trial plan removed]
    D --> E[Saved backtest runs stay in library]
```

Deletion removes the study's plan and trial history. Its saved runs, metrics, charts and notes remain available for analysis. Export the study first if you may want its plan again; deletion has no undo. A running study must stop before it can be deleted. Vault checks this again at confirmation, including work started in another tab.

## Developer sample preview

The everyday workspace opens your own archive, with no demo shortcuts. Fictional fixtures remain available through the explicit `?demo=1` route for development checks and documentation. They were originally added to show the interface before any real runs had been saved.

For developers who prefer a standalone localhost preview, **Node.js 24 or newer** is required:

```sh
git clone https://github.com/mamamiya7/backtest-vault.git
cd backtest-vault
npm run preview
```

Open the [visual leaderboard](http://127.0.0.1:8767/?demo=1&view=analysis) or the [run library](http://127.0.0.1:8767/?demo=1).

Six synthetic records demonstrate Candle, P&F, Renko, comparisons, settings, notes and a capture warning. Demo changes stay in memory and reset on reload; imports are disabled. Demo exports use a `demo-` filename prefix and retain each record's `demo: true` marker.

| Inspect the settings | Arrange columns on a phone |
| --- | --- |
| ![Numbered periods, EMA and strategy settings in the fictional demo](docs/images/02-settings.png) | <img src="docs/images/09-leaderboard-mobile.png" width="260" alt="Mobile Columns menu with visibility checkboxes and drag handles; fictional data"> |

[Three-minute demo walkthrough](docs/DEMO.md)

## Install the extension

**[Download the complete release ZIP](https://github.com/mamamiya7/backtest-vault/releases/latest)**. Use the versioned **backtest-vault-*.zip** asset; do not download a setup script by itself. The latest published download can be older than the preview source while live acceptance is pending.

```mermaid
flowchart LR
    A["Download and extract ZIP"] --> B["Windows: Setup.cmd<br/>Linux: bash setup.sh"]
    B --> C["Chrome: Load unpacked<br/>Choose the printed folder"]
    C --> D["Sign in to RZone"]
    D --> E["Vault → New test"]
```

| Windows 10/11 | Linux desktop |
| --- | --- |
| Extract everything, open **BacktestVault**, double-click **Setup.cmd**. | Extract everything, open a terminal in **BacktestVault**, run **bash setup.sh**. |
| Installs to your local application-data folder. | Installs to your user data folder. |
| No PowerShell script, administrator rights, or runtime download. | No sudo, runtime download, or executable-bit setup. |

1. In Chrome, enter **chrome://extensions** and enable **Developer mode**.
2. Choose **Load unpacked** and select the permanent **extension** folder printed by setup. It contains **manifest.json**.
3. Pin Vault in the extensions menu. Sign in to RZone, refresh it, then open Vault → **New test**.

The package includes an offline **START-HERE.html** guide. A manual route is also available: keep the extracted folder in a permanent location and load its **extension** folder directly. There is no server to start on later visits. Chrome's one-time approval remains required; this release is not a Web Store listing. [Chrome distribution rules](https://developer.chrome.com/docs/extensions/how-to/distribute)

**Already installed:** back up the library and use **Update.cmd** or **bash update.sh** with the **same folder Chrome already loads**. For earlier source installations, this is your existing **dist** folder. Then reload the existing extension and refresh RZone/Vault. Do not uninstall it or load a second copy. [Update and recovery instructions](docs/INSTALL.md#update-an-existing-installation)

Every future tagged release builds the complete ZIP and checks installation on Windows and Linux before publishing. App behavior remains subject to the [current validation limits](docs/LIMITATIONS.md).

## How the ranking works

```mermaid
flowchart TD
    A["Saved runs"] --> B{"Capture complete<br/>and settings usable?"}
    B -->|"No"| C["Keep in library<br/>Explain why excluded"]
    B -->|"Yes"| D["Count repeated evidence once"]
    D --> E["Separate matching comparison groups"]
    E --> F["Choose Calmar, Return or Drawdown"]
    F --> G["Apply optional drawdown ceiling"]
    G --> H["Show ranks, reasons and trade-offs"]
    style E fill:#b2f7dc,stroke:#247456,color:#122b22
```

Choose **Compare results** for the whole library, or **Explain comparison** for selected runs. The first view opens the group with the most comparable runs and shows a leading-run explanation, top-five table and return/drawdown plot.

### Make the table yours

Click a **column heading** once for ascending order and again for descending. The active heading shows its sort arrow. Sorting includes every run in the current scope, including flagged records with their unranked status. It does not change the selected **Rank by** measure, the leader, or the chart. Choose the current **Rank by** measure again to restore the default order. Trade-table headings also sort amounts, symbols and dates.

Drag a **table heading** left or right to move its column. Open **Columns** to show or hide metrics and drag the dotted handles up or down to arrange them. Rank and strategy stay visible. Six columns appear initially; optional choices add win ratio, reported trades, capital, dates, universe and chart model. Choices apply to both matched groups and All runs, and are saved on this browser. Demo choices are temporary. **Reset columns** restores the defaults.

```mermaid
flowchart LR
    A["Strategy table"] --> B["Click a heading<br/>Ascending / descending"]
    A --> H["Drag a table heading<br/>Move a column directly"]
    H --> E
    A --> C["Columns<br/>Show / hide<br/>Drag handles up / down"]
    B --> D["Display order changes<br/>Financial ranks stay intact"]
    C --> E["Your local table layout<br/>Shared by both comparison views"]
    D --> F["Original records and full exports unchanged"]
    E --> F
    style C fill:#b2f7dc,stroke:#247456,color:#122b22
```

The **Rank by** menu explains the direction for each measure only when opened. Column handles also support Arrow Up / Down and Home / End; Escape cancels a drag or closes a menu.

On phones, the table scrolls sideways so every chosen column remains available. Missing values stay last in both sort directions. Metric cards keep labels and values on the same edge; long settings wrap below their labels.

### One group or every run?

Use **Compare within → All runs · exploratory** to see all strategies together, across Candle, P&F, Renko and different periods. When opened from a selection, “All runs” includes that selection; **Compare results** includes the whole library.

```mermaid
flowchart LR
    A["Compare within"] --> B["Matched group<br/>Same recorded test conditions"]
    A --> C["All runs · exploratory<br/>Every run in this comparison"]
    B --> D["Who leads among comparable peers?"]
    C --> E["Which reported numbers stand out?<br/>Calmar · Return · Drawdown"]
    E --> F["Inspect dates, settings and source statistics"]
    F --> G["Open a matched group<br/>for a fairer comparison"]
    style C fill:#b2f7dc,stroke:#247456,color:#122b22
```

| In the all-runs view | What it tells you |
| --- | --- |
| Overall table and interactive return/drawdown map | Where eligible numbers stand; select a point for key metrics and settings |
| **Show all** and status labels | Every record stays visible; repeated saves and review-needed runs stay unranked |
| **Compare all conditions & strategy settings** | Dates, universe, sizing, chart models and submitted parameters; differences are marked |
| **Compare all reported statistics** | Original source measures side by side, including separate CAGR and Annualized Returns |
| **Buy & hold for each run’s own period** | One reference calculation per eligible run, with its own dates, capital and coverage caveats |
| **Group … · compare matched runs** | Jump from an interesting result to peers with the same recorded controls |

The all-runs order is **exploratory**, not a universal strategy winner. Longer periods, different universes and different sizing can change the order. It does not pool or average strategy summaries into portfolio performance. Fictional records mixed into a real archive remain visible but are excluded from the real ordering. Its CSV includes every run, status, recorded settings and original statistics; the matched-group CSV keeps its existing scope.

| Must match within a group | Can vary as the strategy experiment |
| --- | --- |
| Universe, market and timeframe | Periods and weights |
| Submitted start and end dates | EMA and TMA filters |
| Initial capital and allocation method | Relative Strength and selected rules |
| Maximum positions and enabled daily limit | Entry and exit conditions |
| Momentum/execution chart types and execution price mode | Other recorded strategy parameters |
| Real or fictional data status | Run name and research notes |

Matching recorded controls does not establish identical costs, dividends, cash flows, leverage, historical universe membership or valuation frequency. Those assumptions remain unverified.

| Ranking choice | What leads | How to read it |
| --- | --- | --- |
| **Return** | Highest reported gross total return | More historical gain within this group |
| **Drawdown** | Lowest reported maximum drawdown | A smaller reported fall from a previous peak |
| **Calmar** | Highest source CAGR ÷ positive maximum drawdown | More compounded yearly growth per unit of worst reported drawdown |

**Reading the plot:** higher means more reported return; further left means less reported drawdown. Mint identifies leaders, amber flags ceiling failures, and a square marks the optional index reference. Labels, ranks and exact table values supplement colour. The plot shows aggregate measures, not an equity curve.

**Click a strategy point** to open its return, drawdown, CAGR/annualized growth, Calmar, win ratio, trade count and main settings. A blue ring marks the selection. **Inspect run** also selects overlapping points; keyboard users can activate points with Enter or Space. **Open full run** goes to the original report, and **Hide details** closes the summary.

The **index square follows the selected run’s dates**, including in All runs. Its visible reference card names the run, requested/effective dates, source and price/TRI basis. Click the square or **Inspect index** for buy-and-hold growth, drawdown, Calmar and ending capital using that run’s initial capital. If history is missing or too sparse to plot drawdown, the card explains why. **Choose / import index** opens the local benchmark controls; real Nifty history is still supplied by the user.

Ties share ranks, such as **1, 1, 3**. Missing values and ceiling failures stay unranked; a single eligible run is not named a winner. An incomplete matched group gets no leader takeaway. All-runs ordering uses the selected measure directly; there is no weighted global score across unlike groups.

![Side-by-side fictional runs with labelled growth measures and source performance statistics](docs/images/03-compare.png)

[Full comparison method, exclusions and evidence rules](docs/INTELLIGENCE.md)

## CAGR or annualized return?

The overview, yearly-return sort and side-by-side comparison use this preference:

```mermaid
flowchart LR
    A{"Numeric source<br/>CAGR available?"}
    A -->|"Yes, including zero or negative"| B["Show CAGR<br/>Keep its CAGR label"]
    A -->|"No"| C{"Numeric source<br/>Annualized Returns available?"}
    C -->|"Yes"| D["Show Annualized return<br/>Keep its own label"]
    C -->|"No"| E["Show unavailable<br/>Never invent a value"]
    style B fill:#b2f7dc,stroke:#247456,color:#122b22
```

Both original fields remain in the saved record. Summary CSV includes the selected value, its measure name and separate source columns. The fallback is a display preference: **Calmar still requires source CAGR** and positive maximum drawdown.

| Illustrative inputs | Overview | Derived Calmar |
| --- | --- | --- |
| CAGR 12%, Annualized Returns 15%, MDD 8% | **+12.00% · CAGR** | **1.50** = 12 ÷ 8 |
| CAGR unavailable, Annualized Returns 15%, MDD 8% | **+15.00% · Annualized return** | Unavailable |
| CAGR 0%, Annualized Returns 15%, MDD 8% | **0.00% · CAGR** | **0.00** |
| CAGR 12%, MDD 0% | **+12.00% · CAGR** | Undefined |

Calmar is a ratio, not a percentage. Vault does not replace the source's separately labelled “Calmer Ratio.” Numbers use right alignment, Indian digit grouping, decimal measures, explicit signs and source units. Arrow annotations never become minus signs.

## Compare against Nifty buy and hold

```mermaid
flowchart LR
    A["Your index-history CSV<br/>Price or total-return basis"]
    B["Check index, dates<br/>and observation coverage"]
    C["Use the strategy period<br/>and starting capital"]
    D["Compare return and ending capital<br/>Show source and effective dates"]
    A --> B --> C --> D
    style D fill:#b2f7dc,stroke:#247456,color:#122b22
```

Open **Filters & benchmark → Add Nifty benchmark data**. Supply your own index-history CSV and identify whether it is a price index or total-return index. Price excludes dividends; TRI includes their reinvestment. Review the strategy's own cost/dividend treatment too.

**Actual Nifty data is not bundled or automatically fetched.** The demo benchmark is explicitly fictional. Poor date coverage can block comparison; sparse observations withhold benchmark drawdown and Calmar. Gross excess return is descriptive, not risk-adjusted alpha.

[CSV format, data sources and coverage rules](docs/INTELLIGENCE.md#nifty-buy-and-hold)

## Where your data lives

```mermaid
flowchart LR
    A["Definedge report"] --> B["Chrome extension<br/>Local archive"]
    B -->|"Back up all"| C["JSON backup file<br/>Runs and imported benchmarks"]
    C -->|"Import runs"| B
    C -->|"Import runs"| D["Standalone viewer<br/>Separate local archive"]
    D -->|"Back up all"| C
    E["Fictional demo"] --> F["Temporary memory<br/>Resets on reload"]
    style C fill:#b2f7dc,stroke:#247456,color:#122b22
```

The extension and standalone viewer have separate libraries. Transfer records with JSON export/import; they do not synchronize automatically. Existing run and benchmark IDs are kept when importing duplicates.

| Export | Use it for | Complete backup? |
| --- | --- | --- |
| **Back up all · JSON** | Restore the library, including imported benchmarks | Yes |
| **Export study · JSON** | Keep a plan and its saved trials together | That study only |
| **Export run · JSON** | Move one complete run | That run only |
| **Library / selected / analysis CSV** | Review values and settings in a spreadsheet | No |
| **Trades CSV** | Inspect trade rows | No |
| **Chart SVG** | Save a static graphic | No |

The account edition uses verified email and a subscription service; research reports remain local. Its capture access is limited to the Definedge domain, and account requests use one configured HTTPS service. **Browser-local storage needs an independent backup.** [Privacy](PRIVACY.md)

## If a save fails

```mermaid
flowchart TD
    A["Click Save backtest"] --> B{"All report trades captured?"}
    B -->|"No"| C["Stop the save<br/>Explain incomplete capture"]
    B -->|"Yes"| D{"Local storage write succeeds?"}
    D -->|"Yes"| E["Saved confirmation"]
    D -->|"No"| F["Keep captured run in this tab"]
    F --> G["Download recovery backup<br/>Verify the file before refreshing"]
    F --> H["Retry captured run<br/>Reuse the same record and ID"]
    style G fill:#b2f7dc,stroke:#247456,color:#122b22
```

A pending recovery exists only in that tab's memory. Refreshing or closing the tab loses it. Download and verify the recovery JSON first; after restoring the extension connection, use **Import runs** in Vault. A recovery file contains the pending run, not the entire library.

[Recovery steps and common errors](docs/INSTALL.md#recovering-a-failed-storage-write)

## Scope and validation

| Supported | Limits to keep visible |
| --- | --- |
| Vault-first Candle, P&F and Renko setup, manual saving and finite trial queues | Live batches verified within the scope below; no order execution |
| Settings recorded at submission | Named rules may not expose their underlying numerical definition |
| Static report chart snapshots | No underlying price-series or hover-data capture |
| Separate, comparable strategy groups | No promised future winner or combined-portfolio performance from averaged summaries |
| Candle, P&F and Renko display adapters | Unknown layouts retain individual fields rather than guessed labels |
| Brief animations respecting reduced motion | Financial values display immediately, without animated counting |

**Earlier validation evidence:** all nine local test suites passed for v0.7.3. They cover capture linkage, failed submissions, all trade pages, SVG sanitation, CSV formula safety, imports, formatting, CAGR fallback, comparisons, benchmark checks and demo isolation.

On 2026-09-16, a real three-trial Candle experiment completed through the installed extension's **v0.7.3 saved-baseline flow**. Its exported plan, distinct submission receipts, source statistics, trade counts, six charts per run and save-before-next-trial sequence were verified. Two settings were also calculated independently for comparison. This establishes the tested older flow; the newer full-setup variant evidence is described below. Private reports remain outside this repository.

The v0.19.0 installed **New test** flow completed three P&F trials (box sizes `0.25, 0.5, 1`) and three Renko trials (Percent brick sizes `0.5, 1, 2`). Exported records passed exact settings, unique submission IDs, fresh running-to-completed lifecycle, complete trade capture, six charts per run and durable-save-before-next checks. A separate P&F-entry/Renko-exit trial also passed. Equal returns across settings are not treated as proof of calculation correctness.

| Evidence | Verified scope |
| --- | --- |
| Installed P&F batch | Three main box sizes; P&F exit |
| Installed Renko batch | Three Percent main brick sizes; Renko exit |
| Installed mixed-chart run | P&F main; Renko exit; Radar and a Popular exit rule enabled |
| Automated fixtures | All nine main/exit chart pairs, four Renko construction modes, RS/Market Trend Filter dependencies, stale-result rejection and saved-settings reuse |

These checks do not establish every live filter combination or independently audit RZone's calculations. Five earlier exported Candle runs matched their source evidence. The older manual P&F/Renko saves are separate from the verified v0.19.0 batches. Browser automation cannot directly inspect the installed Vault dashboard; the user started and exported the live batches. Private reports stay outside this repository.

Definedge's Renko execution form can select **Close Only** and **High & Low** simultaneously. Vault preserves both and flags the ambiguous source state. [Known limitations](docs/LIMITATIONS.md)

## Development

Plain HTML, CSS and JavaScript live directly in `dist/`. There is no build step or runtime package dependency.

```sh
npm ci
npm test
npm run check
npm run preview
```

`jsdom` runs isolated tests; the lockfile pins its dependency tree. GitHub Actions runs the same tests, runtime checks and public-package preparation.

<details>
<summary><strong>Code map</strong></summary>

| File | Responsibility |
| --- | --- |
| `dist/capture.js` | Submission snapshots, report collection, save and recovery controls |
| `dist/background.js` | Extension dashboard entry point |
| `dist/storage.js` | Extension storage, standalone IndexedDB and isolated demo memory |
| `dist/core.js` | Validation, metric selection, CSV and SVG sanitation |
| `dist/presentation.js` | Number formatting and verified form adapters |
| `dist/intelligence.js` | Comparable groups, rankings and local index calculations |
| `dist/intelligence-ui.js` | Leaderboard, plot and explanations |
| `dist/source-layouts.js` | Shared Candle, P&F and Renko control maps used by discovery, editing and validation |
| `dist/setup.js` | Source choices, editable settings and settings-only plan validation |
| `dist/experiments-ui.js` | Study journey, finite trial planning and results |
| `dist/experiments.js` / `experiment-coordinator.js` / `runner.js` | Approved trials, durable ownership and verified RZone execution |
| `dist/dashboard.js` | Library, report views, comparison, imports and exports |
| `dist/demo.js` | Deterministic fictional fixtures |
| `tests/` | Capture, setup, runner, queue, dashboard, presentation, demo and intelligence checks |

</details>

The diagrams use [GitHub's native Mermaid support](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams). Their text source lives in this README.

Read [Contributing](CONTRIBUTING.md), [Security](SECURITY.md), [UI audit](docs/UI-AUDIT.md) and [Publication guide](docs/PUBLICATION.md).

### Prepare a distributable source copy

```sh
npm run package:public
```

This copies an explicit public-file allowlist into `releases/backtest-vault-0.10.0-public/` and writes a hash manifest. Private archives, handoffs, local hosting metadata and dependencies are excluded. An existing package is left intact.

## License and affiliation

[MIT](LICENSE). Definedge and its marks belong to their respective owners. This is an independent project, not affiliated with or endorsed by Definedge. User-owned reports and third-party data are not relicensed by this repository.

Historical backtests do not guarantee future returns.
