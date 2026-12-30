# Calendar: busy days and free meeting hours

The Schedule section of the about page shades each day by how busy it is and shows the hours free for a meeting.
Event titles, times, attendees and links are never published.

How it works: a GitHub Action runs every hour, reads your calendar and `content/schedule.json`, and writes `busy.json`. `assets/js/calendar.js` draws it.

```
assets/js/calendar.js
busy.json                          (written by the Action)
content/schedule.json              (settings)
scripts/update-busy.mjs
.github/workflows/update-busy.yml
```

## One-time setup

### 1. Service account (in the Google Cloud project you already made)
1. Open console.cloud.google.com and select your project. The Google Calendar API is already enabled.
2. Go to IAM & Admin, then Service Accounts, then Create service account. Name it "calendar-counts". Skip the optional role and user steps.
3. Open the new service account, go to Keys, then Add key, then Create new key, choose JSON, and click Create. A `.json` file downloads. Treat it like a password and never commit it.
4. Copy the service account's email address (it ends in `.iam.gserviceaccount.com`).

### 2. Share your calendar with it
1. Open calendar.google.com, hover over your calendar in the left list, click the three dots, then Settings and sharing.
2. Under Share with specific people or groups, click Add people and groups.
3. Paste the service account email and set permission to "See all event details". Send.

If Google says sharing outside your organization isn't allowed, your institute's admin has blocked it. In that case ask me for a manual snapshot instead.

### 3. Add the secrets to your GitHub repository
Repository, then Settings, then Secrets and variables, then Actions, then New repository secret. Add two:
- `GOOGLE_SERVICE_ACCOUNT_JSON`: open the downloaded key file in a text editor and paste its entire contents.
- `CALENDAR_ID`: your calendar's email address, for example `malay.dhamelia@iitgn.ac.in`.

### 4. Upload the files and turn on Pages
1. Put all the files above in the repository, keeping the folder layout. The `.github` folder must be at the top level.
2. Settings, then Pages, then Deploy from a branch, then `main` and `/ (root)`.
3. Settings, then Actions, then General, then Workflow permissions: pick "Read and write permissions" if the first run can't push.

### 5. First run
Open the Actions tab, choose "Update calendar counts", and click Run workflow. When it finishes (about a minute), `busy.json` is updated and the page shows your days. After that it refreshes itself every hour.

## Settings

`content/schedule.json` holds everything you may want to change; its `_help` line explains each setting. The file is public, so keep names and paper titles out of it.

- `periods`: weeks that are busier than your calendar shows, such as a course run by others or exams.
- `fixed`: hours always offered on a weekday between two dates, even near a deadline.
- `deadlines`: dates of submissions. The 3 weeks before each one are shaded busier week by week (`weeksBefore`), and the last 7 days also have fewer meeting hours (`runUp`).
- `holidays`: weekdays with no free hours.
- `day` and `classDay`: how a day is divided into own work, buffer and meetings.

What an event is comes from its title, which stays private: `prep` is preparation, `work` or `focus` is own work, a course code such as `DES 612` is a class, anything else is a meeting. Events the Daily Planner makes from Giant To-Do count as own work. Any title with the word "lunch" is left out (`IGNORE_TITLES` in the workflow's `env`).

A change shows after the next hourly run, or at once if you run "Update calendar counts" from the Actions tab.

## Notes
- The page covers 12 months back and 6 months ahead. Change `MONTHS_BACK` and `MONTHS_AHEAD` in the workflow's `env` section if you want a different range.
- `busy.json` is public. It contains only dates, shades and free hours.
- GitHub pauses scheduled workflows in repositories with no activity for 60 days. If that happens, re-enable it from the Actions tab.
