# Re:Align — User Manual

*For everyone who uses Re:Align on Windows. Version 0.1 (pre-release), October 2026.*

Re:Align helps you **sit better while you study**. It watches your posture through your webcam
and gives you a gentle nudge when you slouch. It also reminds you to take breaks, rest your eyes
and drink water.

> **Your privacy:** the camera video is analysed on your PC and **never saved or sent anywhere**.
> Re:Align only keeps numbers: scores, minutes, counts. Accounts are optional.
>
> **Not a medical device.** Re:Align gives wellness guidance. If you have pain that doesn't go
> away, see a doctor or physiotherapist.

---

## Contents

1. [Install](#1-install)
2. [First-time setup](#2-first-time-setup)
3. [How Re:Align works](#3-how-realign-works)
4. [The tray icon](#4-the-tray-icon)
5. [Nudges](#5-nudges)
6. [Today](#6-today)
7. [Breaks, eye rest and stretches](#7-breaks-eye-rest-and-stretches)
8. [Water](#8-water)
9. [History](#9-history)
10. [Achievements, streaks and the weekly summary](#10-achievements-streaks-and-the-weekly-summary)
11. [Calibrations](#11-calibrations)
12. [Settings](#12-settings)
13. [Account and sync (optional)](#13-account-and-sync-optional)
14. [Updates](#14-updates)
15. [Feedback, bug reports and surveys](#15-feedback-bug-reports-and-surveys)
16. [Your data](#16-your-data)
17. [Troubleshooting](#17-troubleshooting)
18. [Uninstall](#18-uninstall)
19. [Quick reference](#19-quick-reference)

---

## 1. Install

**You need:** Windows 10 or 11 and a webcam (built-in or USB). No admin rights are needed.

1. Download `ReAlign_<version>_x64-setup.exe` from the link the team gives you.
2. Double-click it.
3. If Windows shows **"Windows protected your PC"**, click **More info → Run anyway**. Windows
   shows this for new apps that aren't code-signed yet; it isn't a virus warning.
4. The installer finishes in a few seconds and opens Re:Align.

---

## 2. First-time setup

The first time you open Re:Align it walks you through setup (about 2 minutes). You can skip it
and come back later from **Settings › Startup & look › Setup**.

1. **Welcome**
2. **How it works and the privacy promise.** Read it, then press **Turn on camera**. This
   records that you agreed.
3. **Camera:** pick your webcam if you have more than one.
4. **Framing check and calibration** (the most important step, see below).
5. **Goals:** choose what to watch (posture, breaks, eye rest).
6. **Nudge preview:** see what a nudge looks like.
7. **Start at login:** let Re:Align start quietly with Windows (recommended).
8. **Done.** A few first-day tips appear as you explore.

### Calibrating: teaching Re:Align your "good" posture

1. Sit how you normally study, with the screen at its usual place.
2. Follow the **framing check**: your head and both shoulders must be visible, and the light
   should be on your face, not behind you. Fix anything it lists.
3. **Sit tall** and hold still for **5 seconds** while the bar fills.
4. *Optional:* do the **slouch sample** (slouch like you usually do for a few seconds). It
   helps Re:Align tell your slouch from your normal posture.
5. Give the calibration a name, such as "Desk" or "Laptop on bed".

Redo it when you move your desk, chair, camera or screen. Re:Align will also suggest
recalibrating if things look off.

---

## 3. How Re:Align works

While Re:Align is running (even hidden in the tray), it checks your posture a few times a second
and compares it with your calibration.

| State | Meaning | Tray colour |
| --- | --- | --- |
| **Good** | Close to your calibrated posture | Green |
| **Drifting** | Starting to slip | Amber |
| **Poor** | Clearly slouching | Coral/red |
| **Away** | You left the desk (after 10 s out of view) | Grey |
| **Paused** | Camera off or busy, PC locked, screen off, or you paused it | Grey |

- A slip must **last** before it counts (30 s by default, "Wait before nudging"), so reaching for
  a pen doesn't count.
- **What it watches:** head forward, leaning in toward the screen, leaning to one side, head
  tilted, head turned. You can turn any of these off.
- **Posture score (0–100):** a smoothed score of how close you are to your calibration.
- **Breaks count automatically:** leaving your desk for 5 minutes or more counts as a break.
- **Study sessions** start when you sit down and end after 30 minutes away or paused.
- **Saving power:** when your posture has been steady for a while, Re:Align checks less often.
  It checks even less while you're away, and stops completely while the PC is locked or the
  screen is off.
- **Camera in use:** if Zoom, Meet or another app needs the camera, Re:Align pauses ("Paused —
  camera in use") and resumes by itself when the camera is free.

---

## 4. The tray icon

Re:Align lives in the **system tray** (bottom-right, near the clock; click **^** if you don't
see it). Closing the window **doesn't quit**: it keeps running in the tray.

Right-click the icon for:

- **Open Re:Align**
- **Start break**: opens a guided stretch
- **Log water** (Ctrl+Alt+W)
- **Pause 15 min / Pause 1 hour / Pause until tomorrow**, and **Resume**
- **Quit**: closes Re:Align completely. If you're signed in, it first spends a few seconds
  syncing.

The icon colour shows your current state, and hovering shows a short status such as "Good ·
86".

---

## 5. Nudges

When you've been in poor posture for a while, Re:Align escalates **gently**:

| After | What happens |
| --- | --- |
| at once | The tray icon changes colour |
| +20 s | A soft **glow** appears at the screen edges. It's click-through and never covers your work |
| +40 s | A quiet **notification** with a tip, e.g. "Chin back a little 🙂" (at most one every 5 min) |
| +60 s | A soft **chime** (off by default) |

Sit up and the glow fades. After you fix your posture, Re:Align stays quieter for a few minutes.
Now and then, after 10 minutes of good posture, you may get a "Nice!".

**Nudges stay quiet when** a fullscreen app is open (games, videos), you're presenting, Windows
Do Not Disturb is on, the PC is locked, or it's within your **quiet hours**. **Focus mode** keeps
only the glow, with no notifications or sounds.

Change all of this in **Settings › Nudges**, where **Preview** shows the glow.

---

## 6. Today

The home screen shows how today is going:

- **Live score ring** and current state, with a tip for the current slip. "Show camera" swaps the
  ring for a small camera preview.
- **Sitting today, Good posture %, Breaks taken, Eye rests.**
- **Streak card:** your streak and progress toward today's goal (see §10).
- **Last week's summary:** shown Monday to Wednesday until you close it.
- **Tips for you:** 1–3 personal tips based on your last 7 days, such as "Head forward was 46% of
  your slips this week", often with a button that helps. Tell Re:Align **👍 Helped**, **Not for
  me**, or **×** to hide a tip for a while.
- **Water ring** with one-click cups.
- **Today's posture timeline** in 5-minute blocks, coloured by state.
- **Quick actions:** Pause 15 min, Recalibrate, Start break.

---

## 7. Breaks, eye rest and stretches

Reminders appear on a **small card in the top-right corner**. It never steals your typing focus.
Reminders wait while you're in a fullscreen app, presenting, on Do Not Disturb, in quiet hours or
paused.

**Break reminder** (default: after 50 minutes of sitting, a 10-minute break)
- Choose **50/10**, **25/5** (Pomodoro-style) or a custom rhythm in **Reminders**.
- **Done** counts when you actually get up: Re:Align sees you leave.
- **Snooze 10 min**, **Skip**, or **Start stretch**.

**Eye rest, 20-20-20** (default: every 20 minutes)
- Look at something about 20 feet (6 m) away for 20 seconds. The card counts down and finishes
  on its own. **Snooze 5 min** or **Skip**.

**Stretches** (sidebar › Stretches, the tray's "Start break", or the break card)
- 8 short desk stretches in 3 guided routines: **Quick break**, **Neck & shoulders**, **Wrists &
  eyes**. An animated figure shows each move, with a countdown and steps.

---

## 8. Water

- **Daily goal:** set it yourself, or let Re:Align work it out from your body weight (about 33
  ml per kg, kept between 1.5 and 3.5 L). Set this in **Reminders › Water**.
- **Log a drink:** tap a cup on Today (150 / 250 / 500 ml), press **Ctrl+Alt+W** anywhere, use
  the tray's **Log water**, or press **Log … ml** on the water reminder. The one-click amount is
  your **Cup size** setting.
- **Water reminder:** only when you're at your desk, below today's goal, and haven't logged for a
  while (default 60 min).

---

## 9. History

**Day / Week / Month** views:

- Average score, good posture %, sitting time and breaks, each compared with the period before
- Charts of good-posture % and score over time, and sitting time with breaks
- **Most common issues**, and how often you followed reminders
- A **12-week calendar heatmap** of your scores
- **Show as table** for the numbers behind any chart

New users see an empty state until there's data.

---

## 10. Achievements, streaks and the weekly summary

**Daily streak.** A day counts when at least **70%** of your monitored time was good posture,
with at least 30 minutes monitored. You can change the 70% in **Settings › Posture › Daily
goal** (50–90%). **Days you don't study don't break your streak**; only a study day that misses
the goal does.

**Badges.** There are 16, from **First Calibration** to **Night Owl Saver** and **Century**
(100 hours). Locked badges show a progress bar. When you unlock one, a small note appears in the
corner for a few seconds, never a pop-up. The sidebar shows how many new badges you haven't
looked at.

**Weekly summary.** On the **Achievements** page, see last week or this week so far: good
posture %, days on goal, time monitored, average score, breaks, eye rests, water-goal days and
your best day.
- **Copy image** puts a shareable picture on your clipboard, ready to paste into a story or chat.
- **Save image** saves it to `Pictures\Re-Align`.

The image contains only these numbers, never camera images.

---

## 11. Calibrations

Sidebar › **Tools › Calibrations**:

- Keep several calibrations (e.g. "Desk", "Laptop on bed") and choose the **active** one.
- **Recalibrate** keeps the name and replaces the measurements.
- Delete ones you don't use.

If you use sync, calibrations reach your other PCs, but **each PC keeps its own active
calibration**.

---

## 12. Settings

| Section | What you can change |
| --- | --- |
| **Camera** | Which camera; **Battery saver** (checks less often on battery); **Graphics for analysis**: *Auto* (integrated graphics on battery, the default), *Always integrated* (best battery, more memory) or *Windows' choice*. A graphics change applies the next time Re:Align starts |
| **Posture** | **Sensitivity** (Relaxed / Balanced / Strict); **Wait before nudging** (10–60 s); **What to watch for** (turn off issues that are normal for your setup, e.g. head turn with two monitors); **Daily goal** for streaks; **Recalibrate** |
| **Nudges** | Screen-edge glow on/off and strength; quiet notification; soft chime; Focus mode; **Quiet hours** (e.g. 22:00–07:00); a note on whether nudges can show right now |
| **Reminders** | A summary; change the details on the **Reminders** page |
| **Startup & look** | **Start at login**; **Theme** (System / Light / Dark); **Setup** (run first-time setup again) |
| **Privacy** | **Pause the camera** (15 min, 1 h, until tomorrow); **Send crash reports** (off by default); **Alpha questions** (on in test builds); **Export my data** (JSON and CSV files in `Documents\Re-Align`) |
| **Account** | Sign-in and sync status, profile name, sign-out choice and account deletion |
| **About** | Version; **Updates** (channel, Check now); last start time; **Logs & feedback**; where your data is stored |
| **Reset to defaults** | Puts every setting back. Calibrations and history are kept |

---

## 13. Account and sync (optional)

Re:Align works fully **without** an account. An account lets your history and settings follow you
across PCs.

**Sign in or create an account:** sidebar › **Account**.

- **Continue with Google:** your browser opens; when you're done, Re:Align comes back signed in.
  *(This needs the team to finish setting up Google; until then use email.)*
- **Email and password:** **Create an account** with a password of at least 8 characters, then
  open the confirmation email.
- **Email me a sign-in link instead:** no password needed. Open the link **on the same PC**.
- **Forgot password?:** you get a reset link, then choose a new password.

When you're signed in, the Account page shows:

- **Profile:** a display name and an initials avatar (no photo is uploaded). The name syncs to
  your other PCs.
- **Sync:** status (Synced / Syncing / Offline / Sync problem), last sync, changes waiting, and
  **Sync now**. Sync runs every few minutes, when you're back online, and when you quit.
- **Your PCs:** every PC on your account, by its Windows name.
- **Sign out on this PC:** choose **keep data** (the usual behaviour) or **delete data on this
  PC**. Deleting removes your history, calibrations and settings here; data already in your
  account stays in the cloud.
- **Delete account:** permanently deletes your account and everything Re:Align saved for it in the
  cloud. Type `delete` to confirm. You can then choose whether to delete the copy on this PC.

**What syncs:** profile name, settings (not setup progress, camera choice, consent or update
channel), calibrations, study history, reminders, water and badges. **Never synced:** video (never
stored at all).

**One PC, one account.** The first account you sign in with owns that PC's data. If someone else
signs in on the same PC later, sync pauses so two people's data never mix; the second person can
use **Sign out and delete data** (or the same offer after account deletion) to hand the PC over.

Your sign-in is kept in **Windows Credential Manager**, not in a plain file.

---

## 14. Updates

Re:Align checks for updates a minute after it starts and every 6 hours. When one is ready, a strip
at the top says **"Re:Align X is ready"**. Choose **Install and restart** (takes under a minute)
or **Later**. Nothing installs without your OK.

**Settings › About › Updates** lets you pick a channel: **Stable** (default), **Beta**, or **Alpha
(testers)**. You can also **Check now** there.

---

## 15. Feedback, bug reports and surveys

**Send feedback** (sidebar › Tools, Settings › About, or "Report a bug" when a page has a
problem):

- Choose **Something's broken / An idea / Something else**, describe it, and optionally leave an
  email for a reply.
- **Attach recent app logs** only if you tick the box. Your name, file paths, emails and long
  numbers are removed first, and **See what would be attached** shows exactly what's sent.
- **Send**, or **Save as a file** (to `Documents\Re-Align`) to send yourself.

**If a page crashes**, you'll see "This page hit a problem". Monitoring keeps running; press
**Try again**.

**Crash reports** go out only if you turn on **Settings › Privacy › Send crash reports**. They
have personal details removed.

**Alpha questions** (test builds only, can be turned off in Privacy):

- Sometimes, after a nudge, the corner card asks **"Was that last nudge disruptive?"** (Fine / A
  bit / Very). This happens at most twice a day and closes on its own.
- **Alpha survey** (sidebar › Tools) is a 3-minute end-of-testing questionnaire.

---

## 16. Your data

| What | Where |
| --- | --- |
| Settings and history | `%APPDATA%\com.realign.app\realign.db` (Settings › About › **Show in folder**) |
| Logs | `%LOCALAPPDATA%\com.realign.app\logs` (Settings › About › **Show logs**) |
| Saved images / reports / exports | `Pictures\Re-Align`, `Documents\Re-Align` |
| Sign-in | Windows Credential Manager |

History is kept for 12 months in full detail, then as daily totals. Re:Align backs up its data
file before each update changes it.

**Export my data** (Settings › Privacy) saves a complete JSON copy of the local database, plus CSV
files for sessions, posture minutes, reminders and water, in
`Documents\Re-Align\realign-export-<date-time>`. When you're signed in, the JSON also includes the
rows stored in your account.

---

## 17. Troubleshooting

| Problem | Try this |
| --- | --- |
| "Paused — camera in use" | Another app (Zoom, Meet, Camera) has the webcam. Close it; Re:Align resumes by itself |
| "Paused — camera off/problem" | Check the camera is plugged in and allowed: Windows Settings › Privacy & security › Camera › let desktop apps use it. Then pick it in Settings › Camera |
| Too many nudges | Settings › Posture: **Relaxed**, a longer wait, turn off issues you don't care about; **recalibrate** |
| Never nudged | Check you're calibrated, nudges are on, and you're not in quiet hours, fullscreen or Do Not Disturb |
| It says I'm away while I'm sitting | Improve lighting and framing (head and both shoulders in view), then recalibrate |
| Glow doesn't appear | Settings › Nudges › **Preview**. Fullscreen apps and presenting mute it on purpose |
| Can't find the window | Click the tray icon (bottom-right, near the clock) › **Open Re:Align** |
| Sign-in link says expired / didn't work | Ask for a new link, and open it on the PC where you asked for it |
| Sync says another account's data | This PC belongs to the first account that signed in on it. Sign in with that account |
| Laptop battery drains | Settings › Camera: **Battery saver** on; Graphics: **Always integrated** |
| Something else | **Send feedback** with logs attached |

---

## 18. Uninstall

Windows **Settings › Apps › Installed apps › ReAlign › Uninstall**.

The uninstaller asks whether to **delete the application data**:
- **Ticked:** removes settings, history, calibrations and logs.
- **Unticked:** keeps them in case you reinstall.

Either way, start-at-login is removed. Data already synced to your account stays there; use
**Account › Delete account** first if you want the cloud copy removed too.

---

## 19. Quick reference

| Action | How |
| --- | --- |
| Log water | **Ctrl+Alt+W** anywhere, or the tray |
| Pause | Tray › Pause, or Today › Pause 15 min |
| Start a break | Tray › Start break, or Today › Start break |
| Recalibrate | Today › Recalibrate |
| Open the window | Click the tray icon |
| Quit completely | Tray › Quit |

**Defaults:** wait 30 s before nudging · glow at +20 s · notification at +40 s · chime off ·
break 50/10 · eye rest every 20 min · water reminder after 60 min · streak goal 70%.
