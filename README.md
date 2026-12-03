# America House Live Questors

Feeds the **Live Questors** list on [america.co/quests](https://america.co/quests).
A GitHub Action runs every 15 minutes, reads the America House Google Sheet and updates `questors.json`.
america.co reads that file, so adding someone is a sheet edit, not a code change.

(The viewership counter's America House number comes from the AH view tracker, ah-viewtracker.vercel.app.)

## The sheet

One tab named **Questors** (import `sheet-template/Questors.csv` to start), shared as **Anyone with the link can view**:

| Name | Instagram | Quest (finishes "Day N of …") | Day 1 date | Show |
|---|---|---|---|---|
| Mack Canady | @basedlegos | posting every day until we have world peace | 2026-11-13 | yes |

The site shows "Day N of …" and counts up by itself every day. Set `Show` to `no` to hide someone.

Set the sheet's ID (the long part of its URL between `/d/` and `/edit`) as a repository **variable** named `SHEET_ID`
(Settings → Secrets and variables → Actions → Variables).
