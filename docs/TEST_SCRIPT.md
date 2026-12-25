# Two-phone manual test script

Run this before each release, on two Android phones with the same build
(from **Build Android test app**, or the Play internal track). Phone A is the
household creator; phone B is the housemate. Tick each box; write failures
under "Failures" at the bottom with the date and build.

Setup: both phones signed in with different accounts, notifications allowed,
phone A has at least one plant, and neither is in the other's household yet.
Reminders are never sent 21:00 to 08:00 in the household's time zone, so run
the reminder parts in the day.

## 1. Join

- [ ] A: Profile → **Invite housemate** → share the code to B.
- [ ] B: Profile → **Join a household** → enter the code → the prompt names
      A's household → **Join**.
- [ ] B sees A's shared plants without signing out. B's own plants are there
      as personal plants.
- [ ] A wrong code and an expired code both say the same "invalid" message.

## 2. Shared watering

- [ ] Share a plant. B taps **Water** on its card: A gets "B watered …" and A's card
      shows "by B".
- [ ] A turns off **Housemate activity**; B waters; A gets nothing. Turn it on.
- [ ] Three shared plants due: B taps **Water all** on Home. A gets one
      message, "B watered 3 plants", not three.
- [ ] **Water all** leaves out plants due tomorrow, snoozed plants, as-needed
      plants and A's personal plants.
- [ ] B sees no **Water** button on A's personal plant.
- [ ] B waters, then taps **Undo**: the last watering and due date go back on
      both phones, and A gets no second message.
- [ ] B waters, A waters the same plant, then B taps **Undo**: B is told it
      changed, and A's watering stays.
- [ ] B snoozes a plant to a chosen day and time: it stays on Home as
      "Snoozed until …", A sees "by B", and the reminder comes then.
      Check the day and time pickers on iOS and on Android.

## 3. Due reminder and nudge

Set a plant's `next_watering_date` in the Firebase console to about 5 minutes
ahead (allow 20 for the scheduler).

- [ ] Personal plant: only its owner gets "Time to water …".
- [ ] Shared plant: both get "needs watering".
- [ ] Tapping the reminder opens that plant, app closed and app open.
- [ ] Watering from either phone clears the reminder from both trays.
- [ ] Leave one due and unwatered: one "still thirsty" about 24 hours later,
      then nothing.
- [ ] **Quiet hours:** a plant due at 22:00 reminds at about 08:00, not
      overnight.
- [ ] **Watering reminders** off on one phone: that phone gets none.
- [ ] Add a plant and leave "When did you last water it?" on "Not sure": it
      shows on Home as due tomorrow, and the reminder comes the next day.
- [ ] Add a plant with "As needed (check soil)": it's never on Home's list and
      nobody gets a reminder, also after logging a watering.
- [ ] Edit a plant (pencil on its details): change the nickname, room, notes
      and schedule. The due date moves with the schedule, and all of it shows
      on the other phone and after a restart.
- [ ] B sees no pencil on A's personal plant.
- [ ] Per-plant reminders off: nobody gets that plant's reminder.
- [ ] No reminder arrives twice on one phone.

## 4. Leave and remove (see also session 2 in the plan)

- [ ] B leaves: B is in a new empty household; A's plants stay; B is gone
      from the members list and from every carer list.
- [ ] A invites again, B rejoins.
- [ ] A removes B. B's app switches over by itself.
- [ ] On B (rejoined), there is no remove button beside A.
- [ ] A leaves with B in the household: B becomes the creator.
- [ ] Alone in a household there is no **Leave household** button.

## 5. Account deletion with a housemate remaining

- [ ] B deletes their account. Every plant remains, including the ones B
      added; plants only B cared for are now shared; B is not in A's members
      list.
- [ ] A signs in again and nothing is missing.

## 6. Offline

- [ ] Phone in airplane mode: tap **Water** on a card. The plant shows as
      watered at once, and after about 3 seconds the bar says it will sync
      when you're online.
- [ ] Add a plant offline. The modal closes within about 3 seconds.
- [ ] Turn the connection back on. Both writes appear on the other phone.
- [ ] Search offline shows a message under the box, not an alert.
- [ ] Join offline says "You're offline".

## 7. Notification permission denied

- [ ] Deny notifications in the phone's settings. Profile shows the hint and
      **Open settings** opens the app's settings page.

## 8. Fresh install on an old account

- [ ] Uninstall, install the build, sign in with an account that has plants.
      Plants, household and members are all there; permission is asked after
      the first plant is added or watered, not on launch.

## 9. Screen reader and text size

- [ ] TalkBack on: plant cards read as one item (name, status, last watered),
      with separate "Water", "Snooze" and "Delete <plant name>" buttons.
- [ ] Screen reader on: after watering, the Undo bar stays until it's closed.
- [ ] Settings → Font size and Display size at the largest: Home, My Plants,
      Plant details and Profile don't cut off text or overlap buttons.

## Failures
