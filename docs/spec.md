# Accountable: product spec

This spec describes the whole of Accountable as it stands today: the problem it solves, what it does, its rules and its design. It is the source of truth for the product. The stack is in `docs/TECH_STACK.md`, and the look follows the `brand` skill (`.claude/skills/brand`).

Work on the product happens in changes. Each change has its own folder, `docs/changes/<branch name>/`, with an `intent.md` and a `plan.md`. When a change is finished, this spec is updated to describe the product with that change in it.

## The product

### Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well. It is meant to feel sharp, modern and professional, and to be a pleasure to use.

It has five sections:
- **Dashboard**, the landing page: how sales are going at a glance, with key figures, charts, a sales funnel, follow-ups and recent activity.
- **Organizations**: the companies we do business with, each with its contacts and deals.
- **Contacts**: the people we deal with, including leads and customers, each with their organization, deals and a timeline.
- **Deals**: the potential sales, each with its stage, value, close date and timeline.
- **Pipeline**: the deals as cards on a board, one column per stage.

### Users and systems

- One salesperson, using Accountable on their own computer every day. The rest of the sales team joins later.
- No other systems are involved.

## Design reference

The design is **mockup C, Command** (`docs/mockups/c-command.html`). It is the visual reference for the dashboard and the pipeline. The other screens are static HTML files in `docs/design/` that use C's sidebar, type, panels and colors. Each file has a Playwright screenshot beside it (1440 × 900, Chrome). They show layout, hierarchy and states in light mode, and the sample data in them is illustrative. Dark mode has no mockups of its own; `docs/changes/dark-mode/` has screenshots of the dashboard and the pipeline in both modes.

| Screen | Mockup | Screenshot |
| --- | --- | --- |
| Dashboard | `mockups/c-command.html` | `mockups/c-command-dashboard.png` |
| Organizations table | `design/organizations.html` | `design/organizations.png` |
| Organization page | `design/organization-detail.html` | `design/organization-detail.png` |
| Contacts table, with an empty search | `design/contacts.html` | `design/contacts.png` |
| Contact page and timeline | `design/contact-detail.html` | `design/contact-detail.png` |
| Deals table | `design/deals.html` | `design/deals.png` |
| Deal page | `design/deal-detail.html` | `design/deal-detail.png` |
| Pipeline board | `mockups/c-command.html#pipeline` | `mockups/c-command-pipeline.png` |
| Add/edit form with errors | `design/deal-form.html` | `design/deal-form.png` |
| Delete confirmation | `design/delete-confirm.html` | `design/delete-confirm.png` |

Two other directions, **A, Ledger** (`mockups/a-ledger.html`) and **B, Daylight** (`mockups/b-daylight.html`), are kept for reference only.

Why C suits Accountable:
- **Built for daily use.** One salesperson uses the app every day, so how much fits on screen matters more than a big welcome. C shows six key figures, both charts, the funnel, eight follow-ups and eight activities on one screen without scrolling.
- **Fast by keyboard.** The pipeline's "Move to" menu and the shortcuts for search, a new deal and logging an activity support the keyboard requirement (NFR-3) and make common tasks quicker.
- **Calm color that points to what matters.** The open stages are shades of Midnight, so color stands out only where it means something: Sea Green for won, Raspberry for late and overdue, and Marigold for the current month.
- **Easy to compare figures.** Money and dates are set in mono with tabular figures, and follow-ups and activity are tables, so values line up and are quick to scan.
- **Holds up at 1280px.** The 64px icon sidebar leaves the most room for six pipeline columns and wide tables.

---

# Part 1: Requirements

Requirement IDs are used by tests and QA. Every requirement here is something the product does today.

## 1.1 Records

### Organization
A company we do business with. An organization has many contacts and many deals.

| Field | Type | Rules |
| --- | --- | --- |
| name | text | Required, 1–200 characters after trimming |
| website | text | Optional. If given, a valid web address (`https://` added if missing) |
| industry | text | Optional, up to 100 characters |
| notes | long text | Optional |

### Contact
A person we deal with. A lead is a contact with the lead status, so there's no separate list of leads.

| Field | Type | Rules |
| --- | --- | --- |
| name | text | Required, 1–200 characters |
| email | text | Optional. If given, a valid email address |
| phone | text | Optional, free text, up to 50 characters |
| job_title | text | Optional, up to 100 characters |
| organization_id | link | Optional. Set to empty when the organization is deleted |
| status | choice | `lead`, `qualified` or `customer`. Defaults to `lead` |

### Deal
A potential sale, with the organization and the main contact it is with.

| Field | Type | Rules |
| --- | --- | --- |
| name | text | Required, 1–200 characters |
| organization_id | link | Optional. Set to empty when the organization is deleted |
| contact_id | link | Optional, the main contact. Set to empty when the contact is deleted |
| stage | choice | Required: `new`, `qualified`, `proposal`, `negotiation`, `won`, `lost` |
| value | whole US dollars | Required, 0 or more |
| probability | whole percent | 0–100. Defaults to the stage's usual probability |
| close_date | date | Optional. The expected or actual close date |
| position | number | The card's place within its pipeline column |

### Activity
Something that happened, or needs to happen, with a contact or deal.

| Field | Type | Rules |
| --- | --- | --- |
| type | choice | `note`, `call` or `email` |
| contact_id | link | Optional. At least one of contact or deal is required |
| deal_id | link | Optional |
| description | long text | Required |
| occurred_at | date and time | Required, defaults to now |
| follow_up_date | date | Optional |
| follow_up_done | yes/no | Defaults to no. Only meaningful when there is a follow-up date |

### Stage change
A record of each change of stage. It holds `deal_id`, `from_stage`, `to_stage` and `changed_at`. It is created by the app, not by the user. It appears in the deal's timeline, in the main contact's timeline and in the dashboard's recent activity. It is deleted with its deal.

## 1.2 Business rules

| ID | Rule |
| --- | --- |
| BR-1 | Usual probability by stage: New 10%, Qualified 25%, Proposal 50%, Negotiation 75%, Won 100%, Lost 0%. |
| BR-2 | When a deal's stage changes, its probability is set to the new stage's usual probability. A probability set by hand is kept until the stage next changes. |
| BR-3 | When a deal moves to Won or Lost, its close date is set to today. It can still be edited by hand. Moving it back to an open stage leaves the date unchanged. |
| BR-4 | A deal is **open** in any stage except Won and Lost. |
| BR-5 | A deal is **late** when it is open and its close date is before today. Late deals stand out in the deals table, on the deal page and on their pipeline card. |
| BR-6 | Each change of stage creates a stage change entry, for example "Moved from Proposal to Negotiation". This includes moves to and from Won and Lost. Reordering within a column does not create one. |
| BR-7 | An activity logged on a deal is also linked to the deal's main contact, if it has one, so it shows in both timelines. |
| BR-8 | **Expected revenue** of a deal is value × probability ÷ 100, rounded to whole dollars. |
| BR-9 | A follow-up is **overdue** when its date is before today and it is not done. It is **coming up** when it is not done and is due today or in the next 7 days. |
| BR-10 | Deleting an organization keeps its contacts and deals, without an organization. Deleting a contact keeps its deals, without a main contact, and deletes the contact's own activities. Deleting a deal deletes its activities and stage changes. An activity linked to both a contact and a deal is deleted with either one. |
| BR-11 | "Today" and month boundaries use the computer's local time zone. |

## 1.3 Functional requirements

### Navigation and shell
- **FR-1** A narrow 64px icon sidebar is always visible, with the product mark and icon links to Dashboard, Organizations, Contacts, Deals and Pipeline. Each link has an accessible name and shows a tooltip on hover and focus. The current section is highlighted in Sea Green. The product mark goes to the dashboard.
- **FR-2** The app opens on the dashboard. Each screen has its own URL (`/`, `/organizations`, `/organizations/:id`, `/contacts`, `/contacts/:id`, `/deals`, `/deals/:id`, `/pipeline`), so refresh and the back button work.
- **FR-3** An unknown URL or a deleted record's URL shows a "Page not found" screen with a link to the dashboard.
- **FR-4** Each screen has a unique page title, for example "Contacts · Accountable".
- **FR-5** Keyboard shortcuts: `/` focuses search, `N` opens the new deal form (on a record page, already linked to that record), and `L` logs an activity on the record being viewed. Buttons show their shortcut. Shortcuts are ignored while typing in a field. A "Keyboard shortcuts" item at the bottom of the sidebar lists them and has a switch to turn them off (WCAG 2.1.4).
- **FR-6** The dashboard's search box finds deals, contacts and organizations, matching as the tables do (FR-10), with up to five of each. Choosing a result opens its page.
- **FR-7** A dark mode switch (the "Dark mode" button) sits at the bottom of the sidebar, above "Keyboard shortcuts", so it is on every screen. Light is the default. The choice is kept in the browser (`localStorage`) and applied before the first paint, so a reload shows no flash of light. Charts, dialogs, menus and messages follow the mode, and text and interface parts meet NFR-3 in both. Reloading or resetting the data (`npm run seed`, FR-72) does not change it, because it is a display preference and not data.

### Tables (Organizations, Contacts, Deals)
- **FR-10** Each table has a search box. The search ignores case and matches any text column the table shows, for example a contact's name, email, job title or organization. Results update as you type, after a 200 ms pause.
- **FR-11** When nothing matches, the table shows "No results found" and a button to clear the search. An empty search box shows every row.
- **FR-12** Clicking a column heading sorts by that column. Clicking again reverses the order. The sorted column shows an arrow and sets `aria-sort`. Default sort: organizations and contacts by name A–Z, deals by close date, earliest first.
- **FR-13** Each table has a button to add a record. Each row has Edit and Delete buttons. Clicking a record's name opens its page.
- **FR-14** Tables show 25 rows a page, with Previous and Next buttons and a "Showing 1–25 of 186" count. Search and sort work across all rows, not only the current page.
- **FR-15** Columns:
  - Organizations: Name, Industry, Website, Contacts, Open deals, Open value.
  - Contacts: Name, Organization, Job title, Email, Phone, Status.
  - Deals: Deal, Organization, Main contact, Stage, Value, Probability, Close date (with a "Late" tag for late deals).
- **FR-16** Contacts has a status filter (All, Leads, Qualified, Customers), and each option shows a count. The filter works together with the search.

### Add, edit and delete
- **FR-20** Adding and editing happen in a dialog over the current screen. It closes on Save, on Cancel or when Esc is pressed. Focus moves into the dialog when it opens and goes back to the button that opened it when it closes.
- **FR-21** Required fields are marked with `*`. Validation (section 1.4) runs when Save is clicked and again when a field that already has an error changes. Each error appears under its field. Focus moves to the first field with an error.
- **FR-22** After a successful save, the dialog closes, the list or page shows the change, and a short confirmation such as "Deal saved" appears for 4 seconds.
- **FR-23** Organization and contact pickers can be searched and include a "None" option. The deal form lists the chosen organization's contacts first.
- **FR-24** Changing the stage in the deal form fills in that stage's usual probability. The user can then change it.
- **FR-25** Delete asks for confirmation in a dialog. It names the record, says the action can't be undone, and lists what happens to linked records, with counts. For example: "7 contacts will have no organization", "12 activities will be deleted". The confirm button names the action, for example "Delete organization".

### Record pages
- **FR-30** The organization page shows its details, a summary (open deals, open value, value won so far, number of contacts), its contacts and its deals. Contacts and deals can be added from the page, already linked to the organization.
- **FR-31** The contact page shows the contact's details, status, organization and deals, and a timeline. Deals can be added from the page, already linked to the contact.
- **FR-32** The deal page shows the stage as a stepper, plus value, probability, expected revenue, close date (red when late), organization and main contact, and a timeline.
- **FR-33** Each page has Edit and Delete buttons. Deleting from a page goes back to that section's table.

### Activities and timelines
- **FR-40** Contact and deal pages have a composer for logging an activity. It has a type (Note, Call or Email), a description, when it happened (defaults to now) and an optional follow-up date. The dashboard's "Log activity" opens the same fields in a dialog, with a picker for the record.
- **FR-41** The timeline lists activities and stage changes, newest first. Each item shows its type icon, date and description. A follow-up shows its date and whether it is overdue or done. An activity shown on a contact's timeline that is also linked to a deal names the deal.
- **FR-42** Activities can be edited and deleted from the timeline. A follow-up can be marked done or not done from the timeline and from the dashboard.

### Pipeline
- **FR-50** The board shows six columns: New, Qualified, Proposal, Negotiation, Won and Lost. Each column header shows its name, number of deals, total value and expected revenue.
- **FR-51** The page header shows the open deals' total value, expected revenue and count, from New to Negotiation only.
- **FR-52** A card shows the deal name, organization, value and close date. A late card has a Raspberry bar and a red "LATE" date. Clicking a card opens the deal page.
- **FR-53** A card can be dragged to any place in any column. Dropping it in another column changes its stage, which applies BR-2, BR-3 and BR-6. Dropping it in its own column changes only its place. Cards keep their place after a refresh.
- **FR-54** Totals update as soon as a card is dropped. The update is shown immediately and saved to the backend in the background. If a save fails, the card goes back and an error message appears, including when other moves are being saved at the same time.
- **FR-55** Keyboard alternative: focus a card, press Space to pick it up, use ← and → to change column and ↑ and ↓ to change place, then Space to drop it or Esc to cancel. Moving focus to anything else cancels the move. Each step is announced through a live region. Each card also has a "Move to…" menu, opened with `M` or from the card's menu button, that lists the other stages. The menu button can be reached with Tab, so the menu works with shortcuts turned off.
- **FR-56** Each column has an "Add deal" button that opens the deal form with that stage already chosen. The new card goes to the top of the column.
- **FR-57** Columns with many cards scroll on their own, so the board fits the window's height.

### Dashboard
- **FR-60** One strip of six key figures: open pipeline value (with the number of open deals), expected revenue, revenue won this month (with the change from last month), deals won this month (with last month's number), average value of a won deal over the last 6 months, and the number of overdue follow-ups (with how many are coming up). The overdue figure has a Raspberry tint.
- **FR-61** Line chart: revenue won by month for the last 6 months, including the current month, with each point labelled in full dollars. The current month has a Marigold band. A deal is counted in the month of its close date.
- **FR-62** Bar chart: horizontal bars for the number of deals won each month over the same 6 months, with the total. The current month's bar is Marigold.
- **FR-63** Sales funnel: a funnel chart with one band for each open stage, from New at the top to Negotiation at the bottom, labelled with the stage, the open value and the number of deals. It links to the pipeline.
- **FR-64** Follow-ups: a compact table with columns for done, task, contact and due date. Overdue follow-ups come first, then the ones coming up, each sorted by date. Overdue dates are bold and red, and the header shows the number overdue. The checkbox marks a follow-up done, and it then leaves the list.
- **FR-65** Recent activity: a compact table of the 10 newest activities and stage changes, with "View all" to see more, a page at a time, with no item skipped or repeated. Each row shows the time (or the date if it wasn't today), a type tag (CALL, EMAIL, NOTE, STAGE, WON or LOST) and a short summary. Each row links to its record.
- **FR-66** Charts have tooltips on hover and on keyboard focus. Each chart has a text alternative: a visually hidden data table, or screen-reader text that summarizes it.
- **FR-67** The dashboard's figures are calculated from the current data each time it loads, so marking a deal won or adding a follow-up shows the next time the dashboard is viewed.

### Data and running
- **FR-70** `npm run dev` starts the backend and frontend together and prints the URL to open.
- **FR-71** When the database file is new, it is filled with the sample data (section 1.6).
- **FR-72** `npm run seed` deletes the data and loads the sample data again. It asks for confirmation unless `--yes` is passed.
- **FR-73** Every change is saved to SQLite when it is made, so it is still there after a refresh or a restart.

## 1.4 Validation messages

Messages are short and plain. They appear under the field and are linked to it with `aria-describedby`. The backend checks the same rules and returns `422` with errors for each field, and the form shows them in the same place.

| Field | Message |
| --- | --- |
| Any required name | "Enter a name for the {organization/contact/deal}." |
| Deal stage | "Choose a stage." |
| Deal value, empty | "Enter a value in US dollars." |
| Deal value, negative | "Value can't be negative." |
| Probability | "Enter a number from 0 to 100." |
| Email | "Enter an email address like name@company.com." |
| Website | "Enter a web address like company.com." |
| Activity description | "Describe what happened." |

## 1.5 Formats

- Money is in US dollars. Tables, forms and tiles show whole dollars (`$12,500`). Charts and compact totals use short forms (`$163K`, `$1.2M`). Money always shows the `$` sign.
- Dates look like `Nov 29, 2026`. Cards and lists inside the current year can use `Nov 29`. Relative times ("2h", "Yesterday") are only for recent activity.
- Percentages are whole numbers: `75%`.
- Numbers, money and dates are set in JetBrains Mono with tabular figures, so columns line up.

## 1.6 Sample data

Created by the seed on a new database, so every screen looks alive the first time the app starts. All dates are relative to the day it runs, so the data always looks current.
- About 12 organizations across at least 6 industries.
- About 40 contacts, covering every status, with most linked to an organization and a few not.
- About 45 deals covering every stage. This includes deals won and lost in each of the last 6 months, with revenue rising overall, open deals expected to close over the next 3 months, and at least 3 late deals.
- About 120 activities of all three types. At least 3 follow-ups are overdue, at least 4 are coming up and some are done. Stage changes match each deal's history.

A separate performance seed (`npm run seed -- --large`) creates about 1,000 organizations, 1,000 contacts, 1,000 deals and 5,000 activities to check NFR-2.

## 1.7 Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-1 | Works in the latest Google Chrome at 1280px wide and up. Other browsers and phone layouts are out of scope. |
| NFR-2 | With the large seed, every screen loads and every search shows results in under 1 second on a typical laptop. Tables are paged and searched on the server. Dashboard figures are calculated with SQL aggregates. |
| NFR-3 | WCAG 2.2 AA. axe finds no violations on any screen. Everything can be done by keyboard, including a non-drag way to change a deal's stage and place. Focus is always visible, form fields are labelled, and contrast is at least 4.5:1 for text and 3:1 for interface parts, in both light and dark mode. |
| NFR-4 | Runs offline. Fonts are bundled with the app (`@fontsource`), not loaded from Google Fonts at runtime. |
| NFR-5 | The browser console shows no errors or warnings during normal use. |
| NFR-6 | One command (`npm run dev`) works on Mac, Linux and Windows. |
| NFR-7 | Tests use their own database and never change the user's data. |
| NFR-8 | Each page has exactly one `h1`, and headings follow in order (`h1` → `h2` → `h3`). |
| NFR-9 | Icons are inline SVG. Decorative icons are `aria-hidden`, and icon-only buttons have an `aria-label`. |

## 1.8 Not in the product

Accountable doesn't have: sign-in, user accounts or several users; a record of who did what; access from anywhere but the computer it runs on; following the device's dark mode setting; phone layouts; AI features; email, calendar and phone integrations; currencies other than US dollars; reports beyond the dashboard; tags and custom fields; changing the pipeline stages; importing and exporting data.

---

# Part 2: Design

## 2.1 Visual design system

The look follows Accountable's brand guidelines, which take priority over any general design guidance. It has a light mode (the default) and a dark mode, designed for a laptop or desktop screen. The light tokens are in `docs/design/styles.css` and are copied into `frontend/src/styles/tokens.css`. In that file the light tokens are in `:root` and the dark ones are in `:root[data-theme='dark']`. Components and charts use only tokens, never color values of their own, so each mode is defined in one place. The tables and values in this section are light mode unless they say dark.

**Fonts** (bundled through `@fontsource`):
- Instrument Sans for all interface text. Weights 400, 500, 600 and 700.
- Instrument Serif, used sparingly, for the sidebar tagline.
- JetBrains Mono for money, numbers, dates and phone numbers.

Font sizes are in `rem` and the base is 13px (`0.8125rem`), the dense setting from mockup C. The scale is H1 1.25rem/600, body 0.8125rem, small 0.75rem and caption 0.6875rem. Panel titles on the dashboard are small uppercase muted labels with letter spacing.

**Color (light mode)**
| Role | Token | Value | Use |
| --- | --- | --- | --- |
| Page | `--page` | `#F0F4F5` | App background |
| Panel | `--panel` | `#FFFFFF` | Cards, tables, dialogs |
| Ink | `--ink` (`--midnight`) | `#073B4C` | Text. Midnight itself is also the sidebar background in both modes |
| Muted ink | `--ink-muted` | `#4E6B75` | Labels and secondary text (contrast at least 4.5:1) |
| Primary action | `--sea-green` | `#06D6A0`, Midnight text | Main buttons and the active nav icon |
| Information / links | `--cerulean-text` | `#0E7397` | Links and focus ring (`#118AB2`) |
| Alert | `--raspberry` | `#EF476F`, white text | Delete buttons, late deals, overdue items, errors (as `#C42A50` for text) |
| Text versions | `--sea-green-text` `#03775A`, `--marigold-text` `#8A5A00`, `--coral-text` `#A8432A` | | Darker shades for small text on light backgrounds, as the brand requires |

**Dark mode.** Following the brand, the page is `#04232E` and panels and cards are black, with the same 12px radius and no outlines. Text is Sea Mist `#CDD8DB` and muted text is `#9DB4BC`. The accents are lightened for text, as the brand asks (Sea Green `#06D6A0`, Marigold `#FFC145`, Coral `#F78C6B`, Cerulean `#4DB8DB` for links, Raspberry `#FF7A97`), with dark tints behind chips and the overdue figure. Table rules are `#12333D`, field borders `#2B4650`, and the shadow is black. The sidebar stays Midnight. Tooltips, toasts, menus and the active segment are `#0D4D63` with white text. The Primary button, the Won chip and the solid Delete button look the same as in light mode. Both modes meet the contrast rules in NFR-3.

**Stage colors.** The four open stages are a Midnight ramp that darkens as a deal moves forward: New `#9DB4BC`, Qualified `#6A8D99`, Proposal `#3A6676`, Negotiation `#073B4C`. Won is Sea Green `#06D6A0` and Lost is Raspberry `#EF476F`. In dark mode the open stages run the other way, brightening as a deal moves forward (New `#3A6676`, Qualified `#6A8D99`, Proposal `#9DB4BC`, Negotiation `#CDD8DB`), so each stands out on black. A stage is always shown with its name, never by color alone.

**Highlight.** Marigold `#FFC145` marks "now": the current month in both charts, and the drop slot on the pipeline. Labels in Marigold use the darker `#8A5A00` (in dark mode, Marigold itself).

**Status chips:** Lead in Cerulean, Qualified in Marigold, Customer in Sea Green. Each is a tinted background with darker text.

**Charts:** revenue won is a Midnight line with full-dollar labels, and the current month is a Marigold band with a Marigold point. Deals won uses horizontal bars in `#3A6676`, with the current month in Marigold. The funnel uses the stage ramp. In dark mode the revenue line and the point labels are Sea Mist, the bars are `#6A8D99` and the current-month band is a dark Marigold tint. There are no gradients.

**Surfaces:** panels have a 12px radius and a soft shadow, with no outlines and no borders on one edge. Table rows are separated by 1px `#E3EAEC` rules. The six key figures share one panel, with thin dividers between them. The sidebar is Midnight with Sea Mist icons, so there is no line at the top of the page.

**Focus:** a 2px Cerulean ring with a 2px gap in the panel color, white in light mode and black in dark mode (`--focus`), on every interactive element. It is never removed.

**Tone:** short labels such as "New deal", "Log call" and "Save deal". No exclamation marks and no jargon. Empty states say what happened and what to do next.

## 2.2 Layout

- A fixed 64px Midnight icon sidebar on the left, and the content area on the right with 20px side padding. Designed for 1280–1920px wide. Content stretches to fill the width, and the pipeline columns share it equally.
- Each screen header has the H1 and a one-line description on the left and the main action on the right. Record pages also show breadcrumbs above the H1.
- Record pages use two columns: a 340px details column and a wide column for the timeline or related records.

## 2.3 Screens

### Dashboard (`mockups/c-command-dashboard.png`)
The header has a compact title and date, the search box (`/`), Log activity (`L`) and New deal (`N`). Below it:
- the strip of six key figures
- the revenue-won line chart (two thirds of the width) and the deals-won bar chart (one third)
- the funnel, the follow-ups table and the recent activity table, side by side

Everything fits on one 1440 × 900 screen.

### Tables (`design/organizations.png`, `contacts.png`, `deals.png`)
A toolbar sits above a table panel. It holds the search box on the left, filters (on Contacts) and a count of matching records on the right. The headings are small uppercase muted text, and the sorted column shows an arrow. Numeric columns are right-aligned in mono. Row actions are icon buttons with labels for screen readers. The footer holds the paging controls. The empty search state is shown in `contacts.png`.

### Record pages (`design/organization-detail.png`, `contact-detail.png`, `deal-detail.png`)
The details panel is on the left. The timeline or related lists are on the right. The timeline has a vertical guide line with an icon for each type: Call in Sea Green, Email in Cerulean, Note in Marigold, stage change in gray. Activities sit on tinted cards, while stage changes are a lighter single line, so the conversations stand out. The composer sits above the timeline. The deal page adds a stage stepper and a strip of four figures.

### Pipeline (`mockups/c-command-pipeline.png`)
The header gives the open value, expected revenue and deal count in one line, with the keyboard hints and New deal. A thin bar under the header shows each open stage's share of the value. The six columns each have a header with the stage, the count, the value and expected revenue. The Won and Lost columns are slightly faded to show that they are closed.

Cards are compact rows. Each has a 3px stage-colored bar, the name and value on one line, and the organization and close date below. A late card has a Raspberry bar and a red "LATE" date. While a card is dragged, a Marigold drop slot shows where it will land. A focused card shows its "Move to" menu button.

### Dialogs (`design/deal-form.png`, `delete-confirm.png`)
Dialogs are 560px wide, in the panel color, and centered over a dimmed Midnight background in both modes. Forms use two columns, and long fields span both. Each error shows under its field, as the deal form does with an empty name, a probability over 100 and a negative value. The delete confirmation uses a Cerulean callout to explain that linked records are kept, and a Raspberry button for the delete itself.

## 2.4 Frontend architecture

- React, TypeScript and Vite in `frontend/`, with React Router for the URLs in FR-2. Vite forwards `/api` to the backend.
- Data loading and caching use **TanStack Query**. Each change refreshes the affected data and the dashboard. Pipeline moves update the screen first (FR-54).
- Tables use **TanStack Table** in manual mode, so sorting, paging and filtering happen on the server.
- Charts use **Recharts**, with brand colors and JetBrains Mono axis labels.
- The pipeline uses **dnd-kit** (`@dnd-kit/core` and `@dnd-kit/sortable`) for dragging with the mouse, and its own keyboard handling with live-region announcements (FR-55).
- Forms use **React Hook Form** with **Zod** schemas that mirror the backend rules.
- Dialogs, menus, popovers, the switch and toasts use **Radix UI** primitives, which handle focus and ARIA. Searchable pickers and the dashboard search use **cmdk**. They are styled with plain CSS using the tokens.
- Formatting goes through one module, `format.ts`, built on `Intl.NumberFormat` and `Intl.DateTimeFormat` with `en-US`.

Code is grouped by area, not by layer:
- `src/features/<area>/` holds that area's pages, forms, Zod schema (`schema.ts`) and query hooks (`api.ts`). The areas are `organizations`, `contacts`, `deals` (with `pipeline/`), `activities` and `dashboard`.
- `src/ui/` holds general UI only: Sidebar, PageHeader, Dialog, ConfirmDelete, DataTable, Field, RecordPicker, Toast, Icon, Shortcuts, Theme and NotFound.
- `src/lib/` holds the fetch client (`api.ts`), the API types generated from the backend (`api-types.ts`, written by `npm run gen:api`, never edited by hand), messages and `format.ts`.
- `src/router.tsx` has every route and the page shell, and `src/main.tsx` is the entry point.

## 2.5 Backend architecture

- FastAPI in `backend/`, with all SQLAlchemy Core tables and indexes in `backend/db.py`. There is no raw SQL. The database is set by a URL, so moving to Supabase Postgres later is a settings change. Tests use a temporary file.
- Code is grouped by area in `backend/crm/`, with one module for each area (organizations, contacts, deals, activities, dashboard) holding its models, queries, rules and routes. `listing.py` has the shared search, sort and paging, and `validation.py` the messages and checks. Later areas of the Business OS sit beside `crm/`. Connections come from a FastAPI dependency, with one transaction for each request.
- Pydantic models handle request and response validation. Errors return `422` as `{ "errors": { "field": "message" } }`, and a missing record returns `404`.
- Business rules BR-2, BR-3, BR-6, BR-7 and BR-10 are plain functions in their area's module, so the routes and the seed share them. Each change of stage runs in a single transaction.
- Foreign keys: `ON DELETE SET NULL` for links that are kept, and the activity deletes in BR-10 are handled by the contact and deal modules. Indexes on every foreign key, `deals(stage, position)`, `deals(close_date)` and `activities(follow_up_date, follow_up_done)`.
- Card positions are spaced integers within each stage, and a column is renumbered in the same transaction when the gaps run out.
- Search uses a case-insensitive match (`ilike`, which works on SQLite and Postgres) across the columns the table shows.
- `backend/config.py` is the only place the app reads the clock (`today()` and `now()`, in local time, BR-11).

### Configuration

| Variable | Use |
| --- | --- |
| `ACCOUNTABLE_DATABASE_URL` | The database. Default `sqlite:///data/accountable.db`, resolved from the repo root |
| `ACCOUNTABLE_TODAY` | Fixes "today" to a date, for tests |
| `ACCOUNTABLE_SEED_ON_START` | `0` stops a new database from being seeded when the backend starts |
| `ACCOUNTABLE_API_PORT`, `ACCOUNTABLE_WEB_PORT` | Ports for `npm run dev` (defaults 8000 and 5173) |

### API

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Returns `{ "status": "ok" }` |
| `GET /api/organizations?q=&sort=&dir=&page=&page_size=` | Paged list with contact and open-deal counts and open value |
| `POST /api/organizations` · `GET/PATCH/DELETE /api/organizations/{id}` | Create, read, update and delete. The read adds the value won |
| `GET /api/organizations/{id}/delete-impact` | Counts for the delete dialog (FR-25). Also available for contacts and deals |
| `GET /api/contacts?q=&status=&organization_id=&sort=&dir=&page=&page_size=` | Paged list with counts for each status |
| `GET /api/contact-options?q=&organization_id=` | Up to 20 contacts for a picker, the given organization's first (FR-23) |
| `POST /api/contacts` · `GET/PATCH/DELETE /api/contacts/{id}` | |
| `GET /api/deals?q=&stage=&organization_id=&contact_id=&sort=&dir=&page=&page_size=` | Paged list including a `late` flag and the open value of the matching deals |
| `POST /api/deals` · `GET/PATCH/DELETE /api/deals/{id}` | A PATCH that changes the stage applies BR-2, BR-3 and BR-6 |
| `GET /api/pipeline` | All columns with their cards and totals, plus the board's open totals |
| `POST /api/deals/{id}/move` `{stage, index}` | Move a card to a column and position. Returns the deal and the new totals |
| `GET /api/timeline?contact_id=` or `?deal_id=` | Activities and stage changes, newest first |
| `POST /api/activities` · `GET/PATCH/DELETE /api/activities/{id}` | BR-7 is applied when the activity is saved |
| `GET /api/dashboard` | Tiles, 6-month series, funnel, follow-ups and the 10 newest feed items |
| `GET /api/activity-feed?limit=10&before=&before_key=` | Recent activity, newest first. The next page starts after the item given by `next_before` and `next_key` from the previous one |

## 2.6 Testing

`npm test` runs every automated check: it regenerates the API types, type-checks the frontend, then runs Vitest, pytest and Playwright (see `AGENTS.md`). Tests name the requirement IDs they cover, for example `test("FR-24 stage fills in probability")`, so a search of the tests shows which IDs have a test.

| Area | Requirements | Tests |
| --- | --- | --- |
| Starting the app, the shell, URLs and titles | FR-1 to FR-4, FR-70, FR-71, NFR-1 | `e2e/smoke.spec.ts`, `backend/tests/test_db.py` |
| Shortcuts | FR-5 | `ui/Shortcuts.test.tsx` |
| Dark mode | FR-7 | `ui/Sidebar.test.tsx`, `e2e/dark-mode.spec.ts` |
| Tables, forms and deletes | FR-10 to FR-25 | `test_listing.py`, `test_validation.py`, `test_deletes.py`, `DataTable.test.tsx`, `schema.test.ts`, `e2e/organizations`, `contacts` and `deals` specs |
| Data kept and reset | FR-72, FR-73 | `test_seed.py`, `e2e/persistence.spec.ts` |
| Record pages, timelines and follow-ups | FR-30 to FR-42, BR-7, BR-9 | `test_activities.py`, `test_followups.py`, `test_timeline.py`, `e2e/timeline.spec.ts` |
| Pipeline | FR-50 to FR-57, BR-1 to BR-6, BR-8 | `test_deal_rules.py`, `test_pipeline_move.py`, `board.test.ts`, `e2e/pipeline.spec.ts` |
| Dashboard | FR-6, FR-60 to FR-67 | `test_dashboard.py`, `e2e/dashboard.spec.ts` |
| Local time | BR-11 | `test_config.py` |
| Speed with the large seed | NFR-2 | `e2e/performance.spec.ts` |
| Accessibility and headings | NFR-3, NFR-8, NFR-9 | `e2e/a11y.spec.ts` |
| Offline fonts | NFR-4 | `e2e/offline.spec.ts` |
| Console errors | NFR-5 | `e2e/console.spec.ts`, and the console check in `e2e/fixtures.ts` |
| Tests never touch the user's data | NFR-7 | `test_test_guard.py`, `e2e/fixtures.ts` |
| Look and feel | Part 2 | `e2e/visual.spec.ts` screenshots, compared by eye with `docs/mockups/c-command-*.png` and `docs/design/*.png` |

Some checks are done by a person:
- `npm run dev` on a clean checkout, on Mac and on Linux or Windows (FR-70, NFR-6).
- Using the app end to end in Chrome the way a salesperson would, covering every section and action, with the console open and showing no errors.
- A QA pass against the applicable items of the QA checklist (console errors, heading structure, buttons and links, forms and validation, images and icons, broken links, layout at 1280px and up in Chrome), with defects logged in Jira. Website-only items (SEO metadata, GTM/GA, wp-admin, PageSpeed, live-site checks) and cross-browser testing don't apply.
