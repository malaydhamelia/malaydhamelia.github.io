# To do

- [ ] **Patent page.** Fill the random patent box from a sample of real US patents.
  1. Run the BigQuery query for 5,000 random US patents and save the result as JSON into `projects/random-patent/`.
  2. Convert it to the page's format and make the button pick from it.
  3. Keep the 25 famous patents behind a second button, "a famous one".
- [ ] **Busy periods.** Each semester, update `periods`, `deadlines` and `holidays` in `content/schedule.json` (now set up to April 2027).

## Lighter site: next steps

- [ ] **Fonts on Chitur Pitur.** After the words load, ask Google Fonts for only those letters (`&text=`), instead of the whole Devanagari and Gujarati files.
- [x] **One file for the words.** A GitHub Action writes `content/chitur-pitur.json` with each word and its place; a word's text is fetched when it is opened.
- [ ] **Animated GIFs.** Convert the large ones in `depository_/`, `repository_/`, `inlacs/` and `temp_inlacs/` (up to 18 MB each) to MP4 or WebM.
- [ ] **Duplicate folders.** `repository_/`, `depository_/` and `temp_inlacs/` repeat many files. Check which the project pages link to before removing any.
- [ ] **Pagella fonts.** Convert the four OTF files (about 220 KB each) to WOFF2. Only matters for the Palatino setting.
