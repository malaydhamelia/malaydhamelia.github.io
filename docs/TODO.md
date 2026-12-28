# To do

- [ ] **Patent page.** Fill the random patent box from a sample of real US patents.
  1. Run the BigQuery query for 5,000 random US patents and save the result as JSON into `projects/random-patent/`.
  2. Convert it to the page's format and make the button pick from it.
  3. Keep the 25 famous patents behind a second button, "a famous one".
- [ ] **Scheduling.** The calendar page (`calendar/index.html`) now shows how loaded each day is and has a booking section. Left to do:
  1. Create a Google Calendar appointment schedule and paste its booking address as `bookingUrl` in `content/schedule.json`.
  2. After pushing, run the "Update calendar counts" workflow once (Actions tab) so `busy.json` gets the new `load` and `parts` figures. That script change has not been run yet.
  3. Write the five level sentences in `content/schedule.json` in your own words, and decide whether to tag prep and work events in the calendar ("prep ..." and "work ..." titles).
  4. Decide where to link the calendar page from the site (the about page, or the landing text).
- [ ] **Making a booking.** Let visitors book a meeting from the calendar page.
  1. Set up the Google Calendar appointment schedule (hours you can be booked, slot length, buffer) and copy its booking address.
  2. Paste it as `bookingUrl` in `content/schedule.json`, so the booking page is embedded under the guide.
  3. Decide how booking should follow the guide: for example, keep slots off "do not schedule" days, and give writing discussions longer slots on light days.
  4. Make a test booking, and check that it appears in the calendar and is counted in `busy.json` after the next update.
  5. Check how the embedded booking page looks on a phone.

## Lighter site: next steps

- [ ] **Fonts on Chitur Pitur.** After the words load, ask Google Fonts for only those letters (`&text=`), instead of the whole Devanagari and Gujarati files.
- [ ] **One file for the words.** A GitHub Action that bundles `content/chitur-pitur/*.md` into one JSON on each push: 26 requests become 1, and the GitHub API check can go.
- [ ] **Animated GIFs.** Convert the large ones in `depository_/`, `repository_/`, `inlacs/` and `temp_inlacs/` (up to 18 MB each) to MP4 or WebM.
- [ ] **Duplicate folders.** `repository_/`, `depository_/` and `temp_inlacs/` repeat many files. Check which the project pages link to before removing any.
- [ ] **Pagella fonts.** Convert the four OTF files (about 220 KB each) to WOFF2. Only matters for the Palatino setting.
