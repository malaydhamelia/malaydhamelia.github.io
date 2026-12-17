# To do

- [ ] **Patent page.** Fill the random patent box from a sample of real US patents.
  1. Run the BigQuery query for 5,000 random US patents and save the result as JSON into `projects/random-patent/`.
  2. Convert it to the page's format and make the button pick from it.
  3. Keep the 25 famous patents behind a second button, "a famous one".
- [ ] **Scheduling.** The calendar page (`calendar/index.html`) now shows how loaded each day is and has a booking section. Left to do:
  1. Create a Google Calendar appointment schedule and paste its booking address as `bookingUrl` in `content/schedule.json`.
  2. After pushing, run the "Update calendar counts" workflow once (Actions tab) so `busy.json` gets the new `load` and `parts` figures. That script change has not been run yet.
  3. Write the six level sentences in `content/schedule.json` in your own words, and decide whether to tag prep and work events in the calendar ("prep ..." and "work ..." titles).
  4. Decide where to link the calendar page from the site (the about page, or the landing text).
