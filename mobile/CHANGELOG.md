# Changelog

Tester-facing release notes for the Sensorium mobile app (closed testing on
Google Play). The web app deploys continuously and is not versioned here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/):
one section per version, `Added` / `Fixed` / `Changed` groups, plain
tester-facing language. Entries are added under `Unreleased` with each change
and moved to a versioned section on release. See `README.md` (Building and
release) for the release ritual.

## [Unreleased]

## [1.6.1]

### Changed

- When you introduce yourself to a new cluster, your answers from your last cluster are filled in for you. Change anything you like before you save. The question about what you hope to get from this cluster stays blank, since that depends on the cluster.
- Voting in Governance now takes two steps: pick Yes or No, then tap the button to cast it. You can change your vote until the vote closes.
- Replacing a member and suggesting a cluster name now open as a sheet from the bottom of the screen. The start button stays off until you pick a member or type a name.

### Fixed

- If a Governance vote can't be started, the reason now shows on the form you're using, in plain words, instead of on the page behind it.
- Suggested cluster names are now limited to 50 characters, the most a cluster name can have, so longer names no longer fail when you start the vote.
- When Governance can't load, it now says so and offers Try again instead of showing "No open votes right now."
- When chat, Clusters, Members or Signals can't load, they now say so and offer Try again instead of looking empty. Chat no longer loads forever when its cluster can't be reached.
- The button on a member's profile now says "Open cluster chat" instead of "Message" and their name, because everyone in the cluster can read what you write there.
- "Your cluster is ready" now shows members' photos instead of only their initials.
- When you search for an emoji to react with in chat, the results now stay above the keyboard instead of behind it. The emoji view also has more room, and it remembers the skin tone you chose.

## [1.6.0]

### Changed

- Before you join a birthday queue (Exact Birthdate, Birth Year + Month, Birth Year), it now says it can take a long time to fill, since 8 people have to share the same birthday, month or year.
- Choosing how to match at signup now says birth modes can take a long time to fill.
- The card for joining a queue no longer lists "What happens next". That list now appears only after you join.
- Cluster chat has a call button at the top, next to the menu. During a live call it takes you to that call.
- When the message box is empty, the send button is now a microphone for recording a voice note. It turns back into send as soon as you type or attach a photo.
- The + button in chat now holds Gallery and Camera, and the photo button is gone from the message box. Raise a signal is on the Signals page in the cluster menu.
- Commenting on a post now uses the same box as chat: + on the left holds Gallery and Camera, and GIF is on the right. Your profile picture is no longer shown in it.
- Creating a post now has separate Gallery, Camera and GIF buttons, so adding a photo takes one tap less.
- Invitations to join a cluster now show who invited you or that a spot opened up, with the cluster name in large text and how long you have left to answer. Tap an invitation from a member to see who’s in the cluster.
- The Lavender, Sage and Ocean cluster themes look cleaner in light mode: white cards, lighter borders, clearer colors, and text that matches the theme instead of brown.
- The chat and the pages inside a cluster look calmer in light mode: Lavender, Sage and Ocean backgrounds are nearly white, with fewer outlines and softer boxes, and the Governance actions are filled instead of outlined.
- Dark mode gets the same calmer look inside clusters: every theme has the same gray background and black cards without outlines, and boxes, labels, outlines and received messages use the same gray in every theme.
- Proposing a meetup is easier to follow: each time is its own card with everyone's photo and a short line such as Works for 7 of 8, late for Yuna. Tap it to see each member's local time. The timezone is a small line at the top, and the Propose button stays at the bottom and says how many times are still missing.
- Voting for a meetup time is on one screen: each time shows who voted and how many more votes set it, and times that are late or early for you are marked. Tap another time to change your vote, then confirm with the button at the bottom.
- Once a meetup is set, the Join button appears when joining opens, 10 minutes before the start.
- Choosing Meetups or Signals in the cluster menu now takes you back there from the Propose times page or an open signal.
- Declining an invitation now asks in the same dialog as other permanent actions, on the card and on the details page.
- Recording a voice note now happens in the message box, with moving bars that show the microphone hears you. You can pause, stop to listen first, or send straight away. The screen stays on while you record.
- Discarding a voice note of 5 seconds or more, or leaving the chat with one, now asks first.
- The last 10 seconds of a voice note count down before it stops at 2 minutes.
- If the microphone is blocked, tapping it offers a shortcut to Settings.
- Voice notes in chat show their sound as bars that fill in as they play. Tap or drag the bars to skip, and tap the speed while playing for 1.5x or 2x. Notes sent from version 1.5.1 or earlier show a plain line instead.
- Your own voice notes now have the same color as your messages.
- Delete and edit buttons have new, softer trash and pencil icons, and Settings has a matching gear. The Home and Posts tabs have new icons in the same style. Post comments and cluster chat have new, rounder speech bubbles.

### Fixed

- Opening a call while recording a voice note stops the recording and keeps it, so you can send it afterwards.

## [1.5.1]

### Changed

- Open Mix now shows how many people are waiting instead of "8 of 8 in queue", and explains that a cluster forms when 8 people fit each other's age preferences.
- Choosing your date of birth at signup now shows day, month and year side by side, so you can go straight to your birth year instead of paging through months. The chosen date is written out with the month name.

### Fixed

- On iPhone, sending a chat message with the keyboard open now shows your new message instead of leaving it hidden behind the keyboard.
- An open chat no longer keeps contacting the server every few seconds when nothing is happening, which saves data and battery.
- A post deleted from a profile now disappears from that profile right away.
- Voice notes in chat show their play button and length right away instead of a line of text that turns into a player. Tapping play while a note is still loading starts it as soon as it is ready, and a note that fails to load can be retried.
- On iPhone, voice notes play even when the silent switch is on.
- Voice notes can be played again after they finish, without leaving the chat. The same goes for the preview before you send one.
- On Android, email confirmation and password reset links from the Play Store app open in the app.
- The New post and Create a cluster buttons are now raised like the cards around them.
- Changing your age preferences while you wait in the Open Mix queue now checks for a match right away, instead of waiting for someone else to join or leave.

## [1.5.0]

### Added

- If the app hits an unexpected error, you now get a clear recovery screen instead of a blank screen, and we receive a diagnostic report with the device and app version so we can fix it faster.

### Changed

- Posting now shows what is happening: the composer closes right away and the Posts tab shows your post being sent, then confirms it. If it fails, you can retry or edit it while the app stays open, without writing it again. A post waiting for a connection can be discarded.
- Deleting all notifications now asks you to confirm first.
- Buttons stay in full colour while they are working, and accepting an invitation says "Accepting…".

### Fixed

- A comment or reply you send is now scrolled into view and highlighted with a soft tint that fades away. Comments opened from a notification use the same highlight.
- Accepting or declining one invitation no longer shows progress or errors on your other invitations, and errors are written in plain words.
- Photos you upload no longer carry hidden location or camera details (EXIF metadata), including photos small enough to upload without resizing.
- Signal reply counts stay accurate in clusters with many replies.
- On iPhone, cards now stand out more clearly from the page.

## [1.4.0]

### Changed

- Your sign-in is now stored encrypted, with its key kept in the phone's secure keychain. You need to sign in once after this update.
- Test builds shared through Firebase App Distribution are now signed with the app's own release key. Uninstall your current Sensorium test build once before installing the next one; Android will not install it over the old build. You will need to sign in again.
- The call screen no longer has a chat. Use the cluster room's chat instead.
- Content cards now use the same raised surface on every screen in both light and dark mode, so Settings, Home, Meetups, Votes and Queues no longer show cards that blend into the page. Cream stays the light page background, dark mode keeps its near-black cards, and cluster and mode cards keep their soft tonal color.
- Votes and Signals in cluster chat now use the same raised card style as the rest of the app, with rounded corners and a soft shadow.
- The Meetup voting card is tidier: the time left to vote is a clock pill beside the title on every step, and the ballot title is now Pick a time so the pill fits on small screens. Your pick says how many more votes it needs, and the progress dots, participation line, ballot instruction, quorum sentence and Back to room button are gone. The extra 12-hour time line only appears on devices that use a 12-hour clock.
- Proposing a meetup no longer repeats the "add two times" reminder in three places. The progress line above the button is the only reminder, the button reads Propose times until two times are ready, and the extra "Agreed on times in chat?" line is gone.
- In light mode, dialogs, sheets and menus now dim the page with a warm scrim instead of a grey one, so the cream background no longer looks muddy. Confirmation dialogs now keep Cancel as plain text and style only the confirming action: filled for safe actions, outlined red for destructive ones.

### Fixed

- Forgot password, sign-up and Google sign-in no longer fail with "Something went wrong" in test builds.
- Email confirmation and password reset links now open the app directly when it is installed, and work on any device. If a link has expired or was already used, you see a clear message with a way to request a new one. Google sign-in is better protected against other apps intercepting it.
- The login, sign-up, password, onboarding, appeal and account restricted screens show their content on a white card again in light mode, instead of blending into the page.
- The @mention list in chat now has an outline and shadow, so it stands apart from the messages behind it.
- The @mention list in chat, comments and Signal replies scrolls on Android again, so you can reach every member, not just the first few.
- Calls no longer ring the cluster before you choose your microphone and camera. Starting or joining a call, from the room, the ring, or a notification, now shows the device choices first, and backing out there rings no one.
- Joining a call on a second device no longer drops you from the call. The first device closes its call screen and the second keeps your place.
- Someone whose app closes, crashes, or loses its connection mid-call now leaves the call within moments instead of showing as in it for up to 30 minutes. A call left with no one in it ends for everyone.
- Hanging up and starting a new call right away no longer bounces you back to the room.
- Signing out from any screen, or being signed out remotely, now clears cached clusters, chats, posts and profiles, so the next account on the same phone never sees the previous account's content.
- Email and password errors on the login, sign-up, forgot password and reset password screens now use clear, consistent wording instead of raw server messages.
- A call that briefly loses its connection keeps your place once it reconnects, instead of closing the call screen.
- Upload errors now show the real reason instead of being mistaken for a connection problem.

## [1.3.0]

### Added

- On iPhone, you can now sign in or create an account with Sign in with Apple. If Apple shares your name, onboarding fills in your display name for you. Sensorium needs an email address, so an Apple Account that doesn't share one (some accounts created with a phone number) is asked to continue with Google or email instead. Deleting an account that uses Sign in with Apple asks you to confirm with Apple once, which disconnects Sensorium from your Apple ID.
- Cluster calls now ring you wherever you are in the app. If the app is closed or in the background, you get a push notification. Tap Join to enter the call.
- You can now block a member from their profile, from the member menu, or right after reporting them. Blocking hides your content from each other in every shared cluster, without removing anyone from the cluster. Blocks live under Settings, Safety, and you can unblock at any time.
- Home now shows the queues you are waiting in, with how many of 8 have joined so far. Tap one to open that matching mode. If you have joined a queue but are not in a cluster yet, Home shows your queue instead of the getting started steps.
- Photos you pick for chat, a post, or a comment now open in a crop screen first. Drag the corners or edges to crop freely, drag inside the frame to move it, snap it to Original, Square, 4:3, or 16:9, or rotate the photo. Tap Done to keep it as is, and the crop button on the attached photo crops it again.
- Posts and comments can now attach a photo taken with the camera, not just one from your library, the same as chat.

### Changed

- In cluster chat, the Raise a signal, Start a call and Record Audio icons now use the same soft color as the photo and GIF buttons.
- The introductions screen now has a Back button, a short line saying who sees your answers and that all are needed, and a Save button pinned to the bottom with how many you've answered. Questions no longer show a red Required line under each box before you start, and screen readers now read each question as its answer box's label.
- The cluster menu now ends with Back to Home, so you can get home from any cluster screen in one tap.
- Before you join a cluster, the Posts and Clusters tabs now say what will appear there. Posts has a Find your cluster button that takes you to matching. Notification preferences in Settings now explain that each cluster gets its own settings, with a link to find your cluster.
- The welcome card on Home now ticks off your profile step once it has a photo, bio and status, shrinking it to a row marked Done, and highlights the step to do next. Joining a queue ticks off that step too, and the card now stays above your queue until every step is done.
- Edit profile now has one Save changes button, pinned to the bottom of the screen and above the keyboard, that saves everything you changed, instead of a button per section that all spun together. After a save it shows Saved with a check until you edit something again. Saving with an empty display name now says a name is needed, instead of doing nothing. Changing your photo still saves right away.
- Read receipts are now kept for 90 days. Message info on an older message says so instead of listing who has seen it.
- If you haven't picked a theme, the app now uses the light theme instead of following your phone's dark mode. You can still pick System or Dark under Settings, Appearance, and a theme you already chose stays as it is.
- On iPhone, the dark mode app icon now uses the blue accent from the app's dark theme. Before, dark mode showed an older orange version.
- A photo attached in chat or to a comment now shows as a large preview above the message box. While it sends, it stays there dimmed with a spinner.
- Mentions in chat, comments, and Signal replies are now bold accent text without an underline, and tapping a member mention opens their profile. Chat messages that mention you get a tinted bubble so they stand out.
- The room only asks you to propose or vote on a Cluster Meetup after you finish your introductions. A confirmed or live meetup still shows, so you never miss one.
- On Propose times, the day and time boxes are now white in light mode and black in dark mode, so they stand out from the option card.
- The Amber chat theme is gone from Appearance. Clusters that used it now show the Default theme.
- Signals and community votes in the chat are now clearer cards. Each one is labeled Signal or Community vote, shows its status with a colored dot, and lists who started it along with the reply count or the time left.
- The GIF picker now shows each GIF whole, in its own shape, in two columns instead of cropping every preview to a wide box. It is taller in chat and comments, and it keeps loading more GIFs as you scroll instead of stopping at 24.
- The GIF button in the post composer now matches the one in chat and comments.
- The send button in chat and comments hides while the GIF picker is open, since picking a GIF sends or attaches it.
- Past votes in Governance are now a compact list in one card. Each vote shows its outcome, the date it started, and a quiet tally bar with the yes and no counts.

### Fixed

- The cluster menu and the menu above the chat message box now have a border and shadow, so they no longer blend into the chat behind them.
- In light mode, the message box in cluster chat with the Default appearance is now white instead of the same color as the chat behind it.
- In light mode, each question on the introductions screen now sits on its own card instead of blending into the page.
- Sections on a member's profile now sit on raised cards, white in light mode and near-black in dark mode, instead of matching the page.
- Reactions in a busy cluster chat no longer go missing. The chat now loads reactions for the messages on screen, and loading earlier messages brings in their reactions too.
- On iPhone, signing in or creating an account with email and password now shows the human verification check. Before, it opened a blank Cloudflare page in Safari and the sign-in never finished.
- On iPhone, the human verification sheet and the country and time zone pickers no longer slide under the status bar at the top of the screen.
- On Android, the loading placeholders for posts no longer show a pink band and a square inner box while they pulse.
- Photos that are still loading now show a soft shimmer sweeping across the frame. The old pulse was barely visible.
- Photos larger than 5 MB can now be sent in chat, posts, and comments. They are resized before upload, so only GIFs still have the 5 MB limit.
- On some Android phones, the phone's back button left the app instead of going back to the previous tab or screen.
- Signal cards, on the Signals list and inside a signal, now stand apart from the page: white in light mode and near-black in dark mode.
- On Android, the strips behind the status bar and the gesture bar now match the app background instead of showing a white band in light mode.
- Notification times like "just now" no longer wrap onto two lines or get cut off.
- The Meetups page no longer says "You met this week" when no meetup took place. A meetup that ended with nobody joining now just reads as ended.
- Scrolling a cluster chat is smoother after loading earlier messages several times.
- Scrolling back and forth through a long cluster chat no longer jumps around photos and GIFs. Each one keeps its size instead of briefly resizing as it scrolls back into view. Photos in a room left open for a while no longer flash back to loading, download again, or turn into "Image unavailable" after a brief connection drop.
- The report form now opens as a sheet from the bottom, with reasons shown as compact chips. The details box and Submit button stay just above the keyboard while you type, and the sheet moves smoothly as the keyboard opens and closes. Reports now need a short description of what happened.
- The Delete account confirmation now opens as the same bottom sheet, so the confirmation box and button stay above the keyboard.
- The Open Mix description no longer mentions location, since location-based matching is not available yet.
- Sending a message now scrolls the room to your new message.
- Your own messages no longer count as new messages in the room badge.
- The Posts feed loads faster and appears in one go: author names, like and comment counts, and the Top order no longer fill in after the posts show up. Like and comment counts on older posts in busy clusters are now accurate.
- Long posts in the feed now end with an inline "… more" on the last visible line instead of a separate Read more button. Tap anywhere on the post to read it in full.
- Opening a post from the feed is now instant, and the post page shows the post and its comments in one go instead of filling in names, comments and likes afterwards. Like counts on posts and comments are now accurate in busy clusters.
- The Posts loading placeholder now matches the shape of a post and gently pulses (it stays still when Reduce Motion is on).
- Cluster chat no longer sometimes leaves the message box behind after the system Back gesture, returning from the app switcher, or swiping back out of and into a room.
- In-call chat now follows the keyboard smoothly instead of jumping after the keyboard has finished opening.
- Destructive icon badges no longer show as solid red squares in dark mode; Leave cluster, Replace a member, and the restricted account badge now use a soft red tint like the web app.
- The Appearance and Account sections in Settings now show their icons, matching the other sections.
- The app icon no longer looks oversized on Android or iOS; the logo now has the same padding and proportions as the Play Store listing.
- Like and Comment on post cards are now spaced evenly across the card, with the same space before Like, between the two, and after Comment.
- In light mode, member cards on the Members page are now white so they stand out from the page, like post cards.
- Post images now start loading as soon as a post appears, and each image downloads once instead of twice.

### Changed

- Post images now show a pulsing placeholder while they load, instead of an empty gray box.
- Photos and GIFs in cluster chat now show a pulsing placeholder while they load, instead of a blank gap.
- Queue cards on Home, the member list after creating a cluster, and pending created clusters now stand apart from the page in light mode.
- Writing a post now opens a full-screen composer with plain title and text fields, a large preview of the attached image or GIF, a character count, and image and GIF buttons that sit above the keyboard. Closing with an unsent draft asks before discarding it.
- Editing a post now uses the same full-screen composer, showing the post's image or GIF while you edit and asking before discarding unsaved changes.
- Local Radius matching is paused for now. It no longer appears in onboarding, the Clusters tab, or the get started steps on Home, and the app no longer asks for location permission. The Privacy Policy and Terms are updated to match.
- Refreshed look across the app: new icon set with filled icons for the active tab, fewer outlined boxes, and smaller, quieter buttons on cluster cards.
- On cluster cards, the chat icon and its unread badge now sit beside the cluster name instead of crowding the mute bell in the corner. Tapping anywhere on the card opens the chat.
- Light mode no longer has bright white panels: sheets and the chat room now use the same soft cream as the rest of the app.
- Post cards are white in light mode, matching how they sit darker than the page in dark mode, so posts stand out from the page and from cluster cards. Post titles use the app's display font, so they read as headings instead of heavy bold text.
- Post cards are more compact and easier to scan: the post menu moved to the top corner, the feed shows short times like "3h" (the full date stays on the post page), post text is slightly larger, and Like and Comment are now full-width labeled buttons that are easier to tap.
- The Comment count on post cards is now a plain label instead of a tap target; open the post to read and write comments.
- Cluster cards are simpler: the mode and member count sit on top, and the cluster name is now the bottom line next to the chat and mute buttons. The "Active" and "Complete your introductions" lines are gone.
- Secondary text and icons in light mode are now a warmer brown instead of a muddy gray, and main text is a slightly softer dark brown instead of near-black.
- The Appearance theme choice in Settings is now a single segmented control, and the profile card opens your profile from anywhere on the card. On Settings and Edit profile, button icons now use the same soft brown as the other icons, and the photo buttons on Edit profile use regular-weight labels. Form field labels and input borders in light mode are softer too.
- The Notifications menu (three dots, top right) now holds Mark all read and Delete all notifications. Delete all now runs right away without a confirmation step.
- Notifications older than 3 days are now removed automatically, keeping your notification list focused on recent activity.
- Delete account and Leave cluster entry buttons are now neutral; red stays on the confirmation action, plus in destructive menus and sheets.
- Remove option in the meetup time menu is now neutral instead of red.
- Post images in the feed now sit in one square frame, so cards stay the same size whatever was uploaded. The whole picture always shows, never cropped or zoomed in, with a soft blurred backdrop filling any spare space.

## [1.2.0]

### Added

- When your cluster forms, you now also get an email letting you know it is ready, alongside the push notification.

### Changed

- Screens like a cluster room, post, profile, and settings now open on top of the tab bar, so the iPhone edge-swipe back gesture works and Android back uses the normal system animation.
- Leaving the call screen with back or the edge swipe now leaves the call. It no longer keeps running in the background while you use the rest of the app.
- Crash reporting has been removed, and the privacy policy no longer lists a crash-reporting provider.
- Recent posts are no longer listed on Home. New posts now show as a count badge on the Posts tab, and opening Posts clears it.
- The Posts tab now shows a new post count on each cluster chip, so you can see which cluster has something new. Opening a cluster clears only that cluster's count, and the Posts tab badge keeps counting the clusters you have not opened yet.
- Mark all read now lives in the Notifications overflow menu alongside Clear all notifications, so the header stays uncluttered.
- Removed subtitles that repeated the page title on Clusters, My reports, Introductions, and Settings, plus the first create-cluster step.
- Muted members now live on their own page under Safety, with the note that muting is private shown there.

### Fixed

- In cluster chat, the Android back gesture now closes the keyboard and then leaves the room on the next press, instead of needing an extra press.
- The discard button and the preview screen's delete button for voice notes are now red in dark mode instead of pink, matching other delete actions.
- The member strip at the top of cluster chat no longer clips the left edge of your own ringed avatar.
- The New/Top sort control on Posts no longer runs off the right edge on narrower phones.
- The Sign out confirmation now uses the same centered dialog as other confirmations, so its buttons keep a normal size instead of stretching into oversized pills.
- The keyboard now closes when you move to another screen instead of staying open over the next page.
- Fixed the bottom of typed text clipping in the login, signup, and other single-line fields on iPhone.
- Fixed the iPhone meetup planner showing a stray date selector under the time options. Date and time pickers now open in a sheet, matching Android.
- Destructive actions are now red in dark mode everywhere instead of pink, including delete account, clear notifications, remove meetup option, leave cluster, and remove location.
- The keyboard now closes when you leave cluster chat instead of staying open on the next screen.
- The Appearance theme cards now stack the preview above the name and description when your phone's text size is larger than default, instead of squeezing the description into a thin column.

## [1.1.0]

Initial closed-testing release on Google Play.

### Added

- Open Mix now has optional match preferences: choose an age range you are comfortable being grouped with (Any age by default).
- Profile photos can now be cropped to a square and taken with the camera, not just picked from the gallery.
- You now get notified when someone replies to a Signal you raised, and when a Signal you helped with is marked in progress or resolved.
- You can now @-mention members in signal replies, with suggestions as you type and tappable names, just like in chat.
- You can now @-mention members in post comments, with suggestions as you type and tappable names, just like in chat.
- You can now edit your own post comments, just like chat messages (an edited comment shows an "edited" marker).
- You can now send voice notes in cluster chat: record up to 2 minutes, preview before sending, and play back with a simple player showing the time.
- You can now copy a chat message: long-press the message and tap Copy.
- You can now attach a photo taken with the camera in cluster chat, not just from the gallery.
- You can now swipe a chat message right to reply to it, without opening the long-press menu.
- You can now react with any emoji in cluster chat: long-press a message, tap the + button for the full picker with search and skin tones, or use the quick reactions as before.
- Cluster cards now have side-by-side chat and bell buttons: chat jumps straight to the room, and the bell mutes push notifications for 1 hour, 8 hours, 1 day, or until you turn them back on. Muted clusters stop buzzing but keep their unread badge.
- Required onboarding fields are now marked with a red asterisk.
- The email verification screen now mentions checking your spam or junk folder if the confirmation email is missing.

### Changed

- Delete and other destructive confirmations now use a centered dialog with stacked, full-width actions, so the decision reads clearly before you commit to it. The Delete option in post and message menus now uses the same neutral color as Edit.
- The chat room member strip now shows as many whole faces as fit your screen, with a +N badge for the rest, instead of spilling onto a second row on narrower phones. The message box also uses a shorter hint that fits on one line.
- Tidied icons, spacing, text sizes, and accent colors across screens so things line up and read consistently.

### Fixed

- Picking a mention suggestion now replaces the letters you typed instead of leaving the last one behind, in chat and post comments.
- Busy chat no longer buzzes for every message: you get one notification per cluster that quietly updates with the recent messages until you read it, instead of a stack of buzzing alerts. Each one now names its cluster and shows who said what. Mentions still alert loudly.
- Deleting your account now also removes the photos you shared in clusters you had already left.
- Declining a cluster invitation is now final for that cluster: you will not be invited to it again, and both apps ask you to confirm before declining.
- Fullscreen profile photos are now sharp instead of blurry.
- Fixed profile photos sometimes showing only on the edit screen and as initials everywhere else.
- Fixed uploading a profile photo crashing on Android.
- Fixed the chat composer sometimes floating mid-screen after returning from the app switcher on Android.
- Fixed the back button closing the app from cluster screens (chat sections, signal detail, meetup planner, member profiles) opened from a notification. It now returns to the chat room instead.
- Fixed the phone back button leaving the app to the phone home screen from posts, queues, invites, discovery, settings pages, legal pages, and later onboarding and cluster creation steps. System back now follows the same trail as in-app back, with a sensible parent when there is no history. The chat room no longer forces home when history exists.
- Fixed your own profile photo flashing back to your initial on every screen. Avatars now load from the cache again.
- Fixed faces in the chat room member strip looking cut off at the top and bottom.
- Fixed GIF search results hiding behind the keyboard in chat. The results now stay visible while you type.
- Fixed sent chat text reappearing in the message box when you tap it again right after sending, which could resend the same message twice.
- Fixed the in-call mute, camera, and speaker buttons being nearly invisible in light mode.
- Fixed the "mode unavailable" notice being hard to read in dark mode.
