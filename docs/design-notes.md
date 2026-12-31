# Ufuqly design notes

Written in phase 0 (21–22 Dec 2026) after looking at each reference once. Later phases use this file
instead of browsing again. Design skill: `taste-skill:design-taste-frontend` (kind: **software**, a
consumer app). Reference sites are for ideas only: no code, copy, pictures or signature effect is copied.

## 1. Brand (from `Ufuqly-logo/` and `ufuqly-favicon/`)

- **Idea: ufuq = horizon.** The wordmark "ufuqly" is cut along one horizontal line. The top half is
  ink; the bottom half drops a few pixels right in horizon blue, like a reflection under the horizon.
  The favicon repeats it: a navy sky over a deep-teal sea, with a "u" cut by the line. One horizon
  line is the motif for the whole product: dividers, the preloader, the Result Clock.
- **Colours, sampled from the logo files:**

  | Role | Light | Dark (bands, preloader, launcher) |
  |---|---|---|
  | Ground | `#F4F6FA` | sky `#0E1530`, sea `#0C2E45` |
  | Ink | `#121A33` | `#F4F6FA` |
  | Horizon | `#38A3D1` | `#7FD3F0` |

- The wordmark is an SVG traced from the PNG (phase 8), with its two halves apart so the preloader can
  move them separately.

## 2. Tokens (set in `src/app/globals.css`)

- **Type (dealt by the skill for a software page, first pairing):** Funnel Display for headings
  (weight 400, tracking -3% to -4% at 40px and up), Funnel Sans for text (400; 500 for buttons and
  labels), DM Mono for dates, countdowns and record ids. Loaded with `next/font/google` (self-hosted).
  Never 700 or 800; nothing under 13px; lines at most 62 characters.
- **Sizes (1440 / 390):** h1 72/38, h2 48/30, h3 28/24, lead 20/18, body 16 (line 26), small 14,
  label 13 in sentence case, stat 38/28. Fluid with `clamp()` between 390 and 1440.
- **Colour roles:** ground, surface `#E7EAEF`, ink, muted `#5E667A` (5.3:1), horizon blue for fills
  only (2.65:1 on the ground, so never as text), link blue `#1D6F96` (5.15:1), button = horizon
  fill with ink text (6.0:1). Status: success `#15803D`, warning `#A15C07`, danger `#B42318` (all
  at least 4.5:1). Inverse band: ground `#121A33`, surface `#1E273F`, muted `#959BA9`.
- **Radius: round** (consumer app): 12px for controls, 20px for cards, 28px for panels and the chat
  window, full for pills and chips.
- **Spacing:** 4px base (Tailwind default scale). Tap targets at least 44px, 8px apart.
- **Motion:** fast 150ms, base 240ms, slow 420ms; ease out `cubic-bezier(0.22, 1, 0.36, 1)`, in-out
  `cubic-bezier(0.65, 0, 0.35, 1)`. Under `prefers-reduced-motion` every duration drops to 0 and
  nothing stays hidden.
- No violet or lavender anywhere (skill rule).

## 3. The references, one at a time

**More Nutrition** (Webflow; GSAP 3.15, SplitText, ScrollTrigger, Lenis)
- **Preloader:** a fixed full-screen `.loader` in the brand ground (sage `#B6CBA5`) with a small
  spinner bottom-right. Lenis is stopped (`html.lenis-stopped`) until assets load (3–7 s seen).
  Then the logo, a Lottie on a "stage", draws itself in and **stays as the top of the hero**: the
  preloader's logo is the hero's heading, so nothing jumps when the loader leaves.
- One-colour type (green on sage), condensed uppercase at -3% tracking, pill nav chips, stat
  circles joined by a line.
- Take: the logo that hands off into the hero; scroll locked only while loading. Leave: the long
  wait and Lottie (not in the stack; use GSAP on the SVG halves).

**Budarina Studio** (light `#F2F2F2`, Inter Display 72/600 at -5%)
- Floating nav in a white rounded bar with a soft shadow; a small proof pill above the h1; black
  pill CTA; a status line with a green dot under it ("2 spots in Dec"); logo marquee.
- Take: the floating rounded nav bar, and the status-dot line, which becomes the Result Clock's
  "confidence" line.

**Pheratech** (Webflow; GSAP 3.15, ScrollTrigger, Lenis; Söhne)
- **Text loading animation:** on a near-black screen the wordmark assembles with letters arriving
  out of order (some missing, then filled), the tagline types in character by character, and a
  counter in the corner runs 000 → 100. After it, the hero h1 is split into characters (42 split
  nodes) and revealed.
- **Navigation panel:** an outlined rectangular toggle (1px border, 128×40) labelled MENU, which
  becomes CLOSE. It opens a right-aligned list of large links (34px, -1.7px tracking) straight over
  the dimmed page, with no panel behind them. Links come in from the right (x 11px → 0, opacity
  0 → 1) with about 60ms stagger, top link first.
- Take: both. The menu becomes the landing page's menu (full screen at 390, a right-aligned list on
  desktop). The character assembly is used for the preloader's tagline and the hero heading.

**Budarina, "Present UI as a PRO"** (Framer; Clash Display 80/600, Poppins)
- A solid dark rounded-rect CTA with an icon beside a tonal grey one; a grey rounded trust strip with
  avatars and a rating; dark sections `#161616`; card radius 20–28px.
- Take: the CTA pair (solid plus tonal) and the strip shape, filled with real facts only (for
  example the count of checked scholarships and boards), never ratings or quotes.

**Starty** (Google Sans Flex 80/400 at -4.5%; lime accent)
- A marker highlight under one key word (a gradient band from 62% to 92% of the line height),
  checklist rows with done and pending states, conic-gradient progress rings, a floating pill nav.
- Take: the marker band under one word in horizon blue; done/pending rows for the plan timeline and
  Funded Path lanes; a conic ring for the Result Clock's confidence.

**Budarina, "UI Design & Systems"** (Clash Display, Poppins, Inter)
- A dark section with large top corners (about 72px) rising over the light page; paragraphs in grey
  with key phrases in full white.
- Take: the large-radius band rising over the page (landing page, once); key phrases in full ink
  inside muted paragraphs.

**Delta Cafés** (Nuxt, Lenis; trade-gothic plus a light display face in the same line)
- Desktop nav split around a centred logo; a pill button paired with a separate round arrow button;
  a headline that mixes a heavy and a light face ("COFFEE that AWAKENS"); tilted archive photos.
- Take: the split nav around the centred wordmark on desktop; pill plus round arrow button. Leave:
  tilted photos (the skill forbids tilt).

**Reel: "10 design tips for better UI/UX"** (33 s; tip 10 is held back for comments)
1. Pulse to confirm success → a chip or "Saved" button pulses once.
2. Expand the same element → the chat launcher grows into the panel (already in the chat window spec).
3. Crossfade icons with scale and blur → send/stop, copy/copied.
4. Rubber band past the edge, then spring back → chat log overscroll at 390.
5. Reveal with masks, not plain fades → Result Clock and lane cards.
6. Stage the focus, dim the rest → dialogs. The chat panel does not dim the page, because it stays open.
7. Fitts's law → launcher bottom-centre in the thumb zone; chips at least 44px.
8. Hick's law → at most 3–4 chips at a time; one main action per screen.
9. Doherty threshold, respond in under 400 ms → show the typing indicator at once; templates if Gemini is slow.

**Eduard Bodak, the service cards** (eduardbodak.com, Astro and GSAP). Asked for on 23 Dec for the landing page's
"what we offer" section, so it overrides the skill's no-tilt rule there.
- **What it does:** three playing cards sit 120° apart on a wheel whose centre is below them. The front card stands
  upright at the top, face up; the other two lie lower left and lower right, back side up, turned with the wheel and
  dimmed to 45%. Dragging sideways turns the wheel: the front card moves down along the arc, leans, turns edge-on at
  about 57° and shows its back, while the next card comes up the other side and turns face up. Letting go carries on
  to the nearest card and settles in about 1.5 s. It loops both ways. A small "Drag" label follows the pointer, and
  three tiny cards above show which one is in front.
- **Measured at 1440:** card 321 × 396 (ratio 300:370, radius 20), 280 wide under 1000px; perspective 896px; a drag of
  about 440px moves one card; up and down swipes still scroll the page (`touch-action: pan-y`).
- **Ours:** one card per real service, each with its link: funded study plan (`/start`), scam check (`/check`),
  competitions (`/compete`), US college costs and reminders (both inside the plan). Our own code, colours and card
  back (made from the logo's arc), not theirs. Also needed: previous and next buttons of 44px and arrow keys, because
  dragging can't be the only way; the hidden cards out of the tab order; under reduced motion a plain crossfade; five
  cards at 390px without sideways scroll.

## 4. The effects doc, sections named in the prompt

- Part 1, section 1 (typed headline) → the hero heading types in with SplitText.
- Part 1, section 5 (arc glow) → **a horizon arc behind the wordmark** on the landing hero: a large
  blurred radial gradient in horizon blue on the navy band, pure CSS, slow drift. This is the
  "ufuq = horizon" picture.
- Part 2, section 8 (clip-path reveal) → the preloader exit opens along the horizon
  (`clip-path: inset(50% 0 50% 0)` → `inset(0)`), and one scroll moment on the landing page.
- Part 3 checklist → mobile first, real DOM text, reduced motion, WebGL only for the hero's book (section 7).
- Part 2, section 9 (cylinder carousel) on `/compete`: **not used.** The design skill forbids
  carousels, and a list filtered by class and tier is faster to scan on a phone (Hick's law).

## 5. Preloader plan (phase 8)

At most about 1.2 s, once per session (`sessionStorage`), skipped under reduced motion. It never
holds content: the page is in the DOM underneath and the loader is `aria-hidden`.
1. Navy screen split by the horizon: sky `#0E1530` above, sea `#0C2E45` below (as in the favicon).
2. The top half of the wordmark slides in from the left and the blue bottom half from the right;
   they lock on the horizon line (about 0.5 s, ease out).
3. The tagline assembles by characters (from Pheratech).
4. Exit: the screen opens along the horizon, the top half up and the bottom half down, and the
   wordmark settles into the nav, so the logo hands off into the page (from More Nutrition). Lenis
   starts.

## 6. Where each pattern goes

| Page | Phase | Patterns |
|---|---|---|
| Chat window | 3 | launcher → panel morph (tip 2), typing indicator under 400 ms (tip 9), chips ≤ 4 (tip 8), icon crossfades (tip 3), overscroll band (tip 4), `data-lenis-prevent` on the log |
| `/plan/:id`, `/share/:token` | 4 | Result Clock with conic confidence ring and status-dot line; lanes as done/pending rows; mask reveals (tip 5) |
| `/compete`, `/check` | 6 | filtered list with tier chips; no carousel |
| Landing page | 8 | preloader; floating rounded nav (split around the wordmark on desktop); Pheratech menu; horizon arc hero; typed heading; one large-radius band; one clip-path moment; real product UI in a frame (the skill's rule for software pages); marker band under one word |

## 7. Decisions (22 Dec 2026)

- **Wordmark SVG:** the user approved making it from the PNG in `../Ufuqly-logo`. It is made when
  the first page that shows the logo is built.
- **Design skill checks:** Ufuqly needs server routes, so it can't be a static export. The skill's
  checks and gate run against the production server instead: `npm run build && npx next start`,
  then `gate.mjs --start http://localhost:3000/` (the user chose this on 22 Dec).
- **The hero's photos (the user's choice, 23 Dec):** real photos only: a plane over the clouds on about 60% of the hero,
  going over into a traveller with a bag on the other 40%. Both are from Unsplash, which allows use and changes without a
  credit; the footer names them anyway: the plane by Jacek Dylag (`aowQU0JdHBg`), the traveller by Nathaniel Sison
  (`tUC51WMD7Dk`). They have one grade: less colour, one dusk blue, shadows lifted to navy. They are blended into one
  small picture for laptops (`hero-wide.webp`, 28 KB) and one for phones (`hero-phone.webp`, 14 KB), so nothing
  is blended in the browser. The horizon stands in front of them, and the words have a dark shade behind them.
- **Who it's for (the user's choice, 26 Dec):** "For Pakistani students" stands on the hero's sea, under the book. It has the
  room of the chat's launcher, which stays away until the first screen is left; a browser that shows the launcher from the
  start leaves the words out.
- **Service cards (the user's choice, 26 Dec):** white cards with a photo, a title, one sentence and one 48px link, instead of
  five coloured cards with moving drawings. A card that isn't in front has its photo in grey; when it comes to the front the
  colour opens from the middle, like the horizon in the pitch. Behind them is a grey shader (`services-shade.tsx`): slow, matte
  folds in plain WebGL at a fifth of the screen's size, 30 pictures a second and only while on the screen. The darkest grey
  keeps the small text at 4.6:1. The photos are from Unsplash: a student's notes by Julio Lopez (`Juj-Mi2b0DA`), a phone by
  freestocks (`mw6Onwg4frY`), an algorithm contest by algoleague (`yYWOYeX-jLY`), Brown University by Keming Tan
  (`xMygEKgsnes`), a calendar by Mille Sanders (`oWpartNqAnM`). All have the same crop, a little less colour and matte blacks.
- **The footer's student (the user's choice, 26 Dec):** a student with a backpack on the way to a domed university building, by
  Daniyar Orazov (`U3CREgwOLCs`, tagged "university" and "faculty"). It is one real photo. The student is as photographed; the
  sky is cut out so the building stands in the footer's own night, two people at the left edge are replaced by the blurred
  background, and it has the hero's dusk blue. The arc hides its lower edge. From 48rem only: a phone doesn't load it.
- **Less gloss (the user's choice, 23 Dec):** the WebGL glass sun is gone. The horizon,
  the columns and the result marker have no glow, and the landing page's light blue is softer (`#A9D7E8`).
- **The book (the user's choice, 24 Dec):** a thick book stands on the hero's horizon: navy cloth, "ufuqly" and a small
  cloud in satin gold, a pale blue ribbon. It leans; a hand can turn it in every direction (drag, touch or the arrow
  keys; a tap sends it round once), and let go it swings back. It was modelled in Blender and is drawn in plain WebGL
  (`book-scene.ts`, `book.bin.gz`). The page loads with a still picture of it (`book.webp`), and the live book comes at the
  visitor's first move, touch, scroll or key, so it costs the first load nothing. At rest nothing is drawn. On a phone a
  finger on the book turns it, and beside it the page scrolls as usual.
- **Chat window (the user's choice, 23 Dec):** off-white (`#FBFAF6`) with white cards and chips, in
  `.chat-shell`. The student's bubbles are horizon blue with navy text (6.0:1); horizon blue used as text is the
  darker `#1D6F96`. Above the chips an arc of night sky separates them from the conversation: navy to horizon
  blue, with a blue glow and stars that twinkle for about 5 s after each reply (`.star-arc`). Ufuqly's replies
  are plain text with the question in full ink. The launcher stays blue, to stand out on the page. It
  has Ufuqly's mark, "Chat with Ufuqly" and what it is for; the panel's header has the mark and a button
  that opens the full chat page.
- **Full chat page (the user's choice, 23 Dec):** `/start` is the chat as a page (`chat-full.tsx`), the same conversation as
  in the window. On a phone it is the whole screen under the header; on a laptop the page's title and three steps
  stand beside it. "Your plan" leads here until the student has a plan.
- **Chat on a laptop or larger (the user's choice, 23 Dec):** the launcher stays in the bottom middle
  on every screen. From 64rem a click makes it glide into the right third of the screen as it grows, and the page
  moves into the other two thirds, so the chat covers nothing.
  It starts under the page's header, whose height is `--site-header` in globals.css.
  Parts of a page that change with the width use container queries (`@container`), because the page gets narrower
  while the chat is open. Phones and tablets keep the panel over the page.
- **Launcher (22 Dec):** under a mouse it widens into a message bar and narrows again when the mouse
  leaves; that is CSS only. A click, a tap or the keyboard opens the full chat, which only the close
  button or Esc closes. The launcher and panel are the same element: GSAP moves only its `clip-path`,
  from the launcher's or the bar's width.
- **Result Clock (22 Dec):** the card is the horizon at night, and its glowing line is the time axis: today
  on the left, a thin mark for each deadline the student can make, the result as a sun rising on its day,
  and a band under the line for the weeks the IBCC papers take. This replaces the conic confidence ring
  planned in section 6; confidence is three bars with its word. The date counts up with GSAP; reduced
  motion and screen readers get the final date.
- **Where the date comes from (24 Dec):** the board's official date, when it has given one. Before the exam dates are
  known, last year's date moved to this year. After that, halfway between "days after exams" and last year's date.
  Predicting 2026 from 2025 with the app's own code (14 cases, boards that publish together counted once), the typical
  miss went from 17 days to 9 and the average from 20 to 16. Averaging more years was tried and is worse, because
  Karachi moved its results from October to August. Punjab gave its 2026 dates in March and kept both to the day, so
  an official date entered at `/admin` beats any estimate.
- **Plan lanes (22 Dec):** three lanes ("Apply now", "After your result", "Next cycle"), stacked on a phone
  and side by side from 64rem. Each card says its own rule in words. In the first two lanes the countries
  the student chose come first, then the soonest deadline. A lane shows 4 cards, then "Show all"; cards
  that the what-if moved come first in their new lane.
- **Landing page (23 Dec):** intro once per session, horizon hero with the typed headline over the photos, result
  dates as rising columns, the clip-path opening from night to day with the plan's three lanes, the five service
  cards, and a last horizon. Lenis runs on this page only. The sea's edge is one radial gradient shared by the hero
  and the last section, so the line never crosses the wordmark. When the chat opens on a laptop, each section
  makes room for it by padding itself, so its colour carries on behind the chat.
- **Loading (23 Dec):** Lenis, GSAP and the scroll scenes start one at a time when the browser is idle.
  Landing sections below the screen and the closed chat use `content-visibility`, so they aren't laid out before
  they're needed. Dates are written in plain code and sorted with `byDate`, because `Intl` and
  `localeCompare` are slow the first time on a phone.
- **Student pages (the user's choice, 23 Dec):** a pale blue off-white ground, never plain white, with glass objects
  that fit the page's service (`src/components/site/scene.tsx`). The objects are decoration: hidden from screen
  readers and behind the text. Each has a slow movement of its own (the atom turns, the plane glides, the magnifier
  searches, the bell rings), leans a little after the mouse, and plays a quick one under the mouse or a tap
  (`scene-motion.tsx`). With reduced motion they are still.
- **Header (the user's choice, 23 Dec):** the same warm off-white bar (`#FBFAF6`) on every page, so it stands apart from
  the landing page's blue. The page you are on has the horizon under its link. Links to every student page, never to `/admin`. Under a mouse or keyboard
  focus a pulse runs through the letters of a header button or a menu link: each rises, swells and settles
  (`pulse-wave.tsx`; the user's choice, 30 Dec, in place of ASCII signs). The longest words take 0.32 seconds, about
  half of what the signs took (also the user's choice). Each link and button has its words as its
  `aria-label`, because a screen reader can't read a word in pieces. Reduced motion turns it off.
- **Pages kept in the document (23 Dec):** Next keeps the last few pages in the document with `display: none`. A rule
  on `body` that looks for something in a page (`body:has(…)`) must leave hidden pages out, and ids must differ between
  layouts (`#landing` and `#page`). Such a rule must never read `style`: every step of an animation that sets one near
  it makes the browser check the whole page again (26 and 27 Dec; opening the chat on a plan of 40 scholarships stood
  still for up to half a second). The chat page carries a mark while it is on show (`data-here`, `chat-full.tsx`). The
  open chat marks `body` itself (`data-chat`, `chat-window.tsx`).

## 8. Roman Urdu (phase 9)

- **One language a page:** the `lang` cookie (`en` or `ur`); `next.config.ts` rewrites each student page to its build
  under `app/[lang]`, so the address stays the same. Admin pages are outside it and stay in English. A new visitor gets
  English. The choice is offered when the chat opens and at the end of the menu; switching loads the page again, and it
  is saved in `profiles.lang` for reminder emails and calendar files. A shared plan opens in the viewer's own language.
- **Text:** `src/messages/en.ts` and `ur-roman.ts` have the same type, so a missing text fails the type check. Server
  components call `getMessages()`, client components `useMessages()`, and `src/core` takes the messages as an argument.
  Each language is its own download (`messages/client/provider.tsx`); what reads the same in both is in `shared.ts`,
  so neither file imports the other's text.
- **Stays in English:** names, official links, record data, and the advice GradBuddy writes on a US college page.
- **Style:** simple and respectful, "aap" and never "tum", the way students write on WhatsApp: full words, proper
  capitals and punctuation, no "h", "k" or "ni". The words students use in English stay: scholarship, deadline,
  result, board, marks, plan, university, apply, official, link, test, fee.

One spelling for each word:

| Write | Not |
| --- | --- |
| hai, hain | he, hay, hein |
| nahi | nai, nahin, ni |
| mein (in), main (I) | me, mai |
| aap, aap ka, aap ki, aap ke | ap, aapka, apka |
| ke (of; that), ki, ka | k, kay |
| liye | lye, liay |
| karein, batayein, dekhein | kren, karen, btayen |
| hoon | hun, hu |
| yeh, woh | ye, wo |
| aur | or |
| ek | aik |
| takreeban | taqreeban, lagbhag |
| haftay, mahine, saal, din | hafte, mahinay |
| chahiye, chahte hain | chaiye, chahye |
| Theek hai | thik he, ok hai |
| pata nahi | pta nai |

## 9. Additions on top (phase 10)

Nothing was taken away. Everything new is the same idea, the horizon, drawn as a thin flat line or a clean cut: no glow,
no gloss, no new library, and CSS does the moving. Reduced motion turns the movement off.

- **Header:** the horizon under the bar shows how far down the page is (`animation-timeline: scroll()`). The menu
  underlines the page you are on.
- **Plan:** "Your next deadlines" shows the three soonest ones the student can still make, whatever their lane. While the lanes
  stand under each other, a bar (`lane-nav.tsx`) stays below the header, marks the lane on the screen and jumps to the
  others. 14 days or less are in the warning colour, on competitions too.
- **Chat:** the header fills up through the six modules, in words where there is room and as "3/6" where there isn't.
  The modules are in `core/chat/steps.ts`, so the browser doesn't load the whole flow for them.
- **Scam check:** the waiting card's edge fills as each check answers.
- **Cards:** the horizon draws itself along a card's foot under the mouse or the keyboard's focus (`.card-line`), and
  cards come up a little as they scroll in (`.rise`). They are never see-through, so they can always be read.
- **Landing page's end:** the night rises over the page as a curve and the heading's words stand up. The name closes the
  page, always whole and above the launcher: six letters afloat on three flat sheets of sea, with the horizon running
  through the cut in the logo. They come up out of the water with the scroll, rise under a pointer or a finger, and a
  tap sends a wave through them (`close-name.tsx`). A small plane follows the arc and a few stars change. All of it
  rests while the footer is off the screen, and stands still with reduced motion.
- **The book's room (24 Dec):** the book stands in the space left between the hero's buttons and the launcher
  (`.hero-room`), in the middle on every screen, and never gets larger than that space, so it can't touch either.
- **The landing page's chat button (24 Dec, the user's choice):** it leads to `/start`, the full chat page. The chat
  window, with its launcher and panel (section 7), is on the plan page only. The button looks and widens the same
  (`chat-launcher.tsx`).
- **One thing to look at (26 Dec, a designer's advice):** the landing page's sizes go 13, 21, 34, 55. "Start planning" is the
  only large button on the first screen (white in the middle and gone at its edges, so it's a part of the sky; its words fade half as much and stay above 9:1); the example plan and the result dates are links beside it. The chat
  button leads to the same place, so it comes up once the first screen is left (`.chat-dock`, a scroll timeline; browsers
  without one show it from the start). Each section has one short sentence.
- **To-do list (26 Dec):** first thing on a scholarship's page after its deadline (`todo-list.tsx`, rules in
  `src/core/todo.ts`). What can be done today comes first, then date order. The result and the IBCC papers are one tick for
  every scholarship. The plan's cards have one line for it, a link beside "Official page".
- **A page for each category (25 Dec, the auditor's advice):** "Show all" on the plan opens `/plan/<id>/now`, `/after` or
  `/next` (`lane-view.tsx`; the example plan has the same under `/example`). It has every card, the bar that leads to the
  other categories, and the plan's two switches. They travel in the address (`?free=1&late=1`), so both pages show the same.
- **Yes to a test (25 Dec, the auditor's find):** "Have you taken the SAT?" takes Yes, tapped or typed ("haan", "I have"), and
  then asks for the score. "No score yet" is always there. The English test question works the same way.
- **Two boards (25 Dec, redrawn 26 Dec):** two marksheets with the same marks, the page's own horizon, and the days running
  to 6 October (`boards.tsx`, `board-race.tsx`, the moves in `board-story.ts`). There is no box and no gate: the clouds are
  the hero's photo, the line is its lit arc, and the edges fade into the page's night. The light is the time left. The night
  comes in along the line from both sides as the days run, and at the deadline it closes over whoever is late. A marksheet
  turns over when that board's result is out. When the papers are ready it is stamped and goes up through the line; with only
  quick papers in time it stays half-way. Three pairs, so all six boards, follow each other for ever while the scene is on
  the screen. Between two pairs the night falls and the names change in the dark, so there is never a cut. Pause stops every
  move where it is; a picked pair plays once and stays until play is pressed. The two controls are bare icons in the date's
  grey. The page arrives with the first pair's result, so it is whole without JavaScript; with reduced motion it stays like
  that and a pick only changes the result. Everything stands on one height, the sky's (`--up`). Sizes are 8, 13, 21, 34 and
  55. Small words over the clouds have a little night around the letters, which keeps them over 4.5:1.
  The marksheets are matte paper with one light, the arc: the side towards it is lighter, the far edge is in shade, and a
  sheet darkens as it turns away and as the night comes. It has a soft shadow where it stands on the line, and sinks behind
  it. Each side of a sheet turns by itself (no `preserve-3d`), so the print is sharp on every screen. A fine dark grain keeps
  the dark sky free of steps. On a laptop the night also comes in under the open dates, so they never stand on the line.
- **How sure is this date? (26 Dec):** a closed line at the foot of the Result Clock's card (`past-dates.tsx`, rules in
  `src/core/past-dates.ts`). It opens to the days the board really gave its results since 2023 and how far they moved from
  one year to the next, in words and not as a chart. It never changes the estimate or its confidence. The dates are read as
  they are now, so an old plan has them too, and says when the board has announced an official date since. Where a
  board gives each group its own day, a student only gets their group's dates, on the card and in the panel (`groupDates` in
  `src/core/result-clock.ts`); with none for their group, the panel says whose they are. It stands under the what-if switch and hides while that is on, so the switch doesn't move much.
- **Addresses:** `/en/...` and `/ur/...` redirect to the plain address, so the student's own language always decides.

## 10. The flight between pages (24 Dec 2026)

Every link to another page plays it, and so does the chat when it has built a plan (`src/components/flight/`).

**What was looked at:** the page transitions on details.so. Its rule is that the best ones are fast and clear about where
the visitor is going.

| Example | What it does | What we took |
| --- | --- | --- |
| Monument | A shape from the brand wipes over the page, shows the logo and wipes off the same way | cover, a short hold with the name, uncover |
| Delta Cafés | The logo's triangle grows and is the window to the new page | the logo's own cut is the opening |
| AUGE | A curved sheet rises over the old page | a curved edge, not a straight one |
| Arboresens, SAFDS | The new page slides over while the old one steps back | the page changes out of sight |

**Ours:** "ufuq" is the horizon, and the logo is cut by one. Two halves of a sky close over the page and meet along a
curve that rises from the left to the right. A plane in Ufuqly's colours flies along it, comes in, levels out and banks
away. Its trail is the horizon: the six letters unfold from it as the plane goes by. Then the sky opens along the
trail, the upper halves of the letters going up and the lower ones down, and the new page is there.

- **Time:** about 3.3 s, and the new page shows from 2.4 s. The times are at the top of `sky.tsx`. At first it was 1.8 s in
  all, which felt rushed. A page that isn't there yet stays behind the sky, for 8 s at the most.
- **The pictures** are 3D models rendered in Blender: an airliner of an A320's size in 112 positions, a deck of clouds,
  single clouds, and the logo as solid letters. Matte, no glow. About 790 KB together, fetched after the page has loaded.
- **Smooth on a slow phone:** only `transform` and `opacity` move, worked out before the start, so the new page can start
  up underneath. Painting it does hold up everything that moves, so it waits until the plane has left.
  The plane's pictures are in four sheets: a single large one held up the first moments of the first flight.
- **One flowing move (26 Dec 2026).** At first the plane climbed stiffly, snapped to level at the name and snapped up again
  after it. The curve had no roundness where it met the level part, so the nose turned by up to 4° (on a phone 21°) from
  one frame to the next, and the plane's own three poses knew nothing of the curve. Now everything comes from one curve
  (`course.ts`):
  - The slope sets in and fades out by itself. It gets to 35°, and to 45° on a tall screen, not to 55° and 83°. The level
    part still lies under all the letters.
  - The nose points where the wings are going. They are ahead of the tail, so it lifts a little before the tail does.
  - The plane rolls from one side to the other in one slow move, and turns towards the low wing a moment later.
  - Its size is one curve too, and it looks slower the farther off it is.
- **The turning is shared:** the pictures have the roll and the turn away from the viewer, and the browser turns the whole
  picture along the way. So the nose is right on every screen and between two pictures, and a picture needs less room.
  In Blender the plane is as steep as in the flight and the camera leans with it, so the light is right as well.
- **The line comes out of the tail:** the end of the tail is at the same place in every picture (`TAIL` in `sky.tsx`). When
  the line began under the wings, the body hid more or less of it and it seemed to lag.
- **No flight** with reduced motion or data saving, for a new tab, a place on the same page, or back and forward, or if
  the pictures aren't loaded yet. Then the page changes as before.

## 11. The story above the footer (26 Dec 2026)

A comic that moves with the scroll: a student searches for scholarships abroad at night, has forty tabs open and is no
wiser, finds Ufuqly, puts scholarships and competitions into one plan, and a year later walks to his gate, waves from the
stairs and flies off (`src/components/landing/story/`).

- **The look:** the same matte clay as the hero's book, no glow. Navy, amber and the logo's blues. The plane is the one from
  the flight between pages. The page's horizon ran through his room once; it looked like a mistake there and is gone (the
  user's choice, 30 Dec).
- **Comic, not cinema:** a caption box for every scene says what is going on, in hand lettering (Shantell Sans, only here).
  A few sounds are drawn: "TAP TAP TAP", "ARGH!", "WHOOSH". From one place to the next the gap between two panels sweeps
  across the screen.
- **The captions are real text** and part of the page, so a screen reader reads the story as a list of seven scenes.
- **How it runs:** the film isn't a video. It's drawn live (plain WebGL 2), and every picture follows from how far the page
  is scrolled, so it runs backwards too and never has to load a frame. The light of the rooms was worked out in Blender,
  one grey picture for each lamp, so lamps can go out and the morning can come. Only he and what he carries are lit live.
  His shadow is sharp where he touches something and softer further away. Steps along edges are smoothed once, on the
  finished picture; letters on cards are left out of that. The joints of the airport's floor are thinner than a point of
  the screen, so each point works out how much of a joint it holds.
- **His hands** (rebuilt 29 Dec 2026): each finger has its own three joints. He types one finger after the other, each on
  its own key, and the key goes down with it (`typing.ts`). How his hands close round the suitcase's handles and the
  passport, and lie in his hair, was worked out on his real skin so that nothing goes into anything; the numbers are in
  `holds.ts`, which a script writes.
- **Loading:** fetched and got ready in quiet moments once the page itself is there, at the latest five screens before the
  section comes. A place that isn't there yet has its own still picture, never the picture of another scene. If the
  browser takes the graphics card away, the stills stand in until the film has been made again.
- **A slow computer** gets fewer points, never fewer pictures. It starts with all of them. When more than 3 of 60 pictures
  come late, the picture gets 8% fewer points across, down to three quarters: below that it looks worn out. More are tried
  only after a long smooth time, when the page stands still.
- **A phone held upright** has its own cameras: he is in the middle, what he sees is above him, the caption below him.
  It also has its own still pictures (`stills/tall`), because a wide one would lose its sides there. A test keeps every
  card inside the screen.
- **A phone held sideways** (less than 30rem high): the scenes begin under the header and the view goes on behind it, so
  the header hides nothing. The caption stands at the bottom right, beside the chat button. One window fewer hangs there
  and the others hang a little higher; a test keeps every card free of both.
- **Without motion** (reduced motion, older browsers) it's a printed comic page: seven panels with their captions. No
  WebGL, or data saving: the stills stand in the film's place.
- **His steps:** his feet stand still on the ground while he goes over them, whatever the speed of the scroll. The section
  is seven screens long, and 5,000 pixels at least, so his steps don't get hasty on a small laptop.
- **Sources, all free to use:** the desk lamp, school chair, wall clock, cushions, side table and plants are
  CC0 models from Poly Haven (by Yann Kervran, Kuutti Siitonen, Ethan Place, PierreB3D, Serhii Khromov, James Ray Cock and
  Rico Cilliers), repainted in our colours. His body began as Blender's CC0 base mesh; his hair, clothes and luggage, the
  rooms, the airport and the plane are ours.

## 12. The page that doesn't exist (31 Dec 2026)

- **The idea:** a 404 cut along the horizon like the logo, but its halves have slipped. The visitor pulls the plane along the
  line: each digit closes as the plane passes, night turns to day, and a sun comes up inside the 0. At the end the plane takes
  off, and one line says where the name comes from: "ufuq" is the horizon.
- **How it works** (`src/components/lost`): the plane is an ordinary slider with nothing drawn on it, so a mouse, a finger and
  the arrow keys all work, and a screen reader says how far along it is. One number, `--p`, drives everything in `lost.css`.
  With reduced motion everything stands where it belongs at once and nothing flies.
- **Loading:** Next sends `not-found.tsx` along with every page, so the scene is a download of its own that only a lost
  visitor makes. The words are in the first HTML. That's why `not-here/page.tsx` draws the page itself and doesn't call
  `notFound()`; the answer is then a 200 with `noindex`.
- **The plane** (`plane.webp`) is cut from the flight's own first sheet (section 10), the cloud is the flight's too.
- **A page that broke** (`error.tsx`) stays plain on purpose: it has to work when a download failed.
- **Shared links** show `public/share.jpg`: the real hero at 1200x630 without its buttons.
